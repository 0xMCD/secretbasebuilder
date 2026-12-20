/**
 * Painters: fun & sports rooms (256 art px per cell).
 * entertainment · gameroom · theater · pool · lava · trampoline · nerf ·
 * junglegym · football · soccer · basketball · baseball
 */
import { fx } from '../fx';
import { spot } from '../spots';
import type { Rng } from './rng';
import {
  ceilingLamp, couch, disc, figure, floodLight, halo, hl, pixelText, r, ring, rug, scoreboard,
  sh, shadow, shelf, table, wallScreen, type Ctx, type Interior, type Painter,
} from './kit';

/** Grandstand: raised deck on supports, packed crowd, ad boards, bunting —
 * makes field halls read as real stadiums (fills the tall rooms' upper half). */
function bleachers(ctx: Ctx, room: Interior, rng: Rng) {
  const bw = room.w * 0.86;
  const bx = room.x + (room.w - bw) / 2;
  const rows = room.h > 380 ? 4 : 3;
  const rowH = 20;
  const topY = room.y + room.h * 0.16;
  const deckY = topY + rows * rowH + 14;
  const crowd = ['#e86a5a', '#ffd166', '#3a8fd4', '#7fc95c', '#ff8fdc', '#eef2f5'];
  // back wall band behind the crowd
  sh(ctx, bx - (rows - 1) * 14 - 8, topY - 14, bw + (rows - 1) * 28 + 16, rows * rowH + 22, 0.22);
  for (let i = 0; i < rows; i++) {
    const y = topY + i * rowH;
    const rowX = bx - i * 14;
    const rowW = bw + i * 28;
    r(ctx, '#3a3f45', rowX, y + 12, rowW, 8); // bench
    sh(ctx, rowX, y + 20, rowW, 4, 0.3);
    for (let cx = rowX + 8; cx < rowX + rowW - 8; cx += rng.int(12, 20)) {
      if (rng.chance(0.8)) {
        const c = crowd[rng.int(0, crowd.length - 1)];
        disc(ctx, c, cx, y + 4, 4); // head
        r(ctx, crowd[rng.int(0, crowd.length - 1)], cx - 4, y + 7, 9, 6); // shirt
        if (rng.chance(0.2)) r(ctx, c, cx - 6, y - 2, 3, 6); // arm up — GOAL!
      }
    }
  }
  // stand deck with ad boards along the front edge
  const deckX = bx - (rows - 1) * 14 - 8;
  const deckW = bw + (rows - 1) * 28 + 16;
  r(ctx, '#3a3f45', deckX, deckY, deckW, 10);
  hl(ctx, deckX, deckY, deckW, 3, 0.2);
  const ads = ['#e86a5a', '#3a8fd4', '#7fc95c', '#ffd166'];
  for (let ax = deckX + 6, i = 0; ax < deckX + deckW - 60; ax += 66, i++) {
    r(ctx, ads[i % ads.length], ax, deckY + 10, 58, 14);
    hl(ctx, ax, deckY + 10, 58, 3, 0.3);
    sh(ctx, ax + 8, deckY + 15, 42, 4, 0.25); // "sponsor text"
  }
  // support columns down to the field
  for (let sx = deckX + 20; sx < deckX + deckW - 10; sx += Math.max(90, deckW / 6)) {
    r(ctx, '#2c3138', sx, deckY + 24, 8, room.floor - deckY - 44);
    hl(ctx, sx, deckY + 24, 2, room.floor - deckY - 44, 0.15);
  }
  // pennant bunting hanging below the deck
  const pennants = ['#ffd166', '#e86a5a', '#3a8fd4', '#ff8fdc'];
  for (let px = deckX + 10, i = 0; px < deckX + deckW - 16; px += 26, i++) {
    r(ctx, pennants[i % pennants.length], px, deckY + 26, 12, 10);
    r(ctx, pennants[i % pennants.length], px + 3, deckY + 36, 6, 5);
  }
}

/** Striped turf covering the interior floor area — shared by field rooms. */
function turf(ctx: Ctx, room: Interior, deep = '#3e7d3a', light = '#4c9445') {
  const top = room.floor - 20;
  r(ctx, deep, room.x, top, room.w, 20 + 8);
  const stripe = 64;
  for (let x = room.x, i = 0; x < room.x + room.w; x += stripe, i++) {
    if (i % 2 === 0) r(ctx, light, x, top, Math.min(stripe, room.x + room.w - x), 20);
  }
  hl(ctx, room.x, top, room.w, 3, 0.1);
}

/** Padded gym wall panels — shared by bouncy/battle rooms. */
function paddedWalls(ctx: Ctx, room: Interior, color: string) {
  ctx.globalAlpha = 0.25;
  for (let x = room.x + 36; x < room.x + room.w - 12; x += 36) {
    r(ctx, color, x, room.y + 10, 4, room.h * 0.5);
  }
  ctx.globalAlpha = 1;
}

/** Game day at field level: a big team mural on the wall between the stands
 * and the field, ad hoardings along the sideline, players mid-play. Shared
 * by the four field sports so the halls' lower wall isn't bare. */
function stadiumLife(ctx: Ctx, room: Interior, rng: Rng, fieldTop: number) {
  const HOME = '#e63946';
  const AWAY = '#1d6fd8';
  // team mural: GO TEAM! between two crests
  const px = Math.max(5, Math.min(9, Math.round(room.w / 160)));
  const label = 'GO TEAM!';
  const tw = label.length * 4 * px - px;
  const ty = fieldTop - 40 - 5 * px - 36;
  if (ty > room.y + room.h * 0.45) {
    const tx = room.x + room.w / 2 - tw / 2;
    r(ctx, '#14181d', tx - 16, ty - 12, tw + 32, 5 * px + 24);
    pixelText(ctx, '#ffd166', label, tx, ty, px);
    for (const [cx, c] of [[tx - 16 - 5 * px, HOME], [tx + tw + 16 + 5 * px, AWAY]] as const) {
      disc(ctx, '#eef2f5', cx, ty + 2.5 * px, 4 * px);
      disc(ctx, c, cx, ty + 2.5 * px, 3.3 * px);
      // star emblem (5×5 cells)
      const STAR = ['00100', '01110', '11111', '01110', '01010'];
      const cs = Math.max(2, Math.round(px * 0.9));
      STAR.forEach((row, ry) => {
        for (let rx = 0; rx < 5; rx++) {
          if (row[rx] === '1') r(ctx, '#ffd166', cx - 2.5 * cs + rx * cs, ty + 2.5 * px - 2.5 * cs + ry * cs, cs, cs);
        }
      });
    }
  }
  // sideline ad hoardings
  const ads = ['#e63946', '#1d6fd8', '#2a9d4f', '#f4a261', '#8e44ad'];
  const hy = fieldTop - 30;
  for (let x = room.x + 40, i = 0; x < room.x + room.w - 100; x += 92, i++) {
    r(ctx, ads[i % ads.length], x, hy, 86, 26);
    hl(ctx, x, hy, 86, 3, 0.3);
    r(ctx, '#ffffff', x + 10, hy + 9, 30 + (i % 3) * 8, 5);
    r(ctx, '#ffffff', x + 10, hy + 16, 18, 3);
    sh(ctx, x, hy + 22, 86, 4, 0.25);
  }
  // players mid-game, two teams
  const n = Math.max(3, Math.floor(room.w / 220));
  for (let i = 0; i < n; i++) {
    const x = room.x + 110 + ((room.w - 220) * (i + rng.range(0.1, 0.9))) / n;
    figure(ctx, x, room.floor - 6, i % 2 ? AWAY : HOME, rng.chance(0.7) ? 'run' : 'cheer', ['#f1c27d', '#c68642', '#8d5524', '#e0ac69'][rng.int(0, 3)]);
  }
}


export const entertainmentP: Painter = (ctx, room, pal, rng, _def, theme) => {
  const sw = room.w * 0.4;
  const sx = room.x + room.w * 0.52;
  wallScreen(ctx, pal, sx, room.y + 24, sw, room.h * 0.52, rng);
  for (const spx of [sx - 32, sx + sw + 12]) {
    shadow(ctx, spx, room.floor, 24);
    r(ctx, pal.furnitureDark, spx, room.floor - 80, 24, 80);
    disc(ctx, pal.trim, spx + 12, room.floor - 66, 7); // tweeter
    disc(ctx, pal.trim, spx + 12, room.floor - 38, 10); // woofer
    disc(ctx, '#0d1117', spx + 12, room.floor - 38, 5);
  }
  rug(ctx, pal, room.x + 20, room.floor, room.w * 0.42);
  couch(ctx, pal, theme, room.x + 16, room.floor, Math.min(160, room.w * 0.34));
  const tx = room.x + room.w * 0.37;
  table(ctx, pal, tx, room.floor, 44);
  r(ctx, pal.glow, tx + 12, room.floor - 54, 20, 14); // popcorn tub
  r(ctx, pal.accent, tx + 16, room.floor - 58, 12, 4);
  // game console + controller
  r(ctx, pal.furnitureDark, tx + 50, room.floor - 12, 26, 12);
  r(ctx, pal.glow, tx + 60, room.floor - 10, 6, 3);
  halo(ctx, pal.accent, room.x + 20, room.y + 4, room.w - 40, 8, 0.12); // LED strip
};

export const gameroomP: Painter = (ctx, room, pal, rng) => {
  // GAMES neon sign
  const nx = room.x + room.w * 0.36;
  const tw = pixelText(ctx, '#ff8fdc', 'GAMES', nx, room.y + 22, 4);
  halo(ctx, '#ff8fdc', nx - 10, room.y + 12, tw + 20, 40, 0.2);
  // arcade cabinets
  const n = room.w > 760 ? 3 : 2;
  const cabC = ['#3a2f6e', '#1e5a7a', '#7a2a4a'];
  const glowC = ['#ff8fdc', '#38e1ff', '#ffd166'];
  for (let i = 0; i < n; i++) cabinet(ctx, pal, room.x + 20 + i * 72, room.floor, cabC[i], glowC[i], rng);
  const left = room.x + 20 + n * 72 + 16;
  // dartboard
  const dx = room.x + room.w - 54;
  r(ctx, '#3a2a1c', dx - 26, room.y + 26, 52, 52);
  disc(ctx, '#14181d', dx, room.y + 52, 22);
  disc(ctx, '#e63946', dx, room.y + 52, 18);
  disc(ctx, '#eef2f5', dx, room.y + 52, 13);
  disc(ctx, '#2a9d4f', dx, room.y + 52, 8);
  disc(ctx, '#e63946', dx, room.y + 52, 3);
  r(ctx, '#ffd166', dx + 3, room.y + 40, 2, 10);
  r(ctx, '#ffd166', dx - 9, room.y + 54, 2, 10);
  // framed high scores (only where they don't crowd the dartboard)
  if (room.w > 640) {
    const hsx = room.x + room.w * 0.64;
    for (let i = 0; i < 3; i++) {
      r(ctx, pal.trim, hsx + i * 34, room.y + 34, 26, 32);
      r(ctx, '#0d1117', hsx + 3 + i * 34, room.y + 38, 20, 24);
      r(ctx, pal.glow, hsx + 6 + i * 34, room.y + 42, 14, 4);
      r(ctx, pal.accent, hsx + 6 + i * 34, room.y + 50, 10, 4);
    }
  }
  // air-hockey table in the middle (wide rooms)
  if (room.w > 820) {
    const ahx = room.x + room.w * 0.4;
    const ahw = Math.min(190, room.w * 0.2);
    shadow(ctx, ahx, room.floor, ahw);
    r(ctx, '#3a8fd4', ahx, room.floor - 52, ahw, 16);
    r(ctx, '#eef2f5', ahx + 6, room.floor - 48, ahw - 12, 8);
    r(ctx, '#e86a5a', ahx + ahw / 2 - 2, room.floor - 48, 4, 8);
    disc(ctx, '#14181d', ahx + ahw * 0.3, room.floor - 44, 4);
    disc(ctx, '#e86a5a', ahx + ahw * 0.72, room.floor - 46, 6);
    r(ctx, '#2c5f8a', ahx + 10, room.floor - 36, 14, 36);
    r(ctx, '#2c5f8a', ahx + ahw - 24, room.floor - 36, 14, 36);
    fx(ctx, { kind: 'sparkle', x: ahx + 8, y: room.floor - 48, w: ahw - 16, h: 8, color: '#ffffff', n: 3, speed: 1.6 });
  }
  if (room.w > 600) {
    // pool table: wood rail, green felt, pockets, racked balls, cue
    const pw = 200;
    const px = room.x + room.w - pw - 40;
    shadow(ctx, px, room.floor, pw);
    r(ctx, '#5a3a22', px, room.floor - 58, pw, 16);
    hl(ctx, px, room.floor - 58, pw, 3, 0.25);
    r(ctx, '#2e7d4f', px + 10, room.floor - 56, pw - 20, 8);
    for (const pk of [px + 4, px + pw / 2 - 5, px + pw - 14]) r(ctx, '#0d1117', pk, room.floor - 58, 10, 6);
    r(ctx, '#4a2f1b', px + 6, room.floor - 42, pw - 12, 10);
    for (const lx of [px + 12, px + pw - 30]) {
      r(ctx, '#4a2f1b', lx, room.floor - 32, 18, 32);
      r(ctx, '#3a2414', lx - 2, room.floor - 6, 22, 6);
    }
    const balls = ['#ffd166', '#1d6fd8', '#e63946', '#8e44ad', '#ff7b2e', '#2a9d4f'];
    for (let i = 0; i < 6; i++) disc(ctx, balls[i], px + pw * 0.62 + (i % 3) * 9, room.floor - 64 + Math.floor(i / 3) * 0, 4);
    disc(ctx, '#ffffff', px + pw * 0.25, room.floor - 64, 4);
    r(ctx, '#c9a26b', px + 20, room.floor - 76, 120, 4); // cue
    r(ctx, '#eef2f5', px + 136, room.floor - 76, 6, 4);
    ceilingLamp(ctx, pal, 'realistic', px + pw / 2, room.y);
  } else {
    // foosball table for the small room
    const fw = Math.min(170, room.x + room.w - 70 - left);
    const fxx = left + 10;
    shadow(ctx, fxx, room.floor, fw);
    r(ctx, '#2c3138', fxx, room.floor - 60, fw, 22); // box
    r(ctx, '#2e7d4f', fxx + 6, room.floor - 56, fw - 12, 10); // pitch
    r(ctx, '#eef2f5', fxx + fw / 2 - 1, room.floor - 56, 2, 10);
    for (let k = 0; k < 4; k++) {
      const rx2 = fxx + 18 + k * ((fw - 36) / 3);
      r(ctx, '#9aa5b1', rx2, room.floor - 76, 3, 44); // rod
      r(ctx, k % 2 ? '#e63946' : '#1d6fd8', rx2 - 3, room.floor - 58, 9, 12); // little player
      r(ctx, '#14181d', rx2 - 2, room.floor - 80, 7, 6); // handle
    }
    disc(ctx, '#eef2f5', fxx + fw * 0.4, room.floor - 50, 3);
    r(ctx, '#2c3138', fxx + 8, room.floor - 38, 12, 38);
    r(ctx, '#2c3138', fxx + fw - 20, room.floor - 38, 12, 38);
    ceilingLamp(ctx, pal, 'realistic', fxx + fw / 2, room.y);
  }
};

export const theaterP: Painter = (ctx, room, pal) => {
  // giant screen with marquee bulbs, framed by velvet curtains
  const sx = room.x + 34;
  const sw = room.w * 0.42;
  const sh2 = room.h * 0.62;
  r(ctx, '#14181d', sx - 6, room.y + 18, sw + 12, sh2 + 12);
  r(ctx, '#0d1117', sx, room.y + 24, sw, sh2);
  // the movie, composed to FILL the screen: sunset chase
  const my = room.y + 24;
  r(ctx, '#e86a5a', sx, my, sw, sh2 * 0.52); // sunset sky
  r(ctx, '#c9402a', sx, my + sh2 * 0.3, sw, sh2 * 0.22); // horizon band
  disc(ctx, '#ffd166', sx + sw * 0.68, my + sh2 * 0.24, sh2 * 0.16); // giant sun
  for (let m = 0; m < 4; m++) { // mountain silhouettes
    const mw = sw * 0.2;
    const mx = sx + sw * 0.05 + m * sw * 0.24;
    for (let s = 0; s < 5; s++) {
      r(ctx, '#5a2430', mx + s * mw * 0.1, my + sh2 * 0.34 + s * sh2 * 0.035, mw - s * mw * 0.2, sh2 * 0.045);
    }
  }
  r(ctx, '#14181d', sx, my + sh2 * 0.52, sw, sh2 * 0.48); // road at night
  ctx.globalAlpha = 0.7;
  for (let d = 0; d < 5; d++) r(ctx, '#ffd166', sx + sw * 0.08 + d * sw * 0.19, my + sh2 * 0.78, sw * 0.09, sh2 * 0.03); // lane dashes
  ctx.globalAlpha = 1;
  const carW = sw * 0.3; // hero car, big enough to read from the seats
  const carX = sx + sw * 0.3;
  const carY = my + sh2 * 0.58;
  r(ctx, pal.glow, carX + carW * 0.2, carY, carW * 0.55, sh2 * 0.09); // cabin
  r(ctx, pal.glow, carX, carY + sh2 * 0.08, carW, sh2 * 0.1); // body
  r(ctx, '#ffd166', carX + carW * 0.92, carY + sh2 * 0.1, carW * 0.1, sh2 * 0.04); // headlight
  hl(ctx, carX + carW, carY + sh2 * 0.08, sw - (carX - sx) - carW, sh2 * 0.12, 0.12); // beam
  disc(ctx, '#2c3138', carX + carW * 0.2, carY + sh2 * 0.19, sh2 * 0.045);
  disc(ctx, '#2c3138', carX + carW * 0.8, carY + sh2 * 0.19, sh2 * 0.045);
  for (let bx = sx - 4; bx < sx + sw + 6; bx += 16) {
    r(ctx, '#ffd166', bx, room.y + 14, 5, 5); // marquee bulbs
    r(ctx, '#ffd166', bx, room.y + 26 + sh2, 5, 5);
  }
  // velvet curtains flanking the screen, full height
  for (const cxx of [room.x + 4, sx + sw + 12]) {
    r(ctx, '#8e2f3c', cxx, room.y + 10, 22, room.h - 14);
    hl(ctx, cxx + 2, room.y + 10, 4, room.h - 14, 0.18);
    sh(ctx, cxx + 12, room.y + 10, 6, room.h - 14, 0.25);
    r(ctx, '#f5c542', cxx - 2, room.y + room.h * 0.45, 26, 8); // gold tieback
  }
  // stepped seat rows on risers — packed, scaling with the room
  const seatAreaX = sx + sw + 48;
  const seatAreaW = room.x + room.w - seatAreaX - 76;
  const rows = room.h > 380 ? 3 : 2;
  const rowW = seatAreaW / rows;
  for (let i = 0; i < rows; i++) {
    const rx = seatAreaX + i * rowW;
    const riserH = 14 + i * 22;
    r(ctx, pal.furnitureDark, rx, room.floor - riserH, rowW, riserH); // riser
    hl(ctx, rx, room.floor - riserH, rowW, 3, 0.15);
    const seats = Math.max(2, Math.floor((rowW - 10) / 30));
    for (let s = 0; s < seats; s++) {
      const seatX = rx + 6 + s * ((rowW - 12) / seats);
      const seatY = room.floor - riserH;
      r(ctx, '#8e2f3c', seatX, seatY - 40, 20, 40); // seat back
      hl(ctx, seatX, seatY - 40, 20, 4);
      r(ctx, '#6a222d', seatX + 2, seatY - 14, 22, 8); // cushion
      r(ctx, '#5a1c26', seatX + 18, seatY - 26, 6, 14); // armrest
      spot(ctx, { kind: 'watch', x: seatX, y: seatY - 14, w: 22, face: -1 }); // facing the screen
    }
  }
  // projector + beam
  const px = room.x + room.w - 40;
  r(ctx, pal.furnitureDark, px, room.y + 20, 26, 16);
  r(ctx, pal.glow, px - 4, room.y + 24, 4, 8);
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 14; i++) {
    const t = i / 14;
    ctx.fillRect(sx + sw + 10 + t * (px - sx - sw - 14), room.y + 24 + t * 4 - i, px - sx - sw, 8 + i * 2);
  }
  ctx.globalAlpha = 1;
  // popcorn cart by the entrance + riser step lights
  const cx = room.x + room.w - 56;
  r(ctx, '#e86a5a', cx, room.floor - 44, 34, 44);
  r(ctx, pal.glow, cx + 4, room.floor - 38, 26, 18); // glass w/ popcorn
  r(ctx, '#ffd166', cx + 8, room.floor - 36, 4, 4);
  r(ctx, '#ffd166', cx + 16, room.floor - 34, 4, 4);
  for (let ax = room.x + room.w * 0.5; ax < room.x + room.w - 20; ax += 60) {
    r(ctx, '#ffd166', ax, room.floor - 2, 4, 2);
    halo(ctx, '#ffd166', ax - 3, room.floor - 5, 10, 6, 0.3);
  }
};

export const poolP: Painter = (ctx, room, pal, rng) => {
  // tile deck + sunken basin
  ctx.globalAlpha = 0.2;
  for (let tx = room.x; tx < room.x + room.w; tx += 26) r(ctx, '#7fd4d4', tx, room.floor - 60, 2, 60);
  ctx.globalAlpha = 1;
  const bx = room.x + room.w * 0.18;
  const bw = room.w * 0.58;
  r(ctx, '#7fd4d4', bx - 10, room.floor - 34, bw + 20, 8); // coping
  r(ctx, '#1e6a8a', bx, room.floor - 26, bw, 26); // basin
  r(ctx, '#3aa5c9', bx + 4, room.floor - 22, bw - 8, 18); // water
  spot(ctx, { kind: 'swim', x: bx + 24, y: room.floor - 22, w: bw - 48, face: 1 });
  for (let wx = bx + 10; wx < bx + bw - 20; wx += rng.int(30, 60)) {
    hl(ctx, wx, room.floor - 20 + rng.int(0, 10), rng.int(10, 24), 2, 0.4); // shimmer
  }
  fx(ctx, { kind: 'shimmer', x: bx + 4, y: room.floor - 22, w: bw - 8, h: 14, color: '#bfe9f5' });
  // ladder
  r(ctx, '#eef2f5', bx + bw - 10, room.floor - 44, 4, 40);
  r(ctx, '#eef2f5', bx + bw - 22, room.floor - 44, 4, 40);
  r(ctx, '#eef2f5', bx + bw - 22, room.floor - 38, 16, 3);
  r(ctx, '#eef2f5', bx + bw - 22, room.floor - 26, 16, 3);
  // diving board on a stand
  r(ctx, '#eef2f5', bx - 14, room.floor - 78, 8, 44);
  r(ctx, '#7fd4d4', bx - 18, room.floor - 82, 60, 8);
  hl(ctx, bx - 18, room.floor - 82, 60, 3);
  // high-dive tower over the deep end
  const hdx = bx + bw * 0.16;
  r(ctx, '#eef2f5', hdx, room.y + room.h * 0.2, 8, room.floor - 34 - (room.y + room.h * 0.2));
  for (let ry = room.y + room.h * 0.24; ry < room.floor - 44; ry += 22) {
    r(ctx, '#c9d4da', hdx - 5, ry, 18, 4); // ladder rungs
  }
  r(ctx, '#7fd4d4', hdx - 4, room.y + room.h * 0.2, 52, 8); // top platform
  hl(ctx, hdx - 4, room.y + room.h * 0.2, 52, 3);
  r(ctx, '#7fd4d4', hdx - 4, room.y + room.h * 0.42, 40, 7); // mid platform
  r(ctx, '#e86a5a', hdx + 40, room.y + room.h * 0.2 - 12, 10, 12); // flag on top
  // water slide winding in from the right wall
  const slTopX = room.x + room.w - 118;
  const slTopY = room.y + room.h * 0.24;
  r(ctx, '#eef2f5', slTopX + 10, slTopY, 8, room.floor - slTopY - 30); // support mast
  r(ctx, '#7fd4d4', slTopX - 8, slTopY - 8, 64, 10); // launch platform
  hl(ctx, slTopX - 8, slTopY - 8, 64, 3);
  const slideEndX = bx + bw * 0.7;
  const steps = 22; // many small chunks → contiguous ribbon
  const span = slTopX - slideEndX;
  const drop = room.floor - 46 - slTopY;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const x0 = slTopX - span * t0;
    const y0 = slTopY + drop * t0 * t0; // accelerating drop
    const segW = span / steps + 6;
    r(ctx, '#5cb85c', x0 - segW, y0, segW + 3, 13); // flume
    r(ctx, '#3e8f3e', x0 - segW, y0 + 10, segW + 3, 3); // underside shade
    if (i % 6 === 3) r(ctx, '#eef2f5', x0 - segW / 2, y0 + 13, 6, room.floor - y0 - 13); // leg
  }
  hl(ctx, slTopX - span * 0.15, slTopY + drop * 0.02, span * 0.16, 4, 0.35); // water sheen down the top run
  hl(ctx, slideEndX - 20, room.floor - 36, 22, 8, 0.5); // splash at the outlet
  fx(ctx, { kind: 'shimmer', x: slideEndX - 26, y: room.floor - 40, w: 40, h: 10, color: '#dff3ff', n: 2, speed: 1.4 });
  // swim-meet pennant bunting across the ceiling
  const flags = ['#e86a5a', '#ffd166', '#7fd4d4', '#eef2f5'];
  for (let fxp = room.x + 16, i = 0; fxp < room.x + room.w - 20; fxp += 30, i++) {
    const dip = Math.sin((i / 5) * Math.PI) * 8;
    r(ctx, flags[i % flags.length], fxp, room.y + 14 + dip, 12, 12);
    r(ctx, flags[i % flags.length], fxp + 3, room.y + 26 + dip, 6, 5);
  }
  // splash + beach ball + duck float
  hl(ctx, bx + 30, room.floor - 34, 4, 10, 0.5);
  hl(ctx, bx + 38, room.floor - 30, 3, 6, 0.5);
  disc(ctx, '#e86a5a', bx + bw * 0.55, room.floor - 26, 9);
  r(ctx, '#ffd166', bx + bw * 0.55 - 9, room.floor - 28, 9, 4);
  r(ctx, '#ffffff', bx + bw * 0.55, room.floor - 35, 4, 4);
  r(ctx, '#ffd166', bx + bw * 0.3, room.floor - 28, 16, 8); // duck float
  r(ctx, '#ff9d4d', bx + bw * 0.3 + 14, room.floor - 30, 5, 4);
  // lifeguard chair + sign
  const lx = room.x + room.w - 52;
  r(ctx, '#eef2f5', lx, room.floor - 88, 5, 88);
  r(ctx, '#eef2f5', lx + 24, room.floor - 88, 5, 88);
  r(ctx, '#e86a5a', lx - 2, room.floor - 96, 34, 12);
  for (let ly = room.floor - 70; ly < room.floor - 10; ly += 18) r(ctx, '#eef2f5', lx, ly, 28, 4);
  r(ctx, '#eef2f5', room.x + 10, room.y + 30, 44, 26); // sign
  r(ctx, '#e86a5a', room.x + 14, room.y + 34, 36, 6); // "NO"
  r(ctx, '#1e6a8a', room.x + 14, room.y + 44, 36, 4); // "RUNNING"
  ceilingLamp(ctx, pal, 'realistic', room.x + room.w * 0.5, room.y);
};

export const lavaP: Painter = (ctx, room, pal, rng) => {
  const ly = room.floor - 44; // lava surface
  // jagged volcanic rock framing both walls, rising from the lava
  const ROCK = '#2b2018';
  const ROCK_LIT = '#4a3424';
  for (const side of [0, 1]) {
    let h = room.h * rng.range(0.55, 0.75);
    for (let k = 0; k < 7; k++) {
      const w = 14 + k * 9;
      const x = side === 0 ? room.x : room.x + room.w - w;
      r(ctx, ROCK, x, ly - h, w, h + 10);
      r(ctx, ROCK_LIT, side === 0 ? x + w - 4 : x, ly - h, 4, h); // lava-lit rim
      h *= rng.range(0.72, 0.88);
    }
  }
  // lava: banded, with a bright crust-cracked skin and floating crust plates
  r(ctx, '#6e1a0c', room.x, ly, room.w, room.floor - ly + 8);
  r(ctx, '#b8341f', room.x, ly, room.w, 30);
  r(ctx, '#ff6a24', room.x, ly, room.w, 14);
  r(ctx, '#ffb347', room.x, ly, room.w, 4);
  for (let x = room.x + rng.int(0, 30); x < room.x + room.w - 30; x += rng.int(40, 80)) {
    const w = rng.int(18, 40);
    r(ctx, '#3a1a10', x, ly + 6 + rng.int(0, 10), w, 5); // crust plate
    r(ctx, '#ffd166', x + 3, ly + 5, w - 6, 1);
  }
  for (let i = 0; i < Math.floor(room.w / 50); i++) {
    disc(ctx, '#ffd166', room.x + rng.int(10, room.w - 16), ly + rng.int(3, 18), rng.int(3, 6)); // bubbles
  }
  halo(ctx, '#ff7b2e', room.x, ly - 60, room.w, 70, 0.22);
  halo(ctx, '#ff4a1c', room.x, ly - 160, room.w, 120, 0.08);
  fx(ctx, { kind: 'bubble', x: room.x + 6, y: ly - 12, w: room.w - 12, h: 24, color: '#ffd166', speed: 0.7 });
  fx(ctx, { kind: 'shimmer', x: room.x + 10, y: room.y + 24, w: room.w - 20, h: room.h * 0.4, color: '#ffffff', n: 3, speed: 0.6 });
  // basalt stepping columns of different heights, hex-topped
  for (let sx = room.x + 110; sx < room.x + room.w - 120; sx += rng.int(90, 130)) {
    const cw = rng.int(34, 48);
    const ch = rng.int(16, 40);
    r(ctx, '#1c1814', sx, ly - ch, cw, ch + 20);
    r(ctx, '#2e2620', sx + 4, ly - ch - 4, cw - 8, 4);
    for (let k = 8; k < cw - 4; k += 10) sh(ctx, sx + k, ly - ch, 2, ch + 10, 0.35);
    r(ctx, '#ff6a24', sx, ly - 2, cw, 2); // lava lapping the base
  }
  // rope bridge sagging across the top third, with hand ropes
  const by = room.y + room.h * 0.38;
  const bx0 = room.x + 70;
  const bx1 = room.x + room.w - 70;
  for (const px of [bx0 - 8, bx1]) {
    r(ctx, pal.furnitureDark, px, by - 40, 8, room.floor - (by - 40));
  }
  const sag = Math.min(40, (bx1 - bx0) * 0.06);
  for (let x = bx0; x < bx1; x += 12) {
    const t = (x - bx0) / (bx1 - bx0);
    const y = by + Math.sin(t * Math.PI) * sag;
    r(ctx, '#a0703f', x, y, 10, 6); // plank
    r(ctx, '#c9a06a', x, y, 10, 2);
    r(ctx, '#8a6a3a', x, y - 30 + Math.sin(t * Math.PI) * 4, 12, 2); // hand rope
    if ((x - bx0) % 36 === 0) r(ctx, '#8a6a3a', x + 4, y - 30 + Math.sin(t * Math.PI) * 4, 2, 30);
  }
  // HOT! warning sign on a post
  const wx = room.x + room.w * 0.3;
  r(ctx, pal.trim, wx + 18, ly - 74, 4, 40);
  r(ctx, '#ffd166', wx, ly - 98, 40, 28);
  r(ctx, '#14181d', wx + 3, ly - 95, 34, 22);
  r(ctx, '#ffd166', wx + 6, ly - 92, 28, 16);
  pixelText(ctx, '#c0392b', 'HOT', wx + 8, ly - 89, 2);
  // half-sunk skull (spooky, never scary)
  const skx = room.x + room.w * 0.62;
  disc(ctx, '#eef2f5', skx, ly + 4, 9);
  r(ctx, '#14181d', skx - 5, ly + 1, 4, 4);
  r(ctx, '#14181d', skx + 2, ly + 1, 4, 4);
};

const SKINS = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69'];
const HAIRS = ['#3a2a1c', '#14181d', '#a0522d', '#e8c46f'];

/** Chunky foam toy blaster pointing left (dir -1) or right (dir 1). */
function blaster(ctx: Ctx, x: number, y: number, body: string, dir: 1 | -1) {
  const bx = dir === 1 ? x : x - 34;
  r(ctx, body, bx, y, 34, 10); // body
  r(ctx, '#ffd166', dir === 1 ? bx + 34 : bx - 8, y + 2, 8, 6); // barrel
  r(ctx, '#ff7b2e', dir === 1 ? bx + 42 : bx - 11, y + 2, 3, 6); // orange tip
  r(ctx, '#2c3138', dir === 1 ? bx + 6 : bx + 20, y + 10, 8, 10); // grip
  r(ctx, '#eef2f5', bx + 12, y - 5, 12, 5); // dart hopper
  hl(ctx, bx, y, 34, 3, 0.3);
}

/** Inflatable foam bunker: stacked rounded blocks with seams and a team stripe. */
function bunker(ctx: Ctx, x: number, floor: number, w: number, h: number, c: string, kind: number) {
  shadow(ctx, x - 4, floor, w + 8);
  if (kind === 0) {
    // tower: tall block with a peep slot
    r(ctx, c, x, floor - h, w, h);
    r(ctx, c, x + 4, floor - h - 6, w - 8, 6);
    r(ctx, '#14181d', x + w * 0.25, floor - h * 0.7, w * 0.5, 8);
  } else if (kind === 1) {
    // wedge: stepped ramp
    for (let i = 0; i < 4; i++) r(ctx, c, x + (i * w) / 4, floor - h + (i * h) / 5, w - (i * w) / 4, h - (i * h) / 5);
  } else {
    // drum: wide cylinder
    r(ctx, c, x, floor - h, w, h);
    r(ctx, c, x + 6, floor - h - 6, w - 12, h + 6);
    sh(ctx, x + w * 0.72, floor - h, w * 0.28, h, 0.12);
  }
  hl(ctx, x, floor - h, w, 5, 0.35);
  r(ctx, '#eef2f5', x, floor - h * 0.45, w, 6); // team stripe
  ctx.globalAlpha = 0.18;
  for (let sx = x + 18; sx < x + w - 6; sx += 22) r(ctx, '#000000', sx, floor - h, 2, h); // seams
  ctx.globalAlpha = 1;
}

export const trampolineP: Painter = (ctx, room, pal, rng) => {
  paddedWalls(ctx, room, pal.accent);
  const MAT = '#1c2430';
  const PAD = '#3a8fd4';
  // BOUNCE! neon sign
  const px = Math.max(4, Math.min(6, Math.round(room.w / 150)));
  const label = 'BOUNCE!';
  const tw = label.length * 4 * px - px;
  const sgx = room.x + room.w * 0.52 - tw / 2;
  r(ctx, '#14181d', sgx - 14, room.y + 16, tw + 28, 5 * px + 20);
  pixelText(ctx, '#ff8fdc', label, sgx, room.y + 26, px);
  halo(ctx, '#ff8fdc', sgx - 16, room.y + 14, tw + 32, 5 * px + 24, 0.2);
  // angled wall-trampoline at the left: slanted padded bed
  const wtH = Math.min(220, room.h * 0.5);
  for (let i = 0; i < 8; i++) {
    const y = room.floor - 40 - wtH + (i * wtH) / 8;
    const x = room.x + 6 + i * 9;
    r(ctx, PAD, x, y, 18, wtH / 8 + 2);
    r(ctx, MAT, x + 14, y, 10, wtH / 8 + 2);
  }
  // trampoline court: beds side-by-side with padded dividers
  const pitW = Math.min(220, room.w * 0.26);
  const cx0 = room.x + 96;
  const cx1 = room.x + room.w - pitW - 30;
  const n = Math.max(2, Math.round((cx1 - cx0) / 170));
  const bw = (cx1 - cx0) / n;
  const bedTop = room.floor - 52;
  shadow(ctx, cx0 - 8, room.floor, cx1 - cx0 + 16);
  r(ctx, '#2c3138', cx0 - 8, bedTop + 14, cx1 - cx0 + 16, room.floor - bedTop - 14); // base skirt
  hl(ctx, cx0 - 8, bedTop + 14, cx1 - cx0 + 16, 3, 0.12);
  for (let i = 0; i < n; i++) {
    const x = cx0 + i * bw;
    r(ctx, MAT, x + 8, bedTop + 2, bw - 16, 10); // mat (dipped where someone bounced)
    spot(ctx, { kind: 'bounce', x: x + 16, y: bedTop + 2, w: bw - 32, face: 1 });
    if (i % 2 === 0) sh(ctx, x + bw * 0.3, bedTop + 8, bw * 0.4, 4, 0.4);
    for (let s = x + 10; s < x + bw - 12; s += 10) r(ctx, '#9aa5b1', s, bedTop + 2, 4, 3); // springs
    r(ctx, PAD, x - 8, bedTop - 4, 16, 18); // padded divider
    hl(ctx, x - 8, bedTop - 4, 16, 4, 0.3);
  }
  r(ctx, PAD, cx1 - 8, bedTop - 4, 16, 18);
  hl(ctx, cx1 - 8, bedTop - 4, 16, 4, 0.3);
  // jumpers mid-air above the beds, with bounce lines
  const shirts = ['#e63946', '#ffd166', '#2a9d4f', '#8e44ad', '#1d6fd8'];
  for (let i = 0; i < n; i++) {
    if (i > 0 && rng.chance(0.25)) continue;
    const jx = cx0 + i * bw + bw / 2 + rng.range(-bw * 0.15, bw * 0.15);
    const lift = rng.range(0.25, 0.55) * (room.h - 140);
    const feet = bedTop - lift;
    figure(ctx, jx, feet, shirts[i % shirts.length], i % 3 === 1 ? 'run' : 'cheer', SKINS[rng.int(0, 3)], HAIRS[rng.int(0, 3)]);
    ctx.globalAlpha = 0.35;
    for (let k = 0; k < 3; k++) r(ctx, '#ffffff', jx - 8 + k * 7, feet + 8 + k * 3, 2, 14 - k * 3);
    ctx.globalAlpha = 1;
  }
  // slam-dunk hoop over the last bed
  const hx = cx1 - bw / 2;
  const hy = room.y + Math.max(70, room.h * 0.22);
  r(ctx, '#eef2f5', hx - 34, hy - 46, 68, 46); // backboard
  r(ctx, '#e63946', hx - 16, hy - 32, 32, 22);
  r(ctx, '#eef2f5', hx - 12, hy - 28, 24, 14);
  r(ctx, '#ff7b2e', hx - 18, hy, 36, 4); // rim
  ctx.globalAlpha = 0.7;
  for (let k = 0; k < 5; k++) r(ctx, '#eef2f5', hx - 16 + k * 8, hy + 4, 2, 18 - Math.abs(k - 2) * 3); // net
  ctx.globalAlpha = 1;
  disc(ctx, '#ff7b2e', hx + 30, hy + 30, 9); // ball on its way
  r(ctx, '#14181d', hx + 21, hy + 29, 18, 2);
  // hanging rings
  for (const rx of [room.x + room.w * 0.28, room.x + room.w * 0.34]) {
    r(ctx, pal.trim, rx, room.y + 8, 3, room.h * 0.28);
    ring(ctx, '#ffd166', rx + 1, room.y + 14 + room.h * 0.28, 10, 3);
  }
  // foam pit with chunky lit cubes
  const fx2 = room.x + room.w - pitW - 14;
  r(ctx, '#14181d', fx2, room.floor - 56, pitW, 56);
  const foam = ['#38e1ff', '#ff8fdc', '#ffd166', '#7fc95c', '#c9a5ff'];
  for (let row = 0; row < 4; row++) {
    for (let fxx = fx2 + 4 + (row % 2) * 8; fxx < fx2 + pitW - 16; fxx += 17) {
      const c = foam[rng.int(0, foam.length - 1)];
      const fy = room.floor - 66 + row * 13 + rng.int(-3, 3);
      r(ctx, c, fxx, fy, 15, 13);
      hl(ctx, fxx, fy, 15, 4, 0.35);
    }
  }
  r(ctx, PAD, fx2 - 6, room.floor - 60, 12, 60); // pit edge pad
  hl(ctx, fx2 - 6, room.floor - 60, 12, 4, 0.3);
  // one jumper diving in
  figure(ctx, fx2 + pitW / 2, room.floor - 120, '#ff8fdc', 'cheer', SKINS[rng.int(0, 3)], HAIRS[rng.int(0, 3)]);
};

export const nerfP: Painter = (ctx, room, pal, rng) => {
  paddedWalls(ctx, room, pal.trim);
  const ORANGE = '#ff7b2e';
  const BLUE = '#3a8fd4';
  const mid = room.x + room.w / 2;
  // team-colour wall washes
  ctx.globalAlpha = 0.1;
  r(ctx, BLUE, room.x, room.y, room.w / 2, room.h);
  r(ctx, ORANGE, mid, room.y, room.w / 2, room.h);
  ctx.globalAlpha = 1;
  r(ctx, '#eef2f5', mid - 2, room.floor - 6, 4, 6); // centre line
  // scoreboard: BLUE vs ORANGE with lit score pips
  const sbW = Math.min(420, room.w * 0.46);
  const sbx = mid - sbW / 2;
  const sby = room.y + 20;
  r(ctx, pal.trim, sbx - 4, sby - 4, sbW + 8, 64);
  r(ctx, '#14181d', sbx, sby, sbW, 56);
  pixelText(ctx, BLUE, 'BLUE', sbx + 12, sby + 10, 4);
  const ow = pixelText(ctx, ORANGE, 'ORANGE', 0, -999, 4);
  pixelText(ctx, ORANGE, 'ORANGE', sbx + sbW - 12 - ow, sby + 10, 4);
  for (let i = 0; i < 5; i++) {
    r(ctx, i < 3 ? BLUE : '#2c3138', sbx + 12 + i * 12, sby + 38, 8, 8);
    r(ctx, i < 2 ? ORANGE : '#2c3138', sbx + sbW - 20 - i * 12, sby + 38, 8, 8);
  }
  r(ctx, '#ff5555', mid - 3, sby + 16, 6, 6);
  r(ctx, '#ff5555', mid - 3, sby + 30, 6, 6);
  fx(ctx, { kind: 'blink', x: mid - 3, y: sby + 16, w: 6, h: 20, color: '#ff5555', speed: 1.4 });
  halo(ctx, '#ffd166', sbx, sby, sbW, 56, 0.08);
  // team flags at each end
  for (const [fx0, c, dir] of [[room.x + 18, BLUE, 1], [room.x + room.w - 22, ORANGE, -1]] as const) {
    r(ctx, pal.trim, fx0, room.y + 40, 4, room.floor - room.y - 40);
    r(ctx, c, dir === 1 ? fx0 + 4 : fx0 - 40, room.y + 44, 40, 26);
    r(ctx, '#eef2f5', dir === 1 ? fx0 + 16 : fx0 - 28, room.y + 52, 16, 10);
  }
  // sniper tower (blue side): platform, rail, ladder, sniper on top
  const twx = room.x + 40;
  const twW = Math.min(150, room.w * 0.16);
  const twY = room.floor - Math.min(220, room.h * 0.46);
  r(ctx, '#5a3a22', twx, twY, twW, 12);
  hl(ctx, twx, twY, twW, 3, 0.25);
  r(ctx, '#4a2f1b', twx + 6, twY + 12, 10, room.floor - twY - 12);
  r(ctx, '#4a2f1b', twx + twW - 16, twY + 12, 10, room.floor - twY - 12);
  for (let ly = twY + 30; ly < room.floor - 8; ly += 22) r(ctx, '#4a2f1b', twx + 16, ly, twW - 32, 5); // cross ladder
  r(ctx, BLUE, twx, twY - 30, twW, 8); // padded rail
  r(ctx, BLUE, twx, twY - 30, 6, 30);
  r(ctx, BLUE, twx + twW - 6, twY - 30, 6, 30);
  figure(ctx, twx + twW * 0.55, twY, BLUE, 'stand', SKINS[rng.int(0, 3)], HAIRS[rng.int(0, 3)]);
  blaster(ctx, twx + twW * 0.55 + 6, twY - 34, '#2a6fb0', 1);
  // foam bunkers across the arena, alternating sides
  const nb = Math.max(3, Math.floor(room.w / 230));
  const span = room.w - twW - 120;
  for (let i = 0; i < nb; i++) {
    const bw = rng.int(70, 110);
    const bh = rng.int(70, 120);
    const bx = twx + twW + 30 + (span * (i + 0.5)) / nb - bw / 2;
    const team = bx + bw / 2 < mid ? BLUE : ORANGE;
    // kid crouched behind (drawn first so the bunker hides their legs)
    if (rng.chance(0.75)) {
      const behind = team === BLUE ? bx + bw * 0.3 : bx + bw * 0.7;
      figure(ctx, behind, room.floor - bh + 46, team, 'stand', SKINS[rng.int(0, 3)], HAIRS[rng.int(0, 3)]);
      blaster(ctx, team === BLUE ? behind + 6 : behind - 6, room.floor - bh + 10, team === BLUE ? '#2a6fb0' : '#d85a1a', team === BLUE ? 1 : -1);
    }
    bunker(ctx, bx, room.floor, bw, bh, team, i % 3);
  }
  // a runner charging across no-man's-land
  figure(ctx, mid + 60, room.floor - 4, ORANGE, 'run', SKINS[rng.int(0, 3)], HAIRS[rng.int(0, 3)]);
  blaster(ctx, mid + 46, room.floor - 44, '#d85a1a', -1);
  // darts mid-flight with speed streaks
  for (let i = 0; i < Math.max(4, Math.floor(room.w / 160)); i++) {
    const dx = room.x + 120 + rng.int(0, room.w - 240);
    const dy = room.floor - rng.int(70, Math.min(260, room.h - 80));
    const dir = rng.chance(0.5) ? 1 : -1;
    r(ctx, ORANGE, dx, dy, 14, 4);
    r(ctx, '#3aa5c9', dir === 1 ? dx + 14 : dx - 4, dy - 1, 4, 6);
    ctx.globalAlpha = 0.3;
    r(ctx, '#ffffff', dir === 1 ? dx - 30 : dx + 16, dy + 1, 28, 2);
    ctx.globalAlpha = 1;
  }
  // darts stuck to the wall (suction side)
  for (let i = 0; i < Math.max(4, Math.floor(room.w / 120)); i++) {
    const dx = room.x + rng.int(60, room.w - 60);
    const dy = room.y + rng.int(100, room.h * 0.45);
    r(ctx, ORANGE, dx, dy, 5, 16);
    disc(ctx, '#3aa5c9', dx + 2, dy, 4);
  }
  // target wall (orange end)
  const tx = room.x + room.w - 90;
  for (const [ox, oy, rad] of [[0, 110, 26], [-56, 160, 18], [-10, 200, 14]] as const) {
    const cy = room.y + oy;
    disc(ctx, '#eef2f5', tx + ox, cy, rad);
    disc(ctx, '#e63946', tx + ox, cy, rad * 0.7);
    disc(ctx, '#eef2f5', tx + ox, cy, rad * 0.42);
    disc(ctx, '#e63946', tx + ox, cy, rad * 0.16);
  }
  // ammo crate overflowing with darts + blaster rack
  const ax = room.x + room.w - 150;
  shadow(ctx, ax, room.floor, 70);
  r(ctx, '#3a5f2a', ax, room.floor - 40, 70, 40);
  hl(ctx, ax, room.floor - 40, 70, 4);
  r(ctx, '#2a4a1e', ax + 4, room.floor - 30, 62, 4);
  for (let i = 0; i < 12; i++) r(ctx, i % 3 ? ORANGE : '#3aa5c9', ax + 4 + rng.int(0, 58), room.floor - 50 + rng.int(0, 8), 5, 12);
  if (room.h > 380) {
    const rkx = mid - 90;
    const rky = room.y + 110;
    r(ctx, pal.furnitureDark, rkx, rky, 180, 70);
    hl(ctx, rkx, rky, 180, 3, 0.2);
    for (let i = 0; i < 3; i++) {
      r(ctx, pal.trim, rkx + 10, rky + 18 + i * 20, 160, 3);
      blaster(ctx, rkx + 24 + (i % 2) * 70, rky + 6 + i * 20, [BLUE, ORANGE, '#7fc95c'][i], 1);
    }
  }
};

export const junglegymP: Painter = (ctx, room, pal, rng) => {
  const WOOD = '#c9762e';
  // monkey bars along most of the ceiling, with swing rings
  r(ctx, pal.trim, room.x + 20, room.y + 14, room.w * 0.72, 6);
  for (let mx = room.x + 26; mx < room.x + 20 + room.w * 0.72; mx += 26) {
    r(ctx, pal.trim, mx, room.y + 20, 4, 12);
  }
  for (const rgx of [room.x + room.w * 0.22, room.x + room.w * 0.5]) {
    r(ctx, '#8a5f3c', rgx, room.y + 20, 3, 26);
    ring(ctx, '#ffd166', rgx + 1, room.y + 52, 8, 3);
  }
  // platforms + ladders
  const p1x = room.x + 24;
  const p1y = room.floor - room.h * 0.42;
  r(ctx, WOOD, p1x, p1y, room.w * 0.3, 10);
  sh(ctx, p1x, p1y + 10, room.w * 0.3, 4);
  r(ctx, WOOD, p1x + room.w * 0.34, p1y - 34, room.w * 0.22, 10);
  // ladder up to platform 1
  r(ctx, pal.trim, p1x + 10, p1y + 10, 4, room.floor - p1y - 10);
  r(ctx, pal.trim, p1x + 30, p1y + 10, 4, room.floor - p1y - 10);
  for (let ly = p1y + 22; ly < room.floor - 6; ly += 18) r(ctx, pal.trim, p1x + 10, ly, 24, 4);
  // cargo net from platform 1's edge down to the floor
  const netX = p1x + room.w * 0.3 - 14;
  const netW = 64;
  const netH = room.floor - p1y - 10;
  ctx.globalAlpha = 0.75;
  for (let i = 0; i <= 4; i++) r(ctx, '#8a5f3c', netX + (i * netW) / 4, p1y + 10, 3, netH);
  for (let j = 1; j <= 4; j++) r(ctx, '#8a5f3c', netX, p1y + 10 + (j * netH) / 5, netW, 3);
  ctx.globalAlpha = 1;
  // slide from platform 2 (stepped diagonal)
  const sx = p1x + room.w * 0.34;
  const sy = p1y - 24;
  const drop = room.floor - sy;
  for (let i = 0; i < 8; i++) {
    r(ctx, pal.accent, sx - 20 - i * 16, sy + (i * drop) / 8, 26, 10);
  }
  hl(ctx, sx - 20 - 7 * 16, sy + (7 * drop) / 8, 26, 3, 0.3);
  // rope with knots
  const rx = room.x + room.w * 0.68;
  r(ctx, '#8a5f3c', rx, room.y + 20, 4, room.h * 0.5);
  disc(ctx, '#8a5f3c', rx + 2, room.y + 20 + room.h * 0.25, 5);
  disc(ctx, '#8a5f3c', rx + 2, room.y + 20 + room.h * 0.5, 5);
  // rings pair
  r(ctx, pal.trim, rx + 40, room.y + 20, 3, 30);
  ring(ctx, '#ffd166', rx + 41, room.y + 58, 8, 3);
  // ball pit corner, widened
  const bpw = Math.min(180, room.w * 0.22);
  const bx = room.x + room.w - bpw - 14;
  r(ctx, '#14181d', bx, room.floor - 32, bpw, 32);
  r(ctx, WOOD, bx - 4, room.floor - 36, bpw + 8, 6);
  const balls = ['#38e1ff', '#ff8fdc', '#ffd166', '#7fc95c', '#e86a5a'];
  for (let i = 0; i < Math.floor(bpw / 4); i++) {
    disc(ctx, balls[rng.int(0, balls.length - 1)], bx + 8 + rng.int(0, bpw - 16), room.floor - 26 + rng.int(0, 18), 5);
  }
};

// --- sports fields ---

function goalPosts(ctx: Ctx, x: number, floor: number, mirror: boolean) {
  const dir = mirror ? -1 : 1;
  r(ctx, '#ffd166', x, floor - 44, 5, 44); // base pole
  r(ctx, '#ffd166', x - 14 * (dir > 0 ? 0 : 1), floor - 48, 20, 5); // crossbar
  r(ctx, '#ffd166', x - (dir > 0 ? 0 : 14), floor - 84, 5, 40); // uprights
  r(ctx, '#ffd166', x + (dir > 0 ? 14 : -14), floor - 84, 5, 40);
}

export const footballP: Painter = (ctx, room, pal, rng) => {
  turf(ctx, room);
  bleachers(ctx, room, rng);
  // yard lines + hashes
  for (let x = room.x + 60; x < room.x + room.w - 40; x += 64) {
    r(ctx, '#eef2f5', x, room.floor - 20, 3, 20);
  }
  // end zones
  r(ctx, '#8e2f3c', room.x, room.floor - 20, 52, 20);
  r(ctx, '#1e4a8a', room.x + room.w - 52, room.floor - 20, 52, 20);
  hl(ctx, room.x + 8, room.floor - 14, 36, 6, 0.2);
  goalPosts(ctx, room.x + 20, room.floor, false);
  goalPosts(ctx, room.x + room.w - 25, room.floor, true);
  scoreboard(ctx, pal, room.x + room.w * 0.5 - Math.max(60, room.w * 0.07), room.y + 16, Math.max(120, room.w * 0.14));
  floodLight(ctx, room.x + room.w * 0.2, room.y);
  floodLight(ctx, room.x + room.w * 0.8, room.y);
  // bench + cooler
  r(ctx, pal.furnitureDark, room.x + room.w * 0.34, room.floor - 26, 70, 6);
  r(ctx, pal.furnitureDark, room.x + room.w * 0.34 + 6, room.floor - 20, 5, 20);
  r(ctx, pal.furnitureDark, room.x + room.w * 0.34 + 58, room.floor - 20, 5, 20);
  r(ctx, '#ff7b2e', room.x + room.w * 0.34 + 80, room.floor - 24, 18, 24); // cooler
  hl(ctx, room.x + room.w * 0.34 + 80, room.floor - 24, 18, 4);
  // the ball
  disc(ctx, '#8a4b2e', room.x + room.w * 0.55, room.floor - 24, 8);
  r(ctx, '#eef2f5', room.x + room.w * 0.55 - 5, room.floor - 25, 10, 2); // laces
  stadiumLife(ctx, room, rng, room.floor - 20);
};

export const soccerP: Painter = (ctx, room, pal, rng) => {
  turf(ctx, room);
  bleachers(ctx, room, rng);
  // halfway line + center circle
  const mid = room.x + room.w / 2;
  r(ctx, '#eef2f5', mid - 1, room.floor - 20, 3, 20);
  ring(ctx, '#eef2f5', mid, room.floor - 10, 22, 2);
  // goals with nets
  for (const side of [0, 1]) {
    const gx = side === 0 ? room.x + 8 : room.x + room.w - 60;
    r(ctx, '#eef2f5', gx, room.floor - 64, 4, 64);
    r(ctx, '#eef2f5', gx + 48, room.floor - 64, 4, 64);
    r(ctx, '#eef2f5', gx, room.floor - 66, 52, 4);
    ctx.globalAlpha = 0.3;
    for (let nx = gx + 6; nx < gx + 48; nx += 8) r(ctx, '#ffffff', nx, room.floor - 62, 1, 60);
    for (let ny = room.floor - 58; ny < room.floor; ny += 10) r(ctx, '#ffffff', gx + 4, ny, 44, 1);
    ctx.globalAlpha = 1;
    // penalty box line
    r(ctx, '#eef2f5', side === 0 ? gx + 70 : gx - 22, room.floor - 20, 3, 20);
  }
  // ball with patches
  const bx = mid + 40;
  disc(ctx, '#ffffff', bx, room.floor - 12, 9);
  r(ctx, '#14181d', bx - 3, room.floor - 15, 6, 6);
  r(ctx, '#14181d', bx - 8, room.floor - 9, 4, 4);
  r(ctx, '#14181d', bx + 5, room.floor - 9, 4, 4);
  // corner flags
  r(ctx, '#eef2f5', room.x + 4, room.floor - 34, 3, 34);
  r(ctx, '#e86a5a', room.x + 7, room.floor - 34, 12, 8);
  r(ctx, '#eef2f5', room.x + room.w - 7, room.floor - 34, 3, 34);
  r(ctx, '#e86a5a', room.x + room.w - 19, room.floor - 34, 12, 8);
  scoreboard(ctx, pal, mid - Math.max(60, room.w * 0.07), room.y + 16, Math.max(120, room.w * 0.14));
  floodLight(ctx, room.x + room.w * 0.25, room.y);
  floodLight(ctx, room.x + room.w * 0.75, room.y);
  stadiumLife(ctx, room, rng, room.floor - 20);
};

export const basketballP: Painter = (ctx, room, pal, rng) => {
  // hardwood court
  r(ctx, '#c9944a', room.x, room.floor - 22, room.w, 30);
  ctx.globalAlpha = 0.3;
  for (let x = room.x + 30; x < room.x + room.w - 10; x += 60) r(ctx, '#8a5f2e', x, room.floor - 20, 3, 20);
  ctx.globalAlpha = 1;
  hl(ctx, room.x, room.floor - 22, room.w, 4, 0.15);
  bleachers(ctx, room, rng);
  const mid = room.x + room.w / 2;
  r(ctx, '#eef2f5', mid - 1, room.floor - 22, 3, 22);
  ring(ctx, '#e86a5a', mid, room.floor - 10, 20, 2);
  // hoops on both walls
  for (const side of [0, 1]) {
    const hx = side === 0 ? room.x + 14 : room.x + room.w - 14;
    const dir = side === 0 ? 1 : -1;
    const by = room.y + room.h * 0.32;
    r(ctx, '#eef2f5', hx - (dir > 0 ? 0 : 8), by, 8, 34); // backboard
    r(ctx, '#e86a5a', hx + (dir > 0 ? 2 : -6), by + 18, 4, 4); // board square
    r(ctx, '#ff7b2e', hx + (dir > 0 ? 8 : -26), by + 30, 18, 4); // rim
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 4; i++) {
      r(ctx, '#ffffff', hx + (dir > 0 ? 9 + i * 4 : -25 + i * 4), by + 34, 2, 12 - i * 2); // net
    }
    ctx.globalAlpha = 1;
  }
  // ball + bench
  disc(ctx, '#ff7b2e', mid - 50, room.floor - 12, 9);
  r(ctx, '#14181d', mid - 59, room.floor - 13, 18, 2);
  r(ctx, '#14181d', mid - 51, room.floor - 21, 2, 18);
  r(ctx, pal.furnitureDark, mid + 40, room.floor - 26, 70, 6);
  r(ctx, pal.furnitureDark, mid + 46, room.floor - 20, 5, 20);
  r(ctx, pal.furnitureDark, mid + 98, room.floor - 20, 5, 20);
  scoreboard(ctx, pal, mid - Math.max(60, room.w * 0.07), room.y + 14, Math.max(120, room.w * 0.14));
  floodLight(ctx, room.x + room.w * 0.3, room.y);
  floodLight(ctx, room.x + room.w * 0.7, room.y);
  stadiumLife(ctx, room, rng, room.floor - 22);
};

export const baseballP: Painter = (ctx, room, pal, rng) => {
  turf(ctx, room, '#3e7d3a', '#4c9445');
  bleachers(ctx, room, rng);
  // dirt infield wedge on the left
  const dx = room.x + 20;
  for (let i = 0; i < 8; i++) {
    r(ctx, '#b5754c', dx + i * 10, room.floor - 20 + i * 2.2, room.w * 0.3 - i * 18, 3);
  }
  r(ctx, '#b5754c', dx, room.floor - 6, room.w * 0.34, 6);
  // bases + home plate + mound
  r(ctx, '#eef2f5', dx + 8, room.floor - 6, 10, 5); // home
  r(ctx, '#eef2f5', dx + room.w * 0.16, room.floor - 14, 9, 5); // second-ish
  r(ctx, '#eef2f5', dx + room.w * 0.28, room.floor - 6, 9, 5); // first
  disc(ctx, '#c9885c', dx + room.w * 0.14, room.floor - 4, 8); // mound
  // foul line
  ctx.globalAlpha = 0.7;
  for (let i = 0; i < 12; i++) r(ctx, '#eef2f5', dx + 14 + i * 24, room.floor - 8 - i * 1.2, 12, 2);
  ctx.globalAlpha = 1;
  // outfield fence with distance marker
  const fx = room.x + room.w - 26;
  r(ctx, '#2e5d2a', fx, room.floor - 52, 16, 52);
  r(ctx, '#ffd166', fx + 3, room.floor - 40, 10, 3); // 400
  r(ctx, '#ffd166', fx + 3, room.floor - 34, 10, 3);
  // bat + helmet + ball
  r(ctx, '#c9762e', dx + 40, room.floor - 8, 34, 5);
  r(ctx, '#c9762e', dx + 70, room.floor - 10, 10, 7);
  disc(ctx, '#1e4a8a', dx + 96, room.floor - 8, 8); // helmet
  r(ctx, '#1e4a8a', dx + 88, room.floor - 8, 16, 6);
  disc(ctx, '#eef2f5', dx + room.w * 0.2, room.floor - 30, 5); // ball mid-air
  r(ctx, '#e86a5a', dx + room.w * 0.2 - 3, room.floor - 30, 2, 2); // stitches
  scoreboard(ctx, pal, room.x + room.w * 0.5 - Math.max(60, room.w * 0.07), room.y + 16, Math.max(120, room.w * 0.14));
  floodLight(ctx, room.x + room.w * 0.25, room.y);
  floodLight(ctx, room.x + room.w * 0.75, room.y);
  stadiumLife(ctx, room, rng, room.floor - 20);
};

export const vrroomP: Painter = (ctx, room, pal, rng) => {
  // faint boundary grid on the walls
  ctx.globalAlpha = 0.08;
  for (let gx = room.x + 20; gx < room.x + room.w - 10; gx += 30) r(ctx, pal.accent, gx, room.y + 10, 2, room.h - 20);
  for (let gy = room.y + 20; gy < room.floor - 10; gy += 30) r(ctx, pal.accent, room.x + 10, gy, room.w - 20, 2);
  ctx.globalAlpha = 1;
  // tracking sensors in the top corners
  for (const sx of [room.x + 10, room.x + room.w - 30]) {
    r(ctx, pal.furnitureDark, sx, room.y + 8, 20, 12);
    r(ctx, '#ff5555', sx + 8, room.y + 12, 4, 4);
    fx(ctx, { kind: 'blink', x: sx + 8, y: room.y + 12, w: 4, h: 4, color: '#ff5555', speed: 0.5 });
  }
  // the play zone: glowing floor ring with a soft light column
  const cx = room.x + room.w * 0.5;
  const pw = Math.min(220, room.w * 0.4);
  halo(ctx, pal.accent, cx - pw / 2, room.y + 20, pw, room.floor - room.y - 20, 0.1);
  r(ctx, pal.accent, cx - pw / 2, room.floor - 6, pw, 6);
  r(ctx, pal.glow, cx - pw / 2 + 10, room.floor - 4, pw - 20, 2);
  halo(ctx, pal.glow, cx - pw / 2, room.floor - 18, pw, 20, 0.25);
  // a player mid-game: headset on, arms out
  const fy = room.floor - 6;
  r(ctx, '#2a3a5a', cx - 9, fy - 30, 7, 30); // legs
  r(ctx, '#2a3a5a', cx + 2, fy - 30, 7, 30);
  r(ctx, '#e86a5a', cx - 11, fy - 60, 22, 32); // shirt
  r(ctx, '#e86a5a', cx - 31, fy - 58, 20, 7); // arm out
  r(ctx, '#e86a5a', cx + 11, fy - 66, 18, 7); // arm up-ish
  r(ctx, '#f1c27d', cx - 35, fy - 59, 6, 8); // hands
  r(ctx, '#f1c27d', cx + 28, fy - 67, 6, 8);
  r(ctx, '#f1c27d', cx - 8, fy - 78, 16, 18); // head
  r(ctx, '#3a2a1c', cx - 9, fy - 82, 18, 6); // hair
  r(ctx, pal.furnitureDark, cx - 10, fy - 74, 20, 8); // headset
  r(ctx, pal.glow, cx - 8, fy - 72, 16, 3);
  disc(ctx, pal.glow, cx - 36, fy - 56, 4); // controllers
  disc(ctx, pal.glow, cx + 32, fy - 64, 4);
  // floating holo panels around the player
  for (const [ox, oy, w, h] of [[-pw * 0.62, -150, 54, 34], [pw * 0.32, -170, 62, 40], [-pw * 0.2, -200, 46, 26]]) {
    const x = cx + ox;
    const y = room.floor + oy;
    if (y < room.y + 26) continue;
    ctx.globalAlpha = 0.35;
    r(ctx, pal.accent, x, y, w, h);
    ctx.globalAlpha = 0.9;
    r(ctx, pal.glow, x, y, w, 2);
    r(ctx, pal.glow, x, y + h - 2, w, 2);
    r(ctx, pal.glow, x + 6, y + 8, w * 0.5, 3);
    r(ctx, pal.glow, x + 6, y + 15, w * 0.3, 3);
    ctx.globalAlpha = 1;
    halo(ctx, pal.accent, x - 6, y - 6, w + 12, h + 12, 0.1);
  }
  // headset charging rack
  const hx = room.x + 26;
  r(ctx, pal.furniture, hx, room.floor - 70, 70, 8);
  r(ctx, pal.furnitureDark, hx + 6, room.floor - 62, 8, 62);
  r(ctx, pal.furnitureDark, hx + 56, room.floor - 62, 8, 62);
  for (let k = 0; k < 3; k++) {
    r(ctx, pal.furnitureDark, hx + 2 + k * 23, room.floor - 86, 20, 14);
    r(ctx, k === 1 ? '#3dff7a' : pal.glow, hx + 5 + k * 23, room.floor - 82, 14, 4);
  }
  r(ctx, pal.furniture, hx, room.floor - 30, 70, 6);
  for (let k = 0; k < 4; k++) disc(ctx, pal.trim, hx + 10 + k * 16, room.floor - 36, 5); // controllers
  // right side: motion-sim egg seat (wide rooms) or the spectator screen
  if (room.w > 600) {
    const ex = room.x + room.w - 120;
    shadow(ctx, ex, room.floor, 90);
    r(ctx, pal.furnitureDark, ex + 36, room.floor - 26, 18, 26);
    r(ctx, pal.furniture, ex + 10, room.floor - 110, 70, 84); // shell
    r(ctx, pal.furnitureDark, ex + 18, room.floor - 100, 54, 66);
    r(ctx, pal.accent, ex + 10, room.floor - 110, 70, 4);
    r(ctx, '#e8342a', ex + 24, room.floor - 70, 42, 28); // seat
    halo(ctx, pal.accent, ex, room.floor - 120, 90, 100, 0.08);
  }
  wallScreen(ctx, pal, room.x + room.w - (room.w > 600 ? 240 : 118), room.y + 26, 96, 58, rng);
};

export const gamingdenP: Painter = (ctx, room, pal, rng) => {
  halo(ctx, pal.accent, room.x + 12, room.y + 4, room.w - 24, 6, 0.18); // RGB strip
  // battlestation: desk + triple monitors + tower
  const dx = room.x + 16;
  r(ctx, pal.furniture, dx, room.floor - 52, 120, 8);
  r(ctx, pal.furnitureDark, dx + 8, room.floor - 44, 6, 44);
  r(ctx, pal.furnitureDark, dx + 106, room.floor - 44, 6, 44);
  for (let m = 0; m < 3; m++) {
    const mx = dx + 6 + m * 38;
    r(ctx, '#0d1117', mx, room.floor - 88, 34, 26);
    r(ctx, pal.glow, mx + 3, room.floor - 85, rng.int(10, 26), 6);
    r(ctx, pal.accent, mx + 3, room.floor - 74, rng.int(8, 20), 5);
    r(ctx, pal.trim, mx + 14, room.floor - 62, 6, 10); // stand
  }
  r(ctx, pal.glow, dx + 20, room.floor - 50, 30, 4); // RGB keyboard
  // PC tower with RGB
  const px = dx + 128;
  shadow(ctx, px, room.floor, 34);
  r(ctx, '#14181d', px, room.floor - 72, 34, 72);
  r(ctx, pal.accent, px + 4, room.floor - 66, 4, 60); // light strip
  disc(ctx, pal.glow, px + 20, room.floor - 52, 8); // fan
  disc(ctx, pal.accent, px + 20, room.floor - 28, 8);
  // gaming chair
  const gx = dx + 40;
  shadow(ctx, gx, room.floor, 40);
  r(ctx, '#e8342a', gx + 8, room.floor - 78, 26, 48); // tall back
  r(ctx, '#14181d', gx + 12, room.floor - 70, 18, 30);
  r(ctx, '#e8342a', gx + 2, room.floor - 30, 38, 10);
  r(ctx, pal.furnitureDark, gx + 18, room.floor - 20, 6, 14);
  r(ctx, pal.furnitureDark, gx + 6, room.floor - 6, 30, 4);
  // games shelf + neon controller sign over the desk
  shelf(ctx, pal, dx, room.floor - 140, 118, 1, rng);
  const ngx = dx + 150;
  ctx.globalAlpha = 0.95;
  r(ctx, pal.accent, ngx, room.y + 30, 44, 4);
  r(ctx, pal.accent, ngx, room.y + 30, 4, 20);
  r(ctx, pal.accent, ngx + 40, room.y + 30, 4, 20);
  r(ctx, pal.accent, ngx, room.y + 46, 44, 4);
  r(ctx, pal.glow, ngx + 10, room.y + 38, 8, 3);
  r(ctx, pal.glow, ngx + 13, room.y + 35, 2, 9);
  ctx.globalAlpha = 1;
  halo(ctx, pal.accent, ngx - 10, room.y + 22, 64, 36, 0.2);
  // TV + console corner
  if (room.w > 440) {
    // beanbag in front of the TV
    const bbx = room.x + room.w - 190;
    shadow(ctx, bbx, room.floor, 56);
    r(ctx, pal.accent, bbx + 4, room.floor - 34, 48, 34);
    r(ctx, pal.accent, bbx + 10, room.floor - 44, 36, 12);
    sh(ctx, bbx + 4, room.floor - 12, 48, 12, 0.25);
    hl(ctx, bbx + 14, room.floor - 42, 16, 4, 0.3);
    const tx = room.x + room.w - 150;
    wallScreen(ctx, pal, tx, room.y + 30, 120, 66, rng);
    r(ctx, pal.furniture, tx + 10, room.floor - 30, 100, 6);
    r(ctx, '#14181d', tx + 26, room.floor - 42, 40, 12); // console
    r(ctx, pal.glow, tx + 30, room.floor - 39, 4, 4);
    disc(ctx, pal.furnitureDark, tx + 78, room.floor - 36, 7); // controller
    disc(ctx, pal.furnitureDark, tx + 90, room.floor - 36, 7);
  }
  // headset stand + cans
  r(ctx, pal.trim, room.x + room.w - 26, room.floor - 44, 4, 44);
  r(ctx, pal.furnitureDark, room.x + room.w - 34, room.floor - 52, 20, 10);
  for (let i = 0; i < 3; i++) r(ctx, ['#7fc95c', '#38e1ff', '#e8342a'][i], dx + 60 + i * 10, room.floor - 60, 7, 12); // energy cans
};

export const dinoexhibitP: Painter = (ctx, room, pal) => {
  const BONE = '#efe8d8';
  // display platform + spotlight
  const px = room.x + room.w * 0.12;
  const pw = room.w * 0.66;
  r(ctx, pal.furnitureDark, px, room.floor - 14, pw, 14);
  hl(ctx, px, room.floor - 14, pw, 4);
  halo(ctx, '#fff3c2', px + pw * 0.2, room.y + 10, pw * 0.6, room.h - 40, 0.07); // spotlight wash
  r(ctx, '#14181d', px + pw * 0.45, room.y + 4, 22, 10); // spot fixture
  r(ctx, '#fff3c2', px + pw * 0.45 + 5, room.y + 14, 12, 4);
  const base = room.floor - 14;
  // T-rex skeleton, scaled to the hall (occupies ~2/3 of its height)
  const legH = room.h * 0.34;
  const boneW = Math.max(8, Math.round(room.h * 0.035));
  const hipX = px + pw * 0.52;
  r(ctx, BONE, hipX, base - legH, boneW, legH); // back leg
  r(ctx, BONE, hipX - 10, base - 8, boneW + 20, 8); // foot
  r(ctx, BONE, px + pw * 0.3, base - legH * 0.8, boneW - 2, legH * 0.8); // front leg
  r(ctx, BONE, px + pw * 0.3 - 8, base - 8, boneW + 16, 8);
  // spine: rising arc toward the head
  const spineY = base - legH - boneW;
  const rise = room.h * 0.028;
  for (let i = 0; i < 9; i++) {
    disc(ctx, BONE, hipX - i * (pw * 0.045), spineY - i * rise, boneW * 0.7);
  }
  // ribs hanging from the spine
  for (let i = 1; i < 7; i++) {
    const rx2 = hipX - i * (pw * 0.045);
    r(ctx, BONE, rx2, spineY - i * rise + 4, 5, room.h * 0.12 + i * 4);
  }
  // tail: long, descending behind
  for (let i = 1; i < 10; i++) {
    disc(ctx, BONE, hipX + boneW + i * (pw * 0.042), spineY + i * (room.h * 0.026), Math.max(3, boneW * 0.7 - i));
  }
  // skull: big head with jaw + teeth + eye
  const skx = hipX - 8 * (pw * 0.045);
  const sky = spineY - 8 * rise - room.h * 0.1;
  const skw = room.h * 0.16;
  r(ctx, BONE, skx - skw * 0.7, sky, skw, skw * 0.55);
  r(ctx, BONE, skx - skw * 0.62, sky + skw * 0.55, skw * 0.82, skw * 0.26); // jaw
  for (let t = 0; t < 6; t++) r(ctx, BONE, skx - skw * 0.58 + t * skw * 0.14, sky + skw * 0.48, 4, skw * 0.18); // teeth
  r(ctx, '#14181d', skx - skw * 0.06, sky + skw * 0.14, skw * 0.16, skw * 0.16); // eye socket
  // pterosaur skeleton wheeling overhead on wires
  const ptx = px + pw * 0.82;
  const pty = room.y + room.h * 0.18;
  r(ctx, pal.trim, ptx + 6, room.y, 2, pty - room.y); // wire
  r(ctx, BONE, ptx - 30, pty, 72, 5); // wingspan
  r(ctx, BONE, ptx - 42, pty - 6, 14, 5); // head crest
  r(ctx, BONE, ptx - 34, pty - 2, 18, 4); // beak
  r(ctx, BONE, ptx - 14, pty + 5, 5, 14); // body
  r(ctx, BONE, ptx + 24, pty - 8, 5, 10); // wing tip up
  r(ctx, BONE, ptx - 26, pty + 4, 5, 10); // wing tip down
  // rope stanchions
  for (const sx of [px + 10, px + pw - 20]) {
    r(ctx, '#f5c542', sx, room.floor - 54, 6, 54);
    disc(ctx, '#f5c542', sx + 3, room.floor - 56, 5);
  }
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    r(ctx, '#e8342a', px + 16 + t * (pw - 40), room.floor - 50 + Math.sin(t * Math.PI) * 8, 8, 3); // drooping rope
  }
  ctx.globalAlpha = 1;
  // info plaque
  r(ctx, pal.trim, room.x + room.w - 60, room.floor - 44, 40, 26);
  r(ctx, '#f2ecd8', room.x + room.w - 56, room.floor - 40, 32, 18);
  sh(ctx, room.x + room.w - 52, room.floor - 36, 24, 2, 0.4);
  sh(ctx, room.x + room.w - 52, room.floor - 30, 18, 2, 0.4);
};

/** Upright arcade cabinet: side art, glowing marquee, screen with sprites,
 * protruding control deck, coin door. */
function cabinet(ctx: Ctx, pal: { trim: string; glow: string; furnitureDark: string }, x: number, floor: number, body: string, glowC: string, rng: Rng) {
  const w = 60;
  const h = 128;
  shadow(ctx, x, floor, w);
  r(ctx, body, x, floor - h, w, h);
  r(ctx, '#14181d', x + 6, floor - h + 4, w - 12, h - 8);
  r(ctx, glowC, x + 4, floor - h + 4, w - 8, 14); // marquee
  r(ctx, '#ffffff', x + 14, floor - h + 9, w - 28, 3);
  halo(ctx, glowC, x - 4, floor - h - 8, w + 8, 28, 0.2);
  r(ctx, '#0d1117', x + 10, floor - h + 24, w - 20, 38); // screen
  for (let k = 0; k < 3; k++) r(ctx, [pal.glow, glowC, '#ffd166'][k], x + 14 + rng.int(0, 24), floor - h + 28 + k * 11, rng.int(5, 12), 5);
  fx(ctx, { kind: 'flicker', x: x + 10, y: floor - h + 24, w: w - 20, h: 38, color: pal.glow });
  r(ctx, body, x - 2, floor - h + 66, w + 4, 16); // control deck
  r(ctx, pal.trim, x - 2, floor - h + 66, w + 4, 3);
  disc(ctx, '#e8342a', x + 14, floor - h + 70, 4); // joystick ball
  r(ctx, '#14181d', x + 13, floor - h + 72, 2, 6);
  disc(ctx, '#ffd166', x + 32, floor - h + 75, 3);
  disc(ctx, '#38e1ff', x + 42, floor - h + 75, 3);
  r(ctx, pal.furnitureDark, x + 20, floor - 40, 20, 26); // coin door
  r(ctx, '#ffd166', x + 26, floor - 34, 8, 3);
  r(ctx, glowC, x, floor - h + 20, 3, h - 30); // side trim light
}

export const arcadeP: Painter = (ctx, room, pal, rng) => {
  // patterned carpet
  r(ctx, '#2a1e4a', room.x, room.floor - 10, room.w, 10);
  for (let i = 0; i < Math.floor(room.w / 24); i++) {
    r(ctx, ['#38e1ff', '#ff8fdc', '#ffd166'][rng.int(0, 2)], room.x + 6 + i * 24, room.floor - 8 + (i % 2) * 3, 5, 3);
  }
  // neon ARCADE sign: chunky glowing block letters
  const nx = room.x + room.w * 0.36;
  const ny = room.y + 22;
  const tw = pixelText(ctx, '#ff8fdc', 'ARCADE', nx, ny, 5);
  pixelText(ctx, '#ffd6f2', 'ARCADE', nx + 1, ny + 1, 2); // hot core shimmer
  halo(ctx, '#ff8fdc', nx - 12, ny - 10, tw + 24, 45, 0.22);
  // claw machine
  const cx = room.x + 14;
  shadow(ctx, cx, room.floor, 62);
  r(ctx, '#e8342a', cx, room.floor - 128, 62, 128);
  r(ctx, '#ffd166', cx, room.floor - 128, 62, 10);
  r(ctx, '#bfe3f0', cx + 6, room.floor - 114, 50, 66); // glass
  hl(ctx, cx + 8, room.floor - 112, 8, 62, 0.4);
  fx(ctx, { kind: 'sparkle', x: cx + 6, y: room.floor - 114, w: 50, h: 66, color: '#ffffff', n: 4, speed: 0.8 });
  for (let i = 0; i < 4; i++) {
    disc(ctx, ['#ff8fdc', '#7fc95c', '#ffd166', '#38e1ff'][i], cx + 14 + i * 11, room.floor - 56, 6); // plushies
    disc(ctx, ['#38e1ff', '#ffd166', '#ff8fdc', '#7fc95c'][i], cx + 18 + i * 10, room.floor - 64, 5);
  }
  r(ctx, pal.trim, cx + 28, room.floor - 114, 2, 26); // claw cable
  r(ctx, pal.trim, cx + 24, room.floor - 88, 10, 6); // claw
  r(ctx, '#ffd166', cx + 22, room.floor - 38, 18, 8); // prize chute
  // a row of upright cabinets
  const counterW = 96;
  const free = room.w - 96 - counterW - 150;
  const n = Math.max(2, Math.min(5, Math.floor(free / 72)));
  const bodies = [pal.furnitureDark, '#2a3a8c', '#8c2a5a', '#2a6a4a', '#5a2a8c'];
  const glows = ['#38e1ff', '#ffd166', '#ff8fdc', '#7fc95c', '#c9a5ff'];
  for (let i = 0; i < n; i++) cabinet(ctx, pal, room.x + 96 + i * 72, room.floor - 10, bodies[i % 5], glows[(i + 1) % 5], rng);
  // skee-ball lane
  const sx = room.x + 96 + n * 72 + 10;
  r(ctx, '#c9762e', sx, room.floor - 30, 90, 10); // lane flat
  r(ctx, '#8a5a2a', sx, room.floor - 20, 90, 10);
  for (let i = 0; i < 5; i++) r(ctx, '#c9762e', sx + 50 + i * 8, room.floor - 34 - i * 6, 10, 6); // ramp
  r(ctx, '#14181d', sx + 84, room.floor - 90, 40, 58); // target board
  ring(ctx, '#ffd166', sx + 104, room.floor - 64, 12, 2);
  ring(ctx, '#ff8fdc', sx + 104, room.floor - 64, 6, 2);
  r(ctx, '#ffd166', sx + 88, room.floor - 86, 32, 6); // score lights
  disc(ctx, '#eef2f5', sx + 20, room.floor - 34, 5); // ball
  // ticket counter with prizes
  const tx = room.x + room.w - counterW - 16;
  r(ctx, pal.furniture, tx, room.floor - 62, counterW, 10);
  r(ctx, pal.furnitureDark, tx, room.floor - 52, counterW, 42);
  r(ctx, '#bfe3f0', tx + 6, room.floor - 48, counterW - 12, 20); // display glass
  for (let k = 0; k < 5; k++) disc(ctx, ['#ff8fdc', '#ffd166', '#7fc95c', '#38e1ff', '#e8342a'][k], tx + 14 + k * 17, room.floor - 38, 5);
  shelf(ctx, pal, tx - 4, room.y + 40, counterW + 8, 1, rng);
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 6; i++) r(ctx, '#ffd166', tx + 20 + i * 6, room.floor - 70 + (i % 2) * 4, 6, 4); // ticket stream
  ctx.globalAlpha = 1;
};

export const aquariumP: Painter = (ctx, room, pal, rng) => {
  // giant tank: frame + water
  const tx = room.x + 10;
  const tw = room.w - 20;
  const ty = room.y + 16;
  const th = room.h - 60;
  r(ctx, pal.trim, tx - 4, ty - 4, tw + 8, th + 8);
  r(ctx, '#0e3a52', tx, ty, tw, th);
  r(ctx, '#1e5a7a', tx, ty, tw, th * 0.6);
  hl(ctx, tx + 8, ty + 6, tw * 0.3, 4, 0.25); // surface shimmer
  // coral + seaweed
  for (let cxx = tx + 16; cxx < tx + tw - 20; cxx += rng.int(50, 90)) {
    const ch = rng.int(16, 34);
    r(ctx, ['#ff8fdc', '#ff9d4d', '#7fc95c'][rng.int(0, 2)], cxx, ty + th - ch, 8, ch);
    r(ctx, ['#ff8fdc', '#ff9d4d'][rng.int(0, 1)], cxx - 6, ty + th - ch + 8, 6, 8);
  }
  r(ctx, '#e8d59a', tx, ty + th - 8, tw, 8); // sand
  // fish school
  for (let i = 0; i < Math.floor(tw / 40); i++) {
    const fx = tx + rng.int(14, tw - 26);
    const fy = ty + rng.int(14, th - 30);
    const fc = ['#ffd166', '#ff8fdc', '#38e1ff', '#ff9d4d'][rng.int(0, 3)];
    r(ctx, fc, fx, fy, 12, 7);
    r(ctx, fc, fx - 5, fy + 1, 5, 5); // tail
    r(ctx, '#14181d', fx + 8, fy + 2, 2, 2); // eye
  }
  // the shark
  const shx = tx + tw * 0.55;
  const shy = ty + th * 0.35;
  r(ctx, '#8a99a8', shx, shy, 70, 18);
  r(ctx, '#8a99a8', shx - 14, shy + 4, 14, 10); // tail
  r(ctx, '#8a99a8', shx + 24, shy - 10, 12, 10); // dorsal fin
  r(ctx, '#eef2f5', shx + 6, shy + 12, 58, 6); // belly
  r(ctx, '#14181d', shx + 58, shy + 4, 3, 3); // eye
  for (let t = 0; t < 3; t++) r(ctx, '#eef2f5', shx + 44 + t * 6, shy + 14, 3, 4); // teeth
  // bubbles
  for (let i = 0; i < 8; i++) {
    ring(ctx, 'rgba(255,255,255,0.5)', tx + rng.int(20, tw - 20), ty + rng.int(10, th - 16), rng.int(2, 4), 1);
  }
  // live school + rising bubbles + surface shimmer
  fx(ctx, {
    kind: 'swim', x: tx + 8, y: ty + 10, w: tw - 16, h: th - 26,
    color: '#ffd166', colors: ['#ffd166', '#ff8fdc', '#38e1ff', '#ff9d4d'],
    n: Math.max(3, Math.floor(tw / 130)),
  });
  fx(ctx, { kind: 'bubble', x: tx + tw * 0.28, y: ty + 8, w: 14, h: th - 20, color: '#dff3ff', n: 3, speed: 0.8 });
  fx(ctx, { kind: 'shimmer', x: tx + 4, y: ty + 4, w: tw - 8, h: 6, color: '#bfe9f5', n: 2 });
  // viewing bench
  r(ctx, pal.furniture, room.x + room.w * 0.3, room.floor - 24, room.w * 0.4, 8);
  r(ctx, pal.furnitureDark, room.x + room.w * 0.32, room.floor - 16, 8, 16);
  r(ctx, pal.furnitureDark, room.x + room.w * 0.66, room.floor - 16, 8, 16);
};

export const petstoreP: Painter = (ctx, room, pal, rng) => {
  // PETS sign
  const sx = room.x + room.w * 0.42;
  r(ctx, '#14181d', sx - 8, room.y + 14, 76, 32);
  pixelText(ctx, '#7fc95c', 'PETS', sx, room.y + 20, 4);
  halo(ctx, '#7fc95c', sx - 10, room.y + 12, 80, 36, 0.14);
  // kennel wall: 2 rows of windows with puppies / kittens / bunnies
  const kw = 58;
  const kh = Math.min(56, (room.floor - room.y - 70) / 2);
  const cols = room.w > 600 ? 3 : 2;
  const animals = ['#a8763e', '#8a99a8', '#eef2f5', '#d9a066', '#5a4a3a', '#c9a5ff'];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < cols; col++) {
      const wx = room.x + 14 + col * (kw + 8);
      const wy = room.y + 18 + row * (kh + 10);
      r(ctx, pal.trim, wx - 3, wy - 3, kw + 6, kh + 6);
      r(ctx, '#2a3a48', wx, wy, kw, kh);
      r(ctx, '#e8c46f', wx, wy + kh - 8, kw, 8); // straw
      const kind = (row * cols + col) % 3; // 0 dog, 1 cat, 2 bunny
      const fc = animals[(row * 3 + col * 2) % animals.length];
      const ax = wx + kw / 2;
      const ay = wy + kh - 22;
      disc(ctx, fc, ax, ay + 6, 11); // body
      disc(ctx, fc, ax, ay - 6, 10); // head
      if (kind === 0) {
        r(ctx, shadeHex(fc), ax - 13, ay - 12, 6, 14);
        r(ctx, shadeHex(fc), ax + 7, ay - 12, 6, 14);
        r(ctx, '#e86a5a', ax - 2, ay + 2, 4, 4); // tongue
      } else if (kind === 1) {
        r(ctx, fc, ax - 10, ay - 20, 6, 8);
        r(ctx, fc, ax + 4, ay - 20, 6, 8);
        r(ctx, fc, ax + 12, ay + 2, 10, 4); // tail
      } else {
        r(ctx, fc, ax - 6, ay - 30, 5, 16);
        r(ctx, fc, ax + 2, ay - 30, 5, 16);
        r(ctx, '#ff8fdc', ax - 5, ay - 27, 3, 10);
      }
      r(ctx, '#14181d', ax - 5, ay - 8, 3, 3);
      r(ctx, '#14181d', ax + 3, ay - 8, 3, 3);
      disc(ctx, '#14181d', ax, ay - 2, 2);
      ctx.globalAlpha = 0.45;
      for (let b = 0; b < 5; b++) r(ctx, pal.trim, wx + 5 + b * 12, wy, 2, kh);
      ctx.globalAlpha = 1;
      r(ctx, '#eef2f5', wx + kw - 18, wy + 4, 14, 8); // name tag
    }
  }
  // shop counter with register + shopkeeper
  const cw = Math.min(150, room.w * 0.24);
  const cx = room.x + 14 + cols * (kw + 8) + 30;
  figure(ctx, cx + cw * 0.6, room.floor - 36, '#2a9d4f', 'stand', SKINS[rng.int(0, 3)], HAIRS[rng.int(0, 3)]);
  r(ctx, '#eef2f5', cx + cw * 0.6 - 8, room.floor - 70, 17, 8); // apron bib
  shadow(ctx, cx, room.floor, cw);
  r(ctx, pal.furniture, cx, room.floor - 48, cw, 48);
  r(ctx, pal.trim, cx - 4, room.floor - 52, cw + 8, 6);
  hl(ctx, cx - 4, room.floor - 52, cw + 8, 2, 0.3);
  r(ctx, pal.furnitureDark, cx + 10, room.floor - 40, cw - 20, 30); // front panel
  disc(ctx, '#7fc95c', cx + cw / 2, room.floor - 25, 9); // paw logo
  r(ctx, '#2c3138', cx + 8, room.floor - 70, 30, 18); // register
  r(ctx, '#7fc95c', cx + 12, room.floor - 67, 14, 5);
  r(ctx, '#ffd166', cx + cw - 30, room.floor - 62, 18, 10); // treat jar
  r(ctx, '#bfe3f0', cx + cw - 32, room.floor - 72, 22, 12);
  // hamster habitat with tubes (wider shops)
  if (room.w > 600) {
    const hx = cx + cw + 30;
    r(ctx, pal.furnitureDark, hx - 4, room.floor - 44, 120, 44);
    r(ctx, '#bfe3f0', hx, room.floor - 92, 52, 48);
    r(ctx, '#bfe3f0', hx + 60, room.floor - 84, 52, 40);
    r(ctx, '#e8c46f', hx, room.floor - 54, 52, 10);
    r(ctx, '#e8c46f', hx + 60, room.floor - 54, 52, 10);
    r(ctx, '#ffd166', hx + 50, room.floor - 110, 8, 30); // tube
    r(ctx, '#ffd166', hx + 26, room.floor - 114, 32, 8);
    r(ctx, '#ffd166', hx + 50, room.floor - 110, 30, 8);
    ring(ctx, '#e86a5a', hx + 20, room.floor - 72, 12, 3); // wheel
    disc(ctx, '#d9a066', hx + 84, room.floor - 60, 6); // hamster
    hl(ctx, hx + 2, room.floor - 90, 6, 40, 0.35);
  }
  // fish tank on a stand
  const ftw = Math.min(100, room.w * 0.18);
  const ftx = room.x + room.w - ftw - 50;
  r(ctx, pal.furniture, ftx, room.floor - 40, ftw, 40);
  r(ctx, pal.furnitureDark, ftx + 6, room.floor - 32, ftw - 12, 24);
  r(ctx, '#2c3138', ftx - 2, room.floor - 98, ftw + 4, 6);
  r(ctx, '#2e7fa8', ftx, room.floor - 92, ftw, 52);
  r(ctx, '#e8c46f', ftx, room.floor - 46, ftw, 6); // sand
  for (let i = 0; i < 3; i++) r(ctx, '#2a9d4f', ftx + 10 + i * (ftw / 3), room.floor - 70 + i * 4, 4, 26 - i * 4); // weed
  r(ctx, '#ff7b2e', ftx + ftw * 0.3, room.floor - 76, 12, 7); // fish
  r(ctx, '#ff7b2e', ftx + ftw * 0.3 + 12, room.floor - 78, 4, 11);
  r(ctx, '#ffd166', ftx + ftw * 0.6, room.floor - 62, 10, 6);
  r(ctx, '#ff8fdc', ftx + ftw * 0.15, room.floor - 58, 8, 5);
  hl(ctx, ftx + 4, room.floor - 90, 6, 40, 0.35);
  halo(ctx, '#7fd3f0', ftx - 4, room.floor - 96, ftw + 8, 56, 0.1);
  fx(ctx, { kind: 'bubble', x: ftx + ftw * 0.75, y: room.floor - 88, w: 10, h: 40, color: '#dff3ff', n: 2, speed: 0.8 });
  // bird cage hanging top right
  const bcx = room.x + room.w - 40;
  r(ctx, pal.trim, bcx + 9, room.y + 8, 3, 14);
  r(ctx, pal.trim, bcx - 4, room.y + 22, 30, 4);
  r(ctx, pal.trim, bcx - 4, room.y + 62, 30, 4);
  ctx.globalAlpha = 0.7;
  for (let b = 0; b < 6; b++) r(ctx, pal.trim, bcx - 4 + b * 5, room.y + 26, 2, 36);
  ctx.globalAlpha = 1;
  disc(ctx, '#7fc95c', bcx + 10, room.y + 46, 7);
  r(ctx, '#ffd166', bcx + 16, room.y + 45, 5, 3);
  r(ctx, '#e63946', bcx + 6, room.y + 38, 6, 4); // crest
  // food bags + a loose puppy with a ball
  const bagX = Math.max(ftx - 80, cx + cw + 14 + (room.w > 600 ? 150 : 0));
  for (let i = 0; i < 3 && bagX + 66 < ftx; i++) {
    const fbx = bagX + i * 22;
    r(ctx, ['#e86a5a', '#7fc95c', '#ffd166'][i], fbx, room.floor - 38 + i * 4, 20, 38 - i * 4);
    r(ctx, '#eef2f5', fbx + 4, room.floor - 28 + i * 4, 12, 8);
  }
  const px = room.x + 30;
  disc(ctx, '#d9a066', px + 20, room.floor - 12, 10);
  disc(ctx, '#d9a066', px + 6, room.floor - 20, 8);
  r(ctx, '#a8763e', px - 2, room.floor - 26, 5, 10);
  r(ctx, '#14181d', px + 4, room.floor - 22, 2, 2);
  r(ctx, '#d9a066', px + 28, room.floor - 18, 8, 3); // wagging tail
  disc(ctx, '#e63946', px + 50, room.floor - 6, 5); // ball
};

function shadeHex(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v * 0.72).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

export const dojoP: Painter = (ctx, room, pal) => {
  // tatami mat floor
  r(ctx, '#d8c992', room.x, room.floor - 14, room.w, 14);
  ctx.globalAlpha = 0.3;
  for (let mx = room.x + 50; mx < room.x + room.w - 10; mx += 50) r(ctx, '#8a7a4a', mx, room.floor - 12, 3, 12);
  ctx.globalAlpha = 1;
  r(ctx, '#e8342a', room.x + room.w * 0.3, room.floor - 14, room.w * 0.4, 3); // sparring line
  // belt rack: the whole rainbow
  const belts = ['#eef2f5', '#ffd166', '#7fc95c', '#3a8fd4', '#e8342a', '#14181d'];
  const brx = room.x + 16;
  r(ctx, pal.furniture, brx - 4, room.y + 24, belts.length * 18 + 8, 6);
  belts.forEach((b, i) => {
    r(ctx, b, brx + i * 18, room.y + 30, 10, 36);
    r(ctx, b, brx + i * 18 - 2, room.y + 46, 14, 5); // knot
  });
  // wall scroll
  const wx = room.x + room.w * 0.48;
  r(ctx, pal.trim, wx - 3, room.y + 18, 30, 5);
  r(ctx, '#f2ecd8', wx, room.y + 23, 24, 64);
  sh(ctx, wx + 6, room.y + 32, 12, 8, 0.5);
  sh(ctx, wx + 6, room.y + 48, 12, 8, 0.5);
  sh(ctx, wx + 6, room.y + 64, 12, 8, 0.5);
  // punching bag
  const pbx = room.x + room.w - 70;
  r(ctx, pal.trim, pbx + 12, room.y, 4, 22);
  r(ctx, '#e8342a', pbx, room.y + 22, 28, 74);
  hl(ctx, pbx + 3, room.y + 26, 6, 66, 0.2);
  r(ctx, '#14181d', pbx, room.y + 52, 28, 8); // strap
  // kick pads + trophy
  r(ctx, '#3a8fd4', room.x + room.w * 0.62, room.floor - 30, 14, 30);
  r(ctx, '#e86a5a', room.x + room.w * 0.62 + 18, room.floor - 26, 14, 26);
  r(ctx, '#f5c542', room.x + room.w * 0.36, room.floor - 34, 14, 12); // trophy
  r(ctx, '#f5c542', room.x + room.w * 0.36 + 4, room.floor - 22, 6, 8);
};

export const skateparkP: Painter = (ctx, room, pal) => {
  const CONCRETE = '#9a958c';
  // big graffiti mural across the back wall
  ctx.globalAlpha = 0.85;
  const mural = [pal.accent, '#ff8fdc', '#ffd166', '#38e1ff'];
  const mw2 = room.w * 0.5;
  const mx2 = room.x + room.w * 0.25;
  for (let i = 0; i < Math.floor(mw2 / 30); i++) {
    const bh2 = 16 + ((i * 37) % 3) * 12;
    r(ctx, mural[i % mural.length], mx2 + i * 30, room.y + 40 + ((i * 23) % 2) * 14, 26, bh2);
  }
  ctx.globalAlpha = 1;
  hl(ctx, mx2, room.y + 36, mw2, 4, 0.2);
  sh(ctx, mx2 + 10, room.y + 96, mw2 - 20, 6, 0.15); // drip shadow
  // halfpipe: two quarter curves scaled to the room + deck platforms
  const hw = room.w - 40;
  const hx = room.x + 20;
  const steps = 14;
  const pipeH = room.h * 0.36;
  const runL = Math.min(130, room.w * 0.16);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const h = Math.round(pipeH * t * t); // quarter-pipe curve
    const segW = runL / steps + 1;
    r(ctx, CONCRETE, hx + (steps - 1 - i) * (runL / steps), room.floor - 8 - h, segW + 1, 8 + h);
    r(ctx, CONCRETE, hx + hw - (steps - i) * (runL / steps), room.floor - 8 - h, segW + 1, 8 + h);
  }
  r(ctx, CONCRETE, hx + runL, room.floor - 8, hw - runL * 2, 8); // flat
  for (const [cx2, dir] of [[hx, 1], [hx + hw, -1]] as const) {
    r(ctx, pal.trim, cx2 - (dir > 0 ? 8 : 2), room.floor - 8 - pipeH, 10, 4); // coping
    r(ctx, CONCRETE, cx2 - (dir > 0 ? 16 : 30), room.floor - 8 - pipeH, 46, 8); // deck
    r(ctx, pal.trim, cx2 - (dir > 0 ? 14 : 26), room.floor - 8 - pipeH - 26, 4, 26); // rail posts
    r(ctx, pal.trim, cx2 - (dir > 0 ? 14 : 26), room.floor - 8 - pipeH - 26, 40 * dir, 4);
  }
  hl(ctx, hx + 14, room.floor - 8 - pipeH * 0.45, 18, 3, 0.2); // wax sheen
  // fun box with grind rail in the middle
  const fbx = room.x + room.w * 0.44;
  const fbw = Math.min(150, room.w * 0.18);
  r(ctx, CONCRETE, fbx, room.floor - 30, fbw, 22);
  r(ctx, CONCRETE, fbx - 20, room.floor - 14, fbw + 40, 6);
  r(ctx, pal.trim, fbx + 8, room.floor - 34, fbw - 16, 4); // rail on top
  hl(ctx, fbx, room.floor - 30, fbw, 3, 0.2);
  // skateboard + helmet
  const sbx = room.x + room.w * 0.3;
  r(ctx, '#e8342a', sbx, room.floor - 14, 34, 5);
  disc(ctx, '#14181d', sbx + 7, room.floor - 6, 4);
  disc(ctx, '#14181d', sbx + 27, room.floor - 6, 4);
  disc(ctx, '#3a8fd4', room.x + room.w * 0.68, room.floor - 12, 8); // helmet
  r(ctx, '#3a8fd4', room.x + room.w * 0.68 - 8, room.floor - 12, 16, 6);
  // caution sign
  r(ctx, '#ffd166', room.x + 10, room.y + 30, 26, 22);
  r(ctx, '#14181d', room.x + 20, room.y + 34, 6, 10);
  r(ctx, '#14181d', room.x + 20, room.y + 46, 6, 3);
};
