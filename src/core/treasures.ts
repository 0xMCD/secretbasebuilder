/**
 * Buried treasure (pure, DOM-free, tested). Every treasure in the catalog is
 * buried at one spot, dealt from the base's `digSeed` — so spots never need
 * saving: a save only holds the seed and the list of finds. Finds are the
 * player's to keep (like badges): never undone, never revoked.
 */
import treasuresJson from '../content/treasures.json';
import { getDef } from './catalog';
import { COLS, GROUND_ROW, HATCH_COL, placementRect, ROWS } from './grid';
import type { EnvironmentId, Placement } from './types';

export type TreasureLayer = 'shallow' | 'middle' | 'deep';

export interface TreasureDef {
  id: string;
  name: string;
  layer: TreasureLayer;
  fact: string;
  /** Only buried in this environment (omitted: everywhere). */
  environment?: EnvironmentId;
}

export const TREASURES: TreasureDef[] = treasuresJson.treasures as TreasureDef[];
const byId = new Map(TREASURES.map((t) => [t.id, t]));
export const getTreasure = (id: string): TreasureDef | undefined => byId.get(id);

/** Rows (absolute, inclusive) and how far sideways from the hatch each layer
 * spreads: shallow finds are close to where every base starts. */
export const LAYERS: Record<TreasureLayer, { rows: [number, number]; spread: number }> = {
  shallow: { rows: [GROUND_ROW, GROUND_ROW + 4], spread: 9 },
  middle: { rows: [GROUND_ROW + 5, GROUND_ROW + 11], spread: 13 },
  deep: { rows: [GROUND_ROW + 12, ROWS - 1], spread: 17 },
};

export interface Burial {
  id: string;
  x: number; // grid cell
  y: number;
}

/** Deterministic [0,1) stream. */
export function stream(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let cached: { seed: number; burials: Burial[] } | null = null;

/** Where every treasure is buried for this seed: never in (or right beside)
 * the main elevator's column, never two next to each other. */
export function burials(seed: number): Burial[] {
  if (cached?.seed === seed) return cached.burials;
  const next = stream(seed);
  const out: Burial[] = [];
  for (const t of TREASURES) {
    const { rows, spread } = LAYERS[t.layer];
    let spot: Burial = { id: t.id, x: HATCH_COL + 2, y: rows[0] };
    for (let tries = 0; tries < 200; tries++) {
      const side = next() < 0.5 ? -1 : 1;
      const x = HATCH_COL + side * (2 + Math.floor(next() * (spread - 1)));
      const y = rows[0] + Math.floor(next() * (rows[1] - rows[0] + 1));
      if (x < 1 || x > COLS - 2) continue;
      spot = { id: t.id, x, y };
      if (out.every((o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) >= 2)) break;
    }
    out.push(spot);
  }
  cached = { seed, burials: out };
  return out;
}

/** Can this treasure turn up in this environment? */
export const livesIn = (id: string, environmentId: EnvironmentId): boolean => {
  const t = getTreasure(id);
  return !!t && (!t.environment || t.environment === environmentId);
};

/** Treasures still in the ground here. */
export function stillBuried(seed: number, environmentId: EnvironmentId, found: string[]): Burial[] {
  return burials(seed).filter((b) => livesIn(b.id, environmentId) && !found.includes(b.id));
}

/** Holes left where treasure was dug up here. */
export function dugHoles(seed: number, environmentId: EnvironmentId, found: string[]): Burial[] {
  return burials(seed).filter((b) => livesIn(b.id, environmentId) && found.includes(b.id));
}

/** Buried treasures a room now sits on: building there digs them up. */
export function unearthedBy(placements: Placement[], buried: Burial[]): string[] {
  const rects = placements
    .filter((p) => getDef(p.defId)?.layer !== 'decor')
    .map(placementRect)
    .filter((r) => r !== null);
  return buried
    .filter((b) => rects.some((r) => b.x >= r.x && b.x < r.x + r.w && b.y >= r.y && b.y < r.y + r.h))
    .map((b) => b.id);
}

/** Nearest buried treasure within `reach` cells of a point (in cells). */
export function burialNear(buried: Burial[], cx: number, cy: number, reach: number): Burial | null {
  let best: Burial | null = null;
  let bestD = reach;
  for (const b of buried) {
    const d = Math.hypot(b.x + 0.5 - cx, b.y + 0.5 - cy);
    if (d <= bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

/** A fresh, nonzero seed for a new base. */
export const newDigSeed = (): number => 1 + Math.floor(Math.random() * 0x7ffffffe);

/** A stable seed for an old save that never had one. */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return 1 + ((h >>> 0) % 0x7ffffffe);
}
