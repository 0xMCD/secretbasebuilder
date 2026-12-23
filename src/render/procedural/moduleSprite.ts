/**
 * Procedural placeholder sprite generator at the high-fidelity resolution:
 * every cell is ART_CELL (256) art pixels, so a 3×1 bedroom is a 768×256
 * canvas — the same dimensions final PNG art must ship at.
 *
 * The room SHELL is theme-differentiated construction, not tint:
 *   tech      → riveted metal panels, glowing ceiling strip, treadplate floor
 *   fantasy   → staggered stone blocks, wooden ceiling beam, wide plank floor
 *   realistic → poured concrete with seams/stains, I-beam ceiling, jointed slab
 *   cozy      → striped wallpaper over a slatted wainscot, warm plank floor
 *   glam      → tufted velvet walls with buttons, gold trim, checkerboard floor
 * Then themeFlavor() stamps signature props and the kind painter furnishes.
 */
import { ART_CELL } from '../../core/grid';
import { VERTICAL_KINDS } from '../../core/catalog';
import type { ModuleDef, ThemePalette } from '../../core/types';
import { beginFx, endFx, type FxHint } from '../fx';
import { beginSpots, endSpots, type Spot } from '../spots';
import { createRng } from './rng';
import { getPainter } from './furniture';
import { DECOR_META } from './roomsDecor';
import {
  beginLights, endLights, r, setLightFloor, sh, themeFlavor, type Ctx, type Interior,
} from './kit';
import { dressWalls } from './dressing';
import { applyLighting, castWallShadow, finishProps, floorReflection, shade } from './finish';

function layerCanvas(W: number, H: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  // CPU-backed: finishProps reads the pixels back, which is slow from a GPU canvas
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingEnabled = false;
  return [c, x];
}

/** Glossy floors mirror the props a little. */
const REFLECT: Record<string, number> = { glam: 0.2, tech: 0.12 };

import { FLOOR_BAND, WALL, drawShell } from './shells';
export { WALL, FLOOR_BAND };

export interface GeneratedSprite {
  canvas: HTMLCanvasElement;
  /** Ambient-animation hints collected while painting (see render/fx.ts). */
  fx: FxHint[];
  /** Activity spots residents use (see render/spots.ts). */
  spots: Spot[];
}

export function generateModuleSprite(
  def: ModuleDef,
  themeId: string,
  pal: ThemePalette,
  variant = 0,
): GeneratedSprite {
  const W = def.w * ART_CELL;
  const H = def.h * ART_CELL;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // The variant seeds every rng roll (shell stains, plank joints, shelf
  // books, prop chances), so variants differ naturally with no painter work.
  const rng = createRng(`${def.kind}_${def.w}x${def.h}_${themeId}_v${variant}`);
  beginFx();
  beginSpots();

  // Decor props are transparent-background sprites: no shell, no bolts —
  // just the prop, scaled per kind (see DECOR_META) around its floor or
  // ceiling anchor so props come in a variety of sizes.
  if (def.layer === 'decor') {
    const meta = DECOR_META[def.kind] ?? { scale: 0.66, anchor: 'floor' as const };
    const px = W / 2;
    const py = meta.anchor === 'floor' ? H - 24 : 12;
    ctx.translate(px, py);
    ctx.scale(meta.scale, meta.scale);
    ctx.translate(-px, -py);
    const room: Interior = { x: 12, y: 12, w: W - 24, h: H - 36, floor: H - 24 };
    setLightFloor(null); // props don't cast room light pools
    getPainter(def.kind)(ctx, room, pal, rng, def, themeId);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    finishProps(canvas, '#14101a', 0.85); // same polish as room props
    endSpots(); // props aren't furniture residents use
    return { canvas, fx: endFx(), spots: [] };
  }

  drawShell(ctx, W, H, pal, themeId, rng);

  const room: Interior = {
    x: WALL,
    y: WALL,
    w: W - 2 * WALL,
    h: H - 2 * WALL - FLOOR_BAND,
    floor: H - WALL - FLOOR_BAND,
  };
  drawRoomShading(ctx, room);

  // Props (theme flavor + the kind's furniture) paint onto their own
  // transparent layer; halos onto a glow layer. Then the finishing passes
  // (finish.ts): bevel + outline, wall shadow, reflections, lighting.
  const [props, pctx] = layerCanvas(W, H);
  const [glow, gctx] = layerCanvas(W, H);
  beginLights(gctx);
  setLightFloor(room.floor); // ceiling lamps throw a pool onto this floor
  if (def.kind !== 'secretdoor') themeFlavor(pctx, room, pal, rng, themeId);
  getPainter(def.kind)(pctx, room, pal, rng, def, themeId);
  dressWalls(props, room, pal, rng, def, themeId); // decor into bare wall spans
  setLightFloor(null);
  const lights = endLights();

  finishProps(props, shade(pal.wallDark, 0.65));
  castWallShadow(ctx, props, room);
  const gloss = REFLECT[themeId];
  if (gloss) floorReflection(ctx, props, room, FLOOR_BAND, gloss);
  ctx.drawImage(props, 0, 0);
  applyLighting(ctx, room, FLOOR_BAND, lights, !VERTICAL_KINDS.has(def.kind));
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.8;
  ctx.drawImage(glow, 0, 0);
  ctx.restore();

  // Corner bolts with a highlight pixel — modules read as "installed" units
  for (const [bx, by] of [
    [4, 4],
    [W - 12, 4],
    [4, H - 12],
    [W - 12, H - 12],
  ]) {
    r(ctx, pal.trim, bx, by, 8, 8);
    r(ctx, pal.glow, bx, by, 2, 2);
  }

  return { canvas, fx: endFx(), spots: endSpots() };
}

/**
 * Soft occlusion where the back wall meets the ceiling and side walls, and a
 * contact shadow along the floor line — rooms read as volumes, not flat
 * backdrops. Drawn before furniture so props stay crisp on top.
 */
function drawRoomShading(ctx: Ctx, room: Interior): void {
  for (const [d, a] of [
    [22, 0.05],
    [12, 0.06],
    [5, 0.08],
  ] as const) {
    sh(ctx, room.x, room.y, room.w, d, a); // under the ceiling
    sh(ctx, room.x, room.y, d, room.h, a); // left wall
    sh(ctx, room.x + room.w - d, room.y, d, room.h, a); // right wall
  }
  sh(ctx, room.x, room.floor - 8, room.w, 8, 0.1); // where wall meets floor
  sh(ctx, room.x, room.floor, room.w, 3, 0.18);
}
