/**
 * Grounding: makes rooms look DUG INTO the soil instead of pasted on top.
 * Both passes draw in ART_CELL world space BEFORE the room sprites, so they
 * only ever show in the dirt around rooms.
 *
 *  - drawExcavation(): a soft occlusion halo, then a jagged band of packed,
 *    darker soil hugging every room (deterministic per placement id, so the
 *    cut edge never shimmers between frames).
 *  - drawNightGlow(): after dark, warm light leaks from every room into the
 *    surrounding soil (additive blend), so the base glows against the night.
 */
import { ART_CELL, placementRect } from '../core/grid';
import type { Placement } from '../core/types';

const U = ART_CELL / 128; // 1/128th of a cell, like the seam renderer

function idHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable pseudo-random in [0,1) from a seed and a position. */
function h01(seed: number, n: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 374761393) ^ Math.imul((n | 0) ^ 0x85ebca6b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

type CellRect = NonNullable<ReturnType<typeof placementRect>>;

/**
 * Soft glow/shadow masks: one per (room size, spread, color), blurred ONCE
 * at 1/8 resolution via shadowBlur (works everywhere, incl. iPad Safari),
 * then upscaled with smoothing at draw time — a genuinely soft falloff for
 * the cost of one drawImage per room per frame.
 */
const SOFT = 1 / 8;
const masks = new Map<string, HTMLCanvasElement>();

function softMask(r: CellRect, spreadU: number, color: string): HTMLCanvasElement {
  const key = `${r.w}x${r.h}:${spreadU}:${color}`;
  const hit = masks.get(key);
  if (hit) return hit;
  const pad = spreadU * U * SOFT;
  const w = r.w * ART_CELL * SOFT;
  const h = r.h * ART_CELL * SOFT;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w + pad * 2);
  canvas.height = Math.ceil(h + pad * 2);
  const ctx = canvas.getContext('2d')!;
  // Draw the rect far off to the left; only its blurred shadow lands here.
  const shift = canvas.width * 2;
  ctx.shadowColor = color;
  ctx.shadowBlur = pad * 0.9;
  ctx.shadowOffsetX = shift;
  ctx.fillStyle = color;
  ctx.fillRect(pad - shift, pad, w, h);
  masks.set(key, canvas);
  return canvas;
}

function drawSoft(c: CanvasRenderingContext2D, r: CellRect, spreadU: number, color: string): void {
  const pad = spreadU * U;
  c.drawImage(
    softMask(r, spreadU, color),
    r.x * ART_CELL - pad,
    r.y * ART_CELL - pad,
    r.w * ART_CELL + pad * 2,
    r.h * ART_CELL + pad * 2,
  );
}

export function drawExcavation(c: CanvasRenderingContext2D, rooms: Placement[]): void {
  const rects = rooms
    .map((p) => ({ r: placementRect(p), seed: idHash(p.id) }))
    .filter((e): e is { r: CellRect; seed: number } => !!e.r);

  // 1) soft occlusion shadow in the soil around each room
  const smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = true;
  c.globalAlpha = 0.5;
  for (const { r } of rects) drawSoft(c, r, 48, '#000000');
  c.imageSmoothingEnabled = smooth;

  // 2) packed-soil rim with a jagged cut edge
  const seg = 12 * U;
  c.fillStyle = '#000000';
  c.globalAlpha = 0.3;
  for (const { r, seed } of rects) {
    const x0 = r.x * ART_CELL;
    const y0 = r.y * ART_CELL;
    const x1 = x0 + r.w * ART_CELL;
    const y1 = y0 + r.h * ART_CELL;
    const depth = (n: number) => (5 + h01(seed, n) * 7) * U;
    let i = 0;
    for (let x = x0 - 8 * U; x < x1 + 8 * U; x += seg, i++) {
      const dt = depth(i);
      const db = depth(i + 1000);
      c.fillRect(x, y0 - dt, seg + 1, dt);
      c.fillRect(x, y1, seg + 1, db);
    }
    for (let y = y0; y < y1; y += seg, i++) {
      const dl = depth(i + 2000);
      const dr = depth(i + 3000);
      c.fillRect(x0 - dl, y, dl, seg + 1);
      c.fillRect(x1, y, dr, seg + 1);
    }
  }

  // 3) a pale cut line just outside the rim: freshly dug soil catching light
  c.fillStyle = '#ffffff';
  c.globalAlpha = 0.05;
  for (const { r } of rects) {
    const x0 = r.x * ART_CELL - 14 * U;
    const y0 = r.y * ART_CELL - 14 * U;
    c.fillRect(x0, y0, r.w * ART_CELL + 28 * U, 2 * U);
  }
  c.globalAlpha = 1;
}

/** `glow` 0..1 (0 = daylight). Additive warm spill around every room. */
export function drawNightGlow(c: CanvasRenderingContext2D, rooms: Placement[], glow: number): void {
  if (glow < 0.04) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.imageSmoothingEnabled = true;
  c.globalAlpha = 0.42 * glow;
  for (const p of rooms) {
    const r = placementRect(p);
    if (r) drawSoft(c, r, 64, '#ff9a3c');
  }
  c.restore();
}
