/**
 * Room SHELLS: theme-differentiated construction materials (not tint).
 *   tech      → bevelled metal wall panels with screws, a recessed light
 *               channel, vent grilles; treadplate floor with an edge light
 *   fantasy   → individually-shaded stone blocks in mortar, a timber beam on
 *               brackets; variable-length plank floor with nail heads
 *   realistic → cast concrete panels with formwork tie holes and water
 *               streaks, an I-beam ceiling; polished slab floor with joints
 *   cozy      → patterned wallpaper, raised-panel wainscot, chair rail and
 *               baseboard; warm staggered planks with grain
 *   glam      → shaded tufted-velvet diamonds with buttons, gold crown
 *               moulding; veined marble checkerboard floor
 * Every value derives from the theme palette; only gold is a hero colour.
 */
import type { ThemePalette } from '../../core/types';
import { halo, hl, r, sh, type Ctx } from './kit';
import type { Rng } from './rng';

export const WALL = 16; // wall thickness in art px
export const FLOOR_BAND = 32; // visible floor depth

const GOLD = '#f5c542';

/** Mix a #rrggbb colour toward white (k > 0) or black (k < 0). */
function tone(hex: string, k: number): string {
  const v = parseInt(hex.slice(1, 7), 16);
  const t = k >= 0 ? 255 : 0;
  const a = Math.abs(k);
  const ch = (c: number) => Math.round(c + (t - c) * a).toString(16).padStart(2, '0');
  return `#${ch((v >> 16) & 255)}${ch((v >> 8) & 255)}${ch(v & 255)}`;
}

/** Raised rectangle: lit top/left, shaded bottom/right. */
function bevel(ctx: Ctx, x: number, y: number, w: number, h: number, depth = 2, light = 0.1, dark = 0.22) {
  hl(ctx, x, y, w, depth, light);
  hl(ctx, x, y + depth, depth, h - depth, light * 0.6);
  sh(ctx, x, y + h - depth, w, depth, dark);
  sh(ctx, x + w - depth, y, depth, h - depth, dark * 0.7);
}

export function drawShell(ctx: Ctx, W: number, H: number, pal: ThemePalette, theme: string, rng: Rng): void {
  // Base: outer wall, inner shadow ring, room background
  r(ctx, pal.wall, 0, 0, W, H);
  hl(ctx, 0, 0, W, 3, 0.12);
  sh(ctx, 0, H - 3, W, 3, 0.25);
  r(ctx, pal.wallDark, WALL - 4, WALL - 4, W - 2 * (WALL - 4), H - 2 * (WALL - 4));
  r(ctx, pal.roomBg, WALL, WALL, W - 2 * WALL, H - 2 * WALL);

  const iw = W - 2 * WALL;
  const x0 = WALL;
  const x1 = W - WALL;
  const top = WALL;
  const floorTop = H - WALL - FLOOR_BAND;
  const wallH = floorTop - top;

  switch (theme) {
    case 'tech': {
      // bevelled panels, evenly divided
      const n = Math.max(1, Math.round(iw / 96));
      const pw = iw / n;
      const split = top + Math.round(wallH * 0.42);
      for (let i = 0; i < n; i++) {
        const px = Math.round(x0 + i * pw);
        const w = Math.round(pw) - 3;
        for (const [py, ph] of [
          [top + 10, split - top - 10],
          [split + 10, floorTop - split - 10],
        ] as const) {
          if (ph < 8) continue;
          r(ctx, tone(pal.roomBg, rng.range(-0.04, 0.04)), px + 2, py, w - 2, ph);
          bevel(ctx, px + 2, py, w - 2, ph, 2, 0.07, 0.25);
          for (const [sx, sy] of [
            [px + 6, py + 4],
            [px + w - 9, py + 4],
            [px + 6, py + ph - 8],
            [px + w - 9, py + ph - 8],
          ]) {
            r(ctx, pal.trim, sx, sy, 4, 4); // screw heads
            hl(ctx, sx, sy, 2, 2, 0.35);
          }
        }
        // vent grille in some lower panels
        if (rng.chance(0.3) && floorTop - split > 60) {
          const gx = px + Math.round(w / 2) - 18;
          const gy = floorTop - 34;
          r(ctx, pal.wallDark, gx, gy, 36, 20);
          for (let s = 0; s < 4; s++) {
            r(ctx, tone(pal.wallDark, -0.4), gx + 3, gy + 3 + s * 4, 30, 2);
            hl(ctx, gx + 3, gy + 5 + s * 4, 30, 1, 0.12);
          }
        }
      }
      // recessed light channel along the split
      r(ctx, pal.wallDark, x0, split, iw, 10);
      sh(ctx, x0, split, iw, 3, 0.35);
      for (let i = 0; i < n; i += 2) {
        const lx = Math.round(x0 + i * pw) + 14;
        const lw = Math.round(pw) - 28;
        ctx.globalAlpha = 0.7;
        r(ctx, pal.accent, lx, split + 4, lw, 2);
        ctx.globalAlpha = 1;
      }
      // ceiling soffit with an LED strip
      r(ctx, pal.furnitureDark, x0, top, iw, 8);
      r(ctx, pal.accent, x0, top + 8, iw, 2);
      halo(ctx, pal.accent, x0, top + 10, iw, 12, 0.08);
      // treadplate floor
      r(ctx, pal.floor, x0, floorTop, iw, FLOOR_BAND);
      r(ctx, pal.wallDark, x0, floorTop, iw, 3);
      hl(ctx, x0, floorTop + 3, iw, 2, 0.14);
      for (let row = 0, y = floorTop + 8; y < floorTop + FLOOR_BAND - 8; y += 7, row++) {
        for (let x = x0 + (row % 2) * 9; x < x1 - 8; x += 18) {
          hl(ctx, x, y, 6, 1, 0.2);
          sh(ctx, x, y + 1, 6, 2, 0.25);
        }
      }
      ctx.globalAlpha = 0.85;
      r(ctx, pal.accent, x0, floorTop + FLOOR_BAND - 4, iw, 2); // edge light
      ctx.globalAlpha = 1;
      break;
    }
    case 'fantasy': {
      // individually shaded stone blocks in mortar
      r(ctx, tone(pal.wallDark, -0.15), x0, top, iw, wallH);
      const bh = 38;
      for (let row = 0, y = top + 12; y < floorTop; row++, y += bh) {
        const h = Math.min(bh, floorTop - y);
        let x = x0 - (row % 2 === 0 ? 0 : rng.int(20, 44));
        while (x < x1) {
          const bw = rng.int(58, 96);
          const bx = Math.max(x0, x + 2);
          const bwc = Math.min(x + bw - 2, x1) - bx;
          if (bwc > 6 && h > 6) {
            r(ctx, tone(pal.roomBg, rng.range(-0.06, 0.1)), bx, y + 2, bwc, h - 3);
            bevel(ctx, bx, y + 2, bwc, h - 3, 3, 0.09, 0.28);
            if (rng.chance(0.18)) {
              // hairline crack
              const cx = bx + rng.int(6, Math.max(7, bwc - 10));
              sh(ctx, cx, y + 6, 2, 8, 0.4);
              sh(ctx, cx + 2, y + 13, 2, 6, 0.4);
            }
            if (rng.chance(0.25)) sh(ctx, bx + rng.int(4, Math.max(5, bwc - 12)), y + 8, 6, 4, 0.18); // pit
          }
          x += bw;
        }
      }
      // timber ceiling beam on brackets
      r(ctx, pal.furniture, x0, top, iw, 12);
      hl(ctx, x0, top, iw, 2, 0.15);
      sh(ctx, x0, top + 10, iw, 2, 0.3);
      sh(ctx, x0, top + 12, iw, 5, 0.3);
      for (let bx = x0 + 40; bx < x1 - 30; bx += 150) {
        r(ctx, pal.furnitureDark, bx, top + 12, 10, 14);
        r(ctx, pal.furnitureDark, bx + 10, top + 12, 6, 6);
        r(ctx, pal.trim, bx + 3, top + 4, 4, 4); // iron bolt
      }
      // variable-length planks, two courses
      r(ctx, pal.floor, x0, floorTop, iw, FLOOR_BAND);
      r(ctx, pal.wallDark, x0, floorTop, iw, 3);
      for (let course = 0; course < 2; course++) {
        const cy = floorTop + 3 + course * 14;
        let x = x0 - rng.int(0, 60);
        while (x < x1) {
          const len = rng.int(80, 150);
          const px = Math.max(x0, x);
          const pw = Math.min(x + len, x1) - px;
          r(ctx, tone(pal.floor, rng.range(-0.07, 0.05)), px, cy, pw, 13);
          hl(ctx, px, cy, pw, 1, 0.14);
          sh(ctx, px + pw - 2, cy, 2, 13, 0.35); // butt joint
          r(ctx, tone(pal.floor, -0.45), px + 5, cy + 5, 2, 2); // nails
          r(ctx, tone(pal.floor, -0.45), px + pw - 9, cy + 5, 2, 2);
          x += len;
        }
        sh(ctx, x0, cy + 13, iw, 1, 0.4);
      }
      break;
    }
    case 'realistic': {
      // cast concrete panels
      const n = Math.max(1, Math.round(iw / 128));
      const pw = iw / n;
      const rows = wallH > 150 ? 2 : 1;
      const ph = (wallH - 14) / rows;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < rows; j++) {
          const px = Math.round(x0 + i * pw);
          const py = Math.round(top + 14 + j * ph);
          const w = Math.round(pw) - 3;
          const h = Math.round(ph) - 3;
          r(ctx, tone(pal.roomBg, rng.range(-0.035, 0.035)), px + 1, py, w, h);
          sh(ctx, px + 1, py + h - 2, w, 2, 0.2);
          hl(ctx, px + 1, py, w, 1, 0.08);
          // formwork tie holes
          for (const fx of [0.25, 0.75]) {
            for (const fy of [0.3, 0.75]) {
              const hx = Math.round(px + w * fx);
              const hy = Math.round(py + h * fy);
              sh(ctx, hx, hy, 5, 5, 0.38);
              hl(ctx, hx, hy + 5, 5, 1, 0.12);
            }
          }
          // water streaks running down from the top
          if (rng.chance(0.5)) {
            const sx = px + rng.int(8, Math.max(9, w - 14));
            const len = rng.int(20, Math.max(21, h - 6));
            for (let k = 0; k < 4; k++) sh(ctx, sx + rng.int(-2, 2), py, rng.int(2, 6), len * (1 - k * 0.2), 0.05);
          }
          // speckle
          for (let k = 0; k < (w * h) / 900; k++) {
            sh(ctx, px + rng.int(2, w - 4), py + rng.int(2, h - 4), 2, 2, 0.12);
          }
        }
      }
      // I-beam ceiling
      r(ctx, pal.wallDark, x0, top, iw, 14);
      r(ctx, pal.trim, x0, top + 2, iw, 2);
      r(ctx, pal.trim, x0, top + 11, iw, 3);
      hl(ctx, x0, top + 11, iw, 1, 0.3);
      for (let x = x0 + 40; x < x1 - 20; x += 90) {
        r(ctx, pal.trim, x, top + 5, 4, 6); // rivets
        hl(ctx, x, top + 5, 2, 2, 0.3);
      }
      // polished slab with joints
      r(ctx, pal.floor, x0, floorTop, iw, FLOOR_BAND);
      r(ctx, pal.wallDark, x0, floorTop, iw, 3);
      hl(ctx, x0, floorTop + 3, iw, 3, 0.12);
      for (let x = x0 + 128; x < x1 - 12; x += 128) {
        sh(ctx, x, floorTop + 3, 2, FLOOR_BAND - 4, 0.35);
        hl(ctx, x + 2, floorTop + 3, 1, FLOOR_BAND - 4, 0.12);
      }
      for (let k = 0; k < iw / 40; k++) sh(ctx, x0 + rng.int(4, iw - 8), floorTop + rng.int(6, FLOOR_BAND - 4), 3, 2, 0.12);
      sh(ctx, x0 + rng.int(20, Math.max(21, iw - 100)), floorTop + 14, rng.int(30, 80), 1, 0.25); // crack
      break;
    }
    case 'glam': {
      // tufted velvet: shaded diamonds with buttons at the vertices
      const sp = 48;
      const half = sp / 2;
      const yTop = top + 12;
      for (let row = 0, cy = yTop; cy - half < floorTop; row++, cy += half) {
        for (let cx = x0 + (row % 2 ? half : 0); cx - half < x1; cx += sp) {
          for (let t = 0; t < half; t += 2) {
            const span = half - t;
            const yUp = cy - t;
            const yDn = cy + t;
            const clipX = Math.max(x0, cx - span);
            const clipW = Math.min(x1, cx + span) - clipX;
            if (clipW <= 0) continue;
            if (yUp >= yTop && yUp < floorTop) hl(ctx, clipX, yUp, clipW, 2, 0.05 + 0.04 * (t / half));
            if (yDn >= yTop && yDn < floorTop) sh(ctx, clipX, yDn, clipW, 2, 0.07 + 0.05 * (t / half));
          }
          if (cy > yTop + 4 && cy < floorTop - 6 && cx > x0 + 4 && cx < x1 - 6) {
            sh(ctx, cx - 2, cy, 6, 4, 0.3);
            r(ctx, pal.trim, cx - 2, cy - 2, 4, 4); // button
            hl(ctx, cx - 2, cy - 2, 2, 2, 0.4);
          }
        }
      }
      // gold crown moulding
      r(ctx, tone(GOLD, -0.3), x0, top, iw, 12);
      r(ctx, GOLD, x0, top, iw, 4);
      r(ctx, GOLD, x0, top + 7, iw, 2);
      hl(ctx, x0, top, iw, 1, 0.5);
      sh(ctx, x0, top + 12, iw, 4, 0.25);
      // veined marble checkerboard
      r(ctx, pal.floor, x0, floorTop, iw, FLOOR_BAND);
      const tile = 32;
      for (let x = x0, i = 0; x < x1; x += tile, i++) {
        const w = Math.min(tile, x1 - x);
        if (i % 2 === 0) hl(ctx, x, floorTop + 3, w, FLOOR_BAND - 3, 0.22);
        else sh(ctx, x, floorTop + 3, w, FLOOR_BAND - 3, 0.2);
        // a vein wandering across the tile
        let vy = floorTop + 6 + rng.int(0, 16);
        for (let vx = x + 2; vx < x + w - 2; vx += 3) {
          vy += rng.int(-1, 1);
          hl(ctx, vx, Math.max(floorTop + 4, Math.min(floorTop + FLOOR_BAND - 3, vy)), 3, 1, 0.22);
        }
      }
      r(ctx, GOLD, x0, floorTop, iw, 3);
      hl(ctx, x0, floorTop, iw, 1, 0.5);
      break;
    }
    default: {
      // cozy: patterned wallpaper
      for (let x = x0 + 20; x < x1 - 10; x += 48) {
        ctx.globalAlpha = 0.1;
        r(ctx, pal.accent, x, top, 14, wallH);
        ctx.globalAlpha = 1;
        hl(ctx, x + 18, top, 2, wallH, 0.05);
      }
      for (let y = top + 18, row = 0; y < floorTop - 70; y += 24, row++) {
        for (let x = x0 + 44 + (row % 2) * 24; x < x1 - 8; x += 48) {
          ctx.globalAlpha = 0.22;
          r(ctx, pal.trim, x - 1, y, 3, 7); // little sprig motif
          r(ctx, pal.trim, x - 3, y + 2, 7, 3);
          ctx.globalAlpha = 1;
        }
      }
      // picture rail
      r(ctx, pal.trim, x0, top + 6, iw, 3);
      sh(ctx, x0, top + 9, iw, 2, 0.2);
      // raised-panel wainscot
      const wainH = 60;
      const wy = floorTop - wainH;
      r(ctx, pal.furniture, x0, wy, iw, wainH);
      const n = Math.max(1, Math.round(iw / 64));
      const pw = iw / n;
      for (let i = 0; i < n; i++) {
        const px = Math.round(x0 + i * pw) + 7;
        const w = Math.round(pw) - 14;
        sh(ctx, px, wy + 10, w, wainH - 22, 0.08);
        bevel(ctx, px, wy + 10, w, wainH - 22, 3, 0.12, 0.26);
      }
      // chair rail + baseboard
      r(ctx, pal.trim, x0, wy - 6, iw, 6);
      hl(ctx, x0, wy - 6, iw, 2, 0.25);
      sh(ctx, x0, wy, iw, 3, 0.3);
      r(ctx, pal.furnitureDark, x0, floorTop - 9, iw, 9);
      hl(ctx, x0, floorTop - 9, iw, 1, 0.2);
      // warm staggered planks with grain
      r(ctx, pal.floor, x0, floorTop, iw, FLOOR_BAND);
      r(ctx, pal.wallDark, x0, floorTop, iw, 3);
      for (let course = 0; course < 3; course++) {
        const cy = floorTop + 3 + course * 10;
        let x = x0 - rng.int(0, 80);
        while (x < x1) {
          const len = rng.int(70, 130);
          const px = Math.max(x0, x);
          const pw2 = Math.min(x + len, x1) - px;
          r(ctx, tone(pal.floor, rng.range(-0.08, 0.06)), px, cy, pw2, 9);
          hl(ctx, px, cy, pw2, 1, 0.15);
          sh(ctx, px + pw2 - 2, cy, 2, 9, 0.35);
          if (pw2 > 30) sh(ctx, px + rng.int(6, pw2 - 24), cy + rng.int(3, 6), rng.int(10, 20), 1, 0.2); // grain
          x += len;
        }
      }
    }
  }
}
