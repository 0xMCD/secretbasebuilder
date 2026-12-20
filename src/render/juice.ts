/**
 * Juice: short-lived feedback effects, all in ART_CELL world space except
 * the camera shake (screen px). Pure decoration — no state the game reads.
 *
 *  - dust(): a puff of soil kicked up around a room's base when it lands
 *  - poof(): smoke + sparkles where a room was removed
 *  - shake(): a tiny camera nudge when something lands
 *  - reject(): a red, wobbling ghost where a drop didn't fit
 */
import { ART_CELL } from '../core/grid';
import type { DefId, ThemeId } from '../core/types';

interface Puff {
  kind: 'dust' | 'poof';
  x: number; // world px rect of the room
  y: number;
  w: number;
  h: number;
  start: number;
  color: string;
}

interface Reject {
  defId: DefId;
  theme: ThemeId;
  cx: number;
  cy: number;
  start: number;
}

const DUST_MS = 650;
const POOF_MS = 520;
const REJECT_MS = 420;
const puffs: Puff[] = [];
let rejects: Reject[] = [];
let shakeStart = 0;
let shakeAmp = 0;

const cellRect = (cx: number, cy: number, w: number, h: number) => ({
  x: cx * ART_CELL,
  y: cy * ART_CELL,
  w: w * ART_CELL,
  h: h * ART_CELL,
});

export function dust(cx: number, cy: number, w: number, h: number, color: string): void {
  puffs.push({ kind: 'dust', ...cellRect(cx, cy, w, h), start: performance.now(), color });
}

export function poof(cx: number, cy: number, w: number, h: number): void {
  puffs.push({ kind: 'poof', ...cellRect(cx, cy, w, h), start: performance.now(), color: '#e8edf2' });
}

export function shake(amp = 3): void {
  shakeStart = performance.now();
  shakeAmp = amp;
}

export function reject(defId: DefId, theme: ThemeId, cx: number, cy: number): void {
  rejects = [{ defId, theme, cx, cy, start: performance.now() }];
}

/** Screen-px camera offset for the current frame (decays over 180ms). */
export function shakeOffset(now: number): [number, number] {
  const e = (now - shakeStart) / 180;
  if (e >= 1) return [0, 0];
  const a = shakeAmp * (1 - e);
  return [Math.sin(now * 0.09) * a, Math.cos(now * 0.13) * a * 0.6];
}

/** Stable pseudo-random in [0,1). */
function h01(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 374761393) ^ Math.imul(b ^ 0x85ebca6b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawPuffs(c: CanvasRenderingContext2D, now: number): void {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    const life = p.kind === 'dust' ? DUST_MS : POOF_MS;
    const e = (now - p.start) / life;
    if (e >= 1) {
      puffs.splice(i, 1);
      continue;
    }
    const ease = 1 - (1 - e) * (1 - e);
    const seed = Math.round(p.start);
    if (p.kind === 'dust') {
      // soil kicked out from the base and both sides, settling as it fades;
      // lightened so it reads against the dirt it came from
      for (let k = 0; k < 28; k++) {
        c.fillStyle = k % 3 === 0 ? '#f2e6d0' : p.color;
        const side = k % 3; // 0 = along the floor line, 1 = left, 2 = right
        const r1 = h01(seed, k);
        const r2 = h01(seed + 7, k);
        let x: number;
        let y: number;
        if (side === 0) {
          x = p.x + r1 * p.w + (r1 - 0.5) * 120 * ease;
          y = p.y + p.h - 10 - r2 * 60 * ease + ease * ease * 30;
        } else {
          const dir = side === 1 ? -1 : 1;
          x = (dir < 0 ? p.x : p.x + p.w) + dir * (20 + r1 * 90) * ease;
          y = p.y + p.h * (0.5 + r2 * 0.5) - 40 * ease;
        }
        const s = 14 + r2 * 22 * (1 - e * 0.5);
        c.globalAlpha = 0.75 * (1 - e);
        c.fillRect(x - s / 2, y - s / 2, s, s);
      }
    } else {
      // smoke ring bursting outward + a few sparkles
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      for (let k = 0; k < 26; k++) {
        const ang = (k / 26) * Math.PI * 2 + h01(seed, k) * 0.4;
        const dist = (0.2 + ease * 0.8) * (Math.min(p.w, p.h) * 0.5 + 60);
        const s = 26 + h01(seed + 3, k) * 30;
        c.globalAlpha = 0.6 * (1 - e);
        c.fillStyle = k % 4 === 0 ? '#c8d0d8' : p.color;
        c.fillRect(cx + Math.cos(ang) * dist * (p.w / Math.max(p.w, p.h)) - s / 2, cy + Math.sin(ang) * dist * 0.7 - s / 2, s, s);
      }
      c.fillStyle = '#ffffff';
      for (let k = 0; k < 8; k++) {
        const ang = h01(seed + 11, k) * Math.PI * 2;
        const dist = ease * (Math.min(p.w, p.h) * 0.6 + 40);
        c.globalAlpha = 1 - e;
        const x = cx + Math.cos(ang) * dist;
        const y = cy + Math.sin(ang) * dist;
        c.fillRect(x - 2, y - 9, 4, 18);
        c.fillRect(x - 9, y - 2, 18, 4);
      }
    }
  }
  c.globalAlpha = 1;
}

/** Red, side-to-side wobbling ghost(s) for drops that didn't fit. */
export function drawRejects(
  c: CanvasRenderingContext2D,
  now: number,
  spriteFor: (defId: DefId, theme: ThemeId) => { img: CanvasImageSource; w: number; h: number } | null,
): void {
  rejects = rejects.filter((r) => now - r.start < REJECT_MS);
  for (const r of rejects) {
    const s = spriteFor(r.defId, r.theme);
    if (!s) continue;
    const e = (now - r.start) / REJECT_MS;
    const wob = Math.sin(e * Math.PI * 6) * 18 * (1 - e);
    const x = r.cx * ART_CELL + wob;
    const y = r.cy * ART_CELL;
    c.globalAlpha = 0.6 * (1 - e);
    c.drawImage(s.img, x, y);
    c.globalAlpha = 0.35 * (1 - e);
    c.fillStyle = '#ff4a4a';
    c.fillRect(x, y, s.w * ART_CELL, s.h * ART_CELL);
    c.globalAlpha = 1;
  }
}
