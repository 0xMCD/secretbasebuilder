/**
 * The Canvas2D renderer. One rAF loop, redraws only when dirty.
 * Draw order (see docs/ARCHITECTURE.md): environment (coarse + sharp tiles)
 * → weather → day/night → excavation rims → night glow → module sprites →
 * connection seams → decor props → ambient fx overlays → inhabitants →
 * ghost preview → grid hint → selection → label overlay.
 */
import {
  ART_CELL, COLS, GROUND_ROW, HATCH_COL, ROWS, allSeams, placementRect, seamPassable, type PlacementSeam } from '../core/grid';
import { getDef, getEnvironment, getTheme, VERTICAL_KINDS } from '../core/catalog';
import { drawCarsBack, drawCarsFront } from './elevators';
import { drawPole, drawPoleMat } from './procedural/roomsOps';
import { drawDirtFinds, drawDisplays, drawPops, drawSonar } from './treasures';
import { drawFlying, drawLumps, drawPiles, drawSeams, dropGem, pileSpot } from './gems';
import { runMines } from '../core/actions';
import { canBuildAt, isMine, openSeams } from '../core/mines';
import { getArmed } from '../input/armed';
import { drawScopeScreens, drawScopeTubes } from './periscope';
import { drawSecretDoors, isSecret, secretDebug } from './secrets';
import { POLE_KIND } from '../core/passages';
import { accessIssues, type AccessIssue } from '../core/routes';
import { looseLumps, NEAR_LUMPS } from '../core/economy';
import { withCore } from '../core/coreShaft';
import type { DefId, Placement, ThemePalette, ThemeId } from '../core/types';
import { getState, subscribe } from '../core/store';
import { MAX_ZOOM, MIN_ZOOM, clampCamera, createCamera, type Camera } from './camera';
import {
  beginSpriteBudget, endSpriteBudget, getSprite, getSpriteBudgeted, initSprites, spriteCacheStats, variantForId,
} from './sprites';
import { DAY_LENGTH, drawDayNight, drawEnvironment, drawWeather, glowAmount, nightAmount } from './environment';
import { drawExcavation, drawNightGlow } from './grounding';
import { drawEntranceOpening, drawEntranceShaft } from './entrance';
import { drawFx, fxSeed } from './fx';
import { agentDebug, drawAgents, forceCrew, updateAgents } from './agents';
import { drawReactions } from './reactions';
import { drawEventProps, drawSky, eventDebug, forceEvent, updateEvents } from './events';
import { updateNewcomers } from './newcomers';
import { getDog } from '../core/visitors';
import { drawPuffs, drawRejects, dust, poof, shake, shakeOffset } from './juice';
import { sfx } from '../audio/sound';

/** A module being placed (from the build bar) or moved (existing placement). */
export interface Ghost {
  defId: DefId;
  theme: ThemeId;
  cx: number;
  cy: number;
  /** When moving an existing placement: its id (hidden + ignored in collision). */
  moveId?: string;
}

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let camera: Camera | null = null;
let viewW = 0;
let viewH = 0;
let dpr = 1;
let ghost: Ghost | null = null;
let rafId = 0;
let startTime = performance.now();
let lastFrame = startTime;

/** "Pop" scale-in when a module lands. */
const POP_MS = 200;
const pops = new Map<string, number>(); // placement id → start time
/** id → "defId@x,y" as of last frame: diffing it drives pops, juice + sounds. */
let known = new Map<string, string>();
/** No landing effects for the first second (autosave/share loads land then). */
let quietUntil = 0;
/** At most this many changes in one frame get effects; bulk loads stay calm. */
const MAX_FX_CHANGES = 3;

const placementKey = (p: Placement): string => `${p.defId}@${p.x},${p.y}`;

/** #rrggbb blended toward white by t. */
function lighten(hex: string, t: number): string {
  const v = parseInt(hex.slice(1), 16);
  const ch = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${ch((v >> 16) & 255)},${ch((v >> 8) & 255)},${ch(v & 255)})`;
}

/**
 * Diff the placements against last frame: new rooms pop in with dust, a thud
 * and a tiny shake; moved/resized rooms kick up dust; removed ones poof.
 */
function diffPlacements(placements: Placement[], env: ReturnType<typeof getEnvironment>, now: number): void {
  const next = new Map(placements.map((p) => [p.id, placementKey(p)]));
  const added: Placement[] = [];
  const moved: Placement[] = [];
  for (const p of placements) {
    const prev = known.get(p.id);
    if (prev === undefined) added.push(p);
    else if (prev !== next.get(p.id)) moved.push(p);
  }
  const removed: string[] = [];
  for (const [id, key] of known) if (!next.has(id)) removed.push(key);
  known = next;
  for (const p of added) pops.set(p.id, now);
  if (now < quietUntil) return;
  if (added.length + moved.length <= MAX_FX_CHANGES) {
    const color = lighten(env?.palette.dirtSpeckle ?? '#84603f', 0.35);
    for (const p of [...added, ...moved]) {
      const def = getDef(p.defId);
      if (!def) continue;
      dust(p.x, p.y, def.w, def.h, color);
    }
    if (added.length > 0) {
      sfx.place();
      shake(2.5);
    } else if (moved.length > 0) {
      sfx.move();
    }
  }
  if (removed.length > 0 && removed.length <= MAX_FX_CHANGES) {
    for (const key of removed) {
      const [defId, pos] = key.split('@');
      const [x, y] = pos.split(',').map(Number);
      const def = getDef(defId);
      if (def) poof(x, y, def.w, def.h);
    }
    sfx.remove();
  }
}

/**
 * The loop renders every frame (weather and pops are always animating and the
 * static environment is a cached canvas, so frames are cheap). Kept so callers
 * don't need to know that; it's the hook if we ever gate on dirty again.
 */
export function requestRedraw(): void {}

export function getCamera(): Camera {
  return camera!;
}

export function getViewSize(): { w: number; h: number } {
  return { w: viewW, h: viewH };
}

export function setGhost(g: Ghost | null): void {
  ghost = g;
}

export function getGhost(): Ghost | null {
  return ghost;
}

// --- smooth camera moves (zoom keys, fit-whole-base, double-tap a room) ---

interface CameraAnim {
  from: { cx: number; cy: number; zoom: number };
  to: { cx: number; cy: number; zoom: number };
  start: number;
  ms: number;
}
let cameraAnim: CameraAnim | null = null;

/**
 * Glide the camera so world point (cx, cy) is centered at `zoom`. Zoom is
 * interpolated in log space so zooming in and out feel equally even.
 */
export function animateCamera(cx: number, cy: number, zoom: number, ms = 380): void {
  if (!camera) return;
  const cam = camera;
  cameraAnim = {
    from: { cx: cam.offsetX + viewW / cam.zoom / 2, cy: cam.offsetY + viewH / cam.zoom / 2, zoom: cam.zoom },
    to: { cx, cy, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) },
    start: performance.now(),
    ms,
  };
}

/** Any direct user gesture (pan, pinch, wheel) takes the camera back. */
export function cancelCameraAnim(): void {
  cameraAnim = null;
}

/** Zoom in/out around the view center, animated. */
export function zoomBy(factor: number): void {
  if (!camera) return;
  const base = cameraAnim ? cameraAnim.to : null;
  const cam = camera;
  const cx = base?.cx ?? cam.offsetX + viewW / cam.zoom / 2;
  const cy = base?.cy ?? cam.offsetY + viewH / cam.zoom / 2;
  animateCamera(cx, cy, (base?.zoom ?? cam.zoom) * factor);
}

/** The build bar's tabs float over this much of the bottom (CSS px). */
const TABS_H = 50;
/** ...and the gems, wishes and buttons over this much of the top. A phone on its
 * side can't spare it: there, only the corners are covered. */
const topInset = () => (viewH > 500 ? 60 : 0);

/** Frame a world rect (art px) with some breathing room. */
export function frameRect(x: number, y: number, w: number, h: number, pad = 1.25, maxZoom = MAX_ZOOM): void {
  if (viewW === 0 || viewH === 0) return;
  const zoom = Math.min(maxZoom, viewW / (w * pad), (viewH - TABS_H - topInset()) / (h * pad));
  animateCamera(x + w / 2, y + h / 2 + (TABS_H - topInset()) / 2 / zoom, zoom);
}

/** Fit every room (and the hatch on the surface above) on screen. */
/** Glides to the nearest free seam, unless one is already in view. */
export function showSeam(): void {
  const open = openSeams(getState());
  const cam = camera;
  if (open.length === 0 || !cam) return;
  const at = (s: { x: number; y: number }) => [((s.x + 0.5) * ART_CELL - cam.offsetX) * cam.zoom, ((s.y + 0.5) * ART_CELL - cam.offsetY) * cam.zoom];
  const seen = open.some((s) => {
    const [x, y] = at(s);
    return x > 30 && x < viewW - 70 && y > 60 && y < viewH - 30 - TABS_H; // clear of the buttons
  });
  if (seen) return;
  const s = open.reduce((a, b) => (Math.abs(b.x - HATCH_COL) < Math.abs(a.x - HATCH_COL) ? b : a));
  frameRect((s.x - 1.5) * ART_CELL, (s.y - 1.2) * ART_CELL, 4 * ART_CELL, 3 * ART_CELL, 1.15, 0.6);
}

export function fitWholeBase(): void {
  const placements = getState().placements;
  // Always include the hatch + a slice of surface so the base reads in context.
  let x0 = (HATCH_COL - 1) * ART_CELL;
  let x1 = (HATCH_COL + 2) * ART_CELL;
  let y0 = (GROUND_ROW - 1.5) * ART_CELL;
  let y1 = (GROUND_ROW + 2) * ART_CELL;
  for (const p of withCore(placements)) {
    const r = placementRect(p);
    if (!r) continue;
    x0 = Math.min(x0, r.x * ART_CELL);
    x1 = Math.max(x1, (r.x + r.w) * ART_CELL);
    y0 = Math.min(y0, r.y * ART_CELL);
    y1 = Math.max(y1, (r.y + r.h) * ART_CELL);
  }
  for (const l of looseLumps(getState())) {
    if (l.id >= NEAR_LUMPS) continue;
    x0 = Math.min(x0, l.x * ART_CELL);
    x1 = Math.max(x1, (l.x + 1) * ART_CELL);
    y1 = Math.max(y1, (l.y + 1) * ART_CELL);
  }
  frameRect(x0, y0, x1 - x0, y1 - y0, 1.15, 0.6);
}

/** Double-tap a room: glide in until it fills most of the view. */
export function zoomToPlacement(p: Placement): void {
  const r = placementRect(p);
  if (!r) return;
  frameRect(r.x * ART_CELL, r.y * ART_CELL, r.w * ART_CELL, r.h * ART_CELL, 1.5, 1.2);
}

function stepCameraAnim(now: number): void {
  if (!cameraAnim || !camera) return;
  const a = cameraAnim;
  const e = Math.min(1, (now - a.start) / a.ms);
  const k = 1 - Math.pow(1 - e, 3); // ease-out cubic
  const zoom = Math.exp(Math.log(a.from.zoom) + (Math.log(a.to.zoom) - Math.log(a.from.zoom)) * k);
  const cx = a.from.cx + (a.to.cx - a.from.cx) * k;
  const cy = a.from.cy + (a.to.cy - a.from.cy) * k;
  camera.zoom = zoom;
  camera.offsetX = cx - viewW / zoom / 2;
  camera.offsetY = cy - viewH / zoom / 2;
  clampCamera(camera, viewW, viewH);
  if (e >= 1) cameraAnim = null;
}

export function initRenderer(el: HTMLCanvasElement): () => void {
  canvas = el;
  ctx = el.getContext('2d')!;

  const resize = () => {
    const rect = el.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    viewW = rect.width;
    viewH = rect.height;
    el.width = Math.round(rect.width * dpr);
    el.height = Math.round(rect.height * dpr);
    if (!camera) camera = createCamera(viewW, viewH);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  void initSprites(requestRedraw);
  const unsubscribe = subscribe(requestRedraw);
  known = new Map(getState().placements.map((p) => [p.id, placementKey(p)]));
  quietUntil = performance.now() + 1000;

  // Opt-in perf probe (?perf): records draw() CPU cost so we can measure the
  // real frame budget, which rAF cadence hides behind vsync.
  const perfBuf: number[] | null = location.search.includes('perf') ? [] : null;
  if (perfBuf) {
    const w = window as unknown as {
      __drawMs: number[];
      __spriteStats: typeof spriteCacheStats;
      __setClock: (seconds: number) => void;
      __agents: () => object;
      __crew: typeof forceCrew;
      __event: typeof forceEvent;
      __events: () => object;
    };
    w.__drawMs = perfBuf;
    w.__spriteStats = spriteCacheStats;
    w.__crew = forceCrew;
    w.__event = forceEvent; // 'inspector' | 'drone' | 'meteors' | 'dog'
    w.__events = () => eventDebug(getState().placements);
    w.__agents = () => ({ ...agentDebug(), secrets: secretDebug() });
    // Jump the animation clock (60 = midnight) to inspect night lighting.
    w.__setClock = (seconds: number) => {
      startTime = performance.now() - seconds * 1000;
    };
  }

  const loop = () => {
    rafId = requestAnimationFrame(loop);
    if (!camera) return;
    if (perfBuf) {
      const t0 = performance.now();
      draw();
      perfBuf.push(performance.now() - t0);
      if (perfBuf.length > 600) perfBuf.shift();
    } else {
      draw();
    }
  };
  rafId = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(rafId);
    ro.disconnect();
    unsubscribe();
    canvas = null;
    ctx = null;
    camera = null;
  };
}

function draw(): void {
  if (!ctx || !canvas || !camera) return;
  const c = ctx;
  const cam = camera;
  const state = getState();
  const env = getEnvironment(state.environmentId)!;
  const now = performance.now();
  const t = (now - startTime) / 1000;
  const dt = Math.min(0.1, (now - lastFrame) / 1000); // clamp tab-sleep jumps
  lastFrame = now;

  diffPlacements(state.placements, env, now);
  stepCameraAnim(now);
  beginSpriteBudget(SPRITE_BUDGET_MS);

  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#0b0e12';
  c.fillRect(0, 0, viewW, viewH);

  // --- world space ---
  c.save();
  const [shx, shy] = shakeOffset(now);
  c.translate(shx, shy);
  c.scale(cam.zoom, cam.zoom);
  c.translate(-cam.offsetX, -cam.offsetY);

  // Static environment: coarse whole-world layer + full-sharpness tiles for
  // the visible region when zoomed in (render/environment.ts).
  drawEnvironment(
    c,
    env,
    {
      x0: cam.offsetX,
      y0: cam.offsetY,
      x1: cam.offsetX + viewW / cam.zoom,
      y1: cam.offsetY + viewH / cam.zoom,
    },
    cam.zoom,
  );
  drawWeather(c, env, t);
  // Night falls BEFORE rooms are drawn, so the base stays warm and lit
  // against the dark — lights-on-at-night is the whole vibe.
  drawDayNight(c, env, t);
  drawSky(c, cam.offsetX, cam.offsetX + viewW / cam.zoom); // meteor showers

  // Layered draw: grounding → rooms → seams → decor props → inhabitants → ghost.
  const livePlacements = ghost?.moveId
    ? state.placements.filter((p) => p.id !== ghost!.moveId)
    : state.placements;
  // rooms + the derived core shaft (core/coreShaft) under the hatch
  const roomPlacements = roomsWithCore(livePlacements);
  const decorPlacements = livePlacements.filter((p) => getDef(p.defId)?.layer === 'decor');

  // Viewport culling (world-cell rect + 1 cell of margin). Beyond skipping
  // draw calls, this makes sprite GENERATION lazy: a room's sprite isn't
  // painted or cached until it scrolls into view.
  const cull = {
    x0: cam.offsetX / ART_CELL - 1,
    y0: cam.offsetY / ART_CELL - 1,
    x1: (cam.offsetX + viewW / cam.zoom) / ART_CELL + 1,
    y1: (cam.offsetY + viewH / cam.zoom) / ART_CELL + 1,
  };
  const visible = (p: Placement): boolean => {
    const def = getDef(p.defId);
    return !!def && p.x + def.w > cull.x0 && p.x < cull.x1 && p.y + def.h > cull.y0 && p.y < cull.y1;
  };

  // Rooms are dug into the soil (rim + shadow), and leak light at night.
  const visibleRooms = roomPlacements.filter(visible);
  drawDirtFinds(c, state, cull, now);
  const placing = getDef(ghost?.defId ?? getArmed()?.defId ?? '');
  drawSeams(c, state, cull, cam.zoom, now, !!placing && isMine(placing.kind));
  drawLumps(c, state, cull, cam.zoom, now);
  drawScopeTubes(c, roomPlacements, t);
  drawExcavation(c, visibleRooms);
  drawEntranceShaft(c, roomPlacements); // hatch → first room below it
  drawNightGlow(c, visibleRooms, glowAmount(env, t));

  // Zoomed out, sprites (256px/cell) shrink a lot: filter them so fine
  // detail averages out instead of shimmering pixel-by-pixel.
  const smooth = SMOOTH_SPRITES && cam.zoom < 0.95;
  c.imageSmoothingEnabled = smooth;
  if (smooth) c.imageSmoothingQuality = 'medium';
  for (const p of visibleRooms) drawPlacementSprite(c, p, now);
  drawDisplays(c, roomPlacements, state.treasures, visible);
  drawScopeScreens(c, roomPlacements, env, t, nightAmount(t), visible);
  drawConnectors(c, roomPlacements);
  drawSecretDoors(c, roomPlacements, dt, visible, (seam) => drawSideSeam(c, seam, roomPlacements));
  drawEntranceOpening(c, roomPlacements);
  for (const p of decorPlacements) if (visible(p)) drawPlacementSprite(c, p, now);
  c.imageSmoothingEnabled = false;
  // Ambient animation: replay each sprite's cached fx hints (screens flicker,
  // water shimmers, glows breathe) — see render/fx.ts.
  for (const p of livePlacements) {
    if (!visible(p)) continue;
    const def = getDef(p.defId)!;
    const sprite = getSpriteBudgeted(def, p.theme, variantForId(p.id));
    if (!sprite) continue;
    const { fx } = sprite;
    if (fx.length > 0) drawFx(c, fx, p.x * ART_CELL, p.y * ART_CELL, t, fxSeed(p.id));
  }
  drawPuffs(c, now); // landing dust + removal poofs
  const viewRect = {
    x0: cam.offsetX,
    y0: cam.offsetY,
    x1: cam.offsetX + viewW / cam.zoom,
    y1: cam.offsetY + viewH / cam.zoom,
  };
  // Residents only make noise where you're looking, and footsteps only when
  // you're zoomed in close enough to see feet.
  for (const id of runMines(dt)) {
    const at = pileSpot(state.placements.find((p) => p.id === id)!);
    dropGem(id, at.x + (Math.random() < 0.5 ? -90 : 90), at.y - 110); // out of the rock
  }
  updateAgents(roomPlacements, dt, env, nightAmount(t), { view: viewRect, footsteps: cam.zoom > 0.6 }, dogCoats(state.dogs));
  updateNewcomers(dt);
  updateEvents(dt, t, DAY_LENGTH);
  drawCarsBack(c);
  drawAgents(c);
  drawEventProps(c); // drone, crate, wishes
  drawCarsFront(c); // riders stand inside the cab, behind its glass
  drawPiles(c, state, visible, cam.zoom, now);
  drawSonar(c, now);
  drawPops(c, now);
  drawReactions(c); // steam/confetti/party lights land in front of everyone
  if (ghost) {
    drawGridHint(c);
    drawGhost(c);
  }
  drawRejects(c, now, (defId, theme) => {
    const def = getDef(defId);
    return def ? { img: getSprite(def, theme).image, w: def.w, h: def.h } : null;
  });
  c.restore();

  endSpriteBudget();

  // --- screen space ---
  if (state.placements.length === 0) drawFirstRoomTarget(c, cam, t);
  drawSelection(c, cam);
  drawStranded(c, cam, now);
  if (state.overlayOn) drawLabels(c, cam);
  drawFlying(c, cam, now);
}

const dogCoats = (dogs: string[]): string[] => dogs.map((id) => getDog(id)!.coat);

const SMOOTH_SPRITES = !location.search.includes('nosmooth');

/** Non-decor placements + the core shaft, memoized so the shaft, its car and
 * the residents' graph aren't rebuilt every frame. */
let rwcIn: Placement[] | null = null;
let rwcOut: Placement[] = [];
function roomsWithCore(live: Placement[]): Placement[] {
  if (live === rwcIn) return rwcOut;
  rwcIn = live;
  rwcOut = withCore(live.filter((p) => getDef(p.defId)?.layer !== 'decor'));
  return rwcOut;
}

/** Time each frame may spend generating new sprites (they're cached after). */
const SPRITE_BUDGET_MS = 12;

/** One placement sprite, with the landing "pop" animation for new arrivals. */
function drawPlacementSprite(c: CanvasRenderingContext2D, p: Placement, now: number): void {
  const def = getDef(p.defId);
  if (!def) return;
  const sprite = getSpriteBudgeted(def, p.theme, variantForId(p.id));
  if (!sprite) {
    // not generated yet (budget spent this frame): a plain stand-in shell
    const pal = getTheme(p.theme)!.palette;
    const x = p.x * ART_CELL;
    const y = p.y * ART_CELL;
    c.fillStyle = pal.wall;
    c.fillRect(x, y, def.w * ART_CELL, def.h * ART_CELL);
    c.fillStyle = pal.roomBg;
    c.fillRect(x + 16, y + 16, def.w * ART_CELL - 32, def.h * ART_CELL - 64);
    c.fillStyle = pal.floor;
    c.fillRect(x + 16, y + def.h * ART_CELL - 48, def.w * ART_CELL - 32, 32);
    return;
  }
  const img = sprite.image;
  const pop = pops.get(p.id);
  if (pop !== undefined) {
    const e = (now - pop) / POP_MS;
    if (e >= 1) {
      pops.delete(p.id);
      c.drawImage(img, p.x * ART_CELL, p.y * ART_CELL);
    } else {
      // ease-out overshoot: scale 1.14 → 1 around the module center
      const s = 1 + 0.14 * (1 - e) * (1 - e);
      const cxm = (p.x + def.w / 2) * ART_CELL;
      const cym = (p.y + def.h / 2) * ART_CELL;
      c.save();
      c.translate(cxm, cym);
      c.scale(s, s);
      c.drawImage(img, (-def.w * ART_CELL) / 2, (-def.h * ART_CELL) / 2);
      c.restore();
    }
  } else {
    c.drawImage(img, p.x * ART_CELL, p.y * ART_CELL);
  }
}

/**
 * Connectors wherever residents can pass between two modules (seamPassable).
 *  - Side by side: a framed, lit doorway at floor level. Each half of the
 *    opening shows its own room's interior, the floor runs straight through,
 *    and each jamb wears its own room's trim — the rooms read as joined.
 *  - Two stacked VERTICAL CONNECTORS (elevator/stairs/ladder — kinds tagged
 *    "vertical") merge into one continuous open shaft.
 *  - A vertical connector meeting a regular room above/below: a ladderway.
 * Everything else is solid wall/floor, like a real structure.
 */
const SEAM_DARK = 'rgba(13,16,20,0.88)';
const SEAM_EDGE = 'rgba(255,255,255,0.14)';
const SEAM_GLOW = 'rgba(255,214,140,0.85)';

function drawDoorway(c: CanvasRenderingContext2D, x: number, yFloor: number, lp: ThemePalette, rp: ThemePalette, u: number): void {
  const half = 12 * u; // opening spans both walls (16px each) plus a little
  const doorH = 50 * u; // ~1.5× a resident: reads as a door, not a gate
  const top = yFloor - doorH;
  // the opening: each half shows its own room's interior
  c.fillStyle = lp.roomBg;
  c.fillRect(x - half, top + 6 * u, half, doorH - 6 * u);
  c.fillRect(x - half + 4 * u, top + 2 * u, half - 4 * u, 4 * u); // arch step
  c.fillStyle = rp.roomBg;
  c.fillRect(x, top + 6 * u, half, doorH - 6 * u);
  c.fillRect(x, top + 2 * u, half - 4 * u, 4 * u);
  // warm light spilling through, brightest near the floor
  c.fillStyle = 'rgba(255,214,140,0.10)';
  c.fillRect(x - half, top + doorH * 0.4, half * 2, doorH * 0.6);
  c.fillRect(x - half, top + doorH * 0.75, half * 2, doorH * 0.25);
  // depth: shadow under the lintel, darker toward the seam's center
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.fillRect(x - half, top + 2 * u, half * 2, 4 * u);
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(x - 2 * u, top + 6 * u, 4 * u, doorH - 6 * u);
  // the floor runs straight through
  c.fillStyle = lp.floor;
  c.fillRect(x - half, yFloor, half, 16 * u);
  c.fillStyle = rp.floor;
  c.fillRect(x, yFloor, half, 16 * u);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillRect(x - half, yFloor, half * 2, 1.5 * u); // threshold line
  // frame: jambs + lintel, each side in its own room's trim
  c.fillStyle = lp.trim;
  c.fillRect(x - half - 3 * u, top, 3 * u, doorH);
  c.fillRect(x - half - 3 * u, top - 1 * u, half + 3 * u, 3 * u);
  c.fillStyle = rp.trim;
  c.fillRect(x + half, top, 3 * u, doorH);
  c.fillRect(x, top - 1 * u, half + 3 * u, 3 * u);
  c.fillStyle = 'rgba(255,255,255,0.22)'; // lit edges (light from the upper left)
  c.fillRect(x - half - 3 * u, top, 1 * u, doorH);
  c.fillRect(x + half, top, 1 * u, doorH);
  // doorway lamp on the lintel
  c.fillStyle = 'rgba(255,214,140,0.22)';
  c.fillRect(x - 6 * u, top - 1 * u, 12 * u, 8 * u);
  c.fillStyle = SEAM_GLOW;
  c.fillRect(x - 2 * u, top + 2 * u, 4 * u, 3 * u);
}

/** Elevator call plate (up/down buttons + a lit floor lamp) beside a landing. */
function drawCallPanel(c: CanvasRenderingContext2D, cx: number, yFloor: number, pal: ThemePalette, u: number): void {
  const w = 9 * u;
  const h = 15 * u;
  const x = cx - w / 2;
  const y = yFloor - 30 * u;
  c.fillStyle = 'rgba(16,20,26,0.9)';
  c.fillRect(x - u, y - u, w + 2 * u, h + 2 * u);
  c.fillStyle = pal.trim;
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,255,255,0.25)';
  c.fillRect(x, y, w, u);
  // up / down buttons (little stepped triangles)
  c.fillStyle = '#ffd166';
  c.fillRect(cx - u, y + 3 * u, 2 * u, u);
  c.fillRect(cx - 2 * u, y + 4 * u, 4 * u, u);
  c.fillStyle = '#9aa5b1';
  c.fillRect(cx - 2 * u, y + 9 * u, 4 * u, u);
  c.fillRect(cx - u, y + 10 * u, 2 * u, u);
  c.fillStyle = 'rgba(255,209,102,0.25)';
  c.fillRect(x - 2 * u, y + u, w + 4 * u, 6 * u);
}

function isVerticalConnector(placements: Placement[], id: string): boolean {
  const p = placements.find((pl) => pl.id === id);
  const def = p && getDef(p.defId);
  return !!def && VERTICAL_KINDS.has(def.kind);
}

/**
 * ONE doorway per side seam, at the floor line of the seam's bottom row —
 * rooms connect where you'd walk through, nowhere else.
 */
function drawSideSeam(c: CanvasRenderingContext2D, seam: PlacementSeam, placements: Placement[]): void {
  const u = ART_CELL / 128;
  const a = placements.find((p) => p.id === seam.aId)!;
  const b = placements.find((p) => p.id === seam.bId)!;
  const left = a.x < seam.x ? a : b;
  const right = left === a ? b : a;
  const lDef = getDef(left.defId)!;
  const rDef = getDef(right.defId)!;
  const lp = getTheme(left.theme)!.palette;
  const rp = getTheme(right.theme)!.palette;
  const yFloor = (seam.y + seam.len) * ART_CELL - 24 * u;
  drawDoorway(c, seam.x * ART_CELL, yFloor, lp, rp, u);
  // elevator landing: a call-button plate on the room side of the door
  if (!isSecret(left) && !isSecret(right) && (lDef.kind === 'elevator') !== (rDef.kind === 'elevator')) {
    const side = lDef.kind === 'elevator' ? 1 : -1; // panel goes on the non-shaft side
    drawCallPanel(c, seam.x * ART_CELL + side * 26 * u, yFloor, side === 1 ? rp : lp, u);
  }
}

/** Pure connector pass over ART_CELL world space — also used by snapshot export. */
export function drawConnectors(c: CanvasRenderingContext2D, placements: Placement[]): void {
  for (const seam of allSeams(placements)) {
    // All seam geometry derives from ART_CELL so resolution bumps never
    // require retuning (u = 1/128th of a cell).
    const u = ART_CELL / 128;
    if (!seamPassable(seam, placements)) continue; // solid wall / floor
    if (seam.orientation === 'vertical') {
      const a = placements.find((p) => p.id === seam.aId)!;
      const b = placements.find((p) => p.id === seam.bId)!;
      const left = a.x < seam.x ? a : b;
      const right = left === a ? b : a;
      const lDef = getDef(left.defId)!;
      const rDef = getDef(right.defId)!;
      if (lDef.kind === 'hallway' && rDef.kind === 'hallway') {
        // Corridor pieces join OPEN: cover both end walls with the strip just
        // inside each piece, so a run of pieces reads as one long corridor.
        const sx = seam.x * ART_CELL;
        const strip = 16 * u;
        const lImg = getSprite(lDef, left.theme, variantForId(left.id)).image;
        const rImg = getSprite(rDef, right.theme, variantForId(right.id)).image;
        const sy = (seam.y - left.y) * ART_CELL;
        c.drawImage(lImg, lDef.w * ART_CELL - 2 * strip, sy, strip, ART_CELL, sx - strip, seam.y * ART_CELL, strip, ART_CELL);
        c.drawImage(rImg, strip, (seam.y - right.y) * ART_CELL, strip, ART_CELL, sx, seam.y * ART_CELL, strip, ART_CELL);
        continue;
      }
      if (isSecret(left) || isSecret(right)) continue; // looks solid: render/secrets.ts
      drawSideSeam(c, seam, placements);
    } else if (
      isVerticalConnector(placements, seam.aId) &&
      isVerticalConnector(placements, seam.bId)
    ) {
      // Stacked shafts MERGE: erase the shared floor/ceiling band and repaint
      // the shaft interior (theme-matched, top/bottom halves) so the two
      // segments read as one continuous shaft, then re-draw the continuity
      // elements (ladder rungs / elevator cables) across the joint.
      const a = placements.find((p) => p.id === seam.aId)!;
      const b = placements.find((p) => p.id === seam.bId)!;
      const upper = a.y < b.y ? a : b;
      const lower = upper === a ? b : a;
      const upPal = getTheme(upper.theme)!.palette;
      const loPal = getTheme(lower.theme)!.palette;
      const y = seam.y * ART_CELL;
      const inset = 22 * u; // stay inside both modules' side walls
      const x0 = seam.x * ART_CELL + inset;
      const w = seam.len * ART_CELL - 2 * inset;
      const reach = 52 * u; // covers wall + floor band + ceiling shadow
      const kind = getDef(lower.defId)?.kind;
      const upDef = getDef(upper.defId)!;
      const loDef = getDef(lower.defId)!;
      if ((kind === 'elevator' || kind === 'ladder' || kind === POLE_KIND) && upDef.h >= 2 && loDef.h >= 2) {
        // Clone the shaft's own mid-row wall over the joint (same row-relative
        // band one row away, where there's no ceiling/floor band) so stacked
        // segments read as one seamless shaft.
        // Full width (walls included) so the side walls run straight through.
        const fx0 = seam.x * ART_CELL;
        const fw = seam.len * ART_CELL;
        const upImg = getSprite(upDef, upper.theme, variantForId(upper.id)).image;
        const loImg = getSprite(loDef, lower.theme, variantForId(lower.id)).image;
        c.drawImage(upImg, fx0 - upper.x * ART_CELL, (upDef.h - 1) * ART_CELL - reach, fw, reach, fx0, y - reach, fw, reach);
        c.drawImage(loImg, fx0 - lower.x * ART_CELL, ART_CELL, fw, reach, fx0, y, fw, reach);
        continue; // rails/rungs came with the clone; cabs draw their own cables
      } else {
        c.fillStyle = upPal.roomBg;
        c.fillRect(x0, y - reach, w, reach);
        c.fillStyle = loPal.roomBg;
        c.fillRect(x0, y, w, reach);
        // subtle inner shading at the shaft sides
        c.fillStyle = 'rgba(0,0,0,0.2)';
        c.fillRect(x0, y - reach, 4 * u, reach * 2);
        c.fillRect(x0 + w - 4 * u, y - reach, 4 * u, reach * 2);
      }
      const cxm = seam.x * ART_CELL + (seam.len * ART_CELL) / 2;
      if (kind === 'ladder') {
        // rails + rungs continue straight through the joint
        for (const [pal2, y0] of [
          [upPal, y - reach],
          [loPal, y],
        ] as const) {
          c.fillStyle = pal2.trim;
          c.fillRect(cxm - 20, y0, 6, reach);
          c.fillRect(cxm + 14, y0, 6, reach);
        }
        for (let ry = y - reach + 10; ry < y + reach - 8; ry += 24) {
          c.fillStyle = (ry < y ? upPal : loPal).furniture;
          c.fillRect(cxm - 16, ry, 32, 5);
        }
      }
      if (kind === POLE_KIND || upDef.kind === POLE_KIND) drawPole(c, cxm, y - reach, y + reach, loPal);
      // elevators: the live cab draws its own cables (render/elevators.ts)
      // stairs need nothing extra: the open well reads on its own
    } else if (
      isVerticalConnector(placements, seam.aId) ||
      isVerticalConnector(placements, seam.bId)
    ) {
      // A vertical connector meets a regular room above/below it: slim
      // ladderway through the floor at the middle of the overlap.
      const hx = Math.round((seam.x + seam.len / 2) * ART_CELL);
      const y = seam.y * ART_CELL;
      const a = placements.find((p) => p.id === seam.aId)!;
      const b = placements.find((p) => p.id === seam.bId)!;
      const [upper, lower] = a.y < b.y ? [a, b] : [b, a];
      const poleSide = [upper, lower].find((p) => getDef(p.defId)?.kind === POLE_KIND);
      if (poleSide) {
        // a round hole with the pole through it; below, it runs on down to
        // the room's floor so sliders have something to hold
        const pal = getTheme(poleSide.theme)!.palette;
        c.fillStyle = SEAM_DARK;
        c.fillRect(hx - 30 * u, y - 24 * u, 60 * u, 32 * u);
        const foot = poleSide === upper ? (lower.y + getDef(lower.defId)!.h) * ART_CELL - 24 * u : y + 8 * u;
        drawPole(c, hx, poleSide === upper ? y - 24 * u : y - 64 * u, foot, pal);
        for (const ry of [y - 27 * u, y + 7 * u]) {
          c.fillStyle = '#101418'; // hole rims
          c.fillRect(hx - 32 * u, ry - u, 64 * u, 6 * u);
          c.fillStyle = pal.trim;
          c.fillRect(hx - 31 * u, ry, 24 * u, 4 * u);
          c.fillRect(hx + 7 * u, ry, 24 * u, 4 * u);
        }
        if (poleSide === upper) drawPoleMat(c, hx, foot);
        continue;
      }
      c.fillStyle = SEAM_DARK;
      c.fillRect(hx - 16 * u, y - 24 * u, 32 * u, 48 * u);
      c.fillStyle = SEAM_EDGE;
      for (let ry = y - 16 * u; ry < y + 20 * u; ry += 12 * u) {
        c.fillRect(hx - 10 * u, ry, 20 * u, 2 * u); // rungs
      }
    }
    // Two regular rooms stacked = solid floor between them, like a real
    // structure. Floors only open where an elevator/stairs/ladder touches.
  }
}

function drawGhost(c: CanvasRenderingContext2D): void {
  if (!ghost) return;
  const def = getDef(ghost.defId);
  if (!def) return;
  const valid = canBuildAt(getState(), def, ghost.cx, ghost.cy, ghost.moveId);
  const x = ghost.cx * ART_CELL;
  const y = ghost.cy * ART_CELL;
  c.globalAlpha = 0.75;
  // A moved module keeps its variant; a fresh drop previews variant 0.
  c.drawImage(getSprite(def, ghost.theme, ghost.moveId ? variantForId(ghost.moveId) : 0).image, x, y);
  c.globalAlpha = 0.28;
  c.fillStyle = valid ? '#3dff7a' : '#ff4a4a';
  c.fillRect(x, y, def.w * ART_CELL, def.h * ART_CELL);
  c.globalAlpha = 1;
}

/** Faint grid over the buildable region while placing/moving. */
function drawGridHint(c: CanvasRenderingContext2D): void {
  c.fillStyle = 'rgba(255,255,255,0.07)';
  for (let gx = 0; gx <= COLS; gx++) {
    c.fillRect(gx * ART_CELL, GROUND_ROW * ART_CELL, 1, (ROWS - GROUND_ROW) * ART_CELL);
  }
  for (let gy = GROUND_ROW; gy <= ROWS; gy++) {
    c.fillRect(0, gy * ART_CELL, COLS * ART_CELL, 1);
  }
  c.fillStyle = 'rgba(61,255,122,0.25)';
  c.fillRect(0, GROUND_ROW * ART_CELL, COLS * ART_CELL, 2);
}

/**
 * First run: a glowing, breathing "drop a room here" spot right under the
 * hatch, so a brand-new builder knows exactly where to start.
 */
export const FIRST_TARGET = { x: HATCH_COL + 1, y: GROUND_ROW, w: 3, h: 1 }; // beside the core shaft

function drawFirstRoomTarget(c: CanvasRenderingContext2D, cam: Camera, t: number): void {
  const { x, y, w, h } = FIRST_TARGET;
  const sx = (x * ART_CELL - cam.offsetX) * cam.zoom;
  const sy = (y * ART_CELL - cam.offsetY) * cam.zoom;
  const sw = w * ART_CELL * cam.zoom;
  const sh = h * ART_CELL * cam.zoom;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  c.save();
  c.fillStyle = `rgba(255,209,102,${0.1 + 0.1 * pulse})`;
  c.fillRect(sx, sy, sw, sh);
  c.shadowColor = '#ffd166';
  c.shadowBlur = 10 + 14 * pulse;
  c.strokeStyle = `rgba(255,209,102,${0.7 + 0.3 * pulse})`;
  c.lineWidth = 3;
  c.setLineDash([12, 8]);
  c.lineDashOffset = -t * 30; // marching ants
  c.strokeRect(sx + 4, sy + 4, sw - 8, sh - 8);
  c.setLineDash([]);
  c.shadowBlur = 0;
  const size = Math.max(13, Math.min(22, sh * 0.16));
  c.font = `800 ${size}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = 'Drop a room here!';
  const bob = Math.sin(t * 3.2) * 3;
  const lx = sx + sw / 2;
  const ly = sy + sh / 2 + bob;
  c.lineWidth = 5;
  c.strokeStyle = 'rgba(12,16,22,0.85)';
  c.strokeText(label, lx, ly);
  c.fillStyle = '#ffe7a8';
  c.fillText(label, lx, ly);
  c.restore();
}

function drawSelection(c: CanvasRenderingContext2D, cam: Camera): void {
  const { selectedId, placements } = getState();
  if (!selectedId || ghost?.moveId === selectedId) return;
  const p = placements.find((pl) => pl.id === selectedId);
  if (!p) return;
  const r = placementRect(p);
  if (!r) return;
  const sx = (r.x * ART_CELL - cam.offsetX) * cam.zoom;
  const sy = (r.y * ART_CELL - cam.offsetY) * cam.zoom;
  c.strokeStyle = '#ffd166';
  c.lineWidth = 2;
  c.setLineDash([6, 4]);
  c.strokeRect(sx - 2, sy - 2, r.w * ART_CELL * cam.zoom + 4, r.h * ART_CELL * cam.zoom + 4);
  c.setLineDash([]);
}

/** Stranded rooms (no way in from the base) wear a small "No way in" tag —
 * after a grace period, so auto-dig gets to connect fresh rooms first. */
let strandedFor: Placement[] | null = null;
let strandedList: string[] = [];
let strandedIssues = new Map<string, AccessIssue>();
const strandedSince = new Map<string, number>();
const STRANDED_GRACE_MS = 1400;

function drawStranded(c: CanvasRenderingContext2D, cam: Camera, now: number): void {
  const { placements } = getState();
  if (placements !== strandedFor) {
    strandedFor = placements;
    strandedIssues = accessIssues(placements);
    strandedList = [...strandedIssues.keys()];
    for (const id of [...strandedSince.keys()]) if (!strandedList.includes(id)) strandedSince.delete(id);
    for (const id of strandedList) if (!strandedSince.has(id)) strandedSince.set(id, now);
  }
  if (strandedList.length === 0) return;
  c.font = '700 12px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const id of strandedList) {
    if (ghost?.moveId === id) continue;
    const since = strandedSince.get(id) ?? now;
    if (now - since < STRANDED_GRACE_MS) continue;
    const p = placements.find((pl) => pl.id === id);
    const def = p && getDef(p.defId);
    if (!p || !def) continue;
    const cx = ((p.x + def.w / 2) * ART_CELL - cam.offsetX) * cam.zoom;
    const top = (p.y * ART_CELL - cam.offsetY) * cam.zoom;
    if (cx < -80 || cx > viewW + 80 || top < -40 || top > viewH + 40) continue;
    const bob = Math.sin(now / 400) * 2;
    const text = strandedIssues.get(id) === 'out' ? 'No way out' : 'No way in';
    const w = c.measureText(text).width + 34;
    const y = top + 16 + bob;
    c.fillStyle = 'rgba(20,14,10,0.88)';
    c.fillRect(cx - w / 2, y - 11, w, 22);
    c.fillStyle = '#ff7b2e';
    c.fillRect(cx - w / 2, y - 11, w, 2);
    c.fillRect(cx - w / 2, y + 9, w, 2);
    // little hazard sign
    c.fillStyle = '#ffd166';
    c.beginPath();
    c.moveTo(cx - w / 2 + 14, y - 7);
    c.lineTo(cx - w / 2 + 21, y + 6);
    c.lineTo(cx - w / 2 + 7, y + 6);
    c.closePath();
    c.fill();
    c.fillStyle = '#14181d';
    c.fillRect(cx - w / 2 + 13, y - 3, 2, 5);
    c.fillRect(cx - w / 2 + 13, y + 3, 2, 2);
    c.fillStyle = '#ffe2c9';
    c.fillText(text, cx + 9, y + 1);
  }
}

function drawLabels(c: CanvasRenderingContext2D, cam: Camera): void {
  const { placements } = getState();
  c.font = '600 12px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const p of placements) {
    const def = getDef(p.defId);
    if (!def) continue;
    const cx = ((p.x + def.w / 2) * ART_CELL - cam.offsetX) * cam.zoom;
    const cy = ((p.y + def.h / 2) * ART_CELL - cam.offsetY) * cam.zoom;
    if (cx < -80 || cx > viewW + 80 || cy < -40 || cy > viewH + 40) continue;
    const text = `${def.name} ${def.w}×${def.h}`;
    const w = c.measureText(text).width + 14;
    c.fillStyle = 'rgba(12,16,22,0.82)';
    c.fillRect(cx - w / 2, cy - 10, w, 20);
    c.strokeStyle = 'rgba(255,255,255,0.25)';
    c.lineWidth = 1;
    c.strokeRect(cx - w / 2 + 0.5, cy - 9.5, w - 1, 19);
    c.fillStyle = '#e8eef5';
    c.fillText(text, cx, cy + 1);
  }
}
