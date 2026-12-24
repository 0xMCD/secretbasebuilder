/**
 * Adventure-mode pacing model: a pretend player who buys whatever pays back
 * soonest, then the next wished-for room. Prints how long each depth takes, how
 * long they wait, and where the gems come from. Not the game's economy, just a
 * quick way to try prices (docs/design/adventure.md).
 * Run: node scripts/economy-sim.mjs
 */
import { pathToFileURL } from 'node:url';

const CELL = 256; // px per grid cell
const WALK = 110; // residents' px/s
const LIFT = 420; // elevator's average px/s
const STOP = 4; // seconds waiting for the car + doors

/** Lists are per depth unless noted. Change numbers here and rerun. */
export const BASE = {
  // 6 newcomers per depth × 3 wished-for rooms: one price per newcomer
  room: [
    [3, 6, 8, 9, 10, 12],
    [20, 35, 50, 60, 70, 80],
    [90, 110, 130, 150, 175, 200],
    [220, 250, 280, 310, 350, 400],
  ],
  pays: [1, 4, 12, 30], // gems a resident leaves after enjoying a room
  star: [1, 2, 3], // × pays for a 1, 2 or 3-star room
  starCost: [0, 1, 2], // × the room's price
  mine: [2, 8, 22, 55], // gems a minute from one mine
  mineCost: [3, 15, 70, 220],
  seams: 3, // mines possible per depth
  mission: [0, 0.12, 0.2, 0.3], // extra income once that depth's vehicle is built
  missionCost: [0, 25, 120, 360],
  drill: [0, 30, 150, 400],
  gens: [
    [4, 5],
    [8, 25],
    [12, 100],
    [20, 300],
  ], // [sockets, price]
  sack: [5, 10, 20, 40], // gems per trip
  sackCost: [0, 15, 60, 180],
  vaultCost: [0, 15, 60, 180],
  shaftCost: [0, 15, 60, 180], // a second way up and down
  rows: [2, 7, 12, 17], // how deep the rooms of each depth sit
  side: 5, // cells from the shaft to a typical room
  crew: 16, // residents shown at once, at most
  eff: 0.75, // share of the ideal income a real player gets
  act: 25, // seconds spent on each purchase
  lumps: 10, // loose lumps to tap at the start, 2 gems each
};

export function run(options = {}, onRoom) {
  const c = { ...BASE, ...options };
  let t = 0;
  let gems = 0;
  let lumps = c.lumps;
  let depth = 0;
  let power = 4;
  let used = 1;
  let newcomers = 0;
  let firstIn = 0;
  let waits = [];
  const s = { rooms: [{ d: 0, star: 0, price: 4 }], mines: [], sack: 0, vault: 0, shaft: 0, mission: 0, crew: 1 };

  /** Gems a minute, by source. */
  const income = (x) => {
    const crew = Math.min(x.crew, c.crew);
    const mean = (f) => x.rooms.reduce((a, r) => a + f(r), 0) / x.rooms.length;
    // measured in the game: a visit takes 29 s in a 4-row base, 47 s in an 11-row one
    const deep = mean((r) => c.rows[r.d]) * (x.shaft >= depth ? 0.75 : 1.15);
    const visit = 19 + 4.4 * deep * 0.8 + (c.side - 5) * 2 * (CELL / WALK) * 0.5;
    const far = mean((r) => Math.min(...c.rows.slice(0, x.vault + 1).map((v) => Math.abs(v - c.rows[r.d]))));
    const trip = (2 * c.side * CELL) / WALK + (far ? 2 * ((far * CELL) / LIFT + STOP) : 0) + 4;
    const perGem = trip / c.sack[x.sack]; // carrying seconds per gem
    const mined = Math.min(
      x.mines.reduce((a, d) => a + c.mine[d], 0),
      (crew * 30) / perGem,
    );
    // residents are drawn to better rooms: twice as often to one that pays four times more
    const worth = (r) => c.pays[r.d] * c.star[r.star];
    const pay = mean((r) => worth(r) ** 1.5) / mean((r) => worth(r) ** 0.5);
    const hands = crew - (mined / 60) * perGem;
    const rooms = (hands * 60 * pay) / (visit + pay * perGem);
    const missions = (rooms + mined) * c.mission[x.mission];
    return { rooms: rooms * c.eff, mines: mined * c.eff, missions: missions * c.eff };
  };
  const total = (x = s) => Object.values(income(x)).reduce((a, b) => a + b, 0) / 60;

  const buy = (cost) => {
    const from = t;
    while (gems < cost && lumps > 0) {
      lumps--;
      gems += 2;
      t += 4;
    }
    const rate = total();
    if (gems < cost) {
      t += (cost - gems) / rate;
      gems = cost;
    }
    waits.push(t - from);
    gems += c.act * rate - cost;
    t += c.act;
  };
  const plug = (n = 1) => {
    while (used + n > power) {
      buy(c.gens[depth][1]);
      power += c.gens[depth][0];
    }
    used += n;
  };
  /** Buys up to two things that pay for themselves within five minutes. */
  const invest = () => {
    for (let i = 0; i < 2; i++) {
      const now = total();
      const options = [];
      const add = (cost, change, socket = 0) => options.push({ cost, next: { ...s, ...change }, socket });
      for (let d = 0; d <= depth; d++) {
        if (s.mines.filter((m) => m === d).length < c.seams) add(c.mineCost[d], { mines: [...s.mines, d] }, 1);
      }
      s.rooms.forEach((r, k) => {
        const twin = s.rooms.findIndex((q) => q.d === r.d && q.star === r.star); // cheapest of its sort
        if (r.star < 2 && twin === k) {
          const rooms = s.rooms.map((q, j) => (j === k ? { ...q, star: q.star + 1 } : q));
          add(Math.round(r.price * c.starCost[r.star + 1]), { rooms });
        }
      });
      if (s.sack < Math.min(3, depth + 1)) add(c.sackCost[s.sack + 1], { sack: s.sack + 1 });
      if (s.vault < depth) add(c.vaultCost[depth], { vault: depth });
      if (s.shaft < depth) add(c.shaftCost[depth], { shaft: depth });
      if (s.mission < depth) add(c.missionCost[depth], { mission: depth }, 1);
      const payback = (o) => o.cost / Math.max(1e-9, total(o.next) - now);
      const best = options.sort((a, b) => payback(a) - payback(b))[0];
      if (!best || payback(best) > 300) return;
      if (best.socket) plug(best.socket);
      buy(best.cost);
      Object.assign(s, best.next);
    }
  };

  const out = [];
  for (depth = 0; depth < 4; depth++) {
    const from = t;
    waits = [];
    if (c.drill[depth]) buy(c.drill[depth]);
    for (let n = 0; n < 6; n++) {
      onRoom?.(depth, n, total() * 60);
      for (let w = 0; w < 3; w++) {
        invest();
        plug();
        buy(c.room[depth][n]);
        s.rooms = [...s.rooms, { d: depth, star: 0, price: c.room[depth][n] }];
      }
      s.crew++;
      newcomers++;
      firstIn ||= t;
    }
    const by = income(s);
    const sum = by.rooms + by.mines + by.missions;
    out.push({
      depth: depth + 1,
      minutes: Math.round((t - from) / 60),
      newcomers,
      purchases: waits.length,
      'gems/min': Math.round(sum),
      'rooms/mines/missions %': [by.rooms, by.mines, by.missions].map((v) => Math.round((100 * v) / sum)).join('/'),
      'average wait s': Math.round(waits.reduce((a, b) => a + b, 0) / waits.length),
      'longest wait min': +(Math.max(...waits) / 60).toFixed(1),
      sockets: `${used}/${power}`,
    });
  }
  return { hours: +(t / 3600).toFixed(1), firstIn: +(firstIn / 60).toFixed(1), out };
}

const never = [0, 1e9, 1e9, 1e9];
export const PLAYERS = {
  Typical: {},
  'Slow (half the attention)': { eff: 0.45, act: 40 },
  'Sprawling base (rooms twice as far out)': { side: 10 },
  'Never improves delivery or shafts': { sackCost: never, vaultCost: never, shaftCost: never },
  'Never digs a mine': { seams: 0 },
};
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, o] of Object.entries(PLAYERS)) {
    const r = run(o);
    console.log(`\n${name}: ${r.hours} h, first newcomer after ${r.firstIn} min`);
    console.table(r.out);
  }
}
