/**
 * Sprite finishing passes — the shared "fidelity layer" every room and decor
 * prop goes through, so all 52 kinds × 5 themes get the same polish with no
 * per-painter work (see moduleSprite.ts for the order):
 *
 *   finishProps()     pixel pass over the PROPS layer: every flat colour
 *                     region gets a lit top/left edge and a shaded
 *                     bottom/right edge (auto-bevel), and every silhouette
 *                     gets a soft dark outline so furniture separates from
 *                     the wall behind it.
 *   castWallShadow()  the props' silhouette, blurred and offset, onto the
 *                     shell — props stand IN the room, not painted on it.
 *   floorReflection() glossy floors (glam marble, tech plate) mirror the
 *                     props faintly.
 *   applyLighting()   ambient falloff toward the corners + additive radial
 *                     light from every registered source (ceiling lamps,
 *                     sconces, and every halo — kit.ts registers them).
 *
 * Only translucent glow (halos) bypasses the bevel: kit.ts routes halos to a
 * separate glow layer that's added on top after lighting.
 */
import type { Interior } from './kit';

export interface Light {
  x: number;
  y: number;
  radius: number;
  color: string;
  /** 0..1 — scales the light's additive alpha. */
  strength: number;
  /** Ceiling fixtures also throw a pool onto the floor below. */
  pool?: boolean;
}

const OPAQUE = 200; // alpha at/above which a pixel is "solid" for bevel/outline
const DIFF = 40; // max channel difference before two pixels are different regions

function rgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1, 7), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Darken a #rrggbb colour toward near-black (k = 0 keeps it, 1 = black). */
export function shade(hex: string, k: number): string {
  const [r, g, b] = rgb(hex);
  const f = (c: number) => Math.round(c * (1 - k)).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

/**
 * Auto-bevel + outline, in place. Works on any transparent-background
 * canvas: a room's props layer or a decor prop sprite.
 */
// Channel lookup tables for the bevel tones (fast, no float→clamp per pixel).
const lut = (f: (c: number) => number) => Uint8Array.from({ length: 256 }, (_, c) => Math.round(f(c)));
const DARK_B = lut((c) => c * 0.72); // bottom edge
const LIGHT_T = lut((c) => c + (255 - c) * 0.2); // top edge
const DARK_R = lut((c) => c * 0.86); // right edge
const LIGHT_L = lut((c) => c + (255 - c) * 0.1); // left edge

export function finishProps(canvas: HTMLCanvasElement, outline: string, outlineAlpha = 0.9): void {
  const W = canvas.width;
  const H = canvas.height;
  const N = W * H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const px = new Uint32Array(d.buffer); // little-endian: 0xAABBGGRR
  const src = px.slice(); // read from the untouched copy

  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = src[i] >>> 24 >= OPAQUE ? 1 : 0;
  const same = (p: number, q: number): boolean => {
    if (p === q) return true;
    const dr = (p & 255) - (q & 255);
    const dg = ((p >>> 8) & 255) - ((q >>> 8) & 255);
    const db = ((p >>> 16) & 255) - ((q >>> 16) & 255);
    return dr <= DIFF && dr >= -DIFF && dg <= DIFF && dg >= -DIFF && db <= DIFF && db >= -DIFF;
  };

  // Region boundaries, computed once: dV[i] = pixel i differs from the one
  // above it, dH[i] = differs from the one to its left (or either is clear).
  const pad = 2 * W + 2;
  const dV = new Uint8Array(N + pad).fill(1, N); // past the bottom = boundary
  const dH = new Uint8Array(N + pad).fill(1, N);
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      if (!solid[i]) {
        dV[i] = 1;
        dH[i] = 1;
        continue;
      }
      dV[i] = y === 0 || !solid[i - W] || !same(src[i], src[i - W]) ? 1 : 0;
      dH[i] = x === 0 || !solid[i - 1] || !same(src[i], src[i - 1]) ? 1 : 0;
    }
  }

  // 1) bevel (2px bands): light from the upper left
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      if (!solid[i]) continue;
      const top = dV[i] === 1 || (y > 0 && dV[i - W] === 1);
      const bottom = dV[i + W] === 1 || dV[i + 2 * W] === 1;
      const left = dH[i] === 1 || (x > 0 && dH[i - 1] === 1);
      const right = x >= W - 2 || dH[i + 1] === 1 || dH[i + 2] === 1;
      if (!top && !bottom && !left && !right) continue;
      const p = src[i];
      let cr = p & 255;
      let cg = (p >>> 8) & 255;
      let cb = (p >>> 16) & 255;
      if (bottom) {
        cr = DARK_B[cr];
        cg = DARK_B[cg];
        cb = DARK_B[cb];
      } else if (top) {
        cr = LIGHT_T[cr];
        cg = LIGHT_T[cg];
        cb = LIGHT_T[cb];
      }
      if (right && !top) {
        cr = DARK_R[cr];
        cg = DARK_R[cg];
        cb = DARK_R[cb];
      } else if (left && !bottom) {
        cr = LIGHT_L[cr];
        cg = LIGHT_L[cg];
        cb = LIGHT_L[cb];
      }
      px[i] = (p & 0xff000000) | (cb << 16) | (cg << 8) | cr;
    }
  }

  // 2) outline: 2px soft dark ring around every silhouette
  const [or, og, ob] = rgb(outline);
  const ring = new Uint8Array(N); // 1 = inner ring, 2 = outer ring
  for (let pass = 1; pass <= 2; pass++) {
    const from = pass === 1 ? solid : ring; // grow from the shape, then from ring 1
    for (let y = 0, i = 0; y < H; y++) {
      for (let x = 0; x < W; x++, i++) {
        if (solid[i] || ring[i]) continue;
        if (
          (x > 0 && from[i - 1] === 1) ||
          (x < W - 1 && from[i + 1] === 1) ||
          (y > 0 && from[i - W] === 1) ||
          (y < H - 1 && from[i + W] === 1)
        ) {
          ring[i] = pass;
        }
      }
    }
  }
  for (let i = 0; i < N; i++) {
    if (!ring[i]) continue;
    const na = ring[i] === 1 ? outlineAlpha : outlineAlpha * 0.4;
    // composite the outline OVER whatever translucent pixel was there
    const p = src[i];
    const ea = (p >>> 24) / 255;
    const k = ea * (1 - na);
    const outA = na + k;
    const cr = (or * na + (p & 255) * k) / outA;
    const cg = (og * na + ((p >>> 8) & 255) * k) / outA;
    const cb = (ob * na + ((p >>> 16) & 255) * k) / outA;
    px[i] = ((Math.round(outA * 255) << 24) | (Math.round(cb) << 16) | (Math.round(cg) << 8) | Math.round(cr)) >>> 0;
  }
  ctx.putImageData(img, 0, 0);
}

/** Blurred, offset silhouette of the props onto the shell (shadowBlur trick:
 * the image itself is drawn far off-canvas, only its shadow lands). */
export function castWallShadow(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, room: Interior): void {
  const FAR = layer.width + 64;
  ctx.save();
  ctx.beginPath();
  ctx.rect(room.x, room.y, room.w, room.floor - room.y + 24);
  ctx.clip();
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = FAR + 6;
  ctx.shadowOffsetY = 7;
  ctx.drawImage(layer, -FAR, 0);
  ctx.restore();
}

/** Faint mirror image of the props on a glossy floor band. */
export function floorReflection(
  ctx: CanvasRenderingContext2D,
  layer: HTMLCanvasElement,
  room: Interior,
  bandH: number,
  alpha: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(room.x, room.floor + 3, room.w, bandH - 3);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.translate(0, room.floor * 2);
  ctx.scale(1, -1);
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  // fade the reflection out toward the front edge
  const g = ctx.createLinearGradient(0, room.floor, 0, room.floor + bandH);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(room.x, room.floor, room.w, bandH);
}

/**
 * Room lighting over the composited shell + props: corners fall into soft
 * shadow, every light source adds a smooth radial glow, ceiling fixtures
 * throw an elliptical pool onto the floor.
 */
export function applyLighting(
  ctx: CanvasRenderingContext2D,
  room: Interior,
  bandH: number,
  lights: Light[],
  vignette = true,
): void {
  const x0 = room.x;
  const y0 = room.y;
  const w = room.w;
  const h = room.floor + bandH - room.y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();

  // ambient falloff: an ellipse of light in the middle, darker corners + ceiling
  // (skipped for shafts: stacked segments must merge seamlessly)
  if (vignette) {
  ctx.save();
  ctx.translate(x0 + w / 2, y0 + h * 0.55);
  ctx.scale(w / 2, h * 0.75);
  const v = ctx.createRadialGradient(0, 0, 0.35, 0, 0, 1.25);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = v;
  ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  ctx.restore();
  }

  // additive lights — many small sources share a budget so busy rooms
  // (string lights, chandeliers) don't blow out
  const budget = 1 / Math.sqrt(Math.max(1, lights.length / 3));
  // 'screen' brightens like light but never clips to flat white
  ctx.globalCompositeOperation = 'screen';
  for (const l of lights) {
    const a = Math.min(0.3, l.strength * budget);
    const [r, g, b] = rgb(l.color);
    const grad = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.radius);
    grad.addColorStop(0, `rgba(${r},${g},${b},${a})`);
    grad.addColorStop(0.4, `rgba(${r},${g},${b},${a * 0.45})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(l.x - l.radius, l.y - l.radius, l.radius * 2, l.radius * 2);
    if (l.pool) {
      // soft cone + floor pool
      const cone = ctx.createLinearGradient(0, l.y, 0, room.floor);
      cone.addColorStop(0, `rgba(${r},${g},${b},${a * 0.28})`);
      cone.addColorStop(1, `rgba(${r},${g},${b},${a * 0.1})`);
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(l.x - 14, l.y);
      ctx.lineTo(l.x + 14, l.y);
      ctx.lineTo(l.x + 90, room.floor);
      ctx.lineTo(l.x - 90, room.floor);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.translate(l.x, room.floor + 6);
      ctx.scale(1, 0.16);
      const p = ctx.createRadialGradient(0, 0, 0, 0, 0, 120);
      p.addColorStop(0, `rgba(${r},${g},${b},${a * 0.9})`);
      p.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = p;
      ctx.fillRect(-120, -120, 240, 240);
      ctx.restore();
    }
  }
  ctx.restore();
}
