/**
 * Visitors & events, live (P4.5). A little director waits for its moment,
 * asks core/visitors.ts what should happen next and puts on the show:
 *  - inspector: walks in, tours a few rooms (as a guest in render/agents.ts),
 *    leaves, and a report card turns up;
 *  - drone: flies a crate in on a parachute; tap it for a decoration;
 *  - meteors: a shower early in the night; residents come up to watch, and
 *    tapping the sky makes a wish;
 *  - dog: a lost dog waits by the hatch; tap it and it runs home to the pet
 *    store for good.
 * Nothing here blocks building, and anything unanswered simply waits. The UI
 * (ui/Events.tsx) reads getNews() for its chips and onEventCard() for cards.
 */
import { ART_CELL, GROUND_ROW } from '../core/grid';
import { adoptDog, unlockGift } from '../core/actions';
import { isAvailable } from '../core/adventure';
import { getState } from '../core/store';
import type { KindId, Placement } from '../core/types';
import {
  chooseEvent, chooseGift, dogHome, DOGS, EVENT_GAP, FIRST_EVENT, getDog, isGift, possibleEvents, tourStops, writeReport,
  type EventKind, type Report,
} from '../core/visitors';
import { sfx } from '../audio/sound';
import { addGuest, removeGuest, say, startSkyShow, type Guest } from './agents';
import { SHAFT_X } from './entrance';
import { SURFACE_FLOOR_Y } from './environment';

const C = ART_CELL;
const DROP_X = SHAFT_X + C * 2.1; // open lawn, clear of the house
const FLY_Y = SURFACE_FLOOR_Y - C * 3.1;
const FLY_S = 5; // seconds to arrive
const DROP_S = 4.5;
const LEAVE_S = 5;
const SHOWER_S = 34;

const between = ([lo, hi]: [number, number]): number => lo + Math.random() * (hi - lo);

// --- what the UI sees ---

export type EventCard =
  | { type: 'report'; report: Report }
  | { type: 'dog'; name: string; note: string; coat: string }
  | { type: 'gift'; kind: KindId; fresh: boolean };

/** One chip: something going on right now, and where to look. */
export interface News {
  id: EventKind | 'report';
  text: string;
}
let news: News[] = [];
const newsListeners = new Set<() => void>();
const cardListeners = new Set<(card: EventCard) => void>();
export const getNews = (): News[] => news;
export function onNews(fn: () => void): () => void {
  newsListeners.add(fn);
  return () => newsListeners.delete(fn);
}
export function onEventCard(fn: (card: EventCard) => void): () => void {
  cardListeners.add(fn);
  return () => cardListeners.delete(fn);
}
const showCard = (card: EventCard) => cardListeners.forEach((fn) => fn(card));

// --- live state (never saved: a reload just means they come another time) ---

let wait = between(FIRST_EVENT);
let last: EventKind | null = null;
let drone: { t: number; kind: KindId } | null = null;
let shower: { t: number } | null = null;
let inspector: Guest | null = null;
let dog: { guest: Guest; id: string } | null = null;
let report: Report | null = null;
let burst: { x: number; y: number; at: number; wish: boolean }[] = [];
let clock = 0;

const crateDown = (): boolean => !!drone && drone.t > FLY_S + DROP_S;

function start(kind: EventKind): boolean {
  const { placements, dogs, gifts } = getState();
  if (kind === 'drone') {
    drone = { t: 0, kind: chooseGift(gifts, Math.random) };
    sfx.drone();
  } else if (kind === 'meteors') {
    shower = { t: 0 };
    startSkyShow(SHOWER_S);
    sfx.wish();
  } else if (kind === 'inspector') {
    inspector = addGuest('inspector', tourStops(placements, Math.random));
    if (!inspector) return false;
    report = null; // last visit's card is old news
    sfx.doorbell();
  } else {
    const next = DOGS.find((d) => !dogs.includes(d.id));
    const guest = next && addGuest('dog', [], { coat: next.coat });
    if (!guest) return false;
    dog = { guest, id: next.id };
    sfx.bark();
  }
  last = kind;
  return true;
}

/** Dev probe (?perf): make something happen now. */
export function forceEvent(kind: EventKind): boolean {
  return start(kind);
}

export function resetEvents(): void {
  for (const g of [inspector, dog?.guest]) if (g) removeGuest(g);
  drone = shower = inspector = dog = report = null;
  burst = [];
  last = null;
  wait = between(FIRST_EVENT);
}

let base = '';
export function updateEvents(dt: number, clockSeconds: number, dayLength: number): void {
  const state = getState();
  if (state.needsEnvironmentPick) {
    if (base) resetEvents();
    base = '';
    return;
  }
  // someone else's lawn: a new place (or the other mode's base) starts quiet
  const here = `${state.mode}/${state.environmentId}`;
  if (base !== here) {
    if (base) resetEvents();
    base = here;
  }
  clock += dt;
  const { placements, dogs } = state;
  const time = (clockSeconds % dayLength) / dayLength;
  const dusk = time > 0.29 && time < 0.5;

  wait -= dt;
  if (wait <= 0) {
    const busy: EventKind[] = [];
    if (drone) busy.push('drone');
    if (shower) busy.push('meteors');
    if (inspector) busy.push('inspector');
    if (dog) busy.push('dog');
    const kind = chooseEvent({ placements, dogs, dusk, busy, last }, Math.random);
    wait = kind && start(kind) ? between(EVENT_GAP) : 6; // nothing fits yet: look again soon
  }

  if (drone) drone.t += dt;
  if (shower && (shower.t += dt) > SHOWER_S) shower = null;
  if (inspector?.gone) {
    if (inspector.seen.length > 0 && placements.length > 0) {
      report = writeReport(placements, inspector.seen, Math.random, (k) => isAvailable(k, state));
      sfx.stamp();
    }
    removeGuest(inspector);
    inspector = null;
  }
  if (dog?.guest.gone) {
    const home = dog.guest.seen.length > 0;
    const def = getDog(dog.id)!;
    removeGuest(dog.guest);
    dog = null;
    if (home) {
      adoptDog(def.id);
      sfx.treasure();
      showCard({ type: 'dog', name: def.name, note: def.note, coat: def.coat });
    }
  }
  burst = burst.filter((b) => clock - b.at < 1.4);
  publish();
}

function publish(): void {
  const next: News[] = [];
  if (report) next.push({ id: 'report', text: '📋 Your report card!' });
  if (inspector) {
    next.push({ id: 'inspector', text: inspector.leaving ? '🕵️ The inspector is leaving' : '🕵️ An inspector! Act normal' });
  }
  if (drone) next.push({ id: 'drone', text: crateDown() ? '📦 A delivery! Tap the box' : '🚁 A delivery drone!' });
  if (dog) next.push({ id: 'dog', text: dog.guest.lost ? '🐶 A lost dog! Give it a tap' : `🐶 ${getDog(dog.id)!.name} is running home` });
  if (shower) next.push({ id: 'meteors', text: '☄️ Meteor shower! Tap the sky' });
  if (next.length === news.length && next.every((n, i) => n.id === news[i].id && n.text === news[i].text)) return;
  news = next;
  newsListeners.forEach((fn) => fn());
}

/** World rect to show for a chip. */
export function newsRect(id: News['id']): { x: number; y: number; w: number; h: number } | null {
  const around = (x: number, y: number) => ({ x: x - C * 1.5, y: y - C, w: C * 3, h: C * 1.6 });
  if (id === 'inspector' && inspector) return around(inspector.x, inspector.y);
  if (id === 'dog' && dog) return around(dog.guest.x, dog.guest.y);
  if (id === 'drone' && drone) {
    if (crateDown()) return around(DROP_X, SURFACE_FLOOR_Y);
    // the whole drop, sky to lawn
    return { x: DROP_X - C * 1.2, y: FLY_Y - C * 0.4, w: C * 2.4, h: SURFACE_FLOOR_Y - FLY_Y + C * 0.7 };
  }
  if (id === 'meteors' && shower) return { x: SHAFT_X - C * 1.5, y: C * 0.8, w: C * 5, h: SURFACE_FLOOR_Y - C * 0.4 };
  return null;
}

export function openReport(): void {
  if (!report) return;
  showCard({ type: 'report', report });
  report = null;
  publish();
}

/** A tap at a world point. True if a visitor or the sky took it. */
export function tapEvent(x: number, y: number, reach: number): boolean {
  const near = (px: number, py: number, rx: number, ry: number) =>
    Math.abs(x - px) < rx + reach && Math.abs(y - py) < ry + reach;
  if (crateDown() && drone && near(DROP_X, SURFACE_FLOOR_Y - 45, 55, 50)) {
    const { kind } = drone;
    burst.push({ x: DROP_X, y: SURFACE_FLOOR_Y - 60, at: clock, wish: false });
    drone = null;
    const fresh = isGift(kind) && unlockGift(kind);
    sfx.treasure();
    showCard({ type: 'gift', kind, fresh });
    publish();
    return true;
  }
  if (dog && near(dog.guest.x, dog.guest.y - 20, 34, 30)) {
    const g = dog.guest;
    say(g, '<3', 2.5);
    sfx.bark();
    const home = dogHome(getState().placements);
    if (g.lost && home) {
      g.lost = false;
      g.stops = [home];
      if (g.mode === 'idle') g.timer = 0.9; // a wag first
    }
    publish();
    return true;
  }
  if (inspector && near(inspector.x, inspector.y - 50, 26, 55)) {
    say(inspector, ['HELLO', 'AHEM', 'OH MY', 'SHHH'][Math.floor(Math.random() * 4)]);
    sfx.tap();
    return true;
  }
  if (shower && y < (GROUND_ROW - 0.6) * C) {
    burst.push({ x, y, at: clock, wish: true });
    sfx.wish();
    return true;
  }
  return false;
}

// --- drawing ---

function sparkle(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillRect(x - s / 8, y - s, s / 4, s * 2);
  c.fillRect(x - s, y - s / 8, s * 2, s / 4);
  c.fillRect(x - s / 4, y - s / 4, s / 2, s / 2);
}

const h01 = (a: number, b: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Meteors: after night falls, before the base. `x0..x1` = what's on screen. */
export function drawSky(c: CanvasRenderingContext2D, x0: number, x1: number): void {
  if (!shower) return;
  const t = shower.t;
  const RATE = 0.15; // seconds between meteors
  const LIFE = 1.1;
  const w = Math.max(1, x1 - x0);
  for (let k = Math.max(0, Math.floor((t - LIFE) / RATE)); k <= t / RATE; k++) {
    const e = (t - k * RATE) / LIFE;
    if (e < 0 || e >= 1 || k * RATE > SHOWER_S - LIFE) continue;
    const big = h01(k, 5) < 0.18;
    // placed relative to a fixed world lattice, so panning doesn't drag them
    const lane = Math.floor(x0 / w) * w + h01(k, 1) * w * 2;
    const len = (big ? 620 : 380) * (0.7 + h01(k, 3) * 0.6);
    const px = lane - e * len * 1.9;
    const py = C * (0.1 + h01(k, 2) * 1.9) + e * len * 0.95;
    const fade = Math.min(1, e * 6) * (1 - e) ** 0.7;
    const n = 26;
    const head = big ? 30 : 18;
    for (let i = n; i >= 0; i--) {
      const s = head * (1 - i / (n + 2));
      c.globalAlpha = fade * (1 - i / (n + 1)) ** 1.5;
      c.fillStyle = i === 0 ? '#ffffff' : i < 7 ? '#ffe9a8' : big ? '#ff9d5c' : '#9fd8ff';
      c.fillRect(px + (i / n) * len - s / 2, py - (i / n) * len * 0.5 - s / 2, s + len / n / 2, s);
    }
  }
  c.globalAlpha = 1;
}

function drawDroneBody(c: CanvasRenderingContext2D, x: number, y: number, carrying: boolean): void {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  const R = (col: string, a: number, b: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(a, b, w, h);
  };
  R('#12161b', -98, -14, 196, 14); // arms
  R('#5a6775', -94, -11, 188, 7);
  for (const s of [-1, 1]) {
    R('#12161b', s * 88 - 9, -34, 18, 26);
    R('#8b98a6', s * 88 - 6, -31, 12, 20);
    const spin = Math.abs(Math.sin(clock * 34 + s));
    c.globalAlpha = 0.75;
    R('#dfe7ef', s * 88 - 12 - 40 * spin, -40, 24 + 80 * spin, 6); // rotor
    c.globalAlpha = 0.2;
    R('#dfe7ef', s * 88 - 54, -42, 108, 10);
    c.globalAlpha = 1;
  }
  R('#12161b', -46, -40, 92, 52); // body
  R('#ff9f43', -42, -36, 84, 44);
  R('#ffc27d', -42, -36, 84, 7);
  R('#c9732a', -42, 0, 84, 8);
  R('#12161b', -26, -24, 52, 20); // face
  R('#7fe6ff', -18, -19, 10, 10);
  R('#7fe6ff', 8, -19, 10, 10);
  R(Math.sin(clock * 9) > 0 ? '#ff5555' : '#7a2a2a', -4, -48, 8, 8);
  R('#12161b', -34, 12, 6, 16); // legs
  R('#12161b', 28, 12, 6, 16);
  if (carrying) {
    R('#12161b', -3, 12, 6, 22);
  }
  c.restore();
}

function drawCrate(c: CanvasRenderingContext2D, x: number, y: number, tilt: number): void {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.rotate(tilt);
  const R = (col: string, a: number, b: number, w: number, h: number) => {
    c.fillStyle = col;
    c.fillRect(a, b, w, h);
  };
  R('#12161b', -43, -79, 86, 79);
  R('#c58b4e', -40, -76, 80, 73);
  R('#e0aa6c', -40, -76, 80, 8);
  R('#9c6833', -40, -14, 80, 11);
  R('#9c6833', -40, -46, 80, 3);
  R('#e2374f', -8, -76, 16, 73); // ribbon
  R('#ff6b80', -8, -76, 5, 73);
  R('#12161b', -26, -99, 52, 22); // bow
  R('#e2374f', -23, -96, 19, 17);
  R('#e2374f', 4, -96, 19, 17);
  R('#ff6b80', -5, -92, 10, 14);
  c.restore();
}

/** Drone, crate and tap sparkles: in front of the lawn and everyone on it. */
export function drawEventProps(c: CanvasRenderingContext2D): void {
  if (drone) {
    const t = drone.t;
    const bob = Math.sin(clock * 2.4) * 10;
    if (t < FLY_S) {
      const k = 1 - (1 - t / FLY_S) ** 2.2;
      const x = DROP_X + C * 12 * (1 - k);
      drawCrate(c, x, FLY_Y + bob + 112, Math.sin(clock * 2.4) * 0.06);
      drawDroneBody(c, x, FLY_Y + bob, true);
    } else {
      const d = t - FLY_S;
      if (d < DROP_S) {
        const y = FLY_Y + 112 + (SURFACE_FLOOR_Y - FLY_Y - 112) * (d / DROP_S);
        const sway = Math.sin(d * 2.6) * 26 * (1 - d / DROP_S);
        const open = Math.min(1, Math.max(0, d - 0.35) * 2.2); // clear of the drone first
        // parachute: striped canopy + lines
        const px = DROP_X + sway;
        const cw = 150 * open;
        c.strokeStyle = '#12161b';
        c.lineWidth = 4;
        c.beginPath();
        for (const s of [-1, -0.4, 0.4, 1]) {
          c.moveTo(px + (s * cw) / 2, y - 190);
          c.lineTo(px + s * 14, y - 92);
        }
        c.stroke();
        ['#ff5d5d', '#ffffff', '#38a8ff', '#ffffff', '#ff5d5d'].forEach((col, i) => {
          const a = (i - 2.5) / 2.5;
          const h = [34, 54, 62, 54, 34][i] * open;
          c.fillStyle = '#12161b';
          c.fillRect(px + (a * cw) / 2 - 3, y - 191 - h, cw / 5 + 6, h + 6);
          c.fillStyle = col;
          c.fillRect(px + (a * cw) / 2, y - 188 - h, cw / 5, h);
        });
        drawCrate(c, px, y, -sway * 0.004);
      } else {
        // landed: a little hop every so often, asking to be opened
        const hop = Math.max(0, Math.sin(clock * 5)) * (clock % 3 < 0.63 ? 16 : 0);
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(DROP_X - 46, SURFACE_FLOOR_Y - 3, 92, 7);
        drawCrate(c, DROP_X, SURFACE_FLOOR_Y - hop, hop * 0.004);
        c.fillStyle = '#fff6d0';
        c.globalAlpha = 0.5 + 0.5 * Math.sin(clock * 4);
        sparkle(c, DROP_X + 50, SURFACE_FLOOR_Y - 100 - hop, 16);
        c.globalAlpha = 1;
      }
      // last, so the drone passes in front of the opening canopy
      if (d < LEAVE_S) drawDroneBody(c, DROP_X - C * 14 * (d / LEAVE_S) ** 2, FLY_Y + bob - 120 * (d / LEAVE_S), false);
    }
  }
  for (const b of burst) {
    const e = (clock - b.at) / 1.4;
    if (e < 0) continue; // any moment now
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + h01(k, 9);
      const d = (b.wish ? 90 : 170) * (1 - (1 - e) ** 3) * (0.5 + h01(k, 8) * 0.7);
      c.globalAlpha = 1 - e;
      c.fillStyle = b.wish ? ['#ffffff', '#ffe28a', '#9fd8ff'][k % 3] : ['#ff5d5d', '#ffd166', '#38e1ff', '#7fc95c'][k % 4];
      if (b.wish) sparkle(c, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 14 * (1 - e) + 4);
      else c.fillRect(b.x + Math.cos(a) * d - 7, b.y + Math.sin(a) * d + e * e * 120 - 7, 14, 14);
    }
    c.globalAlpha = 1;
  }
}

/** Confetti: something lovely happened here. */
export function celebrate(x: number, y: number): void {
  for (const [dx, dy, late] of [[0, 0, 0], [-120, -60, 0.25], [120, -80, 0.45], [0, -150, 0.7], [-70, 20, 1], [80, 0, 1.2]]) {
    burst.push({ x: x + dx, y: y + dy, at: clock + late, wish: false });
  }
}

/** What could happen right now (?perf probe + tests). */
export function eventDebug(placements: Placement[]): object {
  return { wait, last, news, possible: possibleEvents({ placements, dogs: getState().dogs, dusk: true, busy: [], last }) };
}
