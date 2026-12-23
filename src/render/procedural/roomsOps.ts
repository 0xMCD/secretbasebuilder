/**
 * Painters: secret-ops & infrastructure rooms (256 art px per cell).
 * lab · command · vault · garage · racegarage · elevator · silo · firepole · secretdoor
 * museum · periscope
 */
import { fx } from '../fx';
import { spot } from '../spots';
import {
  barrel, ceilingLamp, disc, figure, halo, hl, pixelText, r, ring, sh, shadow, wallScreen, type Ctx, type Painter,
} from './kit';
import type { ThemePalette } from '../../core/types';

export const labP: Painter = (ctx, room, pal, rng) => {
  // warning stripe floor edge
  for (let fx = room.x; fx < room.x + room.w - 16; fx += 24) {
    r(ctx, fx % 48 < 24 ? pal.glow : pal.furnitureDark, fx, room.floor - 6, 24, 6);
  }
  // workbench with flasks + bubbles
  const bw = room.w * 0.46;
  r(ctx, pal.trim, room.x + 16, room.floor - 68, bw, 10);
  hl(ctx, room.x + 16, room.floor - 68, bw, 4);
  r(ctx, pal.furnitureDark, room.x + 24, room.floor - 58, 8, 58);
  r(ctx, pal.furnitureDark, room.x + bw - 4, room.floor - 58, 8, 58);
  for (let i = 0; i < 4; i++) {
    const fx = room.x + 36 + i * 44;
    const c = rng.chance(0.5) ? pal.accent : pal.glow;
    r(ctx, c, fx, room.floor - 92, 16, 24);
    r(ctx, pal.trim, fx + 4, room.floor - 100, 8, 8); // neck
    hl(ctx, fx + 2, room.floor - 104, 4, 6, 0.4); // vapor
    if (rng.chance(0.6)) hl(ctx, fx + 6, room.floor - 88, 4, 4, 0.5); // bubble
  }
  // microscope
  const mx = room.x + bw - 30;
  r(ctx, pal.furnitureDark, mx, room.floor - 84, 20, 16);
  r(ctx, pal.trim, mx + 6, room.floor - 92, 8, 10);
  // tall specimen tank
  const tx = room.x + room.w - 104;
  r(ctx, pal.furnitureDark, tx, room.y + 28, 80, room.h - 68);
  hl(ctx, tx, room.y + 28, 80, 4);
  r(ctx, pal.accent, tx + 10, room.y + 44, 60, room.h - 108);
  for (let b = 0; b < 6; b++) hl(ctx, tx + 16 + rng.int(0, 44), room.y + 56 + rng.int(0, room.h - 140), 6, 6, 0.4);
  disc(ctx, pal.glow, tx + 40, room.y + room.h * 0.42, 14); // the specimen??
  r(ctx, pal.glow, tx + 34, room.y + room.h * 0.42 + 12, 12, 16); // ...with a tail
  for (let ry = room.y + 40; ry < room.y + room.h - 60; ry += 40) r(ctx, pal.trim, tx - 4, ry, 4, 8); // rivets
  // wall screen + periodic-ish poster
  wallScreen(ctx, pal, room.x + 24, room.y + 28, room.w * 0.26, 52, rng);
  const px = room.x + room.w * 0.44;
  r(ctx, pal.trim, px - 4, room.y + 24, 80, 56);
  r(ctx, '#e8e2d0', px, room.y + 28, 72, 48);
  for (let gy = 0; gy < 3; gy++)
    for (let gx = 0; gx < 6; gx++)
      if (rng.chance(0.8)) r(ctx, [pal.accent, pal.glow, pal.furniture][rng.int(0, 2)], px + 4 + gx * 12, room.y + 32 + gy * 14, 8, 10);
  // hanging cables + stool
  r(ctx, pal.trim, room.x + room.w * 0.35, room.y, 4, 44);
  r(ctx, pal.furnitureDark, room.x + bw + 40, room.floor - 36, 6, 36);
  r(ctx, pal.furniture, room.x + bw + 28, room.floor - 44, 30, 8);
  // overhead pipe run feeding the specimen tank
  r(ctx, pal.trim, room.x + 12, room.y + 10, room.w - 24, 8);
  r(ctx, pal.trim, tx + 34, room.y + 18, 10, 12); // drop into the tank
  for (const vx of [room.x + room.w * 0.24, room.x + room.w * 0.58]) {
    r(ctx, pal.furnitureDark, vx - 3, room.y + 8, 14, 12);
    disc(ctx, '#a8552f', vx + 4, room.y + 14, 6); // valve wheel
  }
  // hanging monitor cluster over the middle of the room
  if (room.w > 500) {
    const hmx = room.x + room.w * 0.34;
    r(ctx, pal.trim, hmx + 26, room.y + 18, 4, 34); // arm
    wallScreen(ctx, pal, hmx, room.y + 56, Math.min(150, room.w * 0.18), 44, rng);
  }
  // glowing canister rack beside the tank
  const crx = tx - 56;
  r(ctx, pal.furnitureDark, crx - 4, room.floor - 56, 52, 56);
  for (let i = 0; i < 3; i++) {
    r(ctx, pal.glow, crx + 2 + i * 15, room.floor - 48, 11, 40);
    hl(ctx, crx + 2 + i * 15, room.floor - 48, 3, 40, 0.3);
  }
  halo(ctx, pal.glow, crx - 8, room.floor - 60, 60, 20, 0.12);
  // floor cable snake bench → tank
  ctx.globalAlpha = 0.55;
  r(ctx, pal.furnitureDark, room.x + bw + 16, room.floor - 4, tx - room.x - bw - 16, 4);
  r(ctx, pal.furnitureDark, room.x + bw + 60, room.floor - 8, 44, 4);
  ctx.globalAlpha = 1;
  // slow bubbles in the specimen tank (the specimen is alive, after all)
  fx(ctx, { kind: 'bubble', x: tx + 12, y: room.y + 48, w: 56, h: room.h - 116, color: '#dff3ff', n: 3, speed: 0.5 });
};

export const commandP: Painter = (ctx, room, pal, rng) => {
  // big world-map screen: grid, blobby continents, flight paths, blips
  const mw = room.w * 0.4;
  const mh = room.h * 0.42;
  const mx = room.x + 28;
  const my = room.y + 32;
  r(ctx, pal.furnitureDark, mx - 8, my - 8, mw + 16, mh + 16);
  r(ctx, '#0d1826', mx, my, mw, mh);
  ctx.globalAlpha = 0.18;
  for (let gx = mx + 20; gx < mx + mw; gx += 24) r(ctx, pal.glow, gx, my, 1, mh);
  for (let gy = my + 16; gy < my + mh; gy += 24) r(ctx, pal.glow, mx, gy, mw, 1);
  ctx.globalAlpha = 1;
  for (const [cx, cy, s] of [[0.2, 0.35, 1], [0.28, 0.7, 0.7], [0.52, 0.3, 0.8], [0.56, 0.62, 0.9], [0.8, 0.4, 1.1], [0.86, 0.78, 0.5]]) {
    const bx = mx + mw * cx;
    const by = my + mh * cy;
    const rad = Math.min(mw, mh) * 0.11 * s;
    ctx.globalAlpha = 0.75;
    disc(ctx, pal.accent, bx, by, rad);
    disc(ctx, pal.accent, bx + rad * 0.8, by + rad * 0.3, rad * 0.7);
    disc(ctx, pal.accent, bx - rad * 0.6, by + rad * 0.5, rad * 0.6);
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 0.8;
  for (let k = 0; k < 10; k++) r(ctx, '#ffd166', mx + mw * (0.2 + k * 0.06), my + mh * (0.35 - Math.sin(k / 3) * 0.12), 4, 2); // flight path
  ctx.globalAlpha = 1;
  disc(ctx, '#ff5555', mx + mw * 0.8, my + mh * 0.4, 4); // target
  ring(ctx, '#ff5555', mx + mw * 0.8, my + mh * 0.4, 12, 2);
  fx(ctx, { kind: 'blink', x: mx + mw * 0.8 - 4, y: my + mh * 0.4 - 4, w: 8, h: 8, color: '#ff5555', speed: 1.2 });
  fx(ctx, { kind: 'flicker', x: mx, y: my, w: mw, h: mh, color: pal.glow });
  halo(ctx, pal.accent, mx, my, mw, mh, 0.08);
  // COMMAND header over the map
  const hw = pixelText(ctx, pal.glow, 'COMMAND', 0, -999, 3);
  pixelText(ctx, pal.glow, 'COMMAND', mx + mw / 2 - hw / 2, my - 4 - 15 - 4, 3);
  // radar
  const rx = room.x + room.w * 0.56;
  const rs = Math.min(110, room.h * 0.3);
  r(ctx, pal.furnitureDark, rx - 6, room.y + 24, rs + 12, rs + 12);
  r(ctx, '#0d1a12', rx, room.y + 30, rs, rs);
  ctx.globalAlpha = 0.5;
  ring(ctx, '#5dff9a', rx + rs / 2, room.y + 30 + rs / 2, rs * 0.42, 2);
  ring(ctx, '#5dff9a', rx + rs / 2, room.y + 30 + rs / 2, rs * 0.26, 2);
  ring(ctx, '#5dff9a', rx + rs / 2, room.y + 30 + rs / 2, rs * 0.1, 2);
  ctx.globalAlpha = 1;
  r(ctx, '#5dff9a', rx + rs / 2, room.y + 34, 3, rs / 2 - 4); // sweep
  disc(ctx, '#ffd166', rx + rs * 0.7, room.y + 30 + rs * 0.3, 4); // bogey
  halo(ctx, '#5dff9a', rx, room.y + 30, rs, rs, 0.08);
  // status screens
  for (let sx = rx + rs + 28; sx < room.x + room.w - 80; sx += 92) {
    wallScreen(ctx, pal, sx, room.y + 28, 72, 48, rng);
  }
  // world clocks row
  const clkY = my + mh + 40;
  if (clkY < room.floor - 140) {
    const nClk = Math.max(3, Math.min(6, Math.floor(room.w / 140)));
    for (let i = 0; i < nClk; i++) {
      const cx = room.x + 60 + ((room.w - 120) * (i + 0.5)) / nClk;
      disc(ctx, pal.trim, cx, clkY, 18);
      disc(ctx, '#eef2f5', cx, clkY, 14);
      const ang = (i * 1.7) % (Math.PI * 2);
      r(ctx, '#14181d', cx - 1, clkY - 10, 2, 10);
      r(ctx, '#14181d', cx + Math.cos(ang) * 6 - 1, clkY + Math.sin(ang) * 6 - 1, 3, 3);
      r(ctx, pal.furnitureDark, cx - 18, clkY + 22, 36, 8);
      r(ctx, pal.glow, cx - 12, clkY + 24, 24, 4);
    }
  }
  // red alert beacon
  const bcx = room.x + room.w - 46;
  r(ctx, pal.furnitureDark, bcx - 10, room.y + 8, 20, 6);
  r(ctx, '#ff3b3b', bcx - 7, room.y + 14, 14, 12);
  fx(ctx, { kind: 'blink', x: bcx - 7, y: room.y + 14, w: 14, h: 12, color: '#ff3b3b', speed: 0.9 });
  halo(ctx, '#ff5555', bcx - 20, room.y + 8, 40, 30, 0.12);
  // holo-globe over the centre station
  const gx = room.x + room.w * 0.5;
  const gy = room.floor - 150;
  if (gy > clkY + 40 || clkY >= room.floor - 140) {
    ctx.globalAlpha = 0.55;
    ring(ctx, pal.glow, gx, gy, 34, 3);
    ctx.globalAlpha = 0.3;
    disc(ctx, pal.accent, gx, gy, 32);
    ctx.globalAlpha = 0.6;
    r(ctx, pal.glow, gx - 34, gy - 1, 68, 2); // equator
    r(ctx, pal.glow, gx - 1, gy - 34, 2, 68); // meridian
    r(ctx, pal.glow, gx - 18, gy - 30, 2, 60);
    r(ctx, pal.glow, gx + 16, gy - 30, 2, 60);
    ctx.globalAlpha = 0.25;
    r(ctx, pal.glow, gx - 24, gy + 36, 48, room.floor - 56 - gy - 36); // projector beam
    ctx.globalAlpha = 1;
    halo(ctx, pal.glow, gx - 44, gy - 44, 88, 88, 0.12);
    fx(ctx, { kind: 'sparkle', x: gx - 30, y: gy - 30, w: 60, h: 60, color: pal.glow, n: 3, speed: 1 });
  }
  // console desks with operators + glowing keyboards
  r(ctx, pal.furniture, room.x + 24, room.floor - 56, room.w - 48, 10);
  hl(ctx, room.x + 24, room.floor - 56, room.w - 48, 4);
  r(ctx, pal.furnitureDark, room.x + 24, room.floor - 46, room.w - 48, 8);
  const shirts = [pal.accent, '#e86a5a', '#7fc95c', '#ffd166'];
  let k = 0;
  for (let cx = room.x + 40; cx < room.x + room.w - 68; cx += 80, k++) {
    r(ctx, pal.furnitureDark, cx, room.floor - 38, 8, 38);
    r(ctx, '#0d1117', cx + 14, room.floor - 84, 36, 26); // desk monitor
    r(ctx, pal.glow, cx + 18, room.floor - 80, 14 + (k % 3) * 4, 4);
    r(ctx, pal.accent, cx + 18, room.floor - 72, 20, 3);
    r(ctx, pal.furnitureDark, cx + 30, room.floor - 58, 4, 4);
    r(ctx, pal.accent, cx + 16, room.floor - 52, 32, 5);
    halo(ctx, pal.accent, cx + 12, room.floor - 62, 40, 12, 0.1);
    if (k % 2 === 0) {
      // operator seen from behind: head + headset over the chair
      const ox = cx + 32;
      r(ctx, shirts[(k / 2) % shirts.length], ox - 12, room.floor - 46, 24, 18);
      r(ctx, ['#3a2a1c', '#14181d', '#a0522d'][k % 3], ox - 8, room.floor - 62, 16, 16);
      r(ctx, '#2c3138', ox - 10, room.floor - 66, 20, 3); // headset band
      r(ctx, '#2c3138', ox + 8, room.floor - 58, 4, 6);
    }
    r(ctx, pal.furnitureDark, cx + 20, room.floor - 30, 24, 22); // chair back
    r(ctx, pal.furniture, cx + 16, room.floor - 10, 32, 5);
    disc(ctx, pal.furnitureDark, cx + 24, room.floor - 4, 4);
    disc(ctx, pal.furnitureDark, cx + 40, room.floor - 4, 4);
  }
  // red phone (direct line to HQ) on the end of the desk
  const phx = room.x + room.w - 64;
  r(ctx, '#8e2f3c', phx, room.floor - 66, 30, 10);
  disc(ctx, '#8e2f3c', phx + 4, room.floor - 68, 5);
  disc(ctx, '#8e2f3c', phx + 26, room.floor - 68, 5);
  sh(ctx, room.x + 20, room.floor - 4, room.w - 40, 4, 0.3); // cable cover
};

export const vaultP: Painter = (ctx, room, pal, rng) => {
  // massive door: ring, spokes, hub, rim bolts
  const cx = room.x + room.w * 0.3;
  const cy = room.y + room.h * 0.48;
  const rad = Math.min(room.h, room.w) * 0.3;
  disc(ctx, pal.trim, cx, cy, rad);
  hl(ctx, cx - rad, cy - rad, rad * 2, 6);
  disc(ctx, pal.furnitureDark, cx, cy, rad - 12);
  r(ctx, pal.trim, cx - rad * 0.55, cy - 4, rad * 1.1, 8); // spokes
  r(ctx, pal.trim, cx - 4, cy - rad * 0.55, 8, rad * 1.1);
  disc(ctx, pal.accent, cx, cy, 12); // hub
  hl(ctx, cx - 10, cy - 10, 20, 4);
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    disc(ctx, pal.glow, cx + Math.cos(ang) * (rad - 5), cy + Math.sin(ang) * (rad - 5), 3); // rim bolts
  }
  // laser tripwires (breathing menace)
  ctx.globalAlpha = 0.4;
  r(ctx, '#ff5555', cx + rad + 12, room.floor - 60, room.w - (cx - room.x) - rad - 30, 2);
  r(ctx, '#ff5555', cx + rad + 30, room.floor - 30, room.w - (cx - room.x) - rad - 48, 2);
  r(ctx, '#ff5555', cx + rad + 20, room.floor - 96, room.w - (cx - room.x) - rad - 40, 2);
  ctx.globalAlpha = 1;
  fx(ctx, { kind: 'glow', x: cx + rad + 12, y: room.floor - 98, w: room.w - (cx - room.x) - rad - 30, h: 72, color: '#ff5555', a: 0.1 });
  // security camera with live tally light
  const camx = room.x + room.w - 40;
  r(ctx, pal.trim, camx + 10, room.y + 12, 4, 10);
  r(ctx, pal.furnitureDark, camx, room.y + 22, 24, 14);
  disc(ctx, '#ff5555', camx + 4, room.y + 29, 3);
  fx(ctx, { kind: 'blink', x: camx + 1, y: room.y + 26, w: 6, h: 6, color: '#ff5555', speed: 0.7 });
  // safe-deposit box wall filling the upper right
  if (room.h > 380) {
    const dbx = cx + rad + 40;
    const dbw = room.x + room.w - dbx - 60;
    if (dbw > 90) {
      const cols = Math.floor(dbw / 34);
      const rows = Math.floor((cy - 60 - room.y - 20) / 26);
      r(ctx, pal.furnitureDark, dbx - 6, room.y + 18, cols * 34 + 12, rows * 26 + 12);
      for (let by = 0; by < rows; by++) {
        for (let bx2 = 0; bx2 < cols; bx2++) {
          r(ctx, pal.furniture, dbx + bx2 * 34, room.y + 24 + by * 26, 28, 20);
          hl(ctx, dbx + bx2 * 34, room.y + 24 + by * 26, 28, 3, 0.2);
          disc(ctx, pal.trim, dbx + bx2 * 34 + 14, room.y + 34 + by * 26, 4); // dial
        }
      }
      // one box left ajar, glowing inside
      r(ctx, '#14181d', dbx + 34, room.y + 24 + 26, 28, 20);
      r(ctx, pal.glow, dbx + 38, room.y + 30 + 26, 10, 8);
    }
  }
  // keypad
  r(ctx, pal.furnitureDark, cx + rad + 16, cy - 20, 24, 40);
  r(ctx, pal.glow, cx + rad + 20, cy - 16, 16, 10);
  halo(ctx, pal.glow, cx + rad + 12, cy - 24, 32, 20);
  for (let ky = 0; ky < 3; ky++)
    for (let kx = 0; kx < 2; kx++) r(ctx, pal.trim, cx + rad + 21 + kx * 8, cy + ky * 8, 5, 5);
  // treasure: gold pyramid + chest with spilling coins
  let gx = room.x + room.w * 0.6;
  for (let row = 0; row < 3; row++) {
    for (let g = 0; g < 3 - row; g++) {
      r(ctx, '#f5c542', gx + g * 28 + row * 14, room.floor - 12 - row * 12, 24, 12);
      hl(ctx, gx + g * 28 + row * 14, room.floor - 12 - row * 12, 24, 4);
    }
  }
  const chx = room.x + room.w - 84;
  shadow(ctx, chx, room.floor, 64);
  r(ctx, pal.furniture, chx, room.floor - 40, 64, 40);
  r(ctx, pal.trim, chx, room.floor - 46, 64, 10);
  r(ctx, pal.glow, chx + 27, room.floor - 30, 12, 14); // lock
  for (let i = 0; i < 4; i++) disc(ctx, '#f5c542', chx + 10 + rng.int(0, 44), room.floor - 50 + rng.int(0, 6), 4); // coins
};

/** Off-road utility truck facing left: tall cabin, roof rack, spare wheel,
 * bull bar, chunky treaded tyres. `w` sets the scale. */
function truck(ctx: Ctx, pal: { accent: string; furniture: string; furnitureDark: string; trim: string; glow: string }, x: number, floor: number, w: number) {
  const k = w / 400;
  const tyre = 38 * k;
  const bodyY = floor - tyre * 2 - 4 * k;
  shadow(ctx, x - 10, floor, w + 20);
  sh(ctx, x, floor - 8, w, 8, 0.3);
  // lower body + fenders
  r(ctx, pal.furniture, x + 10 * k, bodyY, w - 20 * k, 70 * k);
  r(ctx, pal.furnitureDark, x + 10 * k, bodyY + 52 * k, w - 20 * k, 18 * k); // rocker
  hl(ctx, x + 10 * k, bodyY, w - 20 * k, 6 * k, 0.25);
  // cabin
  const cabX = x + 70 * k;
  const cabW = 190 * k;
  const cabY = bodyY - 70 * k;
  r(ctx, pal.furniture, cabX, cabY, cabW, 72 * k);
  hl(ctx, cabX, cabY, cabW, 5 * k, 0.25);
  r(ctx, '#bfe3f0', cabX - 26 * k, cabY + 10 * k, 34 * k, 56 * k); // sloped windshield
  r(ctx, pal.furniture, cabX - 34 * k, cabY + 50 * k, 40 * k, 22 * k);
  r(ctx, '#9fcadc', cabX + 12 * k, cabY + 10 * k, 78 * k, 44 * k); // side windows
  r(ctx, '#9fcadc', cabX + 100 * k, cabY + 10 * k, 78 * k, 44 * k);
  hl(ctx, cabX + 16 * k, cabY + 12 * k, 12 * k, 38 * k, 0.45);
  hl(ctx, cabX + 104 * k, cabY + 12 * k, 12 * k, 38 * k, 0.45);
  r(ctx, pal.furnitureDark, cabX + 92 * k, cabY + 6 * k, 6 * k, 120 * k); // door seam
  r(ctx, pal.trim, cabX + 72 * k, bodyY + 10 * k, 14 * k, 5 * k); // handles
  r(ctx, pal.trim, cabX + 160 * k, bodyY + 10 * k, 14 * k, 5 * k);
  r(ctx, pal.accent, x + 10 * k, bodyY + 26 * k, w - 20 * k, 8 * k); // racing stripe
  // roof rack with gear
  r(ctx, '#2c3138', cabX - 4 * k, cabY - 10 * k, cabW + 8 * k, 6 * k);
  for (let i = 0; i < 4; i++) r(ctx, '#2c3138', cabX + i * 60 * k, cabY - 10 * k, 5 * k, 10 * k);
  r(ctx, '#5a3a22', cabX + 10 * k, cabY - 30 * k, 54 * k, 20 * k); // crate
  hl(ctx, cabX + 10 * k, cabY - 30 * k, 54 * k, 4 * k, 0.2);
  r(ctx, '#e8c46f', cabX + 74 * k, cabY - 22 * k, 110 * k, 12 * k); // surfboard
  r(ctx, '#e63946', cabX + 74 * k, cabY - 18 * k, 110 * k, 3 * k);
  // bull bar + headlight
  r(ctx, '#2c3138', x - 4 * k, bodyY + 6 * k, 12 * k, 54 * k);
  r(ctx, '#2c3138', x - 4 * k, bodyY + 18 * k, 26 * k, 6 * k);
  r(ctx, '#fff3c2', x + 12 * k, bodyY + 6 * k, 16 * k, 14 * k);
  halo(ctx, '#fff3c2', x - 30 * k, bodyY - 4 * k, 40 * k, 34 * k, 0.16);
  r(ctx, '#e63946', x + w - 16 * k, bodyY + 6 * k, 8 * k, 16 * k); // tail light
  // spare wheel on the back
  disc(ctx, '#14181d', x + w + 6 * k, bodyY + 26 * k, 26 * k);
  disc(ctx, pal.trim, x + w + 6 * k, bodyY + 26 * k, 10 * k);
  // wheel arches + treaded tyres
  for (const wx of [x + 80 * k, x + w - 80 * k]) {
    disc(ctx, '#14181d', wx, floor - tyre, tyre + 7 * k); // arch shadow
    disc(ctx, '#1d2126', wx, floor - tyre, tyre);
    for (let t = 0; t < 16; t++) {
      const a = (t / 16) * Math.PI * 2;
      r(ctx, '#2f353c', wx + Math.cos(a) * (tyre - 5 * k) - 3 * k, floor - tyre + Math.sin(a) * (tyre - 5 * k) - 3 * k, 6 * k, 6 * k);
    }
    disc(ctx, pal.trim, wx, floor - tyre, tyre * 0.45);
    disc(ctx, pal.furnitureDark, wx, floor - tyre, tyre * 0.18);
    hl(ctx, wx - tyre * 0.4, floor - tyre - tyre * 0.4, tyre * 0.3, 4 * k, 0.4);
  }
}

export const garageP: Painter = (ctx, room, pal, rng) => {
  // segmented roll-up bay door with window slits
  const dw = 44;
  r(ctx, pal.trim, room.x, room.y + 12, dw, room.h - 16);
  for (let y = room.y + 28; y < room.floor; y += 30) {
    sh(ctx, room.x + 4, y, dw - 8, 4, 0.4);
    hl(ctx, room.x + 4, y + 4, dw - 8, 2, 0.2);
    if (y < room.y + 80) r(ctx, '#bfe3f0', room.x + 10, y + 10, dw - 20, 10);
  }
  // hazard stripes on the floor at the door
  for (let i = 0; i < 6; i++) r(ctx, i % 2 ? '#14181d' : '#ffd166', room.x + dw + i * 12, room.floor - 6, 12, 6);
  // the utility truck
  const vw = Math.min(480, room.w * 0.46);
  const vx = room.x + dw + 70;
  truck(ctx, pal, vx, room.floor, vw);
  sh(ctx, vx + vw * 0.4, room.floor - 6, 60, 6, 0.25); // oil stain
  // floor jack + mechanic
  const mx = vx + vw + 70;
  r(ctx, '#e63946', mx + 20, room.floor - 14, 50, 10);
  r(ctx, '#e63946', mx + 60, room.floor - 30, 6, 18);
  disc(ctx, '#14181d', mx + 26, room.floor - 4, 4);
  disc(ctx, '#14181d', mx + 64, room.floor - 4, 4);
  figure(ctx, mx, room.floor, '#3a5f8a', 'stand', '#c68642', '#14181d');
  r(ctx, '#9aa5b1', mx + 10, room.floor - 34, 12, 4); // wrench in hand
  // rolling tool chest
  const tcx = room.x + room.w - 150;
  shadow(ctx, tcx, room.floor, 90);
  r(ctx, '#c0392b', tcx, room.floor - 120, 90, 112);
  hl(ctx, tcx, room.floor - 120, 90, 5, 0.25);
  for (let d = 0; d < 6; d++) {
    r(ctx, '#a02d22', tcx + 6, room.floor - 112 + d * 17, 78, 13);
    r(ctx, '#d8dde2', tcx + 30, room.floor - 108 + d * 17, 30, 3);
  }
  disc(ctx, '#14181d', tcx + 12, room.floor - 4, 5);
  disc(ctx, '#14181d', tcx + 78, room.floor - 4, 5);
  r(ctx, '#9aa5b1', tcx + 14, room.floor - 128, 26, 8); // tools on top
  r(ctx, '#ffd166', tcx + 52, room.floor - 132, 16, 12); // drill
  // tyre stack + oil drums
  const tsx = tcx - 70;
  for (let t = 0; t < 4; t++) {
    r(ctx, '#1d2126', tsx, room.floor - 18 - t * 18, 50, 18);
    sh(ctx, tsx, room.floor - 4 - t * 18, 50, 4, 0.3);
    r(ctx, '#2f353c', tsx + 4, room.floor - 14 - t * 18, 42, 3);
  }
  if (room.w > 1100) {
    barrel(ctx, pal, tsx - 60, room.floor);
    barrel(ctx, pal, tsx - 100, room.floor);
  }
  // hydraulic lift with a second car up on the platform (6-wide bays only)
  if (room.w > 1100) {
    const lx = room.x + room.w * 0.52;
    const lw = Math.min(260, room.w * 0.22);
    const ly = room.y + room.h * 0.4;
    r(ctx, pal.trim, lx, ly, 12, room.floor - ly);
    r(ctx, pal.trim, lx + lw - 12, ly, 12, room.floor - ly);
    r(ctx, '#e8c46f', lx - 6, ly - 8, lw + 12, 10);
    sh(ctx, lx - 6, ly + 2, lw + 12, 4, 0.3);
    truck(ctx, { ...pal, furniture: '#5a8fb0', accent: '#ffd166' }, lx + lw * 0.08, ly - 8, lw * 0.78);
  }
  // pegboard tool wall filling the upper-right
  const pgw = Math.min(220, room.w * 0.2);
  const pgx = room.x + room.w - pgw - 40;
  const pgy = room.y + 30;
  r(ctx, '#c9a26b', pgx, pgy, pgw, 120);
  hl(ctx, pgx, pgy, pgw, 4);
  ctx.globalAlpha = 0.3;
  for (let hy = pgy + 10; hy < pgy + 114; hy += 12)
    for (let hx = pgx + 8; hx < pgx + pgw - 6; hx += 12) r(ctx, '#3a2a1c', hx, hy, 3, 3);
  ctx.globalAlpha = 1;
  // wrenches in size order
  for (let i = 0; i < 5; i++) {
    r(ctx, '#9aa5b1', pgx + 12 + i * 12, pgy + 14, 5, 26 + i * 6);
    r(ctx, '#9aa5b1', pgx + 10 + i * 12, pgy + 10, 9, 6);
  }
  r(ctx, '#e63946', pgx + pgw * 0.48, pgy + 14, 24, 9); // hammer
  r(ctx, '#5a3a22', pgx + pgw * 0.48 + 9, pgy + 23, 6, 34);
  disc(ctx, '#ffd166', pgx + pgw * 0.78, pgy + 34, 16); // hose coil
  disc(ctx, '#c9a26b', pgx + pgw * 0.78, pgy + 34, 8);
  r(ctx, '#2a9d4f', pgx + 14, pgy + 82, 34, 26); // saw
  r(ctx, '#d8dde2', pgx + 48, pgy + 88, 50, 14);
  r(ctx, '#e8c46f', pgx + pgw * 0.55, pgy + 96, pgw * 0.38, 10); // spirit level
  r(ctx, '#7fc95c', pgx + pgw * 0.55 + pgw * 0.17, pgy + 98, 8, 6);
  // chain hoist dangling an engine block
  const chx = vx + vw * 0.6;
  const chB = room.y + Math.min(room.h * 0.26, room.floor - room.y - vw * 0.5 - 70);
  r(ctx, '#2c3138', chx - 30, room.y + 8, 60, 8); // trolley
  for (let cy = room.y + 16; cy < chB; cy += 8) r(ctx, pal.trim, chx - 2, cy, 5, 5);
  r(ctx, '#ffd166', chx - 6, chB, 12, 8); // hook block
  r(ctx, '#5a6470', chx - 26, chB + 14, 52, 34); // engine
  r(ctx, '#5a6470', chx - 14, chB + 6, 28, 10);
  for (let f = 0; f < 4; f++) r(ctx, '#46505b', chx - 22 + f * 12, chB + 18, 6, 24); // fins
  hl(ctx, chx - 26, chB + 14, 52, 5, 0.2);
  // GARAGE sign over the bay door
  pixelText(ctx, '#ffd166', 'GARAGE', room.x + dw + 20, room.y + 24, 4);
  // parking bay lines
  ctx.globalAlpha = 0.5;
  r(ctx, '#e8c46f', vx - 30, room.floor - 4, 10, 4);
  r(ctx, '#e8c46f', vx + vw + 36, room.floor - 4, 10, 4);
  ctx.globalAlpha = 1;
  void rng;
};

export const racegarageP: Painter = (ctx, room, pal) => {
  // checkered banner along the ceiling
  for (let x = room.x; x < room.x + room.w - 12; x += 16) {
    r(ctx, (x / 16) % 2 < 1 ? '#eef2f5' : '#14181d', x, room.y + 6, 16, 10);
  }
  // the race car: low, sleek, numbered
  const vw = Math.min(480, room.w * 0.5);
  const vx = room.x + room.w * 0.16;
  shadow(ctx, vx, room.floor, vw);
  r(ctx, '#e8342a', vx + vw * 0.3, room.floor - 58, vw * 0.34, 20); // cockpit hump
  r(ctx, '#bfe3f0', vx + vw * 0.36, room.floor - 54, vw * 0.14, 12); // canopy
  hl(ctx, vx + vw * 0.37, room.floor - 52, 6, 8, 0.5);
  r(ctx, '#e8342a', vx, room.floor - 40, vw, 24); // low body
  hl(ctx, vx, room.floor - 40, vw, 5);
  r(ctx, '#eef2f5', vx + vw * 0.12, room.floor - 38, vw * 0.12, 18); // number roundel
  r(ctx, '#14181d', vx + vw * 0.15, room.floor - 34, 6, 10); // the "7"
  r(ctx, '#14181d', vx + vw * 0.15, room.floor - 34, 10, 4);
  r(ctx, '#ffd166', vx, room.floor - 30, vw, 4); // sponsor stripe
  // big rear spoiler
  r(ctx, '#14181d', vx + vw - 14, room.floor - 66, 8, 28);
  r(ctx, '#e8342a', vx + vw - 26, room.floor - 70, 34, 8);
  hl(ctx, vx + vw - 26, room.floor - 70, 34, 3);
  // front wing
  r(ctx, '#14181d', vx - 10, room.floor - 22, 24, 6);
  for (const wx of [vx + 40, vx + vw - 84]) {
    disc(ctx, '#14181d', wx + 20, room.floor - 14, 17); // slick tire
    disc(ctx, '#f5c542', wx + 20, room.floor - 14, 7); // gold rim
  }
  // pit board + timing screen
  const pbx = room.x + room.w - 70;
  r(ctx, pal.furnitureDark, pbx, room.floor - 80, 6, 80);
  r(ctx, '#14181d', pbx - 24, room.floor - 104, 54, 28);
  r(ctx, '#ffd166', pbx - 18, room.floor - 98, 18, 8); // "BOX"
  r(ctx, '#ffd166', pbx - 18, room.floor - 86, 18, 6);
  r(ctx, pal.glow, pbx + 6, room.floor - 98, 18, 16); // timing
  // rolling tool chest + fuel cans + trophy
  const tcx = room.x + room.w * 0.72;
  shadow(ctx, tcx, room.floor, 56);
  r(ctx, '#e8342a', tcx, room.floor - 64, 56, 60);
  hl(ctx, tcx, room.floor - 64, 56, 4);
  for (let d = 0; d < 4; d++) {
    sh(ctx, tcx + 4, room.floor - 56 + d * 13, 48, 2, 0.4);
    r(ctx, pal.trim, tcx + 24, room.floor - 61 + d * 13, 10, 3);
  }
  disc(ctx, '#14181d', tcx + 12, room.floor - 3, 4);
  disc(ctx, '#14181d', tcx + 44, room.floor - 3, 4);
  r(ctx, '#e86a5a', room.x + 14, room.floor - 30, 18, 30); // fuel cans
  r(ctx, '#e86a5a', room.x + 36, room.floor - 24, 16, 24);
  r(ctx, pal.trim, room.x + 18, room.floor - 36, 8, 6);
  r(ctx, '#f5c542', tcx + 18, room.floor - 82, 16, 14); // trophy cup
  r(ctx, '#f5c542', tcx + 22, room.floor - 68, 8, 6);
  halo(ctx, '#f5c542', tcx + 12, room.floor - 86, 28, 20, 0.18);
  // overhead pit gantry: truss, work lights, dangling air hoses
  const gy = room.y + room.h * 0.3;
  r(ctx, '#3a3f45', room.x + 24, gy, room.w - 48, 10);
  ctx.globalAlpha = 0.5;
  for (let gx = room.x + 34; gx < room.x + room.w - 40; gx += 26) {
    r(ctx, '#5a6470', gx, gy + 2, 3, 6); // truss lattice
  }
  ctx.globalAlpha = 1;
  r(ctx, '#3a3f45', room.x + 40, gy + 10, 8, room.floor - gy - 10); // legs
  r(ctx, '#3a3f45', room.x + room.w - 52, gy + 10, 8, room.floor - gy - 10);
  for (let lx2 = room.x + room.w * 0.2; lx2 < room.x + room.w - 60; lx2 += room.w * 0.2) {
    r(ctx, '#fff3c2', lx2, gy + 10, 16, 6); // work lights
    halo(ctx, '#fff3c2', lx2 - 8, gy + 16, 32, 26, 0.12);
  }
  for (const hx of [vx - 24, vx + vw + 30]) { // air hoses at the car's corners
    r(ctx, '#e86a5a', hx, gy + 10, 4, room.h * 0.22);
    r(ctx, '#3a3f45', hx - 3, gy + 10 + room.h * 0.22, 10, 10); // wrench head
  }
  // hanging timing board on the gantry
  const tbx = room.x + room.w * 0.5 - 45;
  r(ctx, '#14181d', tbx, gy - 44, 90, 40);
  r(ctx, pal.trim, tbx - 3, gy - 47, 96, 3);
  r(ctx, '#ffd166', tbx + 8, gy - 36, 26, 10); // "LAP"
  r(ctx, pal.glow, tbx + 44, gy - 36, 38, 10); // time digits
  r(ctx, '#ff5555', tbx + 8, gy - 20, 74, 8); // sector bar
  fx(ctx, { kind: 'blink', x: tbx + 44, y: gy - 36, w: 38, h: 10, color: pal.glow, speed: 1.8 });
  // tire wall behind the fuel cans
  for (let col = 0; col < 2; col++) {
    for (let t2 = 0; t2 < 3 - col; t2++) {
      r(ctx, '#14181d', room.x + 58 + col * 40, room.floor - 16 - t2 * 16, 36, 16);
      disc(ctx, '#5a6470', room.x + 76 + col * 40, room.floor - 8 - t2 * 16, 6);
    }
  }
};

/** Elevator shaft segment: guide rails, landing marks and a floor indicator.
 * The CAB is not painted here — one live car per shaft (render/elevators.ts)
 * travels through every stacked segment, carrying residents. */
export const elevatorP: Painter = (ctx, room, pal) => {
  // back wall: recessed shaft with a darker core
  sh(ctx, room.x + 28, room.y, room.w - 56, room.h, 0.22);
  // guide rails with brackets
  for (const rx of [room.x + 12, room.x + room.w - 20]) {
    r(ctx, pal.trim, rx, room.y, 8, room.h);
    hl(ctx, rx, room.y, 2, room.h, 0.25);
    for (let ry = room.y + 20; ry < room.y + room.h; ry += 48) r(ctx, pal.furnitureDark, rx + 2, ry, 4, 8);
  }
  // landing marks on every row's floor line (hazard edge)
  for (let fy = room.floor; fy > room.y + 100; fy -= 256) {
    for (let i = 0; i < 8; i++) r(ctx, i % 2 ? '#14181d' : '#ffd166', room.x + 28 + i * ((room.w - 56) / 8), fy - 4, (room.w - 56) / 8, 4);
  }
  // floor indicator lights (only the top segment's survives the shaft merge)
  r(ctx, pal.furnitureDark, room.x + room.w / 2 - 22, room.y + 4, 44, 14);
  for (let i = 0; i < 3; i++) {
    r(ctx, i === 1 ? pal.glow : pal.trim, room.x + room.w / 2 - 16 + i * 12, room.y + 7, 8, 8);
  }
  halo(ctx, pal.glow, room.x + room.w / 2 - 20, room.y + 2, 40, 16, 0.12);
};

export const siloP: Painter = (ctx, room, pal) => {
  const cx = room.x + room.w * 0.42;
  const bodyW = Math.min(150, room.w * 0.34);
  const topY = room.y + 20;
  const bodyH = room.floor - topY - 60;
  // steam vents
  hl(ctx, room.x + 16, room.floor - 60, 16, 24, 0.14);
  hl(ctx, room.x + 36, room.floor - 80, 12, 32, 0.1);
  // rocket body: classic warm-white hull with theme-accent trim
  r(ctx, '#e8e2d0', cx - bodyW / 2, topY + 40, bodyW, bodyH);
  hl(ctx, cx - bodyW / 2, topY + 40, 12, bodyH, 0.35);
  sh(ctx, cx + bodyW / 2 - 14, topY + 40, 14, bodyH, 0.14); // rounded shading
  ctx.globalAlpha = 0.25;
  for (let py = topY + 68; py < topY + bodyH; py += 48) r(ctx, '#8a8474', cx - bodyW / 2 + 4, py, bodyW - 8, 4);
  ctx.globalAlpha = 1;
  for (let py = topY + 60; py < topY + bodyH - 10; py += 48) {
    r(ctx, pal.furnitureDark, cx - bodyW / 2 + 4, py, 4, 4);
    r(ctx, pal.furnitureDark, cx + bodyW / 2 - 8, py, 4, 4);
  }
  r(ctx, pal.accent, cx - bodyW / 2, topY + 40 + bodyH * 0.24, bodyW, 18);
  disc(ctx, pal.furnitureDark, cx, topY + 82, 18); // porthole rim
  disc(ctx, pal.glow, cx, topY + 82, 12);
  hl(ctx, cx - 6, topY + 76, 6, 6, 0.5);
  // nose cone
  r(ctx, pal.accent, cx - bodyW / 2 + 12, topY + 16, bodyW - 24, 24);
  r(ctx, pal.accent, cx - 16, topY, 32, 16);
  hl(ctx, cx - 16, topY, 32, 4);
  // fins
  r(ctx, pal.accent, cx - bodyW / 2 - 24, room.floor - 104, 24, 48);
  r(ctx, pal.accent, cx + bodyW / 2, room.floor - 104, 24, 48);
  sh(ctx, cx - bodyW / 2 - 24, room.floor - 68, 24, 12, 0.2);
  // engine bell + glow
  r(ctx, pal.furnitureDark, cx - 24, room.floor - 56, 48, 24);
  r(ctx, pal.furnitureDark, cx - 32, room.floor - 36, 64, 12);
  r(ctx, '#ffd166', cx - 16, room.floor - 24, 32, 12);
  halo(ctx, '#ffd166', cx - 32, room.floor - 24, 64, 20, 0.25);
  // launch pad
  r(ctx, pal.furnitureDark, cx - bodyW / 2 - 32, room.floor - 12, bodyW + 64, 12);
  // gantry tower with cross bracing + arm
  const gx = room.x + room.w - 52;
  r(ctx, pal.furnitureDark, gx, room.y + 24, 32, room.h - 56);
  ctx.globalAlpha = 0.5;
  for (let gy = room.y + 36; gy < room.y + room.h - 56; gy += 32) {
    r(ctx, pal.trim, gx + 2, gy, 28, 4);
  }
  ctx.globalAlpha = 1;
  r(ctx, pal.furniture, cx + bodyW / 2, topY + 88, gx - cx - bodyW / 2, 12);
  sh(ctx, cx + bodyW / 2, topY + 96, gx - cx - bodyW / 2, 4, 0.3);
  if (room.h > 600) {
    // second service arm + fuel line for the 3-row silo
    r(ctx, pal.furniture, cx + bodyW / 2, topY + bodyH * 0.62, gx - cx - bodyW / 2, 12);
    sh(ctx, cx + bodyW / 2, topY + bodyH * 0.62 + 8, gx - cx - bodyW / 2, 4, 0.3);
    r(ctx, '#e86a5a', cx + bodyW / 2 - 8, topY + bodyH * 0.42, 8, 8); // umbilical port
    r(ctx, '#e86a5a', cx + bodyW / 2, topY + bodyH * 0.42 + 2, (gx - cx - bodyW / 2) * 0.6, 5); // fuel hose
    r(ctx, '#e86a5a', cx + bodyW / 2 + (gx - cx - bodyW / 2) * 0.6, topY + bodyH * 0.42 + 2, 5, bodyH * 0.2);
  }
  // warning beacon on the gantry mast
  r(ctx, pal.furnitureDark, gx + 8, room.y + 12, 16, 12);
  r(ctx, '#ff5555', gx + 12, room.y + 4, 8, 8);
  halo(ctx, '#ff5555', gx + 4, room.y, 24, 18, 0.25);
  fx(ctx, { kind: 'blink', x: gx + 12, y: room.y + 4, w: 8, h: 8, color: '#ff5555' });
  // steam venting around the engine bell
  fx(ctx, { kind: 'bubble', x: cx - bodyW / 2 - 40, y: room.floor - 110, w: 44, h: 96, color: '#e8edf2', n: 3, speed: 0.35 });
  fx(ctx, { kind: 'bubble', x: cx + bodyW / 2 - 6, y: room.floor - 90, w: 40, h: 78, color: '#e8edf2', n: 2, speed: 0.3 });
  // hazard stripes + countdown console with the big red button
  for (let x = room.x + 4; x < room.x + room.w - 20; x += 28) {
    r(ctx, x % 56 < 28 ? pal.glow : pal.furnitureDark, x, room.floor - 6, 24, 6);
  }
  r(ctx, pal.furnitureDark, room.x + 12, room.floor - 52, 44, 44);
  r(ctx, '#0d1117', room.x + 18, room.floor - 46, 32, 16);
  r(ctx, '#ff5555', room.x + 22, room.floor - 42, 8, 8); // T-minus
  r(ctx, pal.glow, room.x + 34, room.floor - 42, 12, 8);
  disc(ctx, '#e8342a', room.x + 26, room.floor - 18, 7); // big red button (do not press)
  hl(ctx, room.x + 22, room.floor - 22, 4, 3, 0.5);
};

export const gemmineP: Painter = (ctx, room, pal, rng) => {
  // rough rock overlay on the walls
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < Math.floor(room.w / 30); i++) {
    r(ctx, '#2b2018', room.x + rng.int(0, room.w - 40), room.y + rng.int(0, room.h - 30), rng.int(20, 44), rng.int(12, 26));
  }
  ctx.globalAlpha = 1;
  // timber support frames
  for (let sx = room.x + 30; sx < room.x + room.w - 40; sx += 140) {
    r(ctx, '#8a5f3c', sx, room.y + 10, 12, room.h - 16);
    r(ctx, '#8a5f3c', sx + room.w > room.x + room.w ? 0 : sx + 96, room.y + 10, 12, room.h - 16);
    r(ctx, '#a8763e', sx - 8, room.y + 6, 128, 12); // lintel
    sh(ctx, sx - 8, room.y + 16, 128, 4, 0.3);
  }
  // glowing gem veins
  const gems = ['#7fd4ff', '#ff8fdc', '#a5ff9e', '#ffd166'];
  for (let i = 0; i < Math.floor(room.w / 60); i++) {
    const gx = room.x + rng.int(16, room.w - 30);
    const gy = room.y + rng.int(20, room.h - 40);
    const c = gems[rng.int(0, gems.length - 1)];
    r(ctx, c, gx, gy, 8, 14);
    r(ctx, c, gx - 5, gy + 5, 6, 8);
    r(ctx, c, gx + 9, gy + 3, 6, 9);
    hl(ctx, gx + 2, gy + 2, 3, 3, 0.6);
    halo(ctx, c, gx - 8, gy - 4, 28, 24, 0.15);
  }
  // rails + mine cart full of gems
  r(ctx, '#5a5f66', room.x, room.floor - 6, room.w, 3);
  for (let tx = room.x + 8; tx < room.x + room.w - 12; tx += 26) r(ctx, '#8a5f3c', tx, room.floor - 4, 14, 4);
  const cx = room.x + room.w * 0.4;
  shadow(ctx, cx, room.floor, 70);
  r(ctx, '#4a4f56', cx, room.floor - 44, 70, 34);
  hl(ctx, cx, room.floor - 44, 70, 4);
  disc(ctx, '#14181d', cx + 16, room.floor - 8, 8);
  disc(ctx, '#14181d', cx + 54, room.floor - 8, 8);
  for (let g = 0; g < 5; g++) {
    r(ctx, gems[rng.int(0, 3)], cx + 6 + g * 12, room.floor - 52 + rng.int(0, 6), 9, 10);
  }
  // pickaxe + lantern
  r(ctx, '#8a5f3c', room.x + 20, room.floor - 40, 5, 34); // handle
  r(ctx, '#8a99a8', room.x + 8, room.floor - 44, 30, 6); // head
  r(ctx, pal.trim, room.x + room.w - 40, room.y + 20, 3, 10);
  r(ctx, '#14181d', room.x + room.w - 46, room.y + 30, 16, 18);
  r(ctx, '#ffd166', room.x + room.w - 42, room.y + 34, 8, 10);
  halo(ctx, '#ffd166', room.x + room.w - 52, room.y + 28, 28, 24, 0.2);
  // buried treasure twinkles in the dark
  fx(ctx, {
    kind: 'sparkle', x: room.x + 16, y: room.y + 20, w: room.w - 40, h: room.h - 60,
    color: '#7fd4ff', colors: ['#7fd4ff', '#ff8fdc', '#a5ff9e', '#ffd166'],
    n: Math.max(5, Math.floor(room.w / 120)), speed: 0.7,
  });
};

export const observatoryP: Painter = (ctx, room, pal, rng) => {
  // star dome: dark band + stars across the ceiling half
  r(ctx, '#101528', room.x, room.y, room.w, room.h * 0.45);
  for (let i = 0; i < Math.floor(room.w / 14); i++) {
    const big = rng.chance(0.2);
    r(ctx, '#ffffff', room.x + rng.int(4, room.w - 6), room.y + rng.int(4, room.h * 0.42), big ? 3 : 2, big ? 3 : 2);
  }
  // dome ribs arcing over the star band
  ctx.globalAlpha = 0.35;
  for (let i = 1; i < 5; i++) {
    r(ctx, pal.trim, room.x + (room.w * i) / 5, room.y, 4, room.h * 0.45);
  }
  r(ctx, pal.trim, room.x, room.y + room.h * 0.2, room.w, 3);
  ctx.globalAlpha = 1;
  // a comet streaking by
  const cmx = room.x + room.w * 0.2;
  r(ctx, '#dff3ff', cmx, room.y + room.h * 0.1, 6, 6);
  for (let i = 1; i < 5; i++) hl(ctx, cmx + i * 8, room.y + room.h * 0.1 - i * 3, 8, 3, 0.4 - i * 0.08);
  // roof slit with sky
  r(ctx, pal.trim, room.x + room.w * 0.55 - 6, room.y, 6, room.h * 0.45);
  r(ctx, '#1a2244', room.x + room.w * 0.55, room.y, room.w * 0.14, room.h * 0.45);
  r(ctx, '#f4f1de', room.x + room.w * 0.6, room.y + 12, 14, 14); // moon through the slit
  halo(ctx, '#f4f1de', room.x + room.w * 0.6 - 8, room.y + 4, 30, 30, 0.18);
  r(ctx, pal.trim, room.x + room.w * 0.55 + room.w * 0.14, room.y, 6, room.h * 0.45);
  // stars twinkle
  fx(ctx, {
    kind: 'sparkle', x: room.x + 8, y: room.y + 6, w: room.w - 20, h: room.h * 0.4,
    color: '#ffffff', n: Math.max(6, Math.floor(room.w / 90)), speed: 0.8,
  });
  // the big telescope: angled tube on a mount, scaled to reach the slit
  const segN = 8;
  const segX = room.w * 0.028;
  const segY = room.h * 0.055;
  const tubeW = room.w * 0.052;
  const tubeH = room.h * 0.085;
  const bx = room.x + room.w * 0.38;
  const by = room.floor - room.h * 0.12;
  for (let i = 0; i < segN; i++) {
    r(ctx, pal.trim, bx + i * segX, by - tubeH - i * segY, tubeW, tubeH); // stepped tube
    if (i % 3 === 1) sh(ctx, bx + i * segX, by - tubeH - i * segY, 4, tubeH, 0.2); // tube bands
  }
  hl(ctx, bx + segX, by - tubeH - segY + 3, segN * segX * 0.7, 4, 0.25);
  r(ctx, pal.accent, bx + segN * segX, by - tubeH - segN * segY, tubeW * 0.9, tubeH * 0.9); // lens end
  hl(ctx, bx + segN * segX + 3, by - tubeH - segN * segY + 3, 6, tubeH * 0.6, 0.4); // lens glint
  r(ctx, pal.furnitureDark, bx - 16, by - tubeH * 0.5, 24, 12); // eyepiece
  r(ctx, pal.furnitureDark, bx + 8, by - 8, 18, room.h * 0.12); // mount column
  r(ctx, pal.furnitureDark, bx - 14, room.floor - 6, 62, 6); // base
  r(ctx, pal.furnitureDark, bx - 8, room.floor - 20, 14, 16); // tripod legs
  r(ctx, pal.furnitureDark, bx + 30, room.floor - 20, 14, 16);
  // control desk with star chart
  const dx = room.x + 20;
  r(ctx, pal.furniture, dx, room.floor - 52, 90, 8);
  r(ctx, pal.furnitureDark, dx + 8, room.floor - 44, 6, 44);
  r(ctx, pal.furnitureDark, dx + 76, room.floor - 44, 6, 44);
  r(ctx, '#0d1826', dx + 10, room.floor - 82, 70, 28); // chart screen
  for (let i = 0; i < 6; i++) r(ctx, pal.glow, dx + 14 + rng.int(0, 60), room.floor - 78 + rng.int(0, 20), 2, 2);
  ctx.globalAlpha = 0.5;
  r(ctx, pal.glow, dx + 18, room.floor - 70, 50, 1); // constellation line
  ctx.globalAlpha = 1;
  // star chart poster + stool
  r(ctx, pal.trim, room.x + room.w - 70, room.y + room.h * 0.5, 48, 36);
  r(ctx, '#101528', room.x + room.w - 66, room.y + room.h * 0.5 + 4, 40, 28);
  for (let i = 0; i < 5; i++) r(ctx, '#ffffff', room.x + room.w - 62 + rng.int(0, 32), room.y + room.h * 0.5 + 6 + rng.int(0, 22), 2, 2);
  r(ctx, pal.furnitureDark, room.x + room.w - 40, room.floor - 26, 6, 26);
  r(ctx, pal.furniture, room.x + room.w - 50, room.floor - 32, 26, 6);
};

export const stairsP: Painter = (ctx, room, pal, rng) => {
  // staircase climbing left-low to right-high, with railing
  const steps = 8;
  const stepW = room.w / steps;
  const stepH = (room.h - 20) / steps;
  for (let i = 0; i < steps; i++) {
    const sx = room.x + i * stepW;
    const sy = room.floor - (i + 1) * stepH;
    r(ctx, pal.furniture, sx, sy, stepW + 1, room.floor - sy);
    hl(ctx, sx, sy, stepW + 1, 3);
    sh(ctx, sx, sy + stepH * 0.6, stepW + 1, 2, 0.2);
  }
  // railing
  for (let i = 0; i <= steps; i += 2) {
    const px = room.x + i * stepW + stepW * 0.4;
    const py = room.floor - (i + 1) * stepH;
    r(ctx, pal.trim, px, py - 34, 4, 34);
  }
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < steps; i++) {
    const px = room.x + i * stepW;
    const py = room.floor - (i + 1) * stepH - 34;
    r(ctx, pal.trim, px, py + stepH * 0.4, stepW + 2, 4); // handrail segments
  }
  ctx.globalAlpha = 1;
  if (rng.chance(0.5)) r(ctx, pal.accent, room.x + stepW * 0.3, room.floor - 6, 14, 6); // dropped sneaker
};

export const ladderP: Painter = (ctx, room, pal) => {
  // full-height ladder with rails, rungs, top hatch ring + caution stripe
  const cx = room.x + room.w / 2;
  r(ctx, pal.trim, cx - 20, room.y, 6, room.h);
  r(ctx, pal.trim, cx + 14, room.y, 6, room.h);
  for (let y = room.y + 14; y < room.floor - 6; y += 24) {
    r(ctx, pal.furniture, cx - 16, y, 32, 5);
    sh(ctx, cx - 16, y + 5, 32, 2, 0.3);
  }
  // hatch ring at the top
  r(ctx, pal.furnitureDark, cx - 28, room.y, 56, 8);
  r(ctx, pal.glow, cx - 6, room.y + 2, 12, 4);
  // caution stripes at the base
  for (let x = room.x + 6; x < room.x + room.w - 18; x += 20) {
    r(ctx, x % 40 < 20 ? '#ffd166' : '#14181d', x, room.floor - 5, 16, 5);
  }
  halo(ctx, pal.glow, cx - 12, room.y + 2, 24, 10, 0.2);
};

/** The pole itself — shared with the renderer, which runs it through floors.
 * Polished brass/steel/gold: a hot highlight down one side, dark other edge. */
export function drawPole(ctx: Ctx, cx: number, y0: number, y1: number, pal: ThemePalette): void {
  const h = y1 - y0;
  const brass = pal.accent === '#f5c542' || pal.glow === '#ffdda6' || pal.glow === '#ffd166';
  r(ctx, '#101418', cx - 8, y0, 16, h);
  r(ctx, brass ? '#b9822a' : '#8794a0', cx - 6, y0, 12, h);
  r(ctx, brass ? '#f0bd55' : '#c4d0da', cx - 5, y0, 6, h);
  r(ctx, '#fff8e6', cx - 3, y0, 2, h);
  r(ctx, brass ? '#7a5218' : '#55626e', cx + 4, y0, 2, h);
}

/** Squashy landing mat at the foot of a pole. */
export function drawPoleMat(ctx: Ctx, cx: number, floor: number): void {
  r(ctx, '#101418', cx - 52, floor - 14, 104, 14);
  r(ctx, '#d8453a', cx - 50, floor - 12, 100, 11);
  r(ctx, '#f07a62', cx - 50, floor - 12, 100, 3);
  r(ctx, '#ffd166', cx - 34, floor - 12, 8, 11);
  r(ctx, '#ffd166', cx + 26, floor - 12, 8, 11);
}

/** Fireman pole: open shaft, a jump-off ledge on every upper floor, one
 * gleaming pole and a mat to land on. */
export const firepoleP: Painter = (ctx, room, pal, _rng, _def, theme) => {
  const cx = room.x + room.w / 2;
  sh(ctx, cx - 44, room.y, 88, room.h, 0.2); // the drop reads darker
  // down-arrows on the back wall: this way only
  for (let fy = room.floor; fy > room.y + 100; fy -= 256) {
    for (const ax of [cx - 74, cx + 74]) {
      for (let k = 0; k < 2; k++) {
        const ay = fy - 128 + k * 16;
        r(ctx, '#ffd166', ax - 9, ay, 6, 5);
        r(ctx, '#ffd166', ax + 3, ay, 6, 5);
        r(ctx, '#ffd166', ax - 5, ay + 4, 10, 5);
        r(ctx, '#ffd166', ax - 2, ay + 8, 4, 4);
      }
    }
  }
  // ledges (every floor but the bottom one), with a rounded lip + rail
  const slab = theme === 'cozy' || theme === 'fantasy' ? pal.furniture : pal.floor;
  for (let fy = room.floor - 256; fy > room.y; fy -= 256) {
    for (const side of [-1, 1]) {
      const inner = cx + side * 34;
      const lx = side < 0 ? room.x : inner;
      const lw = side < 0 ? inner - room.x : room.x + room.w - inner;
      r(ctx, slab, lx, fy, lw, 18);
      hl(ctx, lx, fy, lw, 3, 0.3);
      sh(ctx, lx, fy + 13, lw, 5, 0.35);
      for (let i = 0; i * 12 < lw; i++) r(ctx, i % 2 ? '#14181d' : '#ffd166', lx + i * 12, fy + 5, Math.min(12, lw - i * 12), 4);
      r(ctx, pal.trim, side < 0 ? inner - 6 : inner, fy, 6, 22); // lip
      r(ctx, pal.furnitureDark, side < 0 ? room.x : room.x + room.w - 22, fy + 18, 22, 8); // bracket
    }
  }
  drawPole(ctx, cx, room.y, room.floor - 8, pal);
  r(ctx, pal.furnitureDark, cx - 18, room.y, 36, 10); // ceiling collar
  r(ctx, pal.glow, cx - 18, room.y, 36, 2);
  drawPoleMat(ctx, cx, room.floor);
};

/** Bookcase door, shut: wall to wall books, not a hint of a door — except one
 * red book that sticks out a little further than the rest. */
export const secretdoorP: Painter = (ctx, room, pal, rng, _def, theme) => {
  const { x, y, w } = room;
  const h = room.floor - y;
  const wood = { tech: '#2c3d4e', fantasy: '#5a3b2a', realistic: '#6b4a30', cozy: '#8f5d33', glam: '#f3dbe8' }[theme] ?? pal.furniture;
  const back = { tech: '#111b25', fantasy: '#24161a', realistic: '#2b1e15', cozy: '#40261a', glam: '#5a2c4e' }[theme] ?? pal.furnitureDark;
  const edge = { tech: pal.accent, fantasy: '#ffd166', realistic: '#c39a5f', cozy: '#d9a566', glam: '#f5c542' }[theme] ?? pal.trim;
  const books = {
    tech: ['#38e1ff', '#7e93a8', '#2f8fb0', '#a8f4ff', '#516a80'],
    fantasy: ['#7a2f4a', '#3f5a3a', '#b678ff', '#8a6a2c', '#34406e'],
    realistic: ['#7a3b2e', '#2f4a5c', '#4d5a34', '#a8874e', '#3a3a42'],
    cozy: ['#c8553d', '#e8a13c', '#5d8a66', '#3e6e8e', '#f0d9a8'],
    glam: ['#f0a5d8', '#ffe9f4', '#b06fa0', '#f5c542', '#8fd3e8'],
  }[theme] ?? [pal.accent, pal.trim, pal.glow];
  r(ctx, back, x, y, w, h);
  // carcass: cornice, sides, plinth, centre post
  r(ctx, wood, x, y, w, 16);
  r(ctx, edge, x, y + 13, w, 3);
  r(ctx, wood, x, y, 12, h);
  r(ctx, wood, x + w - 12, y, 12, h);
  r(ctx, wood, x + w / 2 - 5, y, 10, h);
  r(ctx, wood, x, room.floor - 14, w, 14);
  hl(ctx, x, y, w, 3, 0.25);
  hl(ctx, x, y, 3, h, 0.2);
  sh(ctx, x + w - 4, y, 4, h, 0.25);
  sh(ctx, x, room.floor - 14, w, 3, 0.3);

  const rows = 4;
  const rowH = (h - 16 - 14) / rows;
  const bays = [[x + 12, w / 2 - 17], [x + w / 2 + 5, w / 2 - 17]] as const;
  for (let row = 0; row < rows; row++) {
    const top = y + 16 + row * rowH;
    const base = top + rowH - 6;
    bays.forEach(([bx, bw], bay) => {
      r(ctx, wood, bx, base, bw, 6); // shelf
      hl(ctx, bx, base, bw, 2, 0.25);
      sh(ctx, bx, top, bw, 5, 0.35);
      const secret = row === 1 && bay === 1;
      const nook = !secret && (row + bay * 2) % 4 === 2; // a trinket instead of the last few books
      let at = bx + 3;
      const end = bx + bw - (nook ? 32 : 4);
      while (at < end - 7) {
        const tw = Math.min(rng.int(8, 14), end - at);
        const th = rng.int(Math.round(rowH * 0.55), Math.round(rowH * 0.8) - 2);
        const isRed = secret && at > bx + bw * 0.4 && at < bx + bw * 0.4 + 15;
        const color = isRed ? '#e23b34' : books[rng.int(0, books.length - 1)];
        const bh = isRed ? Math.round(rowH * 0.8) : th;
        r(ctx, color, at, base - bh, tw, bh);
        hl(ctx, at, base - bh, 2, bh, 0.25);
        sh(ctx, at + tw - 2, base - bh, 2, bh, 0.35);
        r(ctx, isRed ? '#ffd166' : 'rgba(255,255,255,0.35)', at + 2, base - bh + 5, tw - 4, 2);
        r(ctx, isRed ? '#ffd166' : 'rgba(255,255,255,0.35)', at + 2, base - 7, tw - 4, 2);
        at += tw + 1;
      }
      if (nook) {
        const tx = bx + bw - 17;
        if (theme === 'tech') {
          r(ctx, '#0c1820', tx - 11, base - 24, 22, 20); // little terminal
          r(ctx, pal.accent, tx - 8, base - 20, 12, 3);
          r(ctx, pal.accent, tx - 8, base - 14, 8, 3);
          r(ctx, pal.trim, tx - 5, base - 4, 10, 4);
        } else if (theme === 'fantasy') {
          disc(ctx, '#7dffb0', tx, base - 9, 9); // potion
          r(ctx, '#d8e6ea', tx - 3, base - 26, 6, 10);
          r(ctx, '#8a5a34', tx - 4, base - 29, 8, 5);
        } else if (theme === 'realistic') {
          disc(ctx, '#4b86a8', tx, base - 17, 10); // globe
          r(ctx, '#5d9a5a', tx - 5, base - 22, 7, 6);
          r(ctx, '#c39a5f', tx - 2, base - 7, 4, 4);
          r(ctx, '#c39a5f', tx - 8, base - 3, 16, 3);
        } else if (theme === 'glam') {
          r(ctx, '#f5c542', tx - 9, base - 28, 18, 14); // trophy cup
          r(ctx, '#fff3c2', tx - 7, base - 26, 3, 9);
          r(ctx, '#f5c542', tx - 2, base - 14, 4, 9);
          r(ctx, '#f5c542', tx - 8, base - 5, 16, 5);
        } else {
          r(ctx, '#c8643c', tx - 9, base - 12, 18, 12); // potted plant
          disc(ctx, '#5d9a5a', tx - 5, base - 18, 7);
          disc(ctx, '#74b56c', tx + 5, base - 20, 7);
        }
      }
    });
  }
};

/** Museum case metrics — render/treasures.ts puts finds on the cushions. */
const CASE_W = 92;
const CASE_GLASS = 88;

function displayCase(ctx: Ctx, pal: ThemePalette, cx: number, base: number, plinth: number): void {
  const top = base - plinth;
  const x = cx - CASE_W / 2;
  if (plinth > 0) {
    r(ctx, pal.furniture, x + 6, top, CASE_W - 12, plinth);
    hl(ctx, x + 6, top, 4, plinth, 0.25);
    sh(ctx, x + CASE_W - 14, top, 8, plinth, 0.25);
    r(ctx, pal.furnitureDark, x + 14, top + 12, CASE_W - 28, Math.max(0, plinth - 24)); // panel
    r(ctx, '#f5c542', cx - 13, top + plinth / 2 - 5, 26, 10); // brass plate
    r(ctx, '#8a641c', cx - 9, top + plinth / 2 - 1, 18, 2);
  }
  // glass box over a velvet cushion
  r(ctx, '#1b2430', x + 2, top - CASE_GLASS, CASE_W - 4, CASE_GLASS);
  hl(ctx, x + 6, top - CASE_GLASS + 4, CASE_W - 12, CASE_GLASS - 8, 0.05);
  r(ctx, pal.trim, x, top - CASE_GLASS - 4, CASE_W, 6);
  r(ctx, pal.trim, x, top - CASE_GLASS, 3, CASE_GLASS);
  r(ctx, pal.trim, x + CASE_W - 3, top - CASE_GLASS, 3, CASE_GLASS);
  r(ctx, pal.trim, x - 2, top - 4, CASE_W + 4, 7);
  r(ctx, '#9c2742', x + 12, top - 12, CASE_W - 24, 8);
  hl(ctx, x + 12, top - 12, CASE_W - 24, 2, 0.35);
  halo(ctx, '#fff3c2', x + 10, top - CASE_GLASS, CASE_W - 20, 30, 0.12); // case light
  spot(ctx, { kind: 'display', x, y: top - 12, w: CASE_W, face: 1 });
}

/** Treasure museum: rows of lit glass cases waiting for whatever gets dug up. */
export const museumP: Painter = (ctx, room, pal, _rng, _def, theme) => {
  const n = Math.max(2, Math.floor((room.w - 24) / 112));
  const pitch = (room.w - 16) / n;
  const at = (i: number) => room.x + 8 + pitch * (i + 0.5);
  if (room.h > 300) {
    // upper gallery: a balcony of cases along the back wall
    const gy = room.floor - 226;
    for (let i = 0; i < n; i++) displayCase(ctx, pal, at(i), gy, 0);
    r(ctx, pal.furniture, room.x, gy, room.w, 12);
    hl(ctx, room.x, gy, room.w, 3, 0.3);
    sh(ctx, room.x, gy + 12, room.w, 8, 0.3);
    for (let x = room.x + 30; x < room.x + room.w - 20; x += 150) {
      r(ctx, pal.furnitureDark, x, gy + 12, 10, 16); // corbels
      r(ctx, pal.furnitureDark, x + 3, gy + 28, 4, 8);
    }
    // banner between the galleries' lamps
    const bw = 190;
    const bx = room.x + room.w / 2 - bw / 2;
    r(ctx, '#9c2742', bx, room.y + 14, bw, 40);
    r(ctx, '#f5c542', bx, room.y + 14, bw, 4);
    r(ctx, '#f5c542', bx, room.y + 50, bw, 4);
    pixelText(ctx, '#ffe9c2', 'MUSEUM', bx + 28, room.y + 24, 6);
  }
  for (let i = 0; i < n; i++) displayCase(ctx, pal, at(i), room.floor, 50);
  if (room.h <= 300) {
    for (let i = 0; i < n - 1; i += 2) ceilingLamp(ctx, pal, theme, (at(i) + at(i + 1)) / 2, room.y);
  }
  // velvet rope along the front
  for (let i = 1; i < n; i++) {
    const x = Math.round((at(i - 1) + at(i)) / 2);
    r(ctx, '#f5c542', x - 2, room.floor - 34, 5, 34);
    disc(ctx, '#f5c542', x, room.floor - 36, 5);
  }
};

/** Periscope room: the scope drops from the ceiling, a round screen shows
 * the surface (live: render/periscope.ts), and a sonar table hunts treasure. */
export const periscopeP: Painter = (ctx, room, pal, _rng, _def, theme) => {
  const cx = room.x + room.w * 0.32;
  // the tube: polished, banded, with an eyepiece and fold-down handles
  const eye = room.floor - 84;
  sh(ctx, cx - 26, room.y, 52, 10, 0.4);
  r(ctx, pal.furnitureDark, cx - 26, room.y, 52, 12); // ceiling gland
  r(ctx, pal.glow, cx - 26, room.y + 10, 52, 2);
  r(ctx, '#7f8c99', cx - 13, room.y + 12, 26, eye - room.y - 12);
  r(ctx, '#c2ced8', cx - 9, room.y + 12, 6, eye - room.y - 12);
  r(ctx, '#55626e', cx + 8, room.y + 12, 5, eye - room.y - 12);
  for (let y = room.y + 30; y < eye - 10; y += 34) r(ctx, '#c9973a', cx - 15, y, 30, 6);
  r(ctx, '#3b4652', cx - 22, eye, 44, 34); // head
  r(ctx, '#c9973a', cx - 22, eye, 44, 5);
  r(ctx, '#14181d', cx - 14, eye + 10, 12, 12); // eyepieces
  r(ctx, '#14181d', cx + 2, eye + 10, 12, 12);
  r(ctx, '#7fe6ff', cx - 11, eye + 13, 5, 5);
  r(ctx, '#7fe6ff', cx + 5, eye + 13, 5, 5);
  for (const s of [-1, 1]) {
    r(ctx, '#7f8c99', s < 0 ? cx - 46 : cx + 22, eye + 20, 24, 6); // handles
    r(ctx, '#14181d', s < 0 ? cx - 54 : cx + 42, eye + 16, 12, 14);
  }
  spot(ctx, { kind: 'scope', x: cx, y: room.y, w: 26, face: 1 });
  // round surface screen
  const rad = Math.min(62, room.h * 0.33);
  const sx = room.x + room.w * (room.w > 600 ? 0.56 : 0.72);
  const sy = room.y + 14 + rad;
  disc(ctx, pal.furnitureDark, sx, sy, rad + 10);
  disc(ctx, pal.trim, sx, sy, rad + 6);
  disc(ctx, '#0b1a24', sx, sy, rad);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    r(ctx, pal.glow, sx + Math.cos(a) * (rad + 6) - 2, sy + Math.sin(a) * (rad + 6) - 2, 4, 4); // rivets
  }
  spot(ctx, { kind: 'lens', x: sx - rad, y: sy, w: rad * 2, face: 1 });
  // sonar desk under the screen
  const dw = Math.min(room.w * 0.42, 190);
  const dx = sx - dw / 2;
  r(ctx, pal.furniture, dx, room.floor - 44, dw, 44);
  hl(ctx, dx, room.floor - 44, dw, 4, 0.3);
  r(ctx, pal.furnitureDark, dx + 8, room.floor - 32, dw - 16, 32);
  r(ctx, '#0f2a1e', dx + 14, room.floor - 28, 46, 22);
  r(ctx, '#3dff7a', dx + 36, room.floor - 26, 2, 18);
  r(ctx, '#3dff7a', dx + 18, room.floor - 18, 38, 2);
  fx(ctx, { kind: 'blink', x: dx + 46, y: room.floor - 24, w: 5, h: 5, color: '#a5ffbf' });
  fx(ctx, { kind: 'flicker', x: dx + 14, y: room.floor - 28, w: 46, h: 22, color: '#3dff7a' });
  for (let i = 0; i < 5; i++) r(ctx, ['#ff5555', '#ffd166', '#3dff7a', '#38e1ff', '#ffd166'][i], dx + 72 + i * 14, room.floor - 26, 8, 8);
  r(ctx, pal.trim, dx + 72, room.floor - 13, 60, 4);
  if (room.w > 600) {
    // chart wall: a map of the dirt, with a big red X
    const mx = room.x + room.w - 176;
    r(ctx, pal.furnitureDark, mx, room.y + 26, 150, 96);
    r(ctx, '#e8d6a8', mx + 5, room.y + 31, 140, 86);
    r(ctx, '#7fae62', mx + 5, room.y + 31, 140, 16);
    r(ctx, '#b98f5a', mx + 5, room.y + 47, 140, 36);
    r(ctx, '#8a6238', mx + 5, room.y + 83, 140, 34);
    for (let i = 0; i < 9; i++) r(ctx, '#3b2418', mx + 18 + i * 10, room.y + 56 + Math.round(Math.sin(i * 0.9) * 6) + i * 3, 5, 3);
    for (let i = -4; i <= 4; i++) {
      r(ctx, '#e2374f', mx + 120 + i * 2, room.y + 94 + i * 2, 4, 4);
      r(ctx, '#e2374f', mx + 120 + i * 2, room.y + 94 - i * 2, 4, 4);
    }
    ceilingLamp(ctx, pal, theme, mx + 75, room.y);
  }
};
