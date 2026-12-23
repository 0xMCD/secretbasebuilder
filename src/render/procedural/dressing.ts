/**
 * Wall dressing: after a room's own painter runs, find wall space that's
 * still genuinely EMPTY on the props layer and hang decor there — themed by
 * construction (tech monitors, fantasy shields, realistic notice boards, cozy
 * landscapes, glam gilded mirrors) plus the room's category (fun posters,
 * sports pennants, ops blueprints, utility pegboards). Painters keep full
 * control of their hero props; this just stops big rooms from reading as
 * bare walls. Deterministic: driven by the sprite's seeded rng.
 */
import type { ModuleDef, ThemePalette } from '../../core/types';
import { fx } from '../fx';
import { disc, halo, hl, r, ring, sh, type Ctx, type Interior } from './kit';
import type { Rng } from './rng';

interface Item {
  w: number;
  h: number;
  draw: (ctx: Ctx, pal: ThemePalette, x: number, y: number, rng: Rng) => void;
}

/** Kinds that are shafts, tanks or walls of their own — never dressed. */
const SKIP = new Set(['elevator', 'ladder', 'stairs', 'firepole', 'secretdoor', 'aquarium']);

const frame = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number, t = 4) => {
  r(ctx, color, x, y, w, h);
  hl(ctx, x, y, w, 2, 0.25);
  sh(ctx, x, y + h - 2, w, 2, 0.3);
  return [x + t, y + t, w - 2 * t, h - 2 * t] as const;
};

// --- per-theme wall pieces ---

const TECH: Item[] = [
  {
    w: 64, h: 40, // data monitor
    draw: (ctx, pal, x, y, rng) => {
      const [ix, iy, iw, ih] = frame(ctx, pal.furnitureDark, x, y, 64, 40, 4);
      r(ctx, '#0c1820', ix, iy, iw, ih);
      let py = iy + ih - 6;
      for (let k = 0; k < iw - 4; k += 4) {
        py = Math.max(iy + 3, Math.min(iy + ih - 4, py + rng.int(-4, 4)));
        r(ctx, pal.accent, ix + 2 + k, py, 4, 2);
      }
      r(ctx, pal.glow, ix + 3, iy + 3, 14, 2);
      fx(ctx, { kind: 'flicker', x: ix, y: iy, w: iw, h: ih, color: pal.glow });
      halo(ctx, pal.accent, x - 6, y - 4, 76, 48, 0.06);
    },
  },
  {
    w: 34, h: 48, // status panel
    draw: (ctx, pal, x, y, rng) => {
      frame(ctx, pal.furnitureDark, x, y, 34, 48, 3);
      r(ctx, '#0c1820', x + 6, y + 6, 22, 10);
      r(ctx, pal.accent, x + 8, y + 9, rng.int(6, 16), 3);
      for (let k = 0; k < 3; k++) {
        r(ctx, ['#3dff7a', '#ffd166', '#ff5555'][k], x + 7 + k * 8, y + 22, 4, 4);
        r(ctx, pal.trim, x + 7 + k * 8, y + 32, 4, 10);
      }
      fx(ctx, { kind: 'blink', x: x + 23, y: y + 22, w: 4, h: 4, color: '#ff5555', speed: 0.7 });
    },
  },
  {
    w: 50, h: 28, // vent grille
    draw: (ctx, pal, x, y) => {
      frame(ctx, pal.trim, x, y, 50, 28, 3);
      r(ctx, pal.wallDark, x + 3, y + 3, 44, 22);
      for (let k = 0; k < 5; k++) {
        r(ctx, '#0c1218', x + 5, y + 5 + k * 4, 40, 2);
      }
    },
  },
];

const FANTASY: Item[] = [
  {
    w: 36, h: 46, // heraldic shield
    draw: (ctx, pal, x, y) => {
      for (let k = 0; k < 46; k += 2) {
        const inset = k < 26 ? 0 : Math.round(((k - 26) / 20) * 16);
        r(ctx, pal.trim, x + inset, y + k, 36 - 2 * inset, 2);
        if (k > 2 && k < 42) r(ctx, pal.accent, x + inset + 4, y + k, Math.max(0, 28 - 2 * inset), 2);
      }
      r(ctx, pal.glow, x + 15, y + 10, 6, 22); // cross emblem
      r(ctx, pal.glow, x + 8, y + 16, 20, 6);
    },
  },
  {
    w: 46, h: 58, // tapestry on a rod
    draw: (ctx, pal, x, y, rng) => {
      r(ctx, pal.trim, x - 3, y, 52, 5);
      r(ctx, pal.accent, x + 2, y + 5, 42, 46);
      for (let k = 0; k < 42; k += 6) r(ctx, pal.accent, x + 2 + k, y + 51, 4, 6); // fringe
      sh(ctx, x + 2, y + 5, 42, 46, 0.15);
      r(ctx, pal.glow, x + 8, y + 12, 30, 3);
      r(ctx, pal.glow, x + 8, y + 42, 30, 3);
      const motif = rng.int(0, 1);
      if (motif === 0) disc(ctx, pal.glow, x + 23, y + 27, 7);
      else {
        r(ctx, pal.glow, x + 20, y + 18, 6, 20);
        r(ctx, pal.glow, x + 14, y + 24, 18, 6);
      }
    },
  },
  {
    w: 60, h: 40, // treasure map
    draw: (ctx, _pal, x, y, rng) => {
      r(ctx, '#e8d9b0', x + 4, y + 2, 52, 36);
      r(ctx, '#b89a64', x, y, 6, 40); // rolled ends
      r(ctx, '#b89a64', x + 54, y, 6, 40);
      for (let k = 0; k < 5; k++) r(ctx, '#9c7a48', x + 10 + rng.int(0, 30), y + 6 + k * 6, rng.int(6, 14), 2);
      r(ctx, '#c0392b', x + 38, y + 22, 8, 2); // X marks the spot
      r(ctx, '#c0392b', x + 41, y + 19, 2, 8);
    },
  },
  {
    w: 52, h: 26, // candle shelf
    draw: (ctx, pal, x, y) => {
      r(ctx, pal.furniture, x, y + 18, 52, 6);
      sh(ctx, x, y + 24, 52, 2, 0.3);
      for (const k of [8, 22, 38]) {
        r(ctx, '#efe3c0', x + k, y + 6 + (k % 3) * 2, 6, 12 - (k % 3) * 2);
        r(ctx, '#ffd166', x + k + 1, y + 1 + (k % 3) * 2, 4, 5);
        halo(ctx, '#ffd166', x + k - 6, y - 4, 18, 16, 0.14);
      }
    },
  },
];

const REALISTIC: Item[] = [
  {
    w: 34, h: 34, // wall clock
    draw: (ctx, pal, x, y) => {
      disc(ctx, pal.furnitureDark, x + 17, y + 17, 17);
      disc(ctx, '#f4f1e8', x + 17, y + 17, 13);
      r(ctx, '#222222', x + 16, y + 8, 2, 10);
      r(ctx, '#222222', x + 17, y + 16, 8, 2);
      r(ctx, '#c0392b', x + 16, y + 16, 3, 3);
    },
  },
  {
    w: 62, h: 44, // notice board
    draw: (ctx, pal, x, y, rng) => {
      const [ix, iy, iw, ih] = frame(ctx, pal.furnitureDark, x, y, 62, 44, 4);
      r(ctx, '#b08a5a', ix, iy, iw, ih);
      for (let k = 0; k < 4; k++) {
        const px = ix + 3 + k * 13;
        const py = iy + 3 + rng.int(0, 12);
        r(ctx, ['#f4f1e8', '#ffe27a', '#f4f1e8', '#9fd3ff'][k], px, py, 11, 14);
        sh(ctx, px, py + 12, 11, 2, 0.15);
        r(ctx, '#c0392b', px + 4, py + 1, 3, 3); // pin
      }
    },
  },
  {
    w: 32, h: 46, // fuse box
    draw: (ctx, pal, x, y) => {
      frame(ctx, pal.trim, x, y, 32, 46, 3);
      r(ctx, pal.furniture, x + 3, y + 3, 26, 40);
      sh(ctx, x + 15, y + 3, 2, 40, 0.3);
      r(ctx, '#e8c46f', x + 7, y + 8, 18, 10); // warning sticker
      r(ctx, '#14181d', x + 15, y + 10, 2, 5);
      r(ctx, pal.wallDark, x + 23, y + 26, 3, 8); // handle
    },
  },
  {
    w: 44, h: 32, // framed photo
    draw: (ctx, pal, x, y) => {
      const [ix, iy, iw, ih] = frame(ctx, pal.furnitureDark, x, y, 44, 32, 3);
      r(ctx, '#9fc7e8', ix, iy, iw, ih);
      r(ctx, '#6b8f5a', ix, iy + ih - 8, iw, 8);
      r(ctx, '#444444', ix + 14, iy + 8, 8, 16); // a person
      disc(ctx, '#444444', ix + 18, iy + 7, 4);
    },
  },
];

const COZY: Item[] = [
  {
    w: 50, h: 38, // framed landscape
    draw: (ctx, pal, x, y, rng) => {
      const [ix, iy, iw, ih] = frame(ctx, pal.trim, x, y, 50, 38, 4);
      r(ctx, '#9fd0f0', ix, iy, iw, ih);
      disc(ctx, '#ffe27a', ix + 32, iy + 8, 4);
      const hill = rng.chance(0.5) ? '#6fae5c' : '#5c9a6a';
      for (let k = 0; k < iw; k += 2) r(ctx, hill, ix + k, iy + ih - 8 - Math.round(4 * Math.sin(k / 7)), 2, 9);
    },
  },
  {
    w: 62, h: 32, // shelf with jars + a plant
    draw: (ctx, pal, x, y) => {
      r(ctx, pal.furniture, x, y + 24, 62, 6);
      sh(ctx, x, y + 30, 62, 2, 0.3);
      r(ctx, pal.furnitureDark, x + 6, y + 30, 4, 4);
      r(ctx, pal.furnitureDark, x + 52, y + 30, 4, 4);
      r(ctx, '#e8c48a', x + 4, y + 10, 10, 14);
      r(ctx, pal.accent, x + 4, y + 8, 10, 4);
      r(ctx, '#d98a5a', x + 18, y + 14, 9, 10);
      r(ctx, '#b5854f', x + 40, y + 16, 14, 8); // pot
      r(ctx, '#5c9a4a', x + 38, y + 6, 6, 10);
      r(ctx, '#6fbf5a', x + 44, y + 2, 6, 14);
      r(ctx, '#5c9a4a', x + 50, y + 8, 6, 8);
    },
  },
  {
    w: 30, h: 44, // cuckoo clock
    draw: (ctx, pal, x, y) => {
      r(ctx, pal.furnitureDark, x + 2, y + 10, 26, 24);
      for (let k = 0; k < 10; k += 2) r(ctx, pal.furnitureDark, x + 10 - k, y + 10 - k, 10 + 2 * k, 2);
      disc(ctx, '#f4ead8', x + 15, y + 21, 7);
      r(ctx, '#3a2a1c', x + 14, y + 16, 2, 6);
      r(ctx, '#3a2a1c', x + 14, y + 21, 5, 2);
      r(ctx, pal.trim, x + 9, y + 34, 2, 8);
      r(ctx, pal.trim, x + 19, y + 34, 2, 6);
      r(ctx, '#e8c46f', x + 7, y + 40, 6, 4);
      r(ctx, '#e8c46f', x + 17, y + 38, 6, 4);
    },
  },
  {
    w: 34, h: 34, // wreath
    draw: (ctx, pal, x, y) => {
      ring(ctx, '#4f8a43', x + 17, y + 17, 15, 7);
      for (const [a, b] of [[4, 10], [26, 8], [8, 26], [24, 24], [16, 2]]) r(ctx, '#c0392b', x + a, y + b, 4, 4);
      r(ctx, pal.accent, x + 12, y + 28, 10, 6); // bow
    },
  },
];

const GLAM: Item[] = [
  {
    w: 40, h: 54, // gilded mirror
    draw: (ctx, _pal, x, y) => {
      for (let k = 0; k < 54; k += 2) {
        const t = Math.abs(k - 27) / 27;
        const inset = Math.round(t * t * 10);
        r(ctx, '#f5c542', x + inset, y + k, 40 - 2 * inset, 2);
        if (k > 4 && k < 50) r(ctx, '#e8eef5', x + inset + 5, y + k, Math.max(0, 30 - 2 * inset), 2);
      }
      hl(ctx, x + 12, y + 12, 4, 20, 0.6);
      hl(ctx, x + 18, y + 10, 3, 10, 0.4);
    },
  },
  {
    w: 42, h: 50, // portrait in a gold frame
    draw: (ctx, pal, x, y) => {
      const [ix, iy, iw, ih] = frame(ctx, '#f5c542', x, y, 42, 50, 5);
      r(ctx, pal.wallDark, ix, iy, iw, ih);
      disc(ctx, pal.trim, ix + iw / 2, iy + 14, 7);
      r(ctx, pal.trim, ix + 6, iy + 24, iw - 12, ih - 24);
    },
  },
  {
    w: 38, h: 38, // gold star art
    draw: (ctx, _pal, x, y) => {
      // four-point star: a fat diamond with long rays
      for (let k = 0; k < 20; k += 2) {
        const span = 20 - Math.abs(k - 9) * 2;
        r(ctx, '#f5c542', x + 19 - span / 2, y + 9 + k, span, 2);
      }
      r(ctx, '#f5c542', x + 17, y, 4, 38);
      r(ctx, '#f5c542', x, y + 17, 38, 4);
      hl(ctx, x + 17, y + 2, 2, 14, 0.5);
    },
  },
];

// --- per-category extras ---

const FUN: Item[] = [
  {
    w: 40, h: 54, // rocket poster
    draw: (ctx, pal, x, y) => {
      const [ix, iy, iw, ih] = frame(ctx, pal.trim, x, y, 40, 54, 3);
      r(ctx, '#2b2d5c', ix, iy, iw, ih);
      for (const [a, b] of [[4, 6], [26, 10], [8, 34], [28, 40]]) r(ctx, '#ffffff', ix + a, iy + b, 2, 2);
      r(ctx, '#eeeeee', ix + 13, iy + 12, 8, 22);
      r(ctx, '#ff5555', ix + 13, iy + 8, 8, 6);
      r(ctx, '#ff5555', ix + 9, iy + 30, 4, 8);
      r(ctx, '#ff5555', ix + 21, iy + 30, 4, 8);
      r(ctx, '#ffb84d', ix + 14, iy + 36, 6, 6);
    },
  },
  {
    w: 40, h: 54, // game controller poster
    draw: (ctx, pal, x, y) => {
      const [ix, iy, iw, ih] = frame(ctx, pal.trim, x, y, 40, 54, 3);
      r(ctx, pal.accent, ix, iy, iw, ih);
      r(ctx, '#2a2a33', ix + 4, iy + 18, 26, 14);
      r(ctx, '#2a2a33', ix + 2, iy + 22, 4, 12);
      r(ctx, '#2a2a33', ix + 28, iy + 22, 4, 12);
      r(ctx, '#ffffff', ix + 8, iy + 23, 6, 2);
      r(ctx, '#ffffff', ix + 10, iy + 21, 2, 6);
      r(ctx, '#3dff7a', ix + 22, iy + 21, 3, 3);
      r(ctx, '#ff5555', ix + 25, iy + 24, 3, 3);
      r(ctx, '#ffffff', ix + 6, iy + 6, 22, 4);
    },
  },
];

const SPORTS: Item[] = [
  {
    w: 56, h: 26, // team pennant
    draw: (ctx, _pal, x, y, rng) => {
      const c = ['#e63946', '#1d6fd8', '#2a9d4f', '#f4a261'][rng.int(0, 3)];
      r(ctx, '#8a6a3a', x, y, 4, 26);
      for (let k = 0; k < 24; k += 2) r(ctx, c, x + 4, y + 1 + k, Math.round(52 * (1 - Math.abs(k - 11) / 12)), 2);
      r(ctx, '#ffffff', x + 8, y + 11, 18, 3);
    },
  },
  {
    w: 52, h: 38, // trophy shelf
    draw: (ctx, pal, x, y) => {
      r(ctx, pal.furniture, x, y + 30, 52, 6);
      sh(ctx, x, y + 36, 52, 2, 0.3);
      for (const [k, s] of [[6, 1], [22, 1.4], [38, 1]] as const) {
        const h = Math.round(14 * s);
        r(ctx, '#f5c542', x + k, y + 30 - h, 10, h - 6);
        r(ctx, '#c9a227', x + k + 2, y + 24, 6, 6);
        r(ctx, '#f5c542', x + k - 2, y + 30 - h, 2, 6);
        r(ctx, '#f5c542', x + k + 10, y + 30 - h, 2, 6);
      }
    },
  },
];

const OPS: Item[] = [
  {
    w: 66, h: 44, // blueprint
    draw: (ctx, _pal, x, y, rng) => {
      r(ctx, '#1f4e8c', x, y, 66, 44);
      hl(ctx, x, y, 66, 2, 0.2);
      for (let k = 0; k < 6; k++) r(ctx, '#9cc4ff', x + 6 + rng.int(0, 40), y + 6 + rng.int(0, 30), rng.int(8, 20), 2);
      r(ctx, '#9cc4ff', x + 6, y + 6, 2, 30);
      r(ctx, '#9cc4ff', x + 6, y + 36, 50, 2);
      r(ctx, '#d0e4ff', x + 4, y + 2, 4, 4); // tape
      r(ctx, '#d0e4ff', x + 58, y + 2, 4, 4);
    },
  },
  {
    w: 48, h: 44, // radar scope
    draw: (ctx, pal, x, y) => {
      frame(ctx, pal.furnitureDark, x, y, 48, 44, 3);
      disc(ctx, '#06180c', x + 24, y + 22, 17);
      ring(ctx, '#2f9a55', x + 24, y + 22, 12, 2);
      ring(ctx, '#2f9a55', x + 24, y + 22, 6, 2);
      r(ctx, '#3dff7a', x + 24, y + 9, 2, 13);
      r(ctx, '#3dff7a', x + 31, y + 16, 3, 3);
      fx(ctx, { kind: 'blink', x: x + 31, y: y + 16, w: 3, h: 3, color: '#3dff7a', speed: 0.6 });
    },
  },
];

const UTILITY: Item[] = [
  {
    w: 62, h: 42, // tool pegboard
    draw: (ctx, pal, x, y) => {
      r(ctx, '#c9a77a', x, y, 62, 42);
      for (let a = 4; a < 60; a += 7) for (let b = 4; b < 40; b += 7) sh(ctx, x + a, y + b, 2, 2, 0.35);
      r(ctx, '#7a7f86', x + 8, y + 8, 4, 24); // screwdriver
      r(ctx, '#e63946', x + 7, y + 6, 6, 8);
      r(ctx, '#7a7f86', x + 22, y + 8, 14, 5); // hammer
      r(ctx, pal.furnitureDark, x + 27, y + 13, 4, 20);
      r(ctx, '#7a7f86', x + 44, y + 8, 4, 22); // wrench
      r(ctx, '#7a7f86', x + 42, y + 6, 8, 5);
    },
  },
];

const THEME_ITEMS: Record<string, Item[]> = {
  tech: TECH,
  fantasy: FANTASY,
  realistic: REALISTIC,
  cozy: COZY,
  glam: GLAM,
};

const CATEGORY_ITEMS: Record<string, Item[]> = {
  fun: FUN,
  sports: SPORTS,
  ops: OPS,
  utility: UTILITY,
};

/** Is every sampled pixel of this rect (plus margin) transparent? */
function empty(alpha: Uint8ClampedArray, W: number, H: number, x: number, y: number, w: number, h: number): boolean {
  const m = 12;
  const x0 = Math.max(0, Math.floor(x - m));
  const y0 = Math.max(0, Math.floor(y - m));
  const x1 = Math.min(W - 1, Math.ceil(x + w + m));
  const y1 = Math.min(H - 1, Math.ceil(y + h + m));
  for (let yy = y0; yy <= y1; yy += 3) {
    for (let xx = x0; xx <= x1; xx += 3) {
      if (alpha[(yy * W + xx) * 4 + 3] > 24) return false;
    }
  }
  return true;
}

/**
 * Hang theme + category decor in empty wall spans. Reads the props layer to
 * find space, draws into it, so later passes (bevel, outline, lighting)
 * finish the dressing like any other prop.
 */
export function dressWalls(
  layer: HTMLCanvasElement,
  room: Interior,
  pal: ThemePalette,
  rng: Rng,
  def: ModuleDef,
  theme: string,
): void {
  if (SKIP.has(def.kind) || def.layer === 'decor') return;
  const ctx = layer.getContext('2d', { willReadFrequently: true })!;
  const W = layer.width;
  const H = layer.height;
  const alpha = ctx.getImageData(0, 0, W, H).data;
  const pool = [...(THEME_ITEMS[theme] ?? COZY), ...(CATEGORY_ITEMS[def.category] ?? [])];
  const used = new Set<Item>();
  // a light touch: roughly one piece per 300px of wall per tier, no repeats
  const maxItems = Math.max(1, Math.round(room.w / 300) * (def.h > 1 ? 2 : 1));

  // Wall band: below ceiling fixtures, above where furniture usually stands.
  // Two-row rooms get two tiers of dressing.
  const bandTop = room.y + 30;
  const bandBottom = room.floor - (def.h > 1 ? 120 : 92);
  const tiers: number[] = [];
  for (let y = bandTop; y + 30 <= bandBottom; y += 90) tiers.push(y);
  const placed: Array<[number, number, number, number]> = [];
  for (const ty of tiers) {
    let x = room.x + rng.int(14, 60);
    while (x < room.x + room.w - 40 && placed.length < maxItems && used.size < pool.length) {
      if (rng.chance(0.35)) {
        x += rng.int(40, 100); // breathing room
        continue;
      }
      const fresh = pool.filter((it) => !used.has(it));
      const item = fresh[rng.int(0, fresh.length - 1)];
      const y = Math.min(bandBottom - item.h, ty + rng.int(0, 14));
      if (
        y >= bandTop &&
        x + item.w <= room.x + room.w - 12 &&
        empty(alpha, W, H, x, y, item.w, item.h) &&
        !placed.some(([px, py, pw, ph]) => x < px + pw + 18 && x + item.w + 18 > px && y < py + ph + 18 && y + item.h + 18 > py)
      ) {
        item.draw(ctx, pal, x, y, rng);
        placed.push([x, y, item.w, item.h]);
        used.add(item);
        x += item.w + rng.int(70, 150);
      } else {
        x += 18;
      }
    }
  }
}
