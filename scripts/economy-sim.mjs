/**
 * Adventure-mode pacing model: a pretend player who buys whatever pays back
 * soonest, then the next wished-for room. Prints how long each depth takes and
 * how long they wait. Not the game's economy, just a quick way to try prices
 * (docs/design/adventure.md). Run: node scripts/economy-sim.mjs
 */
const CELL = 256; // px per grid cell
const WALK = 154; // carriers' px/s
const LIFT = 420; // elevator's average px/s
const STOP = 4; // seconds waiting for the car + doors

/** Lists are per depth. Change numbers here and rerun. */
const BASE = {
  V: [1, 2, 4, 8], // what one gem is worth
  room: [
    [3, 6],
    [150, 300],
    [700, 1400],
    [2050, 4050],
  ], // first → last room price
  mineCost: [19, 40, 65, 140],
  mineUp: [1.5, 3], // mine levels 2 and 3, × mineCost
  lvl: [1, 2, 4], // digging speed per mine level
  dig: 0.2, // gems a second, level 1
  drill: [0, 100, 190, 420],
  gens: [
    [4, 25],
    [8, 50],
    [12, 75],
    [20, 170],
  ], // [sockets, price]
  sack: [4, 8, 16, 32], // gems per trip
  sackCost: [0, 45, 85, 210],
  vaultCost: [0, 45, 85, 210],
  seams: 3, // mines possible per depth
  rows: [2, 7, 13, 18], // how deep each depth's mines sit
  side: 6, // cells from the shaft to a mine
  perLayer: 6, // newcomers
  wishes: 3, // rooms each
  eff: 0.75, // share of the ideal income a real player gets
  act: 25, // seconds spent on each purchase
  help: 0.25, // extra income from tapping mines while waiting
  lumps: 12, // loose lumps to tap at the start, 2 gems each
};

function run(o = {}) {
  const c = { ...BASE, ...o };
  let t = 0,
    gems = 0,
    crew = 1,
    sack = 0,
    power = 4,
    used = 0,
    vault = 0,
    lump = c.lumps,
    layer = 0,
    waits = [];
  const mines = [],
    out = [];
  const trip = (m, v) => {
    const r = Math.min(Math.abs(c.rows[m.l] - c.rows[v]), c.rows[m.l]);
    return (2 * c.side * CELL) / WALK + (r ? 2 * ((r * CELL) / LIFT + STOP) : 0) + 4;
  };
  const income = (ms = mines, s = sack, v = vault, n = crew) => {
    let tot = 0;
    for (const m of [...ms].sort((a, b) => b.l - a.l)) {
      const d = c.dig * c.lvl[m.v],
        per = c.sack[s] / trip(m, v),
        need = Math.min(n, d / per);
      tot += need * per * c.V[m.l];
      n -= need;
    }
    return tot * c.eff;
  };
  const pay = (cost) => {
    const t0 = t;
    while (gems < cost && lump > 0) {
      lump--;
      gems += 2;
      t += 4;
    }
    const r = income();
    if (gems < cost) {
      const dt = Math.min(3e4, (cost - gems) / Math.max(0.01, r * (1 + c.help)));
      t += dt;
      gems = cost;
    }
    waits.push(t - t0);
    gems -= cost;
    t += c.act;
    gems += c.act * r;
  };
  const plug = (n) => {
    while (used + n > power) {
      pay(c.gens[layer][1]);
      power += c.gens[layer][0];
    }
    used += n;
  };
  const invest = () => {
    for (let g = 0; g < 3; g++) {
      const now = income(),
        opt = [];
      for (let l = 0; l <= layer; l++)
        if (mines.filter((m) => m.l === l).length < c.seams)
          opt.push([
            c.mineCost[l],
            income([...mines, { l, v: 0 }]),
            () => {
              plug(1);
              mines.push({ l, v: 0 });
            },
          ]);
      mines.forEach((m, i) => {
        if (m.v < 2)
          opt.push([
            Math.round(c.mineCost[m.l] * c.mineUp[m.v]),
            income(mines.map((x, j) => (j === i ? { ...x, v: x.v + 1 } : x))),
            () => {
              plug(1);
              m.v++;
            },
          ]);
      });
      if (sack < Math.min(3, layer + 1)) opt.push([c.sackCost[sack + 1], income(mines, sack + 1), () => sack++]);
      if (vault < layer)
        opt.push([
          c.vaultCost[layer],
          income(mines, sack, layer),
          () => {
            vault = layer;
          },
        ]);
      const b = opt.map((x) => [x[0] / Math.max(1e-9, x[1] - now), ...x]).sort((a, b) => a[0] - b[0])[0];
      if (!b || b[0] > 420) return;
      pay(b[1]);
      b[3]();
    }
  };
  let firstIn = 0,
    n = 0;
  for (layer = 0; layer < 4; layer++) {
    const t0 = t;
    waits = [];
    if (c.drill[layer]) pay(c.drill[layer]);
    const N = c.perLayer * c.wishes;
    for (let k = 0; k < N; k++) {
      invest();
      plug(1);
      const [a, b] = c.room[layer];
      pay(Math.round(a + ((b - a) * k) / (N - 1)));
      if ((k + 1) % c.wishes === 0) {
        crew = Math.min(crew + 1, 16);
        n++;
        firstIn ||= t;
      }
    }
    const s = [...waits].sort((a, b) => a - b);
    out.push({
      layer: layer + 1,
      min: Math.round((t - t0) / 60),
      newcomers: n,
      buys: waits.length,
      'gems/min': Math.round(income() * 60),
      'average wait s': Math.round(s.reduce((a, b) => a + b, 0) / s.length),
      'longest wait min': +(s[s.length - 1] / 60).toFixed(1),
      power,
      mines: mines.length,
      sack,
    });
  }
  return { min: Math.round(t / 60), firstIn: +(firstIn / 60).toFixed(1), out };
}
const never = [0, 1e9, 1e9, 1e9];
const PLAYERS = {
  Typical: {},
  'Slow (half the attention, no tapping)': { eff: 0.45, act: 40, help: 0 },
  'Sprawling base (mines twice as far)': { side: 12 },
  'Never improves delivery': { sackCost: never, vaultCost: never },
};
for (const [name, o] of Object.entries(PLAYERS)) {
  const r = run(o);
  console.log(`\n${name}: ${(r.min / 60).toFixed(1)} h, first newcomer after ${r.firstIn} min`);
  console.table(r.out);
}
