/**
 * Painters: home & living rooms (256 art px per cell).
 * bedroom · kitchen · hallway · bathroom · storage · living · dining · chill ·
 * buffet · library · greenhouse
 */
import {
  barrel, bed, ceilingLamp, couch, crate, disc, figure, halo, hl, plant, poster, r,
  ring, rug, sconce, sh, shadow, shelf, table, type Painter,
} from './kit';

export const bedroomP: Painter = (ctx, room, pal, rng, _def, theme) => {
  ceilingLamp(ctx, pal, theme, room.x + room.w * 0.58, room.y);
  rug(ctx, pal, room.x + room.w * 0.28, room.floor, room.w * 0.5);
  bed(ctx, pal, theme, room.x + 14, room.floor, Math.min(150, room.w * 0.48));
  // nightstand + lamp
  const nx = room.x + Math.min(150, room.w * 0.48) + 26;
  table(ctx, pal, nx, room.floor, 40);
  r(ctx, pal.glow, nx + 12, room.floor - 60, 16, 14); // lamp shade
  r(ctx, pal.trim, nx + 18, room.floor - 48, 4, 8);
  halo(ctx, pal.glow, nx, room.floor - 68, 40, 24);
  poster(ctx, pal, room.x + room.w - 120, room.y + 26, 48, 36);
  if (room.w > 420) {
    // dresser with drawers + round mirror
    const dx = room.x + room.w - 190;
    shadow(ctx, dx, room.floor, 80);
    r(ctx, pal.furniture, dx, room.floor - 68, 80, 68);
    hl(ctx, dx, room.floor - 68, 80, 4);
    for (let d = 0; d < 3; d++) {
      sh(ctx, dx + 6, room.floor - 56 + d * 18, 68, 2, 0.4);
      r(ctx, pal.trim, dx + 34, room.floor - 62 + d * 18, 12, 4);
    }
    disc(ctx, pal.trim, dx + 40, room.floor - 96, 20);
    disc(ctx, '#bfe3f0', dx + 40, room.floor - 96, 15);
    hl(ctx, dx + 32, room.floor - 104, 6, 12, 0.5);
  }
  if (room.w > 620) shelf(ctx, pal, room.x + room.w * 0.5, room.y + 32, 110, 1, rng);
  r(ctx, pal.accent, room.x + 34, room.floor - 6, 10, 6); // slippers
  r(ctx, pal.accent, room.x + 48, room.floor - 6, 10, 6);
};

export const kitchenP: Painter = (ctx, room, pal, rng) => {
  // backsplash tiles
  ctx.globalAlpha = 0.2;
  for (let tx = room.x + 8; tx < room.x + room.w - 8; tx += 20) r(ctx, pal.trim, tx, room.floor - 88, 2, 32);
  for (let ty = room.floor - 88; ty < room.floor - 56; ty += 16) r(ctx, pal.trim, room.x + 8, ty, room.w - 16, 2);
  ctx.globalAlpha = 1;
  // counter + cabinet doors
  r(ctx, pal.furniture, room.x + 8, room.floor - 56, room.w - 16, 12);
  hl(ctx, room.x + 8, room.floor - 56, room.w - 16, 4);
  r(ctx, pal.furnitureDark, room.x + 8, room.floor - 44, room.w - 16, 44);
  for (let cx = room.x + 20; cx < room.x + room.w - 40; cx += 52) {
    sh(ctx, cx + 40, room.floor - 40, 2, 36, 0.35);
    r(ctx, pal.trim, cx + 16, room.floor - 32, 10, 4); // handle
  }
  // stove + hood + steaming pot
  const sx = room.x + room.w * 0.38;
  r(ctx, pal.trim, sx, room.floor - 60, 64, 60);
  hl(ctx, sx, room.floor - 60, 64, 4);
  r(ctx, pal.furnitureDark, sx + 6, room.floor - 56, 22, 6);
  r(ctx, pal.furnitureDark, sx + 36, room.floor - 56, 22, 6);
  r(ctx, pal.glow, sx + 12, room.floor - 36, 40, 20); // oven window
  sh(ctx, sx + 12, room.floor - 26, 40, 10, 0.3);
  r(ctx, pal.furnitureDark, sx + 8, room.y + 16, 48, 24); // hood
  r(ctx, pal.furnitureDark, sx + 24, room.y, 16, 16); // duct
  r(ctx, pal.glow, sx + 8, room.floor - 72, 20, 12); // pot
  r(ctx, pal.furnitureDark, sx + 28, room.floor - 68, 8, 3); // handle
  hl(ctx, sx + 4, room.floor - 88, 6, 12, 0.3); // steam
  hl(ctx, sx + 16, room.floor - 96, 6, 16, 0.22);
  // fridge
  const fx = room.x + room.w - 72;
  shadow(ctx, fx, room.floor, 56);
  r(ctx, pal.trim, fx, room.floor - 104, 56, 104);
  hl(ctx, fx, room.floor - 104, 8, 104);
  sh(ctx, fx + 4, room.floor - 68, 48, 3, 0.4);
  r(ctx, pal.accent, fx + 42, room.floor - 96, 6, 20);
  r(ctx, pal.accent, fx + 42, room.floor - 60, 6, 28);
  r(ctx, pal.glow, fx + 8, room.floor - 96, 14, 10); // magnet drawing
  // upper cabinets + hanging pot rack + jars
  r(ctx, pal.furniture, room.x + 12, room.y + 16, room.w * 0.28, 36);
  sh(ctx, room.x + 12, room.y + 44, room.w * 0.28, 8);
  for (let cx = room.x + 20; cx < room.x + room.w * 0.28; cx += 48) r(ctx, pal.trim, cx, room.y + 30, 8, 4);
  if (room.w > 500) {
    const rx = room.x + room.w * 0.62;
    r(ctx, pal.trim, rx, room.y + 20, 90, 4); // rack bar
    for (let i = 0; i < 3; i++) {
      r(ctx, pal.trim, rx + 10 + i * 30, room.y + 24, 2, 8);
      r(ctx, pal.furnitureDark, rx + 2 + i * 30, room.y + 32, 18, 12); // pots
      hl(ctx, rx + 4 + i * 30, room.y + 34, 4, 8, 0.3);
    }
  }
  for (let j = 0; j < 3; j++) r(ctx, rng.chance(0.5) ? pal.accent : pal.glow, room.x + room.w * 0.3 + 28 + j * 20, room.y + 38, 12, 16); // jars
};

export const hallwayP: Painter = (ctx, room, pal, rng, _def, theme) => {
  // floor runner
  r(ctx, pal.accent, room.x + 12, room.floor - 8, room.w - 24, 8);
  ctx.globalAlpha = 0.35;
  for (let fx = room.x + 24; fx < room.x + room.w - 24; fx += 28) r(ctx, pal.furnitureDark, fx, room.floor - 8, 8, 8);
  ctx.globalAlpha = 1;
  const n = Math.max(1, Math.round(room.w / 180));
  for (let i = 0; i < n; i++) sconce(ctx, pal, theme, room.x + ((i + 0.5) * room.w) / n - 8, room.y + 44);
  // directional sign
  const sx = room.x + room.w * 0.5 - 32;
  r(ctx, pal.furnitureDark, sx, room.y + 88, 64, 24);
  r(ctx, pal.accent, sx + 8, room.y + 96, 24, 8);
  r(ctx, pal.accent, sx + 36, room.y + 94, 8, 12); // arrow head
  r(ctx, pal.trim, room.x, room.floor - 16, room.w, 4); // skirting
  if (rng.chance(0.5)) {
    // small bench
    const bx = room.x + rng.int(20, Math.max(21, room.w - 90));
    shadow(ctx, bx, room.floor, 60);
    r(ctx, pal.furniture, bx, room.floor - 28, 60, 8);
    r(ctx, pal.furnitureDark, bx + 6, room.floor - 20, 6, 20);
    r(ctx, pal.furnitureDark, bx + 48, room.floor - 20, 6, 20);
  }
};

export const bathroomP: Painter = (ctx, room, pal, rng) => {
  // glossy white wall tiles to shoulder height, with grout + a trim row
  const tileTop = room.floor - 96;
  ctx.globalAlpha = 0.55;
  r(ctx, '#e8eef2', room.x, tileTop, room.w, room.floor - tileTop);
  ctx.globalAlpha = 1;
  for (let ty = tileTop; ty < room.floor; ty += 20) {
    sh(ctx, room.x, ty, room.w, 2, 0.18);
    for (let tx = room.x + ((ty - tileTop) % 40 === 0 ? 0 : 12); tx < room.x + room.w; tx += 24) {
      sh(ctx, tx, ty, 2, 20, 0.14);
      hl(ctx, tx + 3, ty + 3, 6, 2, 0.35); // glaze glint
    }
  }
  r(ctx, pal.accent, room.x, tileTop - 6, room.w, 6); // accent trim row
  // shelf of toiletries above the toilet
  r(ctx, pal.trim, room.x + 12, room.y + 70, 56, 5);
  r(ctx, '#7fc9e8', room.x + 16, room.y + 54, 9, 16);
  r(ctx, '#ff8fdc', room.x + 28, room.y + 58, 8, 12);
  r(ctx, '#eef2f5', room.x + 40, room.y + 50, 10, 20);
  r(ctx, '#7fc95c', room.x + 54, room.y + 60, 8, 10);
  // toilet roll holder
  r(ctx, pal.trim, room.x + 62, room.floor - 70, 10, 3);
  r(ctx, '#f4f4f4', room.x + 63, room.floor - 67, 9, 10);
  // toilet
  shadow(ctx, room.x + 16, room.floor, 44);
  r(ctx, '#eef2f5', room.x + 16, room.floor - 52, 12, 36);
  r(ctx, '#eef2f5', room.x + 20, room.floor - 28, 36, 16);
  r(ctx, '#eef2f5', room.x + 24, room.floor - 12, 12, 12);
  sh(ctx, room.x + 20, room.floor - 20, 36, 4, 0.15);
  r(ctx, pal.trim, room.x + 18, room.floor - 56, 8, 4); // flush button
  // pedestal sink + mirror
  const px = room.x + 84;
  r(ctx, '#eef2f5', px, room.floor - 52, 40, 12);
  r(ctx, '#eef2f5', px + 14, room.floor - 40, 12, 40);
  r(ctx, pal.trim, px + 16, room.floor - 58, 8, 6); // tap
  r(ctx, pal.trim, px - 4, room.y + 20, 48, 40); // mirror frame
  r(ctx, '#bfe3f0', px, room.y + 24, 40, 32);
  hl(ctx, px + 4, room.y + 26, 8, 28, 0.5);
  // towel bar
  r(ctx, pal.trim, px + 60, room.y + 52, 44, 4);
  r(ctx, pal.accent, px + 66, room.y + 56, 14, 28);
  r(ctx, pal.glow, px + 84, room.y + 56, 14, 24);
  // tub with duck
  if (room.w > 400) {
    const tx = room.x + room.w - 140;
    shadow(ctx, tx, room.floor, 124);
    r(ctx, '#eef2f5', tx, room.floor - 44, 124, 36);
    hl(ctx, tx, room.floor - 44, 124, 6);
    r(ctx, '#9fd8ea', tx + 8, room.floor - 36, 108, 12);
    hl(ctx, tx + 16, room.floor - 36, 12, 4, 0.5);
    hl(ctx, tx + 40, room.floor - 38, 10, 4, 0.5);
    r(ctx, '#ffd166', tx + 70, room.floor - 42, 12, 8); // duck!
    r(ctx, '#ff9d4d', tx + 82, room.floor - 40, 4, 3);
    r(ctx, pal.trim, tx + 4, room.floor - 8, 10, 8); // feet
    r(ctx, pal.trim, tx + 110, room.floor - 8, 10, 8);
    r(ctx, pal.trim, tx + 12, room.floor - 68, 6, 24); // faucet
  }
  r(ctx, pal.accent, room.x + 68, room.floor - 6, 32, 6); // bathmat
  if (rng.chance(0.6)) plant(ctx, pal, room.x + room.w - 44, room.floor);
};

export const storageP: Painter = (ctx, room, pal, rng) => {
  // bare bulb
  const bx = room.x + room.w / 2;
  r(ctx, pal.trim, bx, room.y, 4, 28);
  r(ctx, pal.glow, bx - 6, room.y + 28, 16, 16);
  halo(ctx, pal.glow, bx - 24, room.y + 24, 52, 40);
  // crate stacks
  let x = room.x + 12;
  while (x < room.x + room.w - 60) {
    const s = rng.int(40, 56);
    crate(ctx, pal, x, room.floor - s, s);
    if (rng.chance(0.6)) crate(ctx, pal, x + rng.int(0, 12), room.floor - s - (s - 8), s - 8);
    x += s + rng.int(8, 24);
  }
  barrel(ctx, pal, room.x + room.w - 52, room.floor);
  if (room.w > 280) shelf(ctx, pal, room.x + 16, room.y + 20, room.w - 32, 1, rng);
  // hanging tools + cobweb corner
  for (let hx = room.x + 28; hx < room.x + room.w - 40; hx += rng.int(60, 100)) {
    if (rng.chance(0.5)) {
      r(ctx, pal.trim, hx, room.y + 72, 4, 8);
      r(ctx, pal.furnitureDark, hx - 4, room.y + 80, 12, 20);
    }
  }
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 4; i++) r(ctx, '#ffffff', room.x + room.w - 20 - i * 7, room.y + 4 + i * 6, 8, 2);
  ctx.globalAlpha = 1;
  for (let fx = 0; fx < 4; fx++) r(ctx, fx % 2 ? pal.glow : pal.furnitureDark, room.x + 4 + fx * 12, room.floor - 4, 12, 4);
};

export const livingP: Painter = (ctx, room, pal, rng, _def, theme) => {
  ceilingLamp(ctx, pal, theme, room.x + room.w * 0.3, room.y);
  rug(ctx, pal, room.x + room.w * 0.2, room.floor, room.w * 0.55);
  couch(ctx, pal, theme, room.x + room.w * 0.22, room.floor, Math.min(170, room.w * 0.36));
  const tx = room.x + room.w * 0.22 + Math.min(170, room.w * 0.36) + 20;
  table(ctx, pal, tx, room.floor, 52);
  r(ctx, pal.glow, tx + 8, room.floor - 48, 10, 8); // mugs
  r(ctx, pal.accent, tx + 24, room.floor - 48, 10, 8);
  if (room.w > 520) {
    // fireplace with mantle
    const fx = room.x + room.w - 140;
    r(ctx, pal.furnitureDark, fx, room.floor - 88, 96, 88);
    r(ctx, pal.trim, fx - 6, room.floor - 96, 108, 12);
    r(ctx, '#1a1410', fx + 20, room.floor - 64, 56, 64);
    r(ctx, '#ff9d4d', fx + 30, room.floor - 32, 36, 24);
    r(ctx, '#ffd166', fx + 40, room.floor - 40, 16, 16);
    halo(ctx, '#ff9d4d', fx + 12, room.floor - 56, 72, 56, 0.2);
    r(ctx, pal.furnitureDark, fx + 26, room.floor - 8, 44, 4); // logs
    r(ctx, pal.accent, fx + 10, room.floor - 112, 20, 16); // mantle trinkets
    r(ctx, pal.glow, fx + 60, room.floor - 108, 16, 12);
  } else {
    const lx = room.x + room.w - 52;
    r(ctx, pal.trim, lx + 8, room.floor - 80, 6, 80);
    r(ctx, pal.glow, lx, room.floor - 100, 24, 20);
    halo(ctx, pal.glow, lx - 12, room.floor - 108, 48, 36);
  }
  shelf(ctx, pal, room.x + 16, room.y + 28, 96, Math.max(1, Math.floor((room.h - 80) / 44)), rng);
  plant(ctx, pal, room.x + room.w * 0.62, room.floor);
  poster(ctx, pal, room.x + room.w * 0.44, room.y + 24, 40, 32);
  // sleeping cat on the rug
  const cx = room.x + room.w * 0.45;
  disc(ctx, pal.furnitureDark, cx, room.floor - 10, 10);
  disc(ctx, pal.furnitureDark, cx + 12, room.floor - 12, 6);
  r(ctx, pal.furnitureDark, cx + 15, room.floor - 20, 3, 5); // ears
  r(ctx, pal.furnitureDark, cx + 10, room.floor - 20, 3, 5);
  r(ctx, pal.furnitureDark, cx - 16, room.floor - 8, 10, 3); // tail
};

export const diningP: Painter = (ctx, room, pal, rng, _def, theme) => {
  ceilingLamp(ctx, pal, theme, room.x + room.w * 0.5, room.y);
  rug(ctx, pal, room.x + room.w * 0.12, room.floor, room.w * 0.76);
  // long table
  const tx = room.x + room.w * 0.16;
  const tw = room.w * 0.68;
  shadow(ctx, tx, room.floor, tw);
  r(ctx, pal.furniture, tx, room.floor - 44, tw, 10);
  hl(ctx, tx, room.floor - 44, tw, 3);
  r(ctx, pal.furnitureDark, tx + 10, room.floor - 34, 8, 34);
  r(ctx, pal.furnitureDark, tx + tw - 18, room.floor - 34, 8, 34);
  // chairs: tall spindle backs visible behind the table
  for (let cx = tx + 16; cx < tx + tw - 30; cx += 56) {
    r(ctx, pal.furnitureDark, cx, room.floor - 90, 32, 8); // top rail
    hl(ctx, cx, room.floor - 90, 32, 2, 0.2);
    for (let k = 4; k < 30; k += 9) r(ctx, pal.furnitureDark, cx + k, room.floor - 82, 4, 38); // spindles
    r(ctx, pal.furnitureDark, cx, room.floor - 90, 5, 90); // posts
    r(ctx, pal.furnitureDark, cx + 27, room.floor - 90, 5, 90);
  }
  // place settings + centerpiece candles
  for (let px = tx + 22; px < tx + tw - 24; px += 56) {
    disc(ctx, pal.glow, px + 10, room.floor - 46, 7); // plate
    r(ctx, pal.trim, px + 22, room.floor - 50, 2, 8); // fork
  }
  const mid = tx + tw / 2;
  // the feast: roast on a platter, a cake, a fruit bowl
  disc(ctx, '#eef2f5', mid - 70, room.floor - 46, 16);
  r(ctx, '#b5652e', mid - 82, room.floor - 60, 24, 14);
  r(ctx, '#d98a4a', mid - 80, room.floor - 60, 18, 4);
  r(ctx, '#eef2f5', mid - 62, room.floor - 58, 8, 4); // drumstick bone
  if (tw > 300) {
    r(ctx, '#f2ecd8', mid + 46, room.floor - 64, 30, 20); // cake
    r(ctx, '#ff8fdc', mid + 46, room.floor - 64, 30, 6);
    r(ctx, '#e8342a', mid + 58, room.floor - 70, 5, 6); // cherry
    disc(ctx, pal.trim, mid + 104, room.floor - 48, 12); // fruit bowl
    disc(ctx, '#e8342a', mid + 98, room.floor - 56, 5);
    disc(ctx, '#ffd166', mid + 108, room.floor - 57, 5);
    disc(ctx, '#7fc95c', mid + 103, room.floor - 62, 5);
  }
  r(ctx, pal.trim, mid - 14, room.floor - 52, 28, 6); // candelabra base
  for (let i = 0; i < 3; i++) {
    r(ctx, pal.glow, mid - 10 + i * 9, room.floor - 62, 3, 10);
    r(ctx, '#ffd166', mid - 10 + i * 9, room.floor - 66, 3, 4);
    halo(ctx, '#ffd166', mid - 13 + i * 9, room.floor - 70, 9, 10, 0.25);
  }
  // sideboard with dishes
  if (room.w > 420) {
    const sx = room.x + room.w - 84;
    shadow(ctx, sx, room.floor, 68);
    r(ctx, pal.furniture, sx, room.floor - 56, 68, 56);
    hl(ctx, sx, room.floor - 56, 68, 4);
    sh(ctx, sx + 32, room.floor - 50, 2, 44, 0.35);
    disc(ctx, pal.glow, sx + 16, room.floor - 64, 7);
    disc(ctx, pal.accent, sx + 40, room.floor - 64, 7);
  }
  if (rng.chance(0.6)) poster(ctx, pal, room.x + 24, room.y + 28, 36, 28);
};

/** A slouchy beanbag: wide base, tapering top, a dent where you sit. */
function beanbag(ctx: Parameters<Painter>[0], color: string, x: number, floor: number, w: number) {
  shadow(ctx, x - 4, floor, w + 8);
  for (let k = 0; k < 44; k += 2) {
    const t = k / 44;
    const span = w * (0.55 + 0.45 * Math.sin(Math.min(1, (1 - t) * 1.5) * Math.PI * 0.5));
    r(ctx, color, x + (w - span) / 2, floor - k - 2, span, 2);
  }
  sh(ctx, x + w * 0.3, floor - 30, w * 0.4, 8, 0.25); // the dent
  hl(ctx, x + w * 0.2, floor - 40, w * 0.25, 4, 0.3);
  sh(ctx, x, floor - 8, w, 6, 0.2);
}

export const chillP: Painter = (ctx, room, pal, rng) => {
  rug(ctx, pal, room.x + 16, room.floor, room.w - 32);
  // fairy-light canopy draped from the ceiling
  for (let x = room.x + 30; x < room.x + room.w - 30; x += 18) {
    const t = (x - room.x) / room.w;
    const y = room.y + 18 + Math.sin(t * Math.PI * 3) * 8 + 8;
    r(ctx, '#ffe7a8', x, y, 4, 4);
    halo(ctx, '#ffe7a8', x - 5, y - 5, 14, 14, 0.12);
  }
  // beanbags
  const n = room.w > 400 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    beanbag(ctx, [pal.accent, pal.glow, pal.trim][i % 3], room.x + 24 + i * (room.w * 0.26), room.floor, 64);
  }
  // hanging egg chair (wider rooms)
  if (room.w > 560) {
    const ex = room.x + room.w * 0.7;
    r(ctx, pal.trim, ex + 28, room.y, 3, room.floor - room.y - 120);
    ring(ctx, pal.furniture, ex + 30, room.floor - 84, 34, 5);
    for (let k = -28; k < 30; k += 8) r(ctx, pal.furnitureDark, ex + 30 + k, room.floor - 116 + Math.abs(k) * 0.3, 2, 60); // wicker
    r(ctx, pal.accent, ex + 10, room.floor - 76, 40, 18); // cushion
    hl(ctx, ex + 12, room.floor - 76, 36, 3, 0.3);
  }
  // record player on a crate
  const rx = room.x + room.w * 0.5 - 30;
  r(ctx, pal.furniture, rx, room.floor - 34, 54, 34);
  for (let k = 0; k < 4; k++) r(ctx, ['#e86a5a', '#3a8fd4', '#ffd166', '#7fc95c'][k], rx + 6 + k * 11, room.floor - 28, 9, 22); // records
  r(ctx, pal.furnitureDark, rx - 2, room.floor - 46, 58, 12);
  disc(ctx, '#14181d', rx + 22, room.floor - 48, 10);
  disc(ctx, '#e86a5a', rx + 22, room.floor - 48, 3);
  r(ctx, pal.trim, rx + 40, room.floor - 54, 3, 10);
  // music notes drifting up
  for (let k = 0; k < 3; k++) {
    const nx = rx + 30 + k * 16;
    const ny = room.floor - 78 - k * 18;
    r(ctx, pal.glow, nx, ny, 6, 5);
    r(ctx, pal.glow, nx + 4, ny - 12, 2, 13);
  }
  // lava lamp
  const lx = room.x + room.w - 48;
  shadow(ctx, lx, room.floor, 28);
  r(ctx, pal.furnitureDark, lx + 4, room.floor - 8, 20, 8);
  r(ctx, '#4a2a5c', lx + 6, room.floor - 60, 16, 52);
  r(ctx, '#ff8fdc', lx + 9, room.floor - 34, 10, 12); // blob
  r(ctx, '#ff8fdc', lx + 11, room.floor - 52, 7, 8);
  halo(ctx, '#ff8fdc', lx - 4, room.floor - 64, 36, 60, 0.18);
  r(ctx, pal.furnitureDark, lx + 8, room.floor - 68, 12, 8);
  // potted monstera
  const mx = room.x + room.w - 96;
  if (mx > rx + 70) {
    r(ctx, pal.furnitureDark, mx, room.floor - 24, 26, 24);
    for (const [ox, oy, rad] of [[4, 36, 10], [22, 44, 12], [12, 58, 11], [-4, 52, 8]] as const) {
      disc(ctx, '#3f8a3a', mx + ox, room.floor - oy, rad);
      sh(ctx, mx + ox, room.floor - oy, 2, rad, 0.3);
    }
  }
  if (rng.chance(0.5)) poster(ctx, pal, room.x + room.w * 0.3, room.y + 46, 40, 28);
};

export const buffetP: Painter = (ctx, room, pal, rng) => {
  // long counter with sneeze guard
  const bx = room.x + 16;
  const bw = room.w - 96;
  shadow(ctx, bx, room.floor, bw);
  r(ctx, pal.furniture, bx, room.floor - 52, bw, 10);
  r(ctx, pal.furnitureDark, bx, room.floor - 42, bw, 42);
  hl(ctx, bx, room.floor - 52, bw, 3);
  // glass guard
  hl(ctx, bx + 4, room.floor - 84, bw - 8, 26, 0.12);
  r(ctx, pal.trim, bx + 2, room.floor - 86, 4, 34);
  r(ctx, pal.trim, bx + bw - 6, room.floor - 86, 4, 34);
  r(ctx, pal.trim, bx + 2, room.floor - 88, bw - 4, 3);
  // food trays with steam
  const foods = ['#e8b04a', '#7fc95c', '#e86a5a', '#f2ecd8', '#ff8fdc', '#c9762e'];
  let fx = bx + 10;
  let fi = 0;
  while (fx < bx + bw - 34) {
    r(ctx, '#c9ced4', fx, room.floor - 62, 30, 10); // tray
    r(ctx, foods[fi % foods.length], fx + 3, room.floor - 68, 24, 8); // food
    if (fi % 2 === 0) hl(ctx, fx + 10, room.floor - 78, 4, 8, 0.25); // steam
    fx += 38;
    fi++;
  }
  // heat lamps
  for (let hx = bx + 30; hx < bx + bw - 20; hx += 90) {
    r(ctx, pal.trim, hx, room.y + 14, 4, 14);
    r(ctx, '#ff5555', hx - 8, room.y + 28, 20, 8);
    halo(ctx, '#ff9d4d', hx - 14, room.y + 36, 32, 22, 0.2);
  }
  // dessert tier + plate stack
  const dx = room.x + room.w - 66;
  shadow(ctx, dx, room.floor, 48);
  disc(ctx, pal.trim, dx + 24, room.floor - 22, 22);
  disc(ctx, pal.trim, dx + 24, room.floor - 40, 15);
  disc(ctx, pal.trim, dx + 24, room.floor - 54, 9);
  for (let i = 0; i < 5; i++) {
    r(ctx, ['#ff8fdc', '#ffd166', '#7fc95c'][rng.int(0, 2)], dx + 10 + rng.int(0, 24), room.floor - 60 + rng.int(0, 36), 6, 5); // treats
  }
  for (let i = 0; i < 4; i++) r(ctx, '#eef2f5', bx - 2, room.floor - 12 - i * 5, 22, 4); // plate stack
};

export const libraryP: Painter = (ctx, room, pal, rng, _def, theme) => {
  const shelfW = room.w * 0.55;
  const rows = Math.max(2, Math.floor((room.h - 32) / 44));
  r(ctx, pal.furniture, room.x + 8, room.y + 16, 8, room.h - 24);
  r(ctx, pal.furniture, room.x + 8 + shelfW, room.y + 16, 8, room.h - 24);
  shelf(ctx, pal, room.x + 16, room.y + 24, shelfW - 8, rows, rng);
  // rolling ladder
  const lx = room.x + shelfW * 0.6;
  r(ctx, pal.trim, lx, room.y + 24, 6, room.h - 44);
  r(ctx, pal.trim, lx + 28, room.y + 24, 6, room.h - 44);
  for (let y = room.y + 36; y < room.floor - 16; y += 28) r(ctx, pal.furniture, lx, y, 34, 6);
  disc(ctx, pal.furnitureDark, lx + 3, room.floor - 6, 6);
  disc(ctx, pal.furnitureDark, lx + 31, room.floor - 6, 6);
  // reading nook
  const ax = room.x + room.w - 150;
  couch(ctx, pal, theme, ax, room.floor, 84);
  const tx = ax + 94;
  table(ctx, pal, tx, room.floor, 36);
  r(ctx, '#f2ecd8', tx + 6, room.floor - 48, 24, 8); // open book
  r(ctx, pal.furnitureDark, tx + 16, room.floor - 48, 3, 8);
  r(ctx, pal.trim, ax + 100, room.floor - 104, 6, 56); // floor lamp
  r(ctx, pal.glow, ax + 90, room.floor - 120, 26, 18);
  halo(ctx, pal.glow, ax + 76, room.floor - 128, 56, 36);
  // globe + floor book stack
  disc(ctx, pal.accent, room.x + shelfW + 40, room.floor - 44, 13);
  hl(ctx, room.x + shelfW + 36, room.floor - 50, 8, 8, 0.4);
  r(ctx, pal.furnitureDark, room.x + shelfW + 36, room.floor - 30, 8, 30);
  for (let i = 0; i < 3; i++) r(ctx, [pal.accent, pal.glow, pal.trim][i], room.x + shelfW + 60, room.floor - 8 - i * 7, 30 - i * 4, 6);
  rug(ctx, pal, room.x + shelfW + 16, room.floor, room.w * 0.3);
};

export const greenhouseP: Painter = (ctx, room, pal, rng) => {
  // Plants are GREEN in every theme (their identity colour); the theme shows
  // in the beds, lamps and fittings.
  const LEAF = ['#3f8a3a', '#5aa648', '#7cc45a'];
  // grow lamps: housing + bright tube, each a real light source
  for (let x = room.x + 32; x < room.x + room.w - 48; x += 104) {
    r(ctx, pal.trim, x + 34, room.y, 3, 10);
    r(ctx, pal.furnitureDark, x, room.y + 8, 72, 10);
    r(ctx, '#ff9ae6', x + 6, room.y + 18, 60, 5); // full-spectrum LEDs
    halo(ctx, '#ffb8f0', x - 6, room.y + 14, 84, 30, 0.22);
  }
  // irrigation pipe along the wall with drippers
  const pipeY = room.y + room.h * 0.55;
  r(ctx, pal.trim, room.x + 20, pipeY, room.w - 88, 5);
  hl(ctx, room.x + 20, pipeY, room.w - 88, 1, 0.3);
  // trellis vines climbing the back wall
  for (let x = room.x + 40; x < room.x + room.w - 90; x += rng.int(80, 120)) {
    const top = room.y + 30;
    const bottom = pipeY - 6;
    for (let y = top; y < bottom; y += 14) r(ctx, pal.furniture, x - 14, y, 30, 2); // trellis rungs
    r(ctx, pal.furniture, x - 14, top, 2, bottom - top);
    r(ctx, pal.furniture, x + 14, top, 2, bottom - top);
    let vx = x;
    for (let y = bottom; y > top; y -= 6) {
      vx += rng.int(-3, 3);
      vx = Math.max(x - 12, Math.min(x + 10, vx));
      r(ctx, LEAF[0], vx, y, 4, 7);
      if (rng.chance(0.55)) r(ctx, LEAF[rng.int(1, 2)], vx + (rng.chance(0.5) ? -7 : 4), y, 7, 5);
      if (rng.chance(0.08)) disc(ctx, '#ff6b5e', vx + 2, y + 4, 4); // tomato
    }
  }
  // raised beds full of different crops
  let px = room.x + 40;
  let kind = rng.int(0, 3);
  while (px < room.x + room.w - 100) {
    const bw = rng.int(64, 90);
    shadow(ctx, px, room.floor, bw);
    r(ctx, pal.furnitureDark, px, room.floor - 34, bw, 34);
    hl(ctx, px, room.floor - 34, bw, 3, 0.2);
    for (let k = 10; k < bw; k += 22) sh(ctx, px + k, room.floor - 30, 2, 30, 0.25); // board joints
    r(ctx, '#4a3324', px + 3, room.floor - 38, bw - 6, 6); // soil
    const base = room.floor - 38;
    switch (kind % 4) {
      case 0: // leafy bushes
        for (let k = 10; k < bw - 6; k += 18) {
          disc(ctx, LEAF[0], px + k, base - 10, 10);
          disc(ctx, LEAF[1], px + k - 3, base - 15, 7);
          disc(ctx, LEAF[2], px + k + 2, base - 18, 4);
        }
        break;
      case 1: // sunflowers
        for (let k = 14; k < bw - 8; k += 26) {
          const h = rng.int(60, Math.min(140, room.h - 110));
          r(ctx, LEAF[0], px + k, base - h, 4, h);
          r(ctx, LEAF[1], px + k - 10, base - h * 0.5, 10, 5);
          r(ctx, LEAF[1], px + k + 4, base - h * 0.35, 10, 5);
          disc(ctx, '#ffd23f', px + k + 2, base - h, 11);
          disc(ctx, '#6b3e1e', px + k + 2, base - h, 5);
        }
        break;
      case 2: // staked tomatoes
        for (let k = 12; k < bw - 8; k += 24) {
          const h = rng.int(50, Math.min(110, room.h - 120));
          r(ctx, '#a0703f', px + k + 6, base - h - 6, 3, h + 6); // stake
          for (let y = base - h; y < base; y += 8) {
            r(ctx, LEAF[rng.int(0, 2)], px + k + rng.int(-2, 4), y, 10, 7);
            if (rng.chance(0.3)) disc(ctx, '#ff4f3e', px + k + rng.int(0, 10), y + 4, 4);
          }
        }
        break;
      default: // lettuce + carrot tops
        for (let k = 8; k < bw - 6; k += 14) {
          disc(ctx, LEAF[2], px + k, base - 6, 7);
          disc(ctx, LEAF[1], px + k, base - 8, 4);
          r(ctx, '#ff8a2a', px + k + 6, base - 2, 4, 4);
        }
    }
    px += bw + rng.int(14, 26);
    kind++;
  }
  // butterflies
  for (let k = 0; k < 2; k++) {
    const bx = room.x + rng.int(60, room.w - 120);
    const by = room.y + rng.int(50, Math.max(60, room.h * 0.4));
    r(ctx, ['#ffd166', '#9ad8ff'][k], bx, by, 5, 5);
    r(ctx, ['#ffd166', '#9ad8ff'][k], bx + 7, by - 2, 5, 5);
    r(ctx, '#2a2a2a', bx + 5, by, 2, 6);
  }
  // water tank + gauge
  const tx = room.x + room.w - 60;
  r(ctx, pal.furnitureDark, tx, room.floor - 96, 44, 96);
  hl(ctx, tx, room.floor - 96, 44, 4);
  r(ctx, '#9fd8ea', tx + 8, room.floor - 84, 28, 52);
  r(ctx, '#6fb8d8', tx + 8, room.floor - 60, 28, 28);
  hl(ctx, tx + 10, room.floor - 82, 4, 48, 0.4);
  r(ctx, pal.glow, tx + 16, room.floor - 24, 12, 8);
  // watering can + seed sacks
  r(ctx, '#7fd4d4', room.x + 8, room.floor - 20, 24, 20);
  r(ctx, '#7fd4d4', room.x + 30, room.floor - 18, 12, 4);
  r(ctx, '#7fd4d4', room.x + 12, room.floor - 26, 14, 4);
};

export const closetP: Painter = (ctx, room, pal, rng) => {
  // hat shelf up top
  r(ctx, pal.furniture, room.x + 8, room.y + 34, room.w - 16, 6);
  const hats = ['#e86a5a', '#3a8fd4', '#ffd166'];
  for (let i = 0; i < Math.floor(room.w / 70); i++) {
    const hx = room.x + 18 + i * 66;
    r(ctx, hats[i % 3], hx, room.y + 22, 26, 8);
    r(ctx, hats[i % 3], hx + 6, room.y + 14, 14, 8); // crown
  }
  // hanging rod with clothes
  r(ctx, pal.trim, room.x + 8, room.y + 56, room.w - 16, 5);
  const shirts = [pal.accent, pal.glow, '#7fc95c', '#e86a5a', '#3a8fd4', '#ff8fdc'];
  let cx = room.x + 16;
  let i = 0;
  while (cx < room.x + room.w - 40) {
    r(ctx, pal.trim, cx + 10, room.y + 61, 3, 8); // hanger neck
    r(ctx, shirts[i % shirts.length], cx, room.y + 69, 24, rng.int(40, 62)); // garment
    sh(ctx, cx + 20, room.y + 69, 4, 40, 0.2);
    cx += 30;
    i++;
  }
  // shoe rack
  for (let row = 0; row < 2; row++) {
    const sy = room.floor - 14 - row * 20;
    r(ctx, pal.furniture, room.x + 10, sy + 10, room.w * 0.6, 4);
    for (let sxx = room.x + 16; sxx < room.x + room.w * 0.6 - 10; sxx += 30) {
      r(ctx, shirts[rng.int(0, 5)], sxx, sy, 18, 9); // shoes
      r(ctx, '#ffffff', sxx, sy + 6, 18, 3);
    }
  }
  // full-length mirror
  const mx = room.x + room.w - 34;
  r(ctx, '#f5c542', mx - 3, room.floor - 102, 28, 102);
  r(ctx, '#bfe3f0', mx, room.floor - 98, 22, 94);
  hl(ctx, mx + 2, room.floor - 94, 6, 80, 0.4);
};

export const classroomP: Painter = (ctx, room, pal, rng) => {
  // alphabet strip
  ctx.globalAlpha = 0.8;
  for (let i = 0; i < Math.floor((room.w - 40) / 22); i++) {
    r(ctx, ['#e86a5a', '#ffd166', '#3a8fd4', '#7fc95c'][i % 4], room.x + 20 + i * 22, room.y + 14, 16, 12);
  }
  ctx.globalAlpha = 1;
  // chalkboard with scribbles
  const bx = room.x + 16;
  r(ctx, pal.furniture, bx - 4, room.y + 36, room.w * 0.44 + 8, 74);
  r(ctx, '#2e5d3a', bx, room.y + 40, room.w * 0.44, 66);
  hl(ctx, bx + 8, room.y + 50, 40, 3, 0.6); // "2+2=4"
  hl(ctx, bx + 8, room.y + 62, 60, 3, 0.5);
  hl(ctx, bx + 8, room.y + 74, 30, 3, 0.5);
  r(ctx, '#ffffff', bx + room.w * 0.44 - 20, room.y + 98, 14, 4); // chalk
  // teacher desk with apple
  const tdx = room.x + room.w - 90;
  table(ctx, pal, tdx, room.floor, 70);
  disc(ctx, '#e8342a', tdx + 16, room.floor - 46, 6); // apple
  r(ctx, '#7fc95c', tdx + 15, room.floor - 54, 3, 4);
  r(ctx, '#f2ecd8', tdx + 34, room.floor - 45, 22, 5); // papers
  // student desks with chairs
  for (let d = 0; d < Math.max(2, Math.floor(room.w / 180)); d++) {
    const dx = room.x + 24 + d * 130;
    r(ctx, pal.furniture, dx, room.floor - 36, 52, 6);
    r(ctx, pal.furnitureDark, dx + 4, room.floor - 30, 5, 30);
    r(ctx, pal.furnitureDark, dx + 43, room.floor - 30, 5, 30);
    r(ctx, '#f2ecd8', dx + 12, room.floor - 41, 18, 5); // notebook
    r(ctx, pal.furnitureDark, dx + 62, room.floor - 50, 6, 50); // chair
    r(ctx, pal.furniture, dx + 58, room.floor - 28, 20, 5);
    // a student by each desk — half of them know the answer!
    figure(ctx, dx + 92, room.floor, ['#e86a5a', '#3a8fd4', '#7fc95c', '#ffd166'][d % 4], d % 2 === 0 ? 'cheer' : 'stand',
      ['#f1c27d', '#c68642', '#8d5524', '#e0ac69'][(d + 1) % 4]);
  }
  // globe + backpack + clock
  disc(ctx, pal.accent, room.x + room.w - 24, room.floor - 60, 11);
  r(ctx, pal.furnitureDark, room.x + room.w - 27, room.floor - 48, 6, 10);
  r(ctx, '#3a8fd4', room.x + 8, room.floor - 26, 20, 26); // backpack
  r(ctx, '#1e4a8a', room.x + 12, room.floor - 20, 12, 12);
  disc(ctx, '#eef2f5', room.x + room.w * 0.55, room.y + 24, 10); // clock
  r(ctx, '#14181d', room.x + room.w * 0.55 - 1, room.y + 18, 2, 7);
  r(ctx, '#14181d', room.x + room.w * 0.55, room.y + 23, 5, 2);
  if (rng.chance(0.5)) r(ctx, '#f2ecd8', room.x + room.w * 0.4, room.floor - 4, 10, 4); // paper plane crash
};
