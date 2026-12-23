/**
 * Treasure in the world (all live, drawn at ART_CELL scale):
 *  - drawDirtFinds(): lumps of soil with something shiny poking out, cracking
 *    as they're tapped, and the holes left behind;
 *  - drawDisplays(): the collection, in museum cases (oldest find first,
 *    filling every museum in the order they were built);
 *  - popTreasure() / drawPops(): the ta-da when something is unearthed;
 *  - sonar(): every buried treasure lights up for a few seconds (periscope).
 * Where things are buried: core/treasures.ts. Tapping: input/digging.ts.
 */
import { getDef, getEnvironment } from '../core/catalog';
import { ART_CELL } from '../core/grid';
import { dugHoles, stillBuried, type Burial } from '../core/treasures';
import type { GameState, Placement } from '../core/types';
import { treasureSprite, TREASURE_PX } from './procedural/treasures';
import { getSprite, variantForId } from './sprites';

const C = ART_CELL;
export const DIG_HITS = 3;
const POP_MS = 1900;
const SONAR_MS = 6000;

/** Taps so far per treasure (render/input only: a half-dug lump isn't saved). */
const hits = new Map<string, { n: number; at: number }>();
export const digHits = (id: string): number => hits.get(id)?.n ?? 0;
export function strike(id: string): number {
  const n = digHits(id) + 1;
  hits.set(id, { n, at: performance.now() });
  return n;
}

const pops: { id: string; x: number; y: number; start: number }[] = [];
export function popTreasure(b: Burial): void {
  hits.delete(b.id);
  pops.push({ id: b.id, x: (b.x + 0.5) * C, y: (b.y + 0.5) * C, start: performance.now() });
}

let ping: { x: number; y: number; start: number } | null = null;
export function sonar(x: number, y: number): void {
  ping = { x, y, start: performance.now() };
}

const h01 = (a: number, b: number): number => {
  let h = Math.imul(a ^ 0x9e3779b9, 374761393) ^ Math.imul(b ^ 0x85ebca6b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const seedOf = (b: Burial): number => b.x * 131 + b.y * 977;

/** First opaque row of a treasure sprite (they're different heights). */
const tops = new Map<string, number>();
function topOf(id: string): number {
  let top = tops.get(id);
  if (top === undefined) {
    const d = treasureSprite(id).getContext('2d')!.getImageData(0, 0, TREASURE_PX, TREASURE_PX).data;
    top = 0;
    while (top < TREASURE_PX * TREASURE_PX - 1 && d[top * 4 + 3] < 128) top++;
    top = Math.floor(top / TREASURE_PX);
    tops.set(id, top);
  }
  return top;
}

/** Lumpy blob of soil: stacked rects with a jagged edge. */
function blob(c: CanvasRenderingContext2D, color: string, cx: number, cy: number, rx: number, ry: number, seed: number): void {
  c.fillStyle = color;
  c.beginPath(); // one path, rows overlapping: no seams at any zoom
  const step = 10;
  for (let dy = -ry; dy < ry; dy += step) {
    const k = Math.sqrt(Math.max(0, 1 - ((dy + step / 2) / ry) ** 2));
    const jl = (h01(seed, dy) - 0.5) * 16;
    const jr = (h01(seed + 5, dy) - 0.5) * 16;
    c.rect(Math.round(cx - rx * k + jl), Math.round(cy + dy), Math.round(rx * 2 * k - jl + jr), step + 2);
  }
  c.fill();
}

function sparkle(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillRect(x - s / 8, y - s, s / 4, s * 2);
  c.fillRect(x - s, y - s / 8, s * 2, s / 4);
  c.fillRect(x - s / 4, y - s / 4, s / 2, s / 2);
}

type View = { x0: number; y0: number; x1: number; y1: number }; // cells

/** Call after the environment, before rooms (which cover holes they sit on). */
export function drawDirtFinds(c: CanvasRenderingContext2D, state: GameState, view: View, now: number): void {
  const env = getEnvironment(state.environmentId)!;
  const inView = (b: Burial) => b.x + 1 > view.x0 && b.x < view.x1 && b.y + 1 > view.y0 && b.y < view.y1;
  for (const b of dugHoles(state.digSeed, env.id, state.treasures)) {
    if (!inView(b)) continue;
    const cx = (b.x + 0.5) * C;
    const cy = (b.y + 0.5) * C;
    const s = seedOf(b);
    c.globalAlpha = 0.35;
    blob(c, env.palette.dirtSpeckle, cx, cy, 78, 62, s);
    c.globalAlpha = 0.85;
    blob(c, '#17100b', cx, cy + 4, 62, 48, s + 1);
    c.globalAlpha = 1;
  }
  const lit = ping && now - ping.start < SONAR_MS ? (now - ping.start) / SONAR_MS : null;
  for (const b of stillBuried(state.digSeed, env.id, state.treasures)) {
    if (!inView(b)) continue;
    const s = seedOf(b);
    const hit = hits.get(b.id);
    const n = hit?.n ?? 0;
    const jolt = hit ? Math.max(0, 1 - (now - hit.at) / 220) : 0;
    const cx = (b.x + 0.5) * C + Math.sin(now * 0.06) * 9 * jolt;
    const cy = (b.y + 0.5) * C;
    // loosened soil, then the treasure sunk into it: more shows with each tap
    c.globalAlpha = 0.4;
    blob(c, '#000000', cx, cy + 5, 72, 56, s);
    c.globalAlpha = 1;
    blob(c, env.palette.dirtDark, cx, cy, 66, 50, s);
    const top = topOf(b.id);
    const show = Math.round((TREASURE_PX - top) * (0.42 + 0.2 * n));
    const K = 1.25;
    c.drawImage(treasureSprite(b.id), 0, top, TREASURE_PX, show, cx - (TREASURE_PX * K) / 2, cy + 18 - show * K, TREASURE_PX * K, show * K);
    blob(c, env.palette.dirt, cx, cy + 30, 60 - n * 9, 26 - n * 4, s + 3);
    c.globalAlpha = 0.5;
    blob(c, env.palette.dirtSpeckle, cx - 12, cy + 18, 30 - n * 5, 6, s + 4);
    c.globalAlpha = 1;
    // cracks
    c.fillStyle = '#17100b';
    for (let k = 0; k < n * 3; k++) {
      let x = cx + (h01(s, k) - 0.5) * 60;
      let y = cy + 14 + h01(s + 1, k) * 14;
      for (let j = 0; j < 5; j++) {
        c.fillRect(Math.round(x), Math.round(y), 9, 4);
        x += h01(s + 2, k * 9) < 0.5 ? 8 : -8;
        y += h01(s + 3, k * 9 + j) < 0.6 ? 5 : -3;
      }
    }
    // a glint every few seconds — nonstop once sonar has swept past
    const phase = (now / 1000 + h01(s, 77) * 4) % 4;
    const twinkle = phase < 0.7 ? Math.sin((phase / 0.7) * Math.PI) : 0;
    let glow = twinkle;
    if (lit !== null) {
      const reach = lit * SONAR_MS * 1.6; // world px swept so far
      if (Math.hypot(cx - ping!.x, cy - ping!.y) < reach) glow = Math.max(glow, Math.min(1, (1 - lit) * 3) * (0.7 + 0.3 * Math.sin(now / 90)));
    }
    if (glow > 0) {
      c.fillStyle = '#fff6d0';
      c.globalAlpha = glow;
      sparkle(c, cx + 22, cy - 6 - n * 10, 24 * glow);
    }
    if (lit !== null && glow > twinkle) {
      c.globalAlpha = 0.9 * glow;
      c.strokeStyle = '#5dffb0';
      c.lineWidth = 8;
      const rr = 92 + 10 * Math.sin(now / 160);
      c.beginPath();
      c.arc(cx, cy, rr, 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
}

/** Sonar rings sweeping out from the periscope room (over everything). */
export function drawSonar(c: CanvasRenderingContext2D, now: number): void {
  if (!ping) return;
  const e = (now - ping.start) / SONAR_MS;
  if (e >= 1) {
    ping = null;
    return;
  }
  c.strokeStyle = '#5dffb0';
  for (let k = 0; k < 3; k++) {
    const rr = (e * SONAR_MS - k * 380) * 1.6;
    if (rr <= 0) continue;
    c.globalAlpha = Math.max(0, 0.45 * (1 - rr / 5200));
    c.lineWidth = 14;
    c.beginPath();
    c.arc(ping.x, ping.y, rr, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** How many finds this base's museums have room for. */
const slotsIn = (p: Placement): number => {
  const def = getDef(p.defId);
  return def?.kind === 'museum' ? getSprite(def, p.theme, variantForId(p.id)).spots.filter((s) => s.kind === 'display').length : 0;
};
export const museumSlots = (placements: Placement[]): number => placements.reduce((n, p) => n + slotsIn(p), 0);

export function drawDisplays(
  c: CanvasRenderingContext2D,
  rooms: Placement[],
  found: string[],
  visible: (p: Placement) => boolean = () => true,
): void {
  let next = 0;
  for (const p of rooms) {
    const def = getDef(p.defId)!;
    if (def.kind !== 'museum') continue;
    const cases = getSprite(def, p.theme, variantForId(p.id)).spots.filter((s) => s.kind === 'display');
    // eye level first: the floor cases, then the gallery
    cases.sort((a, b) => b.y - a.y || a.x - b.x);
    const shown = found.slice(next, next + cases.length);
    next += cases.length;
    if (!visible(p)) continue;
    cases.forEach((s, i) => {
      const cx = p.x * C + s.x + s.w / 2;
      const y = p.y * C + s.y;
      const size = 70;
      if (shown[i]) {
        c.drawImage(treasureSprite(shown[i]), cx - size / 2, y - size + 3, size, size);
      } else {
        c.fillStyle = 'rgba(255,255,255,0.16)'; // "?" waiting for a find
        for (const [x, dy, w, h] of [[-9, -44, 18, 5], [-13, -39, 5, 8], [8, -39, 5, 10], [-1, -29, 9, 5], [-3, -25, 5, 6], [-3, -14, 5, 5]]) {
          c.fillRect(cx + x, y + dy, w, h);
        }
      }
      c.fillStyle = 'rgba(255,255,255,0.13)'; // glass
      for (let k = 0; k < 6; k++) c.fillRect(cx - s.w / 2 + 12 + k * 4, y - 24 - k * 8, 10, 8);
    });
  }
}

export function drawPops(c: CanvasRenderingContext2D, now: number): void {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    const e = (now - p.start) / POP_MS;
    if (e >= 1) {
      pops.splice(i, 1);
      continue;
    }
    if (e < 0) continue;
    const rise = 1 - (1 - Math.min(1, e * 2.2)) ** 3;
    const fade = e > 0.8 ? (1 - e) / 0.2 : 1;
    const y = p.y - rise * 170;
    c.save();
    c.translate(p.x, y);
    c.fillStyle = '#ffe28a';
    for (let k = 0; k < 10; k++) { // turning rays
      c.save();
      c.rotate((k / 10) * Math.PI * 2 + now / 900);
      c.globalAlpha = 0.28 * fade * rise;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-22, -210);
      c.lineTo(22, -210);
      c.fill();
      c.restore();
    }
    c.globalAlpha = fade;
    const wob = 1 + Math.sin(e * 24) * 0.12 * Math.max(0, 1 - e * 2.5);
    const size = TREASURE_PX * 2 * Math.min(1, e * 5);
    c.drawImage(treasureSprite(p.id), (-size * wob) / 2, -size / 2 / wob, size * wob, size / wob);
    c.fillStyle = '#ffffff';
    for (let k = 0; k < 8; k++) {
      const a = h01(k, 3) * Math.PI * 2;
      const d = 60 + rise * 110 * (0.6 + h01(k, 4) * 0.6);
      c.globalAlpha = fade * (0.5 + 0.5 * Math.sin(now / 80 + k));
      sparkle(c, Math.cos(a) * d, Math.sin(a) * d, 16);
    }
    c.restore();
  }
  c.globalAlpha = 1;
}
