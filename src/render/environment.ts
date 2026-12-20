/**
 * Draws everything that isn't a module.
 *
 * STATIC layers (sky, sun/moon, layered dirt + buried treasure, surface,
 * structure, hatch) are authored in a 64px-per-cell LOGICAL space as plain
 * rect fills. They are RECORDED once per environment into a display list
 * (paintStatic → Recorder) and then replayed three ways:
 *   - getEnvironmentCanvas(): the whole world at 1 logical px per canvas px
 *     (~20MB) — the always-present base layer and the zoomed-out view;
 *   - drawEnvironment(): when zoomed in, the visible 512px tiles at full
 *     ART_CELL sharpness. Fine detail (authored at 0.25–0.75 logical px:
 *     grass blades, siding, grains, roots) only resolves here. Tiles are
 *     LRU-capped and generated a few per frame, refining over the coarse
 *     layer, so memory stays bounded and panning never hitches;
 *   - drawEnvironmentRegion(): through any caller transform (photo export,
 *     start-screen previews).
 * ANIMATED weather + day/night are drawn fresh each frame.
 * One environment = structure + weather + dirt bundle (see environments.json).
 */
import { ART_CELL, COLS, GROUND_ROW, HATCH_COL, ROWS } from '../core/grid';
import type { EnvironmentDef } from '../core/types';
import { createRng } from './procedural/rng';

type Ctx = CanvasRenderingContext2D;
type Rng = ReturnType<typeof createRng>;
type Pal = EnvironmentDef['palette'];

export const LCELL = 64;
export const ENV_SCALE = ART_CELL / LCELL;
const WORLD_W = COLS * LCELL;
const GROUND_Y = GROUND_ROW * LCELL;
const WORLD_H = ROWS * LCELL;

// --- recording ---

/** One rect fill in logical space: [fillStyle, globalAlpha, x, y, w, h]. */
type Op = [string, number, number, number, number, number];
type Rect = [number, number, number, number];

/** Stands in for a 2D context while the static painters run. */
class Recorder {
  fillStyle = '#000000';
  globalAlpha = 1;
  readonly ops: Op[] = [];
  fillRect(x: number, y: number, w: number, h: number): void {
    if (w <= 0 || h <= 0 || this.globalAlpha <= 0) return;
    this.ops.push([this.fillStyle, this.globalAlpha, x, y, w, h]);
  }
}

interface Recorded {
  ops: Op[];
  /** Structure windows (logical rects) — they light up at night. */
  windows: Rect[];
  /** Structure door centers (logical x) — residents pop inside through them. */
  doors: number[];
}

let windowSink: Rect[] | null = null;
let doorSink: number[] | null = null;

function record(env: EnvironmentDef): Recorded {
  const rec = new Recorder();
  windowSink = [];
  doorSink = [];
  paintStatic(rec as unknown as Ctx, env);
  const out = { ops: rec.ops, windows: windowSink, doors: doorSink };
  windowSink = null;
  doorSink = null;
  return out;
}

/**
 * Everything world-locked IN FRONT of the sky + scenery. The sky and the
 * parallax scenery are drawn separately (they move/cost differently), so
 * the recorded layers leave the sky transparent.
 */
function paintStatic(ctx: Ctx, env: EnvironmentDef): void {
  drawDirt(ctx, env);
  drawSurfaceStrip(ctx, env);
  drawProps(ctx, env);
  drawStructure(ctx, env);
  drawHatch(ctx, env);
}

/** Center x (ART_CELL px) of the structure's front door, or null. */
export function structureDoorX(env: EnvironmentDef): number | null {
  const doors = recordedFor(env).doors;
  return doors.length > 0 ? doors[0] * ENV_SCALE : null;
}

/** y (ART_CELL px) residents stand at on the surface. */
export const SURFACE_FLOOR_Y = (GROUND_Y - 8) * ENV_SCALE;

let current: { id: string; data: Recorded } | null = null;

function recordedFor(env: EnvironmentDef): Recorded {
  if (current?.id !== env.id) current = { id: env.id, data: record(env) };
  return current.data;
}

/** Replays ops intersecting the logical rect [x0,x1)×[y0,y1). */
function replay(ctx: Ctx, ops: Op[], x0: number, y0: number, x1: number, y1: number): void {
  let style = '';
  let alpha = -1;
  for (const op of ops) {
    const x = op[2];
    const y = op[3];
    if (x >= x1 || y >= y1 || x + op[4] <= x0 || y + op[5] <= y0) continue;
    if (op[0] !== style) {
      style = op[0];
      ctx.fillStyle = style;
    }
    if (op[1] !== alpha) {
      alpha = op[1];
      ctx.globalAlpha = alpha;
    }
    ctx.fillRect(x, y, op[4], op[5]);
  }
  ctx.globalAlpha = 1;
}

// --- coarse whole-world layer (cached) ---

let coarse: { id: string; canvas: HTMLCanvasElement } | null = null;

export function getEnvironmentCanvas(env: EnvironmentDef): HTMLCanvasElement {
  if (coarse?.id === env.id) return coarse.canvas;
  // Only the active environment is worth keeping; switching back
  // regenerates in a frame.
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  replay(ctx, recordedFor(env).ops, 0, 0, WORLD_W, WORLD_H);
  coarse = { id: env.id, canvas };
  return canvas;
}

// --- full-sharpness tiles (visible region only) ---

const TILE = 512; // ART_CELL-space px per tile edge (1MB per tile)
const MAX_TILES = 64;
const NEW_TILES_PER_FRAME = 6;
/** Below this camera zoom the coarse layer is already sharp enough. */
export const HI_RES_ZOOM = 0.4;

const tiles = new Map<string, HTMLCanvasElement>();
let tilesEnv = '';

function renderTile(ops: Op[], tx: number, ty: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(ENV_SCALE, 0, 0, ENV_SCALE, -tx * TILE, -ty * TILE);
  const lx = (tx * TILE) / ENV_SCALE;
  const ly = (ty * TILE) / ENV_SCALE;
  const span = TILE / ENV_SCALE;
  replay(ctx, ops, lx, ly, lx + span, ly + span);
  return canvas;
}

/**
 * Draws the environment in ART_CELL world space. `view` is the visible
 * world rect (ART_CELL px). Live sky → parallax scenery → coarse world
 * layer → sharp tiles over the visible region when zoomed in.
 */
export function drawEnvironment(
  c: Ctx,
  env: EnvironmentDef,
  view: { x0: number; y0: number; x1: number; y1: number },
  zoom: number,
): void {
  c.save();
  c.scale(ENV_SCALE, ENV_SCALE);
  drawSky(c, env); // ~16 rects: cheaper live than cached
  drawCelestialBody(c, env);
  c.restore();
  drawScenery(c, env, view);
  c.drawImage(getEnvironmentCanvas(env), 0, 0, WORLD_W * ENV_SCALE, WORLD_H * ENV_SCALE);
  if (zoom < HI_RES_ZOOM) return;
  if (tilesEnv !== env.id) {
    tiles.clear();
    tilesEnv = env.id;
  }
  const cols = Math.ceil((WORLD_W * ENV_SCALE) / TILE);
  const rows = Math.ceil((WORLD_H * ENV_SCALE) / TILE);
  const tx0 = Math.max(0, Math.floor(view.x0 / TILE));
  const ty0 = Math.max(0, Math.floor(view.y0 / TILE));
  const tx1 = Math.min(cols - 1, Math.floor(view.x1 / TILE));
  const ty1 = Math.min(rows - 1, Math.floor(view.y1 / TILE));
  // A giant viewport would thrash the cache — the coarse layer covers it.
  if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > MAX_TILES - 4) return;
  const ops = recordedFor(env).ops;
  let budget = NEW_TILES_PER_FRAME;
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const key = `${tx},${ty}`;
      let tile = tiles.get(key);
      if (tile) {
        tiles.delete(key); // refresh LRU recency
      } else {
        if (budget <= 0) continue; // coarse layer shows until next frame
        budget--;
        tile = renderTile(ops, tx, ty);
        if (tiles.size >= MAX_TILES) tiles.delete(tiles.keys().next().value!);
      }
      tiles.set(key, tile);
      c.drawImage(tile, tx * TILE, ty * TILE);
    }
  }
}

/**
 * Sky + still scenery + the static layers through c's CURRENT transform,
 * which must map logical env px (64 per cell) to output. Used by the photo
 * export (scenery sits at its rest position — no camera, no parallax).
 */
export function drawEnvironmentRegion(
  c: Ctx,
  env: EnvironmentDef,
  lx0: number,
  ly0: number,
  lx1: number,
  ly1: number,
): void {
  drawSky(c, env);
  drawCelestialBody(c, env);
  drawSceneryStill(c, env, lx0, lx1);
  replay(c, recordedFor(env).ops, lx0, ly0, lx1, ly1);
}

// --- parallax scenery (behind the structure) ---

/**
 * Two seamless, horizontally-repeating strips per environment (far + near),
 * cached at logical resolution. They slide slower than the world as the
 * camera pans (PARALLAX) for depth, bottoms tucked behind the turf.
 */
const SCENE_W = 2048; // logical px per repeat — features wrap seamlessly
const SCENE_H = 260;
const PARALLAX = [0.3, 0.55]; // far, near: fraction of camera motion they follow
const sceneCache = new Map<string, HTMLCanvasElement[]>();

function buildScenery(env: EnvironmentDef): HTMLCanvasElement[] {
  return [0, 1].map((layer) => {
    const canvas = document.createElement('canvas');
    canvas.width = SCENE_W;
    canvas.height = SCENE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    paintScenery(ctx, env, layer);
    return canvas;
  });
}

/** Cached strips for the ACTIVE environment only (~4MB). */
function sceneryFor(env: EnvironmentDef): HTMLCanvasElement[] {
  const hit = sceneCache.get(env.id);
  if (hit) return hit;
  sceneCache.clear();
  const layers = buildScenery(env);
  sceneCache.set(env.id, layers);
  return layers;
}

/** Top of the strips in world logical y (bottom hides behind the turf). */
const SCENE_TOP = GROUND_Y - 6 - SCENE_H;

function drawScenery(c: Ctx, env: EnvironmentDef, view: { x0: number; x1: number }): void {
  const layers = sceneryFor(env);
  const repeat = SCENE_W * ENV_SCALE;
  layers.forEach((strip, i) => {
    // Anchor: at the default camera the strip sits where it does in photos.
    const shift = (view.x0 - WORLD_W * ENV_SCALE * 0.5) * PARALLAX[i];
    const first = Math.floor((view.x0 - shift) / repeat);
    for (let k = first; k * repeat + shift < view.x1; k++) {
      c.drawImage(strip, k * repeat + shift, SCENE_TOP * ENV_SCALE, repeat, SCENE_H * ENV_SCALE);
    }
  });
}

function drawSceneryStill(c: Ctx, env: EnvironmentDef, lx0: number, lx1: number, strips = sceneryFor(env)): void {
  for (const strip of strips) {
    for (let k = Math.floor(lx0 / SCENE_W); k * SCENE_W < lx1; k++) {
      c.drawImage(strip, k * SCENE_W, SCENE_TOP, SCENE_W, SCENE_H);
    }
  }
}

/** Fill that wraps across the strip's seam so repeats join invisibly. */
function wrapRect(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const xm = ((x % SCENE_W) + SCENE_W) % SCENE_W;
  ctx.fillRect(xm, y, w, h);
  if (xm + w > SCENE_W) ctx.fillRect(xm - SCENE_W, y, w, h);
}

/** Rolling silhouette: integer sine cycles over SCENE_W so it tiles. */
function hills(ctx: Ctx, color: string, base: number, amp: number, cycles: number[], phase: number): void {
  ctx.fillStyle = color;
  for (let x = 0; x < SCENE_W; x += 4) {
    let h = base;
    cycles.forEach((cyc, i) => {
      h += Math.sin((x / SCENE_W) * Math.PI * 2 * cyc + phase * (i + 1)) * amp / (i + 1);
    });
    ctx.fillRect(x, SCENE_H - h, 4, h);
  }
}

function pineTree(ctx: Ctx, x: number, h: number, color: string, snow?: string): void {
  const base = SCENE_H;
  const tiers = 4;
  ctx.fillStyle = color;
  wrapRect(ctx, x - 1, base - h * 0.25, 2, h * 0.25); // trunk
  for (let t = 0; t < tiers; t++) {
    const ty = base - h * 0.2 - (t + 1) * (h * 0.8 / tiers);
    const tw = h * 0.42 * (1 - t / (tiers + 0.5));
    for (let s = 0; s < 3; s++) {
      const sw = tw * (1 - s * 0.3);
      ctx.fillStyle = color;
      wrapRect(ctx, x - sw / 2, ty + s * (h * 0.8 / tiers / 3), sw, h * 0.8 / tiers / 3 + 0.5);
    }
    if (snow) {
      ctx.fillStyle = snow;
      wrapRect(ctx, x - tw * 0.25, ty, tw * 0.5, 1.5);
    }
  }
}

function roundTree(ctx: Ctx, x: number, h: number, color: string, light: string): void {
  const base = SCENE_H;
  ctx.fillStyle = mix(color, '#000000', 0.25);
  wrapRect(ctx, x - 1.5, base - h * 0.4, 3, h * 0.4);
  const r = h * 0.32;
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy += 1) {
    const half = Math.sqrt(r * r - dy * dy);
    wrapRect(ctx, x - half, base - h * 0.62 + dy, half * 2, 1.2);
  }
  ctx.fillStyle = light;
  wrapRect(ctx, x - r * 0.5, base - h * 0.62 - r * 0.6, r * 0.5, r * 0.3);
}

function paintScenery(ctx: Ctx, env: EnvironmentDef, layer: number): void {
  const p = env.palette;
  const rng = createRng(`scenery_${env.id}_${layer}`);
  // atmospheric perspective: far things fade toward the sky
  const haze = (color: string, k: number) => mix(color, p.skyBottom, k);
  const far = layer === 0;
  switch (env.structure) {
    case 'house': {
      if (far) {
        hills(ctx, haze('#5a9a52', 0.55), 46, 14, [2, 5], 1.3);
        for (let i = 0; i < 14; i++) roundTree(ctx, rng.next() * SCENE_W, 26 + rng.next() * 12, haze('#4f8a46', 0.5), haze('#6fb35f', 0.5));
      } else {
        hills(ctx, haze('#5faa46', 0.25), 22, 8, [3, 7], 0.4);
        for (let i = 0; i < 6; i++) {
          // distant neighbors' rooftops peeking over the hill
          const hx = rng.next() * SCENE_W;
          ctx.fillStyle = haze('#e8e0d0', 0.3);
          wrapRect(ctx, hx, SCENE_H - 38, 34, 22);
          ctx.fillStyle = haze('#b04a3a', 0.3);
          for (let r = 0; r < 4; r++) wrapRect(ctx, hx - 4 + r * 4, SCENE_H - 46 + r * 3, 42 - r * 8, 3.5);
        }
        for (let i = 0; i < 10; i++) roundTree(ctx, rng.next() * SCENE_W, 34 + rng.next() * 16, haze('#3f7a38', 0.2), haze('#62a554', 0.2));
      }
      break;
    }
    case 'cabin':
    case 'treehouse': {
      const pines = env.structure === 'cabin';
      if (far) {
        hills(ctx, haze('#4a6a52', 0.6), 70, 22, [2, 3], 2.1);
        for (let i = 0; i < 70; i++) {
          const x = rng.next() * SCENE_W;
          if (pines) pineTree(ctx, x, 30 + rng.next() * 22, haze('#3a5a44', 0.55));
          else roundTree(ctx, x, 30 + rng.next() * 16, haze('#4a7a48', 0.5), haze('#6a9a5a', 0.5));
        }
      } else {
        for (let i = 0; i < 46; i++) {
          const x = rng.next() * SCENE_W;
          if (pines) pineTree(ctx, x, 48 + rng.next() * 40, haze('#24442c', 0.18));
          else roundTree(ctx, x, 46 + rng.next() * 30, haze('#3a6a34', 0.15), haze('#5e9a4e', 0.15));
        }
      }
      break;
    }
    case 'dome': {
      if (far) {
        for (let i = 0; i < 9; i++) {
          // big pale peaks with snowcaps
          const px = rng.next() * SCENE_W;
          const ph = 120 + rng.next() * 110;
          for (let y = 0; y < ph; y += 2) {
            const w = (y / ph) * ph * 1.3;
            ctx.fillStyle = y < ph * 0.3 ? '#f4f8fb' : haze('#7d8fa3', 0.45);
            wrapRect(ctx, px - w / 2, SCENE_H - ph + y, w, 2);
          }
        }
      } else {
        hills(ctx, haze('#6d7a88', 0.25), 40, 16, [3, 4], 0.7);
        for (let i = 0; i < 30; i++) pineTree(ctx, rng.next() * SCENE_W, 26 + rng.next() * 18, haze('#2f4a3c', 0.2), '#ffffff');
      }
      break;
    }
    case 'tower': {
      const rock = '#7c4527';
      if (far) {
        for (let i = 0; i < 8; i++) {
          // flat-topped mesas, stepped flanks
          const mx = rng.next() * SCENE_W;
          const mw = 90 + rng.next() * 140;
          const mh = 50 + rng.next() * 60;
          ctx.fillStyle = haze(rock, 0.6);
          wrapRect(ctx, mx, SCENE_H - mh, mw, mh);
          for (let s = 1; s <= 4; s++) {
            wrapRect(ctx, mx - s * 6, SCENE_H - mh + s * (mh / 5), 6, mh - s * (mh / 5));
            wrapRect(ctx, mx + mw + (s - 1) * 6, SCENE_H - mh + s * (mh / 5), 6, mh - s * (mh / 5));
          }
          ctx.fillStyle = haze(rock, 0.45);
          wrapRect(ctx, mx, SCENE_H - mh, mw, 3);
        }
      } else {
        hills(ctx, haze('#9c5b38', 0.3), 16, 6, [4, 9], 1.1);
        for (let i = 0; i < 12; i++) saguaro(ctx, rng.next() * SCENE_W, 22 + rng.next() * 16, haze('#3f6a3a', 0.35));
      }
      break;
    }
    case 'skyline': {
      if (far) {
        for (let i = 0; i < 40; i++) {
          const bx = rng.next() * SCENE_W;
          const bw = 20 + rng.next() * 40;
          const bh = 60 + rng.next() * 150;
          ctx.fillStyle = haze('#1c2333', 0.35);
          wrapRect(ctx, bx, SCENE_H - bh, bw, bh);
          ctx.fillStyle = haze('#d8b04a', 0.45);
          for (let wy = SCENE_H - bh + 6; wy < SCENE_H - 6; wy += 9) {
            for (let wx = bx + 3; wx < bx + bw - 4; wx += 7) if (rng.chance(0.18)) wrapRect(ctx, wx, wy, 3, 4);
          }
          if (rng.chance(0.15)) {
            ctx.fillStyle = '#ff5555'; // antenna beacon
            wrapRect(ctx, bx + bw / 2, SCENE_H - bh - 12, 1.5, 12);
          }
        }
      }
      break;
    }
    case 'shack':
    case 'volcano': {
      if (far) {
        // the sea at the horizon, with a distant island + sailboat
        ctx.fillStyle = haze('#2e7fb8', 0.35);
        ctx.fillRect(0, SCENE_H - 34, SCENE_W, 34);
        ctx.fillStyle = haze('#7fc6e8', 0.3);
        for (let i = 0; i < 160; i++) wrapRect(ctx, rng.next() * SCENE_W, SCENE_H - 32 + rng.next() * 30, 6 + rng.next() * 14, 1);
        for (let i = 0; i < 3; i++) {
          const ix = rng.next() * SCENE_W;
          ctx.fillStyle = haze('#3f8f4a', 0.5);
          for (let s = 0; s < 5; s++) wrapRect(ctx, ix + s * 6, SCENE_H - 38 - s * 3, 70 - s * 12, 4);
        }
        const sx = rng.next() * SCENE_W;
        ctx.fillStyle = '#f4f4f0';
        wrapRect(ctx, sx, SCENE_H - 50, 1.5, 14);
        wrapRect(ctx, sx + 1.5, SCENE_H - 49, 8, 10);
        ctx.fillStyle = haze('#8a6742', 0.3);
        wrapRect(ctx, sx - 5, SCENE_H - 36, 18, 3);
      } else {
        hills(ctx, haze(p.surface, 0.15), 8, 4, [5, 11], 0.3); // low dunes
        for (let i = 0; i < 70; i++) {
          ctx.fillStyle = haze('#6a8a4a', 0.2); // sea grass tufts
          wrapRect(ctx, rng.next() * SCENE_W, SCENE_H - 12 - rng.next() * 6, 1, 4 + rng.next() * 4);
        }
      }
      break;
    }
  }
}

function saguaro(ctx: Ctx, x: number, h: number, color: string): void {
  const base = SCENE_H;
  ctx.fillStyle = color;
  wrapRect(ctx, x - 2, base - h, 4, h);
  wrapRect(ctx, x - 7, base - h * 0.6, 3, h * 0.3);
  wrapRect(ctx, x - 7, base - h * 0.6, 7, 2.5);
  wrapRect(ctx, x + 4, base - h * 0.75, 3, h * 0.3);
  wrapRect(ctx, x + 2, base - h * 0.5, 5, 2.5);
}

// --- sky ---

function drawSky(ctx: Ctx, env: EnvironmentDef): void {
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = mix(env.palette.skyTop, env.palette.skyBottom, i / (bands - 1));
    ctx.fillRect(0, (GROUND_Y * i) / bands, WORLD_W, GROUND_Y / bands + 1);
  }
}

function drawCelestialBody(ctx: Ctx, env: EnvironmentDef): void {
  if (env.weather === 'sunny') {
    ctx.fillStyle = 'rgba(255,226,138,0.12)';
    ctx.fillRect(WORLD_W - 292, 8, 120, 120);
    ctx.fillStyle = 'rgba(255,226,138,0.22)';
    ctx.fillRect(WORLD_W - 272, 28, 80, 80);
    ctx.fillStyle = '#ffe28a';
    ctx.fillRect(WORLD_W - 260, 40, 56, 56);
    ctx.fillStyle = '#fff3c2';
    ctx.fillRect(WORLD_W - 248, 52, 32, 32);
  } else if (env.weather === 'night') {
    ctx.fillStyle = 'rgba(244,241,222,0.08)';
    ctx.fillRect(WORLD_W - 330, 20, 104, 104);
    ctx.fillStyle = 'rgba(244,241,222,0.18)';
    ctx.fillRect(WORLD_W - 312, 38, 68, 68);
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(WORLD_W - 300, 50, 44, 44);
    ctx.fillStyle = mix(env.palette.skyTop, '#000000', 0.15);
    ctx.fillRect(WORLD_W - 288, 58, 20, 20);
    ctx.fillStyle = '#dcd8c2'; // craters
    ctx.fillRect(WORLD_W - 296, 78, 6, 5);
    ctx.fillRect(WORLD_W - 270, 84, 4, 4);
  }
}

// --- dirt: wavy strata darkening with depth, roots, stones, treasure ---

type SurfaceStyle = 'grass' | 'sand' | 'snow' | 'roof';

function surfaceStyle(env: EnvironmentDef): SurfaceStyle {
  switch (env.structure) {
    case 'shack':
    case 'volcano':
    case 'tower':
      return 'sand';
    case 'dome':
      return 'snow';
    case 'skyline':
      return 'roof';
    default:
      return 'grass';
  }
}

/** Rounds to the 1/4 logical px grid (= 1 ART_CELL px). */
const q = (v: number): number => Math.round(v * 4) / 4;

function drawDirt(ctx: Ctx, env: EnvironmentDef): void {
  const p = env.palette;
  const rng = createRng(`dirt_${env.id}`);
  const style = surfaceStyle(env);
  const depth = WORLD_H - GROUND_Y;
  const deep = mix(p.dirtDark, '#000000', 0.35);

  // Strata: each layer's top edge undulates; darker the deeper you dig.
  const fracs = [0, 0.03, 0.2, 0.4, 0.6, 0.8, 0.93, 1];
  const colors = [
    mix(p.dirt, p.dirtDark, 0.6), // topsoil: rich and dark
    p.dirt,
    mix(p.dirt, p.dirtDark, 0.28),
    mix(p.dirt, p.dirtDark, 0.58),
    p.dirtDark,
    mix(p.dirtDark, deep, 0.5),
    deep, // bedrock
  ];
  const waves = fracs.map((f, i) => ({
    base: GROUND_Y + depth * f,
    amp: i === 0 || i === fracs.length - 1 ? 0 : 3 + rng.next() * 6,
    freq: 0.004 + rng.next() * 0.01,
    phase: rng.next() * 10,
  }));
  const yAt = (i: number, x: number): number => {
    const w = waves[i];
    if (w.amp === 0) return w.base;
    return Math.round(w.base + Math.sin(x * w.freq + w.phase) * w.amp + Math.sin(x * w.freq * 3.1 + w.phase * 2) * w.amp * 0.35);
  };
  const COL = 6;
  for (let i = 0; i < colors.length; i++) {
    const lip = mix(colors[i], '#ffffff', 0.09);
    for (let x = 0; x < WORLD_W; x += COL) {
      const top = yAt(i, x);
      ctx.fillStyle = colors[i];
      ctx.fillRect(x, top, COL, yAt(i + 1, x) - top);
      if (i > 0) {
        ctx.fillStyle = lip; // a pale lip on each layer boundary
        ctx.fillRect(x, top, COL, 0.75);
      }
    }
  }

  // Sediment streaks.
  for (let i = 0; i < 170; i++) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = rng.chance(0.5) ? p.dirtSpeckle : deep;
    ctx.fillRect(rng.int(0, WORLD_W), rng.int(GROUND_Y + 30, WORLD_H - 40), rng.int(12, 46), 0.5);
  }
  ctx.globalAlpha = 1;

  // Grains, shading toward the deep (4 bands keep style switches cheap).
  const grainLight = [0, 1, 2, 3].map((b) => mix(p.dirtSpeckle, deep, b * 0.2));
  const grainDark = [0, 1, 2, 3].map((b) => mix(p.dirtDark, deep, 0.3 + b * 0.2));
  for (let i = 0; i < 2400; i++) {
    const y = GROUND_Y + 6 + rng.next() * (depth - 10);
    const band = Math.min(3, Math.floor(((y - GROUND_Y) / depth) * 4));
    const s = rng.chance(0.6) ? 0.5 : rng.chance(0.7) ? 1 : 1.75;
    ctx.fillStyle = rng.chance(0.65) ? grainLight[band] : grainDark[band];
    ctx.fillRect(q(rng.next() * WORLD_W), q(y), s, s);
  }

  // Roots (or building guts, for the rooftop).
  if (style === 'roof') {
    drawConduits(ctx, rng, p);
  } else if (style !== 'snow') {
    const rootCol = mix(p.dirtDark, '#2a1c12', 0.5);
    const n = style === 'sand' ? 8 : 28;
    for (let i = 0; i < n; i++) drawRoot(ctx, rng, rng.next() * WORLD_W, GROUND_Y + 1, rng.int(14, 46), rootCol, 1);
    if (env.structure === 'treehouse') {
      // the big tree's roots fan out under the trunk
      for (let i = 0; i < 9; i++) drawRoot(ctx, rng, WORLD_W / 2 - 28 + i * 7, GROUND_Y + 1, rng.int(70, 160), rootCol, 1.8);
    }
  }

  // Stones and boulders — bigger the deeper they lie.
  const stone = mix('#8f8b84', p.dirt, 0.3);
  const nStones =
    style === 'sand' ? 45 : env.structure === 'dome' || env.structure === 'volcano' ? 140 : style === 'roof' ? 40 : 85;
  for (let i = 0; i < nStones; i++) {
    const y = rng.int(GROUND_Y + 14, WORLD_H - 30);
    const d = (y - GROUND_Y) / depth;
    const w = 3 + rng.next() * (5 + d * 13);
    drawStone(ctx, rng.next() * WORLD_W, y, w, w * (0.55 + rng.next() * 0.3), mix(stone, deep, d * 0.5));
  }

  // Bedrock cracks.
  ctx.fillStyle = mix(deep, '#000000', 0.3);
  for (let i = 0; i < 40; i++) {
    let x = rng.next() * WORLD_W;
    let y = WORLD_H - rng.int(8, 70);
    for (let s = 0; s < rng.int(4, 10); s++) {
      ctx.fillRect(q(x), q(y), 1.5, 0.75);
      x += 1.25;
      y += rng.chance(0.5) ? 0.75 : -0.75;
    }
  }

  drawEasterEggs(ctx, rng);
}

function drawRoot(ctx: Ctx, rng: Rng, x: number, y: number, len: number, color: string, thick: number): void {
  ctx.fillStyle = color;
  let dx = 0;
  for (let s = 0; s < len; s += 1.5) {
    dx += (rng.next() - 0.5) * 1.2;
    const t = Math.max(0.5, thick * (1 - s / len) * 1.25);
    ctx.fillRect(q(x + dx), q(y + s), q(t), 1.75);
    if (s > 4 && rng.chance(0.05)) {
      const dir = rng.chance(0.5) ? 1 : -1;
      let bx = x + dx;
      let by = y + s;
      for (let b = 0, n = rng.int(4, 12); b < n; b++) {
        bx += dir;
        by += 0.75 + rng.next() * 0.5;
        ctx.fillRect(q(bx), q(by), 0.75, 0.75);
      }
    }
  }
}

/** The rooftop's "dirt" is the building itself: conduit runs + rebar. */
function drawConduits(ctx: Ctx, rng: Rng, p: Pal): void {
  const pipe = mix('#7a808a', p.dirt, 0.3);
  for (let i = 0; i < 16; i++) {
    const y = rng.int(GROUND_Y + 30, WORLD_H - 60);
    const x = rng.int(0, WORLD_W - 100);
    const len = rng.int(60, 220);
    ctx.fillStyle = pipe;
    ctx.fillRect(x, y, len, 1.75);
    ctx.fillStyle = mix(pipe, '#ffffff', 0.25);
    ctx.fillRect(x, y, len, 0.5);
    ctx.fillStyle = mix(pipe, '#000000', 0.3);
    for (let b = x + 8; b < x + len; b += 24) ctx.fillRect(b, y - 0.75, 1.5, 3.25); // brackets
  }
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = mix(p.dirtDark, '#000000', 0.3);
  for (let y = GROUND_Y + 20; y < WORLD_H; y += 12) {
    for (let x = rng.int(0, 12); x < WORLD_W; x += 12) ctx.fillRect(x, y, 0.75, 0.75); // rebar ends
  }
  ctx.globalAlpha = 1;
}

function drawStone(ctx: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  const inset = Math.min(w, h) * 0.22;
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#000000';
  ctx.fillRect(q(x + 0.75), q(y + 0.75), q(w), q(h)); // drop shadow
  ctx.globalAlpha = 1;
  ctx.fillStyle = c;
  ctx.fillRect(q(x + inset), q(y), q(w - inset * 2), q(h));
  ctx.fillRect(q(x), q(y + inset), q(w), q(h - inset * 2));
  ctx.fillStyle = mix(c, '#ffffff', 0.28);
  ctx.fillRect(q(x + inset), q(y + 0.5), q((w - inset * 2) * 0.6), 0.75); // top light
  ctx.fillStyle = mix(c, '#000000', 0.28);
  ctx.fillRect(q(x + inset), q(y + h - 0.75), q(w - inset * 2), 0.75); // underside
}

/** Stepped disc in logical px (rows at 0.5 resolution). */
function blockDisc(ctx: Ctx, color: string, cx: number, cy: number, r: number): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy += 0.5) {
    const half = Math.sqrt(Math.max(0, r * r - dy * dy));
    ctx.fillRect(q(cx - half), q(cy + dy), q(half * 2), 0.5);
  }
}

/** Buried secrets kids can spot while scrolling: gems, bones, worms, fossils, coins. */
function drawEasterEggs(ctx: Ctx, rng: Rng): void {
  const GEM_COLORS = ['#7fd4ff', '#ff8fdc', '#a5ff9e', '#ffd77f', '#c9a5ff'];
  const depth = WORLD_H - GROUND_Y;
  for (let i = 0; i < 28; i++) {
    const x = rng.int(30, WORLD_W - 30);
    const y = rng.int(GROUND_Y + 60, WORLD_H - 40);
    const deepHalf = y > GROUND_Y + depth * 0.5;
    const kind = rng.int(0, deepHalf ? 4 : 3);
    // a soft dark pocket in the soil makes each find pop
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#000000';
    ctx.fillRect(x - 4, y - 2, 28, 14);
    ctx.fillRect(x - 2, y - 4, 24, 18);
    ctx.globalAlpha = 1;
    if (kind === 0) {
      const c = GEM_COLORS[rng.int(0, GEM_COLORS.length - 1)];
      for (let g = 0, n = rng.int(2, 3); g < n; g++) {
        const gx = x + g * 9;
        const gy = y + rng.int(-4, 4);
        ctx.fillStyle = mix(c, '#000000', 0.35);
        ctx.fillRect(gx + 2.5, gy - 0.5, 5, 11);
        ctx.fillRect(gx - 0.5, gy + 2.5, 11, 5);
        ctx.fillStyle = c;
        ctx.fillRect(gx + 3, gy, 4, 10);
        ctx.fillRect(gx, gy + 3, 10, 4);
        ctx.fillStyle = mix(c, '#ffffff', 0.45);
        ctx.fillRect(gx + 3, gy + 3, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gx + 4, gy + 1.5, 1.25, 1.25); // sparkle
      }
    } else if (kind === 1) {
      ctx.fillStyle = '#b8b0a0';
      ctx.fillRect(x - 0.5, y + 2.5, 19, 5);
      ctx.fillStyle = '#e8e2d0';
      ctx.fillRect(x, y + 3, 18, 4);
      for (const [bx, by] of [
        [x - 2, y],
        [x - 2, y + 5],
        [x + 15, y],
        [x + 15, y + 5],
      ]) {
        ctx.fillStyle = '#e8e2d0';
        ctx.fillRect(bx, by, 5, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx + 1, by + 1, 1.5, 1.25);
      }
    } else if (kind === 2) {
      ctx.fillStyle = '#e88aa0';
      for (let s = 0; s < 5; s++) ctx.fillRect(x + s * 4, y + (s % 2 === 0 ? 0 : 3), 5, 5);
      ctx.fillStyle = '#f5b8c6';
      for (let s = 0; s < 5; s++) ctx.fillRect(x + s * 4 + 1, y + (s % 2 === 0 ? 0 : 3) + 0.75, 2.5, 1);
      ctx.fillStyle = '#472531';
      ctx.fillRect(x + 1, y + 1.5, 1.5, 1.5); // eye
    } else if (kind === 3) {
      // ammonite fossil: spiral of shrinking rings
      blockDisc(ctx, '#a89a82', x + 8, y + 5, 8);
      blockDisc(ctx, '#d8ccb2', x + 8, y + 5, 7);
      blockDisc(ctx, '#a89a82', x + 9, y + 4.5, 5);
      blockDisc(ctx, '#d8ccb2', x + 9, y + 4.5, 4);
      blockDisc(ctx, '#a89a82', x + 9.5, y + 4.75, 2);
      ctx.fillStyle = '#a89a82';
      for (let r = 0; r < 6; r++) ctx.fillRect(x + 1 + r * 2.5, y + 5 - (r % 2) * 3, 0.5, 4);
    } else {
      // little coin stash (deep only)
      for (let cnum = 0; cnum < 4; cnum++) {
        const cx = x + cnum * 5 + (cnum % 2) * 2;
        const cy = y + 6 - (cnum % 2) * 3;
        blockDisc(ctx, '#b8862e', cx, cy, 2.75);
        blockDisc(ctx, '#f5c542', cx, cy, 2.25);
        ctx.fillStyle = '#fff3c2';
        ctx.fillRect(cx - 1, cy - 1.5, 1, 1);
      }
    }
  }
}

// --- surface strip ---

function drawSurfaceStrip(ctx: Ctx, env: EnvironmentDef): void {
  const p = env.palette;
  const rng = createRng(`surface_${env.id}`);
  const style = surfaceStyle(env);
  const top = GROUND_Y - 10;
  ctx.fillStyle = p.surface;
  ctx.fillRect(0, top, WORLD_W, 12);
  ctx.fillStyle = mix(p.surface, '#ffffff', 0.18);
  ctx.fillRect(0, top, WORLD_W, 1);
  ctx.fillStyle = mix(p.surface, '#000000', 0.22);
  ctx.fillRect(0, GROUND_Y, WORLD_W, 2); // where the turf meets the soil
  const light = mix(p.surface, '#ffffff', 0.25);
  const dark = mix(p.surface, '#000000', 0.22);
  switch (style) {
    case 'grass': {
      for (let x = 0; x < WORLD_W; x += 1 + rng.next() * 2.5) {
        const h = 2 + rng.next() * 5;
        ctx.fillStyle = rng.chance(0.3) ? light : rng.chance(0.4) ? dark : p.surface;
        ctx.fillRect(q(x), q(top - h), 0.75, q(h + 1));
      }
      if (env.weather === 'sunny') {
        const petals = ['#ffd166', '#ff8fdc', '#ffffff', '#c9a5ff'];
        for (let i = 0; i < 46; i++) {
          const fx = rng.next() * WORLD_W;
          const h = 3 + rng.next() * 4;
          ctx.fillStyle = dark;
          ctx.fillRect(q(fx), q(top - h), 0.5, q(h));
          ctx.fillStyle = petals[rng.int(0, petals.length - 1)];
          ctx.fillRect(q(fx - 1), q(top - h - 1.5), 2.5, 2);
          ctx.fillStyle = '#ffb347';
          ctx.fillRect(q(fx - 0.25), q(top - h - 1), 0.75, 0.75);
        }
      }
      break;
    }
    case 'sand': {
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = rng.chance(0.5) ? light : dark;
        ctx.fillRect(q(rng.next() * WORLD_W), q(top + 2 + rng.next() * 7), q(2 + rng.next() * 6), 0.5); // ripples
      }
      for (let x = 0; x < WORLD_W; x += 20 + rng.next() * 40) {
        const w = 10 + rng.next() * 30;
        ctx.fillStyle = p.surface;
        ctx.fillRect(q(x), top - 1.5, q(w), 1.5); // soft dune bumps
        ctx.fillStyle = light;
        ctx.fillRect(q(x + w * 0.2), top - 1.5, q(w * 0.5), 0.5);
      }
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = rng.chance(0.5) ? '#f2e6d0' : '#e8b0a0'; // shells / pebbles
        ctx.fillRect(q(rng.next() * WORLD_W), top + 1, 2, 1.25);
      }
      break;
    }
    case 'snow': {
      for (let x = 0; x < WORLD_W; x += 8 + rng.next() * 30) {
        const w = 12 + rng.next() * 40;
        const h = 1 + rng.next() * 3.5;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(q(x), q(top - h), q(w), q(h + 1)); // drifts
        ctx.fillStyle = mix(p.surface, '#8ea8c4', 0.35);
        ctx.fillRect(q(x + w * 0.6), q(top - h * 0.5), q(w * 0.4), q(h * 0.5)); // drift shadow side
      }
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(q(rng.next() * WORLD_W), q(top + 1 + rng.next() * 8), 0.75, 0.75); // sparkle
      }
      break;
    }
    case 'roof': {
      ctx.fillStyle = light;
      ctx.fillRect(0, top - 2, WORLD_W, 2); // parapet cap
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rng.chance(0.5) ? light : dark;
        ctx.fillRect(q(rng.next() * WORLD_W), q(top + 1 + rng.next() * 8), 0.75, 0.5); // gravel
      }
      break;
    }
  }
}

// --- aboveground structure ---

/** Side light from the upper left: lit left edge, shaded right edge. */
function shadeWall(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x + w * 0.86, y, w * 0.14, h);
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w * 0.06, h);
  ctx.globalAlpha = 1;
}

/** Thin horizontal courses (siding, logs, planks). */
function courses(ctx: Ctx, x: number, y: number, w: number, h: number, step: number, color: string, a: number): void {
  ctx.globalAlpha = a;
  ctx.fillStyle = color;
  for (let yy = y + step; yy < y + h; yy += step) ctx.fillRect(x, yy, w, 0.75);
  ctx.globalAlpha = 1;
}

/** Shingle rows on a roof band: dark course line + offset tab gaps. */
function shingles(ctx: Ctx, x: number, y: number, w: number, h: number, row: number): void {
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x, y + h - 0.75, w, 0.75);
  for (let sx = x + (row % 2 ? 3 : 0); sx < x + w; sx += 6) ctx.fillRect(q(sx), y + h * 0.35, 0.5, h * 0.65);
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, 0.75);
  ctx.globalAlpha = 1;
}

/** The aboveground structure sits centered, feet on the ground line. */
function drawStructure(ctx: Ctx, env: EnvironmentDef): void {
  const p = env.palette;
  const cx = WORLD_W / 2;
  const g = GROUND_Y - 8;
  switch (env.structure) {
    case 'house': {
      const wx = cx - 130;
      const wy = g - 150;
      // chimney behind the roof
      ctx.fillStyle = '#9a4a3a';
      ctx.fillRect(cx + 72, g - 214, 22, 44);
      courses(ctx, cx + 72, g - 214, 22, 44, 4, '#5a2a20', 0.5);
      ctx.fillStyle = '#7a3a2e';
      ctx.fillRect(cx + 70, g - 216, 26, 4);
      // walls with clapboard siding on a stone foundation
      ctx.fillStyle = p.structureMain;
      ctx.fillRect(wx, wy, 260, 150);
      courses(ctx, wx, wy, 260, 140, 6, p.structureDark, 0.3);
      ctx.fillStyle = mix(p.structureDark, '#000000', 0.25);
      ctx.fillRect(wx - 4, g - 10, 268, 10);
      courses(ctx, wx - 4, g - 10, 268, 10, 5, '#000000', 0.25);
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(wx, g - 80, 260, 6);
      ctx.fillStyle = mix(p.structureMain, '#ffffff', 0.35);
      ctx.fillRect(wx, wy, 4, 140); // corner boards
      ctx.fillRect(wx + 256, wy, 4, 140);
      shadeWall(ctx, wx, wy, 260, 140);
      // roof
      ctx.fillStyle = p.structureRoof;
      for (let i = 0; i < 5; i++) ctx.fillRect(cx - 150 + i * 12, g - 190 + i * 8, 300 - i * 24, 10);
      for (let i = 0; i < 5; i++) shingles(ctx, cx - 150 + i * 12, g - 190 + i * 8, 300 - i * 24, 10, i);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000000';
      ctx.fillRect(wx, wy, 260, 4); // eave shadow
      ctx.globalAlpha = 1;
      // windows with shutters, flower boxes under the downstairs ones
      for (const [x0, y0, h0] of [
        [cx - 100, g - 135, 28],
        [cx + 60, g - 135, 28],
        [cx - 100, g - 62, 30],
        [cx + 60, g - 62, 30],
      ]) {
        ctx.fillStyle = mix(p.structureRoof, '#000000', 0.2);
        ctx.fillRect(x0 - 12, y0 - 3, 7, h0 + 6);
        ctx.fillRect(x0 + 39, y0 - 3, 7, h0 + 6);
        courses(ctx, x0 - 12, y0 - 3, 7, h0 + 6, 3, '#000000', 0.25);
        courses(ctx, x0 + 39, y0 - 3, 7, h0 + 6, 3, '#000000', 0.25);
        window_(ctx, x0, y0, 34, h0);
      }
      for (const x0 of [cx - 100, cx + 60]) {
        ctx.fillStyle = '#6b4d2e';
        ctx.fillRect(x0 - 2, g - 26, 38, 6);
        const blooms = ['#ff8fdc', '#ffd166', '#e86a5a'];
        for (let f = 0; f < 6; f++) {
          ctx.fillStyle = '#3f8f4a';
          ctx.fillRect(x0 + 1 + f * 6, g - 30, 2, 4);
          ctx.fillStyle = blooms[f % 3];
          ctx.fillRect(x0 + f * 6, g - 32, 3.5, 3);
        }
      }
      door(ctx, p, cx - 16, g);
      // porch light
      ctx.fillStyle = '#2c3947';
      ctx.fillRect(cx + 22, g - 50, 6, 8);
      ctx.fillStyle = '#ffe28a';
      ctx.fillRect(cx + 23, g - 48, 4, 4);
      windowSink?.push([cx + 23, g - 48, 4, 4]);
      break;
    }
    case 'cabin': {
      const wx = cx - 110;
      ctx.fillStyle = p.structureMain;
      ctx.fillRect(wx, g - 110, 220, 110);
      // log courses with grain and round log ends at the corners
      ctx.fillStyle = p.structureDark;
      for (let y = g - 100; y < g; y += 18) ctx.fillRect(wx, y, 220, 4);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000000';
      const grain = createRng('cabin_grain');
      for (let i = 0; i < 70; i++) ctx.fillRect(q(wx + grain.next() * 210), q(g - 106 + grain.next() * 104), q(4 + grain.next() * 12), 0.5);
      ctx.globalAlpha = 1;
      for (let y = g - 100; y < g + 8; y += 18) {
        for (const ex of [wx - 2, wx + 222]) {
          blockDisc(ctx, p.structureDark, ex, y - 7, 7);
          blockDisc(ctx, mix(p.structureMain, '#ffffff', 0.2), ex, y - 7, 5.5);
          blockDisc(ctx, mix(p.structureMain, '#000000', 0.1), ex, y - 7, 2.5);
        }
      }
      shadeWall(ctx, wx, g - 110, 220, 110);
      // roof
      ctx.fillStyle = p.structureRoof;
      for (let i = 0; i < 6; i++) ctx.fillRect(cx - 130 + i * 22, g - 130 - i * 12, 260 - i * 44, 14);
      for (let i = 0; i < 6; i++) shingles(ctx, cx - 130 + i * 22, g - 130 - i * 12, 260 - i * 44, 14, i);
      window_(ctx, cx + 40, g - 80, 30, 26);
      door(ctx, p, cx - 60, g);
      // fieldstone chimney with smoke
      ctx.fillStyle = '#7a7670';
      ctx.fillRect(cx + 60, g - 170, 18, 60);
      const stones = createRng('cabin_chimney');
      for (let y = g - 168; y < g - 112; y += 5) {
        for (let x = cx + 60 + (y % 2 ? 0 : 3); x < cx + 76; x += 6) {
          ctx.fillStyle = stones.chance(0.5) ? '#8e8a84' : '#66625c';
          ctx.fillRect(x, y, 5, 4);
        }
      }
      ctx.fillStyle = 'rgba(230,230,230,0.8)';
      ctx.fillRect(cx + 64, g - 186, 10, 8);
      ctx.fillRect(cx + 70, g - 198, 12, 8);
      // woodpile by the door
      for (let r = 0; r < 3; r++) {
        for (let k = 0; k < 4 - r; k++) {
          blockDisc(ctx, '#6b4d2e', cx - 96 + k * 7 + r * 3.5, g - 4 - r * 6.5, 3.25);
          blockDisc(ctx, '#c9a06a', cx - 96 + k * 7 + r * 3.5, g - 4 - r * 6.5, 2);
        }
      }
      break;
    }
    case 'shack': {
      // stilts with cross-bracing
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 70, g - 30, 10, 30);
      ctx.fillRect(cx + 60, g - 30, 10, 30);
      for (let i = 0; i < 12; i++) {
        ctx.fillRect(cx - 60 + i * 10, g - 28 + i * 2.2, 10, 2);
        ctx.fillRect(cx - 60 + i * 10, g - 4 - i * 2.2, 10, 2);
      }
      // plank walls
      ctx.fillStyle = p.structureMain;
      ctx.fillRect(cx - 90, g - 110, 180, 80);
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = p.structureDark;
      for (let x = cx - 90 + 10; x < cx + 90; x += 10) ctx.fillRect(x, g - 110, 0.75, 80);
      ctx.globalAlpha = 1;
      shadeWall(ctx, cx - 90, g - 110, 180, 80);
      ctx.fillStyle = p.structureRoof;
      ctx.fillRect(cx - 104, g - 126, 208, 18);
      shingles(ctx, cx - 104, g - 126, 208, 18, 0);
      window_(ctx, cx - 60, g - 92, 30, 24);
      door(ctx, p, cx + 20, g - 30);
      // surfboard leaning on the wall
      ctx.fillStyle = '#e86a5a';
      ctx.fillRect(cx - 132, g - 52, 12, 52);
      ctx.fillRect(cx - 130, g - 56, 8, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 127, g - 50, 2, 48); // stripe
      // hanging life ring
      blockDisc(ctx, '#ffffff', cx + 70, g - 84, 8);
      blockDisc(ctx, '#e86a5a', cx + 70, g - 84, 6);
      blockDisc(ctx, p.structureMain, cx + 70, g - 84, 3.5);
      break;
    }
    case 'dome': {
      ctx.fillStyle = p.structureMain;
      const steps = 6;
      for (let i = 0; i < steps; i++) {
        const w = 220 - i * 34;
        ctx.fillRect(cx - w / 2, g - 24 - (i + 1) * 20, w, 22);
      }
      // panel seams across the dome
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = p.structureDark;
      for (let i = 0; i < steps; i++) {
        const w = 220 - i * 34;
        for (let x = cx - w / 2 + 16; x < cx + w / 2 - 4; x += 18) ctx.fillRect(q(x), g - 24 - (i + 1) * 20, 0.5, 22);
        ctx.fillRect(cx - w / 2, g - 24 - (i + 1) * 20, w, 0.75);
      }
      // sky glint along the upper-left of each dome course
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < steps; i++) {
        const w = 220 - i * 34;
        ctx.fillRect(cx - w / 2 + 3, g - 24 - (i + 1) * 20 + 2, w * 0.22, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.structureRoof;
      ctx.fillRect(cx - 110, g - 24, 220, 24);
      courses(ctx, cx - 110, g - 24, 220, 24, 6, '#000000', 0.18);
      window_(ctx, cx - 20, g - 90, 40, 26);
      // antenna + satellite dish
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 2, g - 170, 4, 40);
      ctx.fillStyle = '#ff5555';
      ctx.fillRect(cx - 3, g - 176, 6, 6);
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx + 54, g - 120, 3, 16);
      blockDisc(ctx, '#e8eef5', cx + 56, g - 126, 9);
      blockDisc(ctx, '#b8c8d8', cx + 57, g - 125, 6);
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx + 56, g - 128, 1.5, 6);
      door(ctx, p, cx - 16, g);
      break;
    }
    case 'tower': {
      ctx.fillStyle = p.structureMain;
      ctx.fillRect(cx - 70, g - 70, 140, 70);
      ctx.fillRect(cx - 55, g - 130, 110, 60);
      ctx.fillRect(cx - 40, g - 180, 80, 50);
      // adobe texture, kept inside each tier's walls
      const adobe = createRng('adobe');
      for (const [tx, ty, tw, th] of [
        [cx - 70, g - 70, 140, 70],
        [cx - 55, g - 130, 110, 60],
        [cx - 40, g - 180, 80, 50],
      ]) {
        for (let i = 0; i < Math.round((tw * th) / 45); i++) {
          ctx.fillStyle = adobe.chance(0.5) ? mix(p.structureMain, '#ffffff', 0.12) : mix(p.structureMain, '#000000', 0.1);
          ctx.fillRect(q(tx + 1 + adobe.next() * (tw - 3)), q(ty + 1 + adobe.next() * (th - 2)), 1.5, 1);
        }
      }
      shadeWall(ctx, cx - 70, g - 70, 140, 70);
      shadeWall(ctx, cx - 55, g - 130, 110, 60);
      shadeWall(ctx, cx - 40, g - 180, 80, 50);
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 70, g - 74, 140, 6);
      ctx.fillRect(cx - 55, g - 134, 110, 6);
      // vigas: roof beams poking out of each tier
      ctx.fillStyle = '#6b4d2e';
      for (const [ty, tw] of [
        [g - 66, 140],
        [g - 126, 110],
        [g - 176, 80],
      ]) {
        for (let k = 0; k < 4; k++) ctx.fillRect(cx - tw / 2 + 12 + k * ((tw - 24) / 3) - 2, ty, 5, 4);
      }
      window_(ctx, cx - 14, g - 168, 28, 20);
      window_(ctx, cx - 40, g - 116, 24, 20);
      door(ctx, p, cx - 14, g);
      // ladder up to the first terrace
      ctx.fillStyle = '#8a6742';
      ctx.fillRect(cx + 44, g - 92, 3, 92);
      ctx.fillRect(cx + 58, g - 92, 3, 92);
      for (let y = g - 86; y < g; y += 9) ctx.fillRect(cx + 44, y, 17, 2);
      ctx.fillStyle = p.structureRoof;
      ctx.fillRect(cx - 2, g - 210, 3, 30);
      ctx.fillRect(cx + 1, g - 210, 24, 12);
      break;
    }
    case 'treehouse': {
      // trunk with root flare (kept short so the canopy fits the default view)
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 18, g - 104, 36, 104);
      ctx.fillRect(cx - 30, g - 14, 60, 14);
      ctx.fillRect(cx - 42, g - 6, 84, 6);
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000000';
      for (let y = g - 100; y < g; y += 7) ctx.fillRect(cx - 14 + ((y * 7) % 20), y, 0.75, 5); // bark
      ctx.globalAlpha = 1;
      shadeWall(ctx, cx - 18, g - 104, 36, 104);
      // side branch for the swing
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx + 14, g - 88, 74, 10);
      // layered leafy canopy
      const leafDark = mix(p.structureRoof, '#000000', 0.25);
      const leafLight = mix(p.structureRoof, '#ffffff', 0.18);
      ctx.fillStyle = leafDark;
      ctx.fillRect(cx - 122, g - 148, 244, 56);
      ctx.fillRect(cx - 90, g - 176, 180, 40);
      ctx.fillStyle = p.structureRoof;
      ctx.fillRect(cx - 110, g - 158, 220, 44);
      ctx.fillRect(cx - 76, g - 184, 152, 34);
      ctx.fillRect(cx - 40, g - 200, 88, 22);
      const leaves = createRng('leaves');
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = leaves.chance(0.5) ? leafLight : leafDark;
        ctx.fillRect(q(cx - 118 + leaves.next() * 236), q(g - 198 + leaves.next() * 104), 2.5, 1.75); // leaf clusters
      }
      // plank cabin nestled in the leaves
      ctx.fillStyle = p.structureMain;
      ctx.fillRect(cx - 58, g - 142, 116, 62);
      ctx.fillStyle = p.structureDark;
      for (let y = g - 132; y < g - 84; y += 14) ctx.fillRect(cx - 58, y, 116, 3);
      shadeWall(ctx, cx - 58, g - 142, 116, 62);
      ctx.fillStyle = leafDark;
      ctx.fillRect(cx - 66, g - 152, 132, 12);
      window_(ctx, cx - 40, g - 130, 26, 22);
      window_(ctx, cx + 16, g - 130, 26, 22);
      // rope ladder from the cabin down to the grass
      ctx.fillStyle = '#d9c48a';
      ctx.fillRect(cx - 8, g - 80, 3, 80);
      ctx.fillRect(cx + 6, g - 80, 3, 80);
      for (let y = g - 70; y < g - 6; y += 16) ctx.fillRect(cx - 8, y, 17, 3);
      // tire swing on the branch
      ctx.fillStyle = '#d9c48a';
      ctx.fillRect(cx + 66, g - 80, 3, 36);
      ctx.fillStyle = '#2e2e34';
      ctx.fillRect(cx + 56, g - 44, 24, 24);
      ctx.fillStyle = p.skyBottom;
      ctx.fillRect(cx + 62, g - 38, 12, 12);
      break;
    }
    case 'skyline': {
      // distant city towers span the whole horizon, windows lit for night
      const rng = createRng('skyline');
      for (let i = 0; i < 11; i++) {
        const bw = rng.int(46, 88);
        const bh = rng.int(70, 200);
        const bx = Math.round((WORLD_W - 80) * (i / 10)) + rng.int(-14, 14);
        ctx.fillStyle = rng.chance(0.4) ? mix(p.structureMain, '#000000', 0.25) : p.structureMain;
        ctx.fillRect(bx, g - bh, bw, bh);
        shadeWall(ctx, bx, g - bh, bw, bh);
        ctx.fillStyle = p.structureRoof;
        for (let wy = g - bh + 8; wy < g - 10; wy += 14) {
          for (let wx = bx + 6; wx < bx + bw - 8; wx += 12) {
            if (rng.chance(0.55)) ctx.fillRect(wx, wy, 6, 8);
          }
        }
      }
      // your building's rooftop: stair shed, water tower, AC, antenna
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 92, g - 64, 84, 64); // stair shed
      shadeWall(ctx, cx - 92, g - 64, 84, 64);
      ctx.fillStyle = mix(p.structureDark, '#ffffff', 0.12);
      ctx.fillRect(cx - 96, g - 72, 92, 10);
      door(ctx, p, cx - 68, g);
      // water tower on legs
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx + 34, g - 46, 6, 46);
      ctx.fillRect(cx + 88, g - 46, 6, 46);
      for (let i = 0; i < 4; i++) ctx.fillRect(cx + 40 + i * 12, g - 44 + i * 9, 12, 1.5); // cross brace
      ctx.fillStyle = mix(p.structureMain, '#ffffff', 0.18);
      ctx.fillRect(cx + 24, g - 118, 80, 72);
      ctx.fillStyle = p.structureDark;
      for (let y = g - 108; y < g - 50; y += 16) ctx.fillRect(cx + 24, y, 80, 3);
      courses(ctx, cx + 24, g - 118, 80, 72, 4, '#000000', 0.12);
      shadeWall(ctx, cx + 24, g - 118, 80, 72);
      ctx.fillStyle = mix(p.structureDark, '#ffffff', 0.12);
      for (let i = 0; i < 4; i++) ctx.fillRect(cx + 30 + i * 8, g - 126 - i * 4, 68 - i * 16, 8);
      // AC unit with fan
      ctx.fillStyle = mix(p.structureMain, '#ffffff', 0.25);
      ctx.fillRect(cx + 120, g - 26, 40, 26);
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx + 128, g - 20, 14, 14);
      courses(ctx, cx + 146, g - 22, 10, 20, 2.5, '#000000', 0.35); // vent slats
      // antenna with beacon
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 44, g - 120, 4, 56);
      ctx.fillStyle = '#ff5555';
      ctx.fillRect(cx - 46, g - 126, 8, 8);
      // a pigeon on the shed roof
      ctx.fillStyle = '#9aa2ad';
      ctx.fillRect(cx - 34, g - 80, 10, 7);
      ctx.fillRect(cx - 26, g - 84, 6, 6);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(cx - 20.5, g - 82, 1.5, 1);
      break;
    }
    case 'volcano': {
      // smoke puffs above the crater
      ctx.fillStyle = 'rgba(120,116,124,0.55)';
      ctx.fillRect(cx - 26, g - 212, 52, 20);
      ctx.fillRect(cx - 6, g - 234, 44, 18);
      ctx.fillRect(cx + 18, g - 252, 34, 14);
      // stepped craggy cone (crater stays inside the default camera view)
      const steps = 7;
      for (let i = 0; i < steps; i++) {
        const w = 264 - i * 30;
        ctx.fillStyle = i % 2 === 0 ? p.structureMain : p.structureDark;
        ctx.fillRect(cx - w / 2, g - (i + 1) * 24, w, 26);
      }
      const crag = createRng('crag');
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = crag.chance(0.5) ? mix(p.structureMain, '#ffffff', 0.12) : mix(p.structureDark, '#000000', 0.2);
        const row = crag.int(0, steps - 1);
        const w = 264 - row * 30;
        ctx.fillRect(q(cx - w / 2 + crag.next() * (w - 4)), q(g - (row + 1) * 24 + crag.next() * 22), 2.5, 1.5); // rock texture
      }
      for (let i = 0; i < steps; i++) {
        // shade each step's right flank (light from the upper left)
        const w = 264 - i * 30;
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx + w / 2 - w * 0.14, g - (i + 1) * 24, w * 0.14, 26);
        ctx.globalAlpha = 1;
      }
      // crater rim + lava pool
      ctx.fillStyle = p.structureDark;
      ctx.fillRect(cx - 32, g - 178, 64, 12);
      ctx.fillStyle = p.structureRoof;
      ctx.fillRect(cx - 24, g - 176, 48, 8);
      ctx.fillStyle = '#ffd23c';
      ctx.fillRect(cx - 11, g - 174, 22, 4);
      // lava drips down the slope
      ctx.fillStyle = p.structureRoof;
      ctx.fillRect(cx - 28, g - 168, 8, 62);
      ctx.fillRect(cx + 24, g - 168, 8, 92);
      ctx.fillRect(cx - 2, g - 166, 6, 40);
      ctx.fillStyle = '#ffd23c';
      ctx.fillRect(cx - 26, g - 158, 4, 36);
      ctx.fillRect(cx + 26, g - 148, 4, 44);
      // palm tree off to the side
      ctx.fillStyle = '#8a6742';
      for (let i = 0; i < 6; i++) ctx.fillRect(cx - 176 + i * 3, g - 18 - i * 14, 8, 16);
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#000000';
      for (let i = 0; i < 6; i++) ctx.fillRect(cx - 176 + i * 3, g - 18 - i * 14 + 14, 8, 1); // trunk rings
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#3f8f4a';
      ctx.fillRect(cx - 196, g - 108, 64, 10);
      ctx.fillRect(cx - 184, g - 120, 52, 10);
      ctx.fillRect(cx - 172, g - 100, 48, 8);
      ctx.fillStyle = '#5cb85c';
      ctx.fillRect(cx - 192, g - 108, 56, 2);
      ctx.fillRect(cx - 180, g - 120, 44, 2);
      ctx.fillStyle = '#6b4d2e';
      ctx.fillRect(cx - 162, g - 102, 7, 7);
      ctx.fillRect(cx - 152, g - 98, 7, 7);
      break;
    }
  }
}

function window_(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = '#2c3947';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#c4e8ff';
  ctx.fillRect(x, y, w, h * 0.35); // sky reflection
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + w * 0.12, y + h * 0.12, w * 0.12, h * 0.5); // glint
  ctx.fillRect(x + w * 0.3, y + h * 0.12, w * 0.05, h * 0.3);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#2c3947';
  ctx.fillRect(x + w / 2 - 1, y, 2, h);
  ctx.fillRect(x, y + h / 2 - 1, w, 2);
  ctx.fillStyle = '#e8eef5';
  ctx.fillRect(x - 5, y + h + 3, w + 10, 2.5); // sill
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x - 5, y + h + 5.5, w + 10, 1);
  ctx.globalAlpha = 1;
  windowSink?.push([x, y, w, h]);
}

function door(ctx: Ctx, p: Pal, x: number, groundY: number): void {
  ctx.fillStyle = p.structureDark;
  ctx.fillRect(x - 3, groundY - 55, 38, 55);
  ctx.fillStyle = p.structureRoof;
  ctx.fillRect(x, groundY - 52, 32, 52);
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x + 4, groundY - 48, 10, 18); // panels
  ctx.fillRect(x + 18, groundY - 48, 10, 18);
  ctx.fillRect(x + 4, groundY - 26, 10, 20);
  ctx.fillRect(x + 18, groundY - 26, 10, 20);
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, groundY - 52, 32, 1.5);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffe28a';
  ctx.fillRect(x + 24, groundY - 30, 4, 4);
  ctx.fillStyle = '#fff6cf';
  ctx.fillRect(x + 24, groundY - 30, 1.5, 1.5);
  ctx.fillStyle = mix(p.structureDark, '#000000', 0.2);
  ctx.fillRect(x - 6, groundY - 1, 44, 3); // doorstep
  doorSink?.push(x + 16);
}

/** Logical x of the hatch: centered on HATCH_COL (core/grid). */
const HATCH_X = (HATCH_COL + 0.5) * LCELL;

/**
 * The secret hatch at the surface: concrete collar + a lid propped open.
 * The shaft below it is dynamic (render/entrance.ts) — it drops to the
 * first room the player builds under the hatch.
 */
function drawHatch(ctx: Ctx, env: EnvironmentDef): void {
  const x = HATCH_X;
  const top = GROUND_Y - 10;
  ctx.fillStyle = '#8c8a84';
  ctx.fillRect(x - 16, top + 2, 32, 8); // collar
  ctx.fillStyle = '#a8a59e';
  ctx.fillRect(x - 16, top + 2, 32, 1.5);
  ctx.fillStyle = '#14181d';
  ctx.fillRect(x - 11, top + 3.5, 22, 6.5); // the dark opening
  // lid hinged on the left, propped open
  ctx.fillStyle = mix(env.palette.structureDark, '#3a3f45', 0.5);
  for (let s = 0; s < 10; s++) ctx.fillRect(x - 15 - s * 0.6, top + 2 - s * 2.4, 4, 2.6);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(x - 21, top - 12, 1.5, 3); // handle glint
  // hazard stripes on the collar edge
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#14181d' : '#ffd166';
    ctx.fillRect(x + 6 + i * 2.5, top + 2, 2.5, 1.5);
  }
}

// --- world-locked props flanking each structure ---

function drawProps(ctx: Ctx, env: EnvironmentDef): void {
  const cx = WORLD_W / 2;
  const g = GROUND_Y - 8;
  switch (env.structure) {
    case 'cabin':
      propPine(ctx, cx - 300, g, 118, '#24442c');
      propPine(ctx, cx - 236, g, 150, '#2a4c32');
      propPine(ctx, cx + 180, g, 128, '#24442c');
      propPine(ctx, cx + 252, g, 96, '#2f553a');
      break;
    case 'house':
      propRoundTree(ctx, cx - 250, g, 132);
      fence(ctx, cx - 222, cx - 156, g);
      fence(ctx, cx + 150, cx + 280, g);
      mailbox(ctx, cx + 300, g);
      break;
    case 'shack':
      umbrella(ctx, cx - 250, g);
      propPalm(ctx, cx + 220, g, 128);
      break;
    case 'dome':
      propPine(ctx, cx - 270, g, 110, '#2f4a3c', '#ffffff');
      propPine(ctx, cx + 230, g, 96, '#2f4a3c', '#ffffff');
      snowman(ctx, cx - 180, g);
      break;
    case 'tower':
      propSaguaro(ctx, cx - 250, g, 92);
      propSaguaro(ctx, cx + 200, g, 70);
      propSaguaro(ctx, cx + 290, g, 40);
      tumbleweed(ctx, cx - 170, g);
      break;
    case 'treehouse':
      bush(ctx, cx - 210, g, 26);
      bush(ctx, cx + 190, g, 22);
      propRoundTree(ctx, cx + 300, g, 96);
      break;
    case 'skyline':
      ventPipe(ctx, cx + 196, g, 30);
      ventPipe(ctx, cx + 214, g, 20);
      ventPipe(ctx, cx - 160, g, 26);
      break;
    case 'volcano':
      propPalm(ctx, cx + 228, g, 112);
      blockDisc(ctx, '#6e5a52', cx + 170, g - 3, 6);
      blockDisc(ctx, '#55453f', cx + 182, g - 2, 4);
      break;
  }
}

function propPine(ctx: Ctx, x: number, g: number, h: number, color: string, snow?: string): void {
  ctx.fillStyle = '#5a3e26';
  ctx.fillRect(x - 3, g - h * 0.22, 6, h * 0.22);
  const tiers = 5;
  const light = mix(color, '#ffffff', 0.15);
  const dark = mix(color, '#000000', 0.25);
  for (let t = 0; t < tiers; t++) {
    const tierH = (h * 0.85) / tiers;
    const ty = g - h * 0.15 - (t + 1) * tierH;
    const tw = h * 0.46 * (1 - t / (tiers + 0.6));
    for (let s = 0; s < 4; s++) {
      const sw = tw * (1 - s * 0.22);
      const sy = ty + s * (tierH / 4);
      ctx.fillStyle = color;
      ctx.fillRect(q(x - sw / 2), q(sy), q(sw), q(tierH / 4 + 0.5));
      ctx.fillStyle = dark;
      ctx.fillRect(q(x + sw / 2 - sw * 0.2), q(sy), q(sw * 0.2), q(tierH / 4 + 0.5)); // shaded side
      ctx.fillStyle = light;
      ctx.fillRect(q(x - sw / 2), q(sy), 1, q(tierH / 4 + 0.5)); // lit edge
    }
    if (snow) {
      ctx.fillStyle = snow;
      ctx.fillRect(q(x - tw * 0.35), q(ty), q(tw * 0.55), 2);
    }
  }
}

function propRoundTree(ctx: Ctx, x: number, g: number, h: number): void {
  ctx.fillStyle = '#6b4d2e';
  ctx.fillRect(x - 4, g - h * 0.45, 8, h * 0.45);
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x + 1, g - h * 0.45, 3, h * 0.45);
  ctx.globalAlpha = 1;
  const r = h * 0.3;
  const cy = g - h * 0.66;
  blockDisc(ctx, '#3f7a38', x, cy, r);
  blockDisc(ctx, '#4f9446', x - r * 0.25, cy - r * 0.2, r * 0.7);
  blockDisc(ctx, '#62a554', x - r * 0.4, cy - r * 0.42, r * 0.32);
  const fruit = createRng(`fruit_${Math.round(x)}`);
  for (let i = 0; i < 5; i++) blockDisc(ctx, '#e86a5a', x + (fruit.next() - 0.5) * r * 1.4, cy + (fruit.next() - 0.3) * r, 1.75);
}

function fence(ctx: Ctx, x0: number, x1: number, g: number): void {
  ctx.fillStyle = '#e8eef5';
  ctx.fillRect(x0, g - 13, x1 - x0, 2); // rails
  ctx.fillRect(x0, g - 6, x1 - x0, 2);
  for (let x = x0; x < x1; x += 8) {
    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(x, g - 18, 4, 18);
    ctx.fillRect(x + 1, g - 20, 2, 2); // pointed top
    ctx.fillStyle = '#c8cfd6';
    ctx.fillRect(x + 3, g - 18, 1, 18);
  }
}

function mailbox(ctx: Ctx, x: number, g: number): void {
  ctx.fillStyle = '#6b4d2e';
  ctx.fillRect(x - 1.5, g - 20, 3, 20);
  ctx.fillStyle = '#3a8fd4';
  ctx.fillRect(x - 7, g - 28, 14, 9);
  ctx.fillRect(x - 6, g - 29, 12, 1);
  ctx.fillStyle = '#e86a5a';
  ctx.fillRect(x + 7, g - 30, 1.5, 7); // flag up: you've got mail
  ctx.fillRect(x + 8.5, g - 30, 4, 3);
}

function umbrella(ctx: Ctx, x: number, g: number): void {
  ctx.fillStyle = '#e8e2d0';
  ctx.fillRect(x - 1, g - 46, 2, 46);
  for (let i = 0; i < 6; i++) {
    const w = 60 - i * 9;
    for (let s = 0; s < 6; s++) {
      ctx.fillStyle = s % 2 ? '#ffffff' : '#e86a5a';
      ctx.fillRect(q(x - w / 2 + (s * w) / 6), g - 46 - i * 2.2, q(w / 6 + 0.25), 2.25);
    }
  }
  ctx.fillStyle = '#38e1ff';
  ctx.fillRect(x + 6, g - 2, 30, 2.5); // towel
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 10, g - 2, 3, 2.5);
}

function propPalm(ctx: Ctx, x: number, g: number, h: number): void {
  const segs = 8;
  ctx.fillStyle = '#8a6742';
  for (let i = 0; i < segs; i++) ctx.fillRect(q(x + Math.sin(i * 0.35) * 8), q(g - (i + 1) * (h / segs)), 7, q(h / segs + 0.5));
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000000';
  for (let i = 0; i < segs; i++) ctx.fillRect(q(x + Math.sin(i * 0.35) * 8), q(g - (i + 1) * (h / segs)), 7, 1);
  ctx.globalAlpha = 1;
  const tx = x + Math.sin(segs * 0.35) * 8 + 3;
  const ty = g - h;
  for (const [dx, dy, w] of [
    [-34, 2, 34],
    [0, 2, 34],
    [-26, -6, 26],
    [2, -6, 26],
    [-12, -10, 24],
  ]) {
    ctx.fillStyle = '#3f8f4a';
    ctx.fillRect(tx + dx, ty + dy, w, 4);
    ctx.fillStyle = '#5cb85c';
    ctx.fillRect(tx + dx + 2, ty + dy, w - 4, 1.25);
    ctx.fillStyle = '#2f6f3a';
    ctx.fillRect(tx + dx + (dx < 0 ? 0 : w - 6), ty + dy + 4, 6, 4); // drooping tip
  }
  blockDisc(ctx, '#6b4d2e', tx - 2, ty + 7, 3);
  blockDisc(ctx, '#6b4d2e', tx + 4, ty + 8, 3);
}

function snowman(ctx: Ctx, x: number, g: number): void {
  blockDisc(ctx, '#dfe8f0', x, g - 9, 10);
  blockDisc(ctx, '#ffffff', x - 1, g - 10, 9);
  blockDisc(ctx, '#dfe8f0', x, g - 25, 7.5);
  blockDisc(ctx, '#ffffff', x - 1, g - 26, 6.5);
  blockDisc(ctx, '#dfe8f0', x, g - 37, 5.5);
  blockDisc(ctx, '#ffffff', x - 0.5, g - 37.5, 4.75);
  ctx.fillStyle = '#14181d';
  ctx.fillRect(x - 2.5, g - 39, 1.25, 1.25); // eyes
  ctx.fillRect(x + 1.5, g - 39, 1.25, 1.25);
  ctx.fillRect(x - 0.5, g - 28, 1.25, 1.25); // buttons
  ctx.fillRect(x - 0.5, g - 24, 1.25, 1.25);
  ctx.fillStyle = '#ff9d4d';
  ctx.fillRect(x, g - 37.5, 5, 1.5); // carrot
  ctx.fillStyle = '#14181d';
  ctx.fillRect(x - 6, g - 46, 12, 2); // hat brim
  ctx.fillRect(x - 4, g - 53, 8, 7);
  ctx.fillStyle = '#e86a5a';
  ctx.fillRect(x - 4, g - 48, 8, 1.5); // hat band
  ctx.fillStyle = '#6b4d2e';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(x - 8 - i * 1.6, g - 27 - i * 1.4, 1.75, 1.25); // stick arms
    ctx.fillRect(x + 7 + i * 1.6, g - 27 - i * 1.4, 1.75, 1.25);
  }
}

function propSaguaro(ctx: Ctx, x: number, g: number, h: number): void {
  const green = '#4a7a3f';
  const light = '#6a9a55';
  const dark = '#355a2e';
  const arm = (ax: number, ay: number, dir: number, len: number) => {
    ctx.fillStyle = green;
    ctx.fillRect(dir > 0 ? ax : ax - 8, ay, 8, 6);
    ctx.fillRect(dir > 0 ? ax + 4 : ax - 8, ay - len, 6, len + 6);
    ctx.fillStyle = light;
    ctx.fillRect(dir > 0 ? ax + 4 : ax - 8, ay - len, 1.5, len);
  };
  ctx.fillStyle = green;
  ctx.fillRect(x - 6, g - h, 12, h);
  ctx.fillRect(x - 5, g - h - 2, 10, 2);
  arm(x + 6, g - h * 0.5, 1, h * 0.3);
  if (h > 50) arm(x - 6, g - h * 0.62, -1, h * 0.22);
  ctx.fillStyle = dark;
  for (let rx = x - 3; rx < x + 6; rx += 3) ctx.fillRect(rx, g - h, 0.75, h); // ribs
  ctx.fillStyle = light;
  ctx.fillRect(x - 6, g - h, 1.5, h);
}

function tumbleweed(ctx: Ctx, x: number, g: number): void {
  const rng = createRng('tumbleweed');
  ctx.fillStyle = '#a8814e';
  for (let i = 0; i < 60; i++) {
    const a = rng.next() * Math.PI * 2;
    const rr = 3 + rng.next() * 6;
    ctx.fillRect(q(x + Math.cos(a) * rr), q(g - 9 + Math.sin(a) * rr), 1.5, 0.75);
  }
}

function bush(ctx: Ctx, x: number, g: number, r: number): void {
  blockDisc(ctx, '#3f7a38', x - r * 0.6, g - r * 0.45, r * 0.55);
  blockDisc(ctx, '#3f7a38', x + r * 0.6, g - r * 0.45, r * 0.55);
  blockDisc(ctx, '#4f9446', x, g - r * 0.6, r * 0.65);
  blockDisc(ctx, '#62a554', x - r * 0.25, g - r * 0.9, r * 0.25);
  ctx.fillStyle = '#ff8fdc';
  ctx.fillRect(x - r * 0.4, g - r * 0.7, 2, 2); // berries / blossoms
  ctx.fillRect(x + r * 0.3, g - r * 0.5, 2, 2);
}

function ventPipe(ctx: Ctx, x: number, g: number, h: number): void {
  ctx.fillStyle = '#8a9097';
  ctx.fillRect(x - 3, g - h, 6, h);
  ctx.fillStyle = '#a8aeb5';
  ctx.fillRect(x - 3, g - h, 1.5, h);
  ctx.fillStyle = '#5a6067';
  ctx.fillRect(x - 5, g - h - 3, 10, 3); // cap
  ctx.fillRect(x - 4, g - h - 5, 8, 2);
}

// --- start-screen previews (small cropped scene per environment) ---

const previewCache = new Map<string, string>();

/**
 * A real rendered scene for the environment picker cards: the crop around
 * the aboveground structure (sky, weather sample, surface, first dirt band).
 * Records that environment's layers once and replays just the crop.
 */
export function getEnvironmentPreviewURL(env: EnvironmentDef): string {
  const hit = previewCache.get(env.id);
  if (hit) return hit;
  const cropW = 560;
  const cropH = 400;
  const cropX = WORLD_W / 2 - cropW / 2;
  const cropY = GROUND_Y - (cropH - 72); // structure + sky above, dirt strip below
  const canvas = document.createElement('canvas');
  canvas.width = cropW;
  canvas.height = cropH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(-cropX, -cropY);
  const active = current?.id === env.id;
  const data = active ? current!.data : record(env);
  drawSky(ctx, env);
  drawCelestialBody(ctx, env);
  // previews must not evict the active environment's cached strips
  drawSceneryStill(ctx, env, cropX, cropX + cropW, active ? sceneryFor(env) : buildScenery(env));
  replay(ctx, data.ops, cropX, cropY, cropX + cropW, cropY + cropH);
  drawWeatherLogical(ctx, env, 1.6); // frozen weather sample (clouds/rain/stars)
  const url = canvas.toDataURL();
  previewCache.set(env.id, url);
  return url;
}

// --- animated weather overlay (drawn every frame) ---

/** t = seconds since app start. Draws only above-ground effects. Caller's ctx
 * is in ART_CELL world space; weather is authored in the same logical 64
 * space as the static layers, so scale up internally. */
export function drawWeather(ctx: Ctx, env: EnvironmentDef, t: number): void {
  ctx.save();
  ctx.scale(ENV_SCALE, ENV_SCALE);
  drawWeatherLogical(ctx, env, t);
  ctx.restore();
}

function drawWeatherLogical(ctx: Ctx, env: EnvironmentDef, t: number): void {
  const rng = createRng(`weather_${env.id}`);
  switch (env.weather) {
    case 'sunny': {
      for (let i = 0; i < 5; i++) {
        const speed = 6 + rng.next() * 8;
        const baseX = rng.int(0, WORLD_W);
        const y = rng.int(30, 160);
        const w = rng.int(80, 150);
        const x = mod(baseX + t * speed, WORLD_W + 300) - 260;
        cloud(ctx, x, y, w, 'rgba(255,255,255,0.92)');
      }
      break;
    }
    case 'rain': {
      for (let i = 0; i < 7; i++) {
        const speed = 10 + rng.next() * 10;
        const x = mod(rng.int(0, WORLD_W) + t * speed, WORLD_W + 340) - 280;
        cloud(ctx, x, rng.int(20, 120), rng.int(120, 220), 'rgba(198,204,212,0.95)');
      }
      ctx.fillStyle = 'rgba(160,190,220,0.7)';
      for (let i = 0; i < 240; i++) {
        const x0 = rng.int(0, WORLD_W);
        const len = rng.int(6, 10);
        const span = GROUND_Y - 150;
        const y = 140 + mod(rng.int(0, span) + t * 340, span);
        ctx.fillRect(x0 - 1, y, 2, len);
      }
      break;
    }
    case 'snow': {
      for (let i = 0; i < 4; i++) {
        const x = mod(rng.int(0, WORLD_W) + t * 7, WORLD_W + 320) - 260;
        cloud(ctx, x, rng.int(20, 100), rng.int(120, 200), 'rgba(232,237,242,0.95)');
      }
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 200; i++) {
        const s = rng.chance(0.3) ? 3 : 2;
        const x0 = rng.int(0, WORLD_W);
        const span = GROUND_Y - 80;
        const y = 74 + mod(rng.int(0, span) + t * 42, span);
        const x = x0 + Math.sin(t * 1.5 + i) * 12;
        ctx.fillRect(x, y, s, s);
      }
      break;
    }
    case 'night': {
      for (let i = 0; i < 130; i++) {
        const x = rng.int(0, WORLD_W);
        const y = rng.int(10, GROUND_Y - 60);
        const big = rng.chance(0.2);
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.6 + rng.next() * 1.6) + i));
        ctx.fillStyle = `rgba(255,255,255,${tw.toFixed(2)})`;
        ctx.fillRect(x, y, big ? 2 : 1, big ? 2 : 1);
      }
      break;
    }
  }
}

// --- day/night cycle ---

/** Seconds for a full day→night→day loop. */
const DAY_LENGTH = 120;

/** 0 = high noon … 1 = midnight. Starts at day so builders see their base. */
export function nightAmount(t: number): number {
  const c = (t % DAY_LENGTH) / DAY_LENGTH;
  return (1 - Math.cos(c * Math.PI * 2)) / 2;
}

/** How "night" the base should feel: always-night environments stay lit up. */
export function glowAmount(env: EnvironmentDef, t: number): number {
  const n = nightAmount(t);
  return env.weather === 'night' ? Math.max(0.65, n) : n;
}

/**
 * Darkens the world as night falls: the sky goes deep blue with stars and a
 * moon, the soil goes dark — but rooms are drawn AFTER this pass (with their
 * light leaking into the soil, see render/grounding.ts), so the base glows
 * warm against the night. The structure's windows light up too. Always-night
 * environments (desert, rooftop) skip most of the darkening; their windows
 * are always lit.
 */
export function drawDayNight(ctx: Ctx, env: EnvironmentDef, t: number): void {
  const n = nightAmount(t);
  const alwaysNight = env.weather === 'night';
  ctx.save();
  ctx.scale(ENV_SCALE, ENV_SCALE);
  if (n >= 0.03) {
    ctx.fillStyle = `rgba(8, 12, 42, ${(alwaysNight ? 0.12 : 0.58) * n})`;
    ctx.fillRect(0, 0, WORLD_W, GROUND_Y);
    ctx.fillStyle = `rgba(6, 8, 24, ${0.42 * n})`;
    ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  }
  if (!alwaysNight && n > 0.35) {
    const a = (n - 0.35) / 0.65;
    const rng = createRng(`nightsky_${env.id}`);
    for (let i = 0; i < 110; i++) {
      const big = rng.chance(0.2);
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.6 + rng.next() * 1.4) + i));
      ctx.fillStyle = `rgba(255,255,255,${(a * tw).toFixed(2)})`;
      ctx.fillRect(rng.int(0, WORLD_W), rng.int(8, GROUND_Y - 70), big ? 2 : 1, big ? 2 : 1);
    }
    // moon rises opposite where the sun sits
    ctx.globalAlpha = a;
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(220, 54, 40, 40);
    ctx.fillStyle = 'rgba(20,30,60,0.35)';
    ctx.fillRect(230, 62, 16, 16);
    ctx.globalAlpha = a * 0.16;
    ctx.fillStyle = '#f4f1de';
    ctx.fillRect(208, 42, 64, 64);
    ctx.globalAlpha = 1;
  }
  // someone's home: windows glow warm after dark
  const lit = alwaysNight ? 1 : Math.max(0, (n - 0.3) / 0.7);
  if (lit > 0.01) {
    for (const [x, y, w, h] of recordedFor(env).windows) {
      ctx.fillStyle = `rgba(255,200,110,${(0.16 * lit).toFixed(3)})`;
      ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
      ctx.fillStyle = `rgba(255,214,140,${(0.9 * lit).toFixed(3)})`;
      ctx.fillRect(x, y, w, h);
      if (w > 10) {
        ctx.fillStyle = `rgba(44,57,71,${(0.9 * lit).toFixed(3)})`; // mullions stay dark
        ctx.fillRect(x + w / 2 - 1, y, 2, h);
        ctx.fillRect(x, y + h / 2 - 1, w, 2);
      }
    }
  }
  ctx.restore();
}

function cloud(ctx: Ctx, x: number, y: number, w: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y + 8, w, 16);
  ctx.fillRect(x + w * 0.15, y, w * 0.5, 10);
  ctx.fillRect(x + w * 0.55, y + 4, w * 0.3, 8);
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Blends two #rrggbb colors → #rrggbb. t in [0,1]. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sa: number, sb: number) => Math.round(sa + (sb - sa) * t);
  const v = (ch((pa >> 16) & 255, (pb >> 16) & 255) << 16) | (ch((pa >> 8) & 255, (pb >> 8) & 255) << 8) | ch(pa & 255, pb & 255);
  return `#${v.toString(16).padStart(6, '0')}`;
}
