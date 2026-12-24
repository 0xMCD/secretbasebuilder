/**
 * Sprite cache with manifest-first resolution:
 *   1. real PNG from public/art/modules/<key>.png if listed in art-manifest.json
 *   2. procedural placeholder (deterministic, generated once, cached)
 * Future hook: SpriteEntry.frames for animated modules.
 */
import type { ModuleDef } from '../core/types';
import { ART_CELL } from '../core/grid';
import { getTheme, spriteKey } from '../core/catalog';
import type { FxHint } from './fx';
import type { Spot } from './spots';
import { generateModuleSprite } from './procedural/moduleSprite';

export interface SpriteEntry {
  image: CanvasImageSource;
  /** Ambient-animation hints the renderer replays each frame (render/fx.ts). */
  fx: FxHint[];
  /** Where residents can sleep/sit/swim… in this room (render/spots.ts). */
  spots: Spot[];
}

/**
 * LRU sprite cache with a byte budget. 256px-per-cell canvases are heavy
 * (a 3×1 room ≈ 0.8MB), and theme/style flipping can otherwise grow the
 * cache without bound over a long session. The budget is set well above any
 * realistic on-screen working set so eviction never thrashes visible
 * sprites — it only reclaims rooms you restyled away from long ago.
 * (Map iteration order is insertion order; re-inserting on hit = LRU.)
 */
const CACHE_BUDGET_BYTES = 192 * 1048576;
const cache = new Map<string, SpriteEntry>();
let cacheBytes = 0;
let finalArtKeys: Set<string> = new Set();
let onSpriteReady: (() => void) | null = null;

function entryBytes(entry: SpriteEntry): number {
  const img = entry.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number };
  const w = img.naturalWidth ?? img.width ?? 0;
  const h = img.naturalHeight ?? img.height ?? 0;
  return w * h * 4;
}

function cacheSet(key: string, entry: SpriteEntry): void {
  const old = cache.get(key);
  if (old) cacheBytes -= entryBytes(old);
  cache.set(key, entry);
  cacheBytes += entryBytes(entry);
  for (const [k, e] of cache) {
    if (cacheBytes <= CACHE_BUDGET_BYTES) break;
    if (k === key) continue; // never evict what we just added
    cache.delete(k);
    cacheBytes -= entryBytes(e);
  }
}

/**
 * Per-placement variation: each def×theme renders in a few rng-seeded
 * variants (different stains, plank joints, book colors, prop rolls…), and a
 * placement picks its variant from its id — so two copies of the same room
 * are never pixel-identical, and the choice survives save/load for free.
 */
export const SPRITE_VARIANTS = 3;

export function variantForId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % SPRITE_VARIANTS;
}

/** Loads the final-art manifest. Call once at startup; safe to fail. */
export async function initSprites(requestRedraw: () => void): Promise<void> {
  onSpriteReady = requestRedraw;
  try {
    // BASE_URL-relative so subpath hosting (e.g. GitHub Pages) works.
    const res = await fetch(`${import.meta.env.BASE_URL}art/art-manifest.json`);
    if (res.ok) {
      const manifest = (await res.json()) as { modules?: string[] };
      finalArtKeys = new Set(manifest.modules ?? []);
    }
  } catch {
    // No manifest → all procedural. Fine.
  }
}

/** The cached sprite if it's already been generated, else null (never paints). */
export function peekSprite(def: ModuleDef, themeId: string, variant = 0): SpriteEntry | null {
  return cache.get(`${spriteKey(def, themeId)}#${variant}`) ?? null;
}

/**
 * Returns the sprite for a def+theme+variant synchronously. If final art
 * exists but isn't loaded yet, returns the procedural placeholder now and
 * triggers a redraw when the PNG arrives.
 */
export function getSprite(def: ModuleDef, themeId: string, variant = 0): SpriteEntry {
  const baseKey = spriteKey(def, themeId);
  const key = `${baseKey}#${variant}`;
  const hit = cache.get(key);
  if (hit) {
    // refresh LRU recency
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }

  const theme = getTheme(themeId);
  const generated = generateModuleSprite(def, themeId, theme!.palette, variant);
  const placeholder: SpriteEntry = { image: generated.canvas, fx: generated.fx, spots: generated.spots };
  cacheSet(key, placeholder);

  if (finalArtKeys.has(baseKey)) {
    const img = new Image();
    img.onload = () => {
      // Final PNG art replaces the look wholesale (all variants); procedural
      // fx hints no longer line up with it, so they're dropped.
      for (let v = 0; v < SPRITE_VARIANTS; v++) cacheSet(`${baseKey}#${v}`, { image: img, fx: [], spots: [] });
      thumbnailCache.delete(baseKey);
      onSpriteReady?.();
    };
    img.src = `${import.meta.env.BASE_URL}art/modules/${baseKey}.png`;
  }
  return placeholder;
}

// --- per-frame generation budget ---
// Procedural sprites cost a few ms each (paint + finishing passes), so a
// big base scrolling into view must not generate them all in one frame.
// The renderer opens a budget each frame; past it, uncached sprites wait
// (drawn as a plain stand-in) and fill in over the next frames.

let budgetEnd = Infinity;

export function beginSpriteBudget(ms: number): void {
  budgetEnd = performance.now() + ms;
}

export function endSpriteBudget(): void {
  budgetEnd = Infinity;
}

/** Cached sprite, or a freshly generated one if this frame's budget allows. */
export function getSpriteBudgeted(def: ModuleDef, themeId: string, variant = 0): SpriteEntry | null {
  if (!cache.has(`${spriteKey(def, themeId)}#${variant}`) && performance.now() > budgetEnd) return null;
  return getSprite(def, themeId, variant);
}

// --- build bar thumbnails (data URLs, cached) ---

const thumbnailCache = new Map<string, string>();
/** 2× the 60 CSS px the card shows, so thumbnails stay crisp on retina. */
const THUMB_H = 120;

export function getThumbnailURL(def: ModuleDef, themeId: string): string {
  const key = spriteKey(def, themeId);
  const hit = thumbnailCache.get(key);
  if (hit) return hit;
  const sprite = getSprite(def, themeId).image;
  // Progressive halving with smoothing ≈ area averaging — a 256px-per-cell
  // sprite jumped straight to 40px turns to mush; halving keeps detail.
  let cw = def.w * ART_CELL;
  let ch = def.h * ART_CELL;
  let cur: CanvasImageSource = sprite;
  while (ch / 2 > THUMB_H * 1.5) {
    const step = document.createElement('canvas');
    step.width = Math.max(1, Math.round(cw / 2));
    step.height = Math.max(1, Math.round(ch / 2));
    const sctx = step.getContext('2d')!;
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(cur, 0, 0, step.width, step.height);
    cur = step;
    cw = step.width;
    ch = step.height;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((cw * THUMB_H) / ch));
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(cur, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL();
  thumbnailCache.set(key, url);
  return url;
}

/** Test/dev helper. */
export function clearSpriteCache(): void {
  cache.clear();
  cacheBytes = 0;
  thumbnailCache.clear();
}

/** Dev/perf helper: how much canvas memory the sprite cache holds. */
export function spriteCacheStats(): { entries: number; mb: number } {
  let bytes = 0;
  for (const entry of cache.values()) {
    const img = entry.image as HTMLCanvasElement;
    if (img.width) bytes += img.width * img.height * 4;
  }
  return { entries: cache.size, mb: Math.round(bytes / 1048576) };
}
