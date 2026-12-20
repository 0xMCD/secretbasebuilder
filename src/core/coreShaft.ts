/**
 * The CORE SHAFT: the base's permanent main elevator under the surface hatch
 * (pure, DOM-free, tested).
 *
 * It isn't a placement the player owns — it's DERIVED from the placements
 * every time: it runs down HATCH_COL from the surface (GROUND_ROW) to the
 * floor of the deepest room, growing and shrinking automatically, and is
 * never saved. Everything that reasons about routes (reachability, auto-dig,
 * challenges, residents, the renderer) works on `withCore(placements)`, where
 * the shaft appears as ordinary elevator segments with reserved `__core…`
 * ids — so the one shared passage rule (grid.seamPassable) applies to it
 * unchanged: any room beside it with its floor on a landing gets a door.
 *
 * Rooms can't be placed in HATCH_COL (grid.canPlace). In an OLDER save with a
 * room already in that column, the shaft stops on top of that room (and if
 * that room is within 2 rows of the surface there's no shaft at all — the
 * old entrance ladder takes over, see render/entrance.ts).
 */
import { getDef } from './catalog';
import { GROUND_ROW, HATCH_COL, ROWS } from './grid';
import type { Placement, ThemeId } from './types';

export const CORE_PREFIX = '__core';
/** The shaft always shows at least this many rows, even on an empty base. */
const MIN_ROWS = 2;

export const isCoreId = (id: string): boolean => id.startsWith(CORE_PREFIX);

let cacheIn: Placement[] | null = null;
let cacheOut: Placement[] = [];

/** The core shaft as elevator segments, top → bottom ([] when blocked). */
export function coreShaft(placements: Placement[]): Placement[] {
  if (placements === cacheIn) return cacheOut;
  let deepest = GROUND_ROW + MIN_ROWS;
  let blockTop = ROWS;
  let theme: ThemeId | null = null;
  for (const p of placements) {
    const def = getDef(p.defId);
    if (!def || def.layer === 'decor' || isCoreId(p.id)) continue;
    theme ??= p.theme;
    deepest = Math.max(deepest, p.y + def.h);
    if (p.x <= HATCH_COL && HATCH_COL < p.x + def.w) blockTop = Math.min(blockTop, p.y);
  }
  const bottom = Math.min(deepest, blockTop);
  const out: Placement[] = [];
  let k = bottom - GROUND_ROW;
  if (k >= MIN_ROWS) {
    let y = GROUND_ROW;
    while (k > 0) {
      const h = k === 4 || k === 2 ? 2 : 3; // 3s and 2s, never a 1
      out.push({ id: `${CORE_PREFIX}${out.length}`, defId: `elevator_1x${h}`, theme: theme ?? 'tech', x: HATCH_COL, y });
      y += h;
      k -= h;
    }
  }
  cacheIn = placements;
  cacheOut = out;
  return out;
}

/** The placements plus the core shaft (cached per input array). */
let withIn: Placement[] | null = null;
let withOut: Placement[] = [];
export function withCore(placements: Placement[]): Placement[] {
  if (placements === withIn) return withOut;
  const core = coreShaft(placements.filter((p) => !isCoreId(p.id)));
  withIn = placements;
  withOut = core.length > 0 ? [...core, ...placements.filter((p) => !isCoreId(p.id))] : placements;
  return withOut;
}
