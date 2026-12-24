/**
 * Adventure's gems in the world (live; amounts come from core/economy.ts):
 *  - drawLumps(): loose gems poking out of the dirt;
 *  - drawPiles(): what residents left behind, heaped on a room's floor;
 *  - dropGem(): one hops from a resident onto the pile;
 *  - toPurse() / drawFlying(): collected gems sail up to the purse;
 *  - drawSeams(): sparkly seams a mine can stand on; drawBarrow().
 * Tapping them: input/gems.ts.
 */
import { getDef } from '../core/catalog';
import { looseLumps, pileCap } from '../core/economy';
import { openSeams, seams } from '../core/mines';
import { ART_CELL } from '../core/grid';
import type { GameState, Placement } from '../core/types';
import type { Camera } from './camera';

const C = ART_CELL;
const PX = 4; // one art pixel, in world px
const FLOOR = 34; // a room's floor, up from its bottom edge
const DROP_MS = 480;
const FLY_MS = 650;

const ART = ['..wwbb..', '.wwbbbb.', 'wwbbbbdd', 'bbbbbddd', '.bbbddd.', '..bbdd..', '...bd...'];
const INK: Record<string, string> = { w: '#e8fdff', b: '#4fdcf5', d: '#1b93c4' };
const GEM_W = (ART[0].length + 2) * PX;
const GEM_H = (ART.length + 2) * PX;

let gemImg: HTMLCanvasElement | null = null;
function gem(): HTMLCanvasElement {
  if (gemImg) return gemImg;
  gemImg = document.createElement('canvas');
  gemImg.width = GEM_W;
  gemImg.height = GEM_H;
  const c = gemImg.getContext('2d')!;
  const paint = (dx: number, dy: number, ink?: string) =>
    ART.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        c.fillStyle = ink ?? INK[ch];
        c.fillRect((x + 1 + dx) * PX, (y + 1 + dy) * PX, PX, PX);
      }),
    );
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) paint(dx, dy, '#0d3a55'); // outline
  paint(0, 0);
  return gemImg;
}

/** Soft light in the soil around loose gems. */
let glowImg: HTMLCanvasElement | null = null;
function glow(): HTMLCanvasElement {
  if (glowImg) return glowImg;
  glowImg = document.createElement('canvas');
  glowImg.width = glowImg.height = 64;
  const c = glowImg.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(127,240,255,0.55)');
  g.addColorStop(0.5, 'rgba(127,240,255,0.2)');
  g.addColorStop(1, 'rgba(127,240,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return glowImg;
}

export const drawGem = (c: CanvasRenderingContext2D, x: number, y: number, k: number): void =>
  c.drawImage(gem(), x - (GEM_W * k) / 2, y - (GEM_H * k) / 2, GEM_W * k, GEM_H * k);

/** Gems stay big enough to spot when the camera is far out. */
const sizeAt = (zoom: number): number => Math.min(2.6, Math.max(1.15, 15 / (GEM_W * zoom)));

/** Where a room's pile sits (world px, on the floor). */
export function pileSpot(p: Placement): { x: number; y: number } {
  const def = getDef(p.defId)!;
  return { x: (p.x + def.w / 2) * C, y: (p.y + def.h) * C - FLOOR };
}

/** Bottom row first: [across, up], in gem widths. */
const HEAP: [number, number][] = [[0, 0], [-0.8, 0], [0.8, 0], [-0.4, 0.6], [0.4, 0.6], [-1.6, 0], [1.6, 0], [0, 1.2], [-1.2, 0.6], [1.2, 0.6]];

type View = { x0: number; y0: number; x1: number; y1: number }; // cells
const twinkle = (now: number, seed: number): number => {
  const phase = (now / 1000 + seed) % 2.6;
  return phase < 0.6 ? Math.sin((phase / 0.6) * Math.PI) : 0;
};
function glint(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.fillStyle = '#ffffff';
  c.fillRect(x - s / 8, y - s, s / 4, s * 2);
  c.fillRect(x - s, y - s / 8, s * 2, s / 4);
}

/** Call with the other dirt finds: before rooms. */
export function drawLumps(c: CanvasRenderingContext2D, state: GameState, view: View, zoom: number, now: number): void {
  const k = sizeAt(zoom) * 1.15;
  for (const l of looseLumps(state)) {
    if (l.x + 1 < view.x0 || l.x > view.x1 || l.y + 1 < view.y0 || l.y > view.y1) continue;
    const x = (l.x + 0.5) * C;
    const y = (l.y + 0.5) * C;
    c.globalAlpha = 0.75 + 0.25 * Math.sin(now / 420 + l.id);
    const r = 62 * k;
    c.drawImage(glow(), x - r, y - r, r * 2, r * 2);
    c.globalAlpha = 1;
    drawGem(c, x - 15 * k, y + 5 * k, k);
    drawGem(c, x + 15 * k, y - 3 * k, k);
    const g = twinkle(now, l.id * 0.7);
    if (g > 0) glint(c, x + 21 * k, y - 14 * k, 17 * k * g);
  }
}

/** Sparkly seams: a jagged streak of crystals in dark rock. `wanted`: a mine
 * is being placed, so show where it can go. */
export function drawSeams(c: CanvasRenderingContext2D, state: GameState, view: View, zoom: number, now: number, wanted: boolean): void {
  if (state.mode !== 'adventure') return;
  const open = openSeams(state);
  for (const [n, s] of seams(state.digSeed).entries()) {
    if (!open.some((o) => o.x === s.x && o.y === s.y)) continue;
    if (s.x + 2 < view.x0 || s.x - 1 > view.x1 || s.y + 1 < view.y0 || s.y > view.y1) continue;
    const x = s.x * C;
    const y = s.y * C;
    const flip = n % 2 ? -1 : 1;
    for (let i = 0; i < 7; i++) {
      const w = 70 - Math.abs(i - 3) * 9;
      const rx = x + 128 + (i - 3) * 38;
      const ry = y + 128 + flip * (i - 3) * 20 + ((i * 37) % 3) * 6;
      c.fillStyle = '#2c2430';
      c.fillRect(rx - w / 2, ry - w / 2 + 4, w, w - 14);
      c.fillStyle = '#453a4d';
      c.fillRect(rx - w / 2 + 8, ry - w / 2 + 8, w - 26, 6);
    }
    c.globalAlpha = 0.6 + 0.25 * Math.sin(now / 500 + n * 2);
    c.drawImage(glow(), x - 10, y - 10, C + 20, C + 20);
    c.globalAlpha = 1;
    const k = Math.min(1.7, Math.max(1, sizeAt(zoom) * 0.8));
    for (let i = 0; i < 5; i++) drawGem(c, x + 128 + (i - 2) * 46, y + 128 + flip * (i - 2) * 25 + (i % 2 ? 10 : -8), k * (i % 2 ? 0.75 : 1));
    for (let i = 0; i < 3; i++) {
      const g = twinkle(now, n + i * 0.85);
      if (g > 0) glint(c, x + 60 + i * 66, y + 128 + flip * (i - 1) * 34 - 12, 24 * g * k);
    }
    if (wanted) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 200);
      c.strokeStyle = `rgba(255,209,102,${0.6 + 0.4 * pulse})`;
      c.lineWidth = Math.max(8, 3 / zoom);
      c.setLineDash([36, 22]);
      c.lineDashOffset = -now / 25;
      c.strokeRect(x + 6, y + 6, C - 12, C - 12);
      c.setLineDash([]);
    }
  }
}

/** The wheelbarrow, pushed in front of whoever stands at (x, feet). */
export function drawBarrow(c: CanvasRenderingContext2D, x: number, feet: number, dir: 1 | -1, load: number): void {
  c.save();
  c.translate(x, feet);
  c.scale(dir, 1);
  if (load > 0) for (const [i, [gx, gy]] of [[44, -50], [64, -50], [84, -50], [54, -66], [74, -66]].entries()) if (i < load) drawGem(c, gx, gy, 0.75);
  const box = (color: string, bx: number, by: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(bx, by, w, h);
  };
  box('#14181d', 14, -44, 24, 8); // handles
  box('#a8763e', 15, -42, 23, 4);
  box('#14181d', 30, -48, 72, 30); // tray
  box('#c8453a', 33, -45, 66, 14);
  box('#9c2f28', 39, -31, 56, 10);
  box('#e8685a', 33, -45, 66, 4);
  box('#14181d', 38, -18, 6, 18); // leg
  c.fillStyle = '#14181d'; // wheel
  c.beginPath();
  c.arc(86, -11, 12, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#8a99a8';
  c.beginPath();
  c.arc(86, -11, 5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

let barrowPic = '';
/** The wheelbarrow's picture for its card. */
export function barrowURL(): string {
  if (barrowPic) return barrowPic;
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 90;
  drawBarrow(canvas.getContext('2d')!, 2, 84, 1, 5);
  return (barrowPic = canvas.toDataURL());
}

interface Drop {
  id: string;
  x: number;
  y: number;
  start: number;
}
const drops: Drop[] = [];
/** A resident at (x, y) leaves gems in this room. */
export function dropGem(id: string, x: number, y: number): void {
  drops.push({ id, x, y, start: performance.now() });
}

/** Call after the residents, so a pile is never hidden behind feet. */
export function drawPiles(
  c: CanvasRenderingContext2D,
  state: GameState,
  visible: (p: Placement) => boolean,
  zoom: number,
  now: number,
): void {
  for (let i = drops.length - 1; i >= 0; i--) if (now - drops[i].start > DROP_MS) drops.splice(i, 1);
  if (state.mode !== 'adventure') return;
  const k = sizeAt(zoom);
  for (const p of state.placements) {
    const n = state.piles[p.id] ?? 0;
    if (n === 0 || !visible(p)) continue;
    const { x, y } = pileSpot(p);
    const shown = Math.min(HEAP.length, n);
    const base = y - (GEM_H * k) / 2 + PX;
    for (let i = shown - 1; i >= 0; i--) drawGem(c, x + HEAP[i][0] * GEM_W * k * 0.8, base - HEAP[i][1] * GEM_H * k * 0.75, k);
    const g = twinkle(now, p.x * 0.37 + p.y * 0.71);
    if (g > 0) glint(c, x + 10 * k, base - 10 * k, 15 * k * g);
    // how many: always readable, bobbing above the heap
    const f = 14 / zoom;
    const top = base - (shown > 7 ? 1.7 : shown > 3 ? 1.1 : 0.5) * GEM_H * k - f * 0.9 + Math.sin(now / 380 + p.x) * 3 * k;
    c.font = `800 ${f}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = f * 0.32;
    c.strokeStyle = 'rgba(8,20,30,0.9)';
    c.strokeText(String(n), x, top);
    c.fillStyle = n >= pileCap(state.placements, p) ? '#ffd166' : '#d9fbff'; // gold: full up
    c.fillText(String(n), x, top);
  }
  for (const d of drops) {
    const p = state.placements.find((q) => q.id === d.id);
    if (!p) continue;
    const to = pileSpot(p);
    const e = (now - d.start) / DROP_MS;
    drawGem(c, d.x + (to.x - d.x) * e, d.y + (to.y - 20 - d.y) * e - Math.sin(e * Math.PI) * 70, k);
  }
}

interface Flying {
  x: number; // from, world px
  y: number;
  to: { x: number; y: number }; // canvas px
  start: number;
  swing: number;
}
const flying: Flying[] = [];

/** Collected: they sail from a world point to a point on the canvas (px). */
function flyGems(n: number, x: number, y: number, to: { x: number; y: number }): void {
  const now = performance.now();
  const count = Math.min(10, n);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    flying.push({ x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 18, to, start: now + i * 45, swing: (i % 2 ? 1 : -1) * (20 + i * 5) });
  }
}

/** Collected gems fly to the purse in the top bar. */
export function toPurse(n: number, x: number, y: number): void {
  const to = document.querySelector('.purse')?.getBoundingClientRect();
  const from = document.querySelector('canvas.world')?.getBoundingClientRect();
  flyGems(n, x, y, to && from ? { x: to.left + 18 - from.left, y: -12 } : { x: 60, y: -12 });
}

/** Screen space, over everything. */
export function drawFlying(c: CanvasRenderingContext2D, cam: Camera, now: number): void {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    const e = (now - f.start) / FLY_MS;
    if (e >= 1) {
      flying.splice(i, 1);
      continue;
    }
    const t = Math.max(0, e) ** 2 * (3 - 2 * Math.max(0, e));
    const x0 = (f.x - cam.offsetX) * cam.zoom;
    const y0 = (f.y - cam.offsetY) * cam.zoom;
    const k = Math.max(0.6, sizeAt(cam.zoom) * cam.zoom) * (1 - t * 0.35);
    drawGem(c, x0 + (f.to.x - x0) * t + Math.sin(t * Math.PI) * f.swing, y0 + (f.to.y - y0) * t, k);
  }
}
