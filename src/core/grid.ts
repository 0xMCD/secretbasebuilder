/**
 * World grid constants and pure placement math. Fully unit-tested; no DOM.
 * Coordinate contract: docs/design/gdd.json → "coordinateSystem".
 */
import type { ModuleDef, Placement } from './types';
import { getDef, VERTICAL_KINDS } from './catalog';

export const COLS = 48;
export const ROWS = 26;
/** First underground (buildable) row. Rows above are sky/surface. */
export const GROUND_ROW = 6;
/**
 * Art pixels per grid cell. All sprite dimensions derive from this.
 * 256 = the "high-fidelity" resolution (final art is authored at w*256 × h*256).
 */
export const ART_CELL = 256;

/** Max module footprint — keep in sync with scripts/validate-content.mjs. */
export const MAX_W = 6;
export const MAX_H = 3;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function placementRect(p: Placement): Rect | null {
  const def = getDef(p.defId);
  return def ? { x: p.x, y: p.y, w: def.w, h: def.h } : null;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function inBuildableRegion(r: Rect): boolean {
  return r.x >= 0 && r.x + r.w <= COLS && r.y >= GROUND_ROW && r.y + r.h <= ROWS;
}

function containsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  );
}

/**
 * Can `def` be placed with its top-left at (x, y)?
 * `ignoreId` excludes a placement from collision checks (used while moving it).
 * Rooms collide with rooms only, and never cover HATCH_COL (the core shaft's
 * column); DECOR must sit fully inside a room and only collides with other decor.
 */
export function canPlace(
  placements: Placement[],
  def: ModuleDef,
  x: number,
  y: number,
  ignoreId?: string,
): boolean {
  const rect: Rect = { x, y, w: def.w, h: def.h };
  if (!inBuildableRegion(rect)) return false;
  if (def.layer === 'decor') {
    let insideRoom = false;
    for (const p of placements) {
      if (p.id === ignoreId) continue;
      const other = placementRect(p);
      if (!other) continue;
      if (getDef(p.defId)?.layer === 'decor') {
        if (rectsOverlap(rect, other)) return false;
      } else if (containsRect(other, rect)) {
        insideRoom = true;
      }
    }
    return insideRoom;
  }
  // the core shaft (core/coreShaft) owns the hatch column, top to bottom
  if (rect.x <= HATCH_COL && HATCH_COL < rect.x + rect.w) return false;
  for (const p of placements) {
    if (p.id === ignoreId) continue;
    if (getDef(p.defId)?.layer === 'decor') continue; // rooms slide under decor
    const other = placementRect(p);
    if (other && rectsOverlap(rect, other)) return false;
  }
  return true;
}

/**
 * A seam where two placed modules touch: the renderer draws a doorway/opening
 * here, and (later) characters treat it as a walkable connection.
 * Coordinates are in grid cells; a vertical seam sits on the boundary line
 * x = `x` spanning rows [y, y+len); a horizontal seam sits on y = `y`
 * spanning cols [x, x+len).
 */
export interface Seam {
  orientation: 'vertical' | 'horizontal';
  x: number;
  y: number;
  len: number;
}

/** Shared-edge seam between two rects, or null if they don't touch edge-on. */
export function sharedSeam(a: Rect, b: Rect): Seam | null {
  // Vertical seam: a's right edge meets b's left edge (or vice versa).
  if (a.x + a.w === b.x || b.x + b.w === a.x) {
    const x = a.x + a.w === b.x ? b.x : a.x;
    const y0 = Math.max(a.y, b.y);
    const y1 = Math.min(a.y + a.h, b.y + b.h);
    if (y1 - y0 >= 1) return { orientation: 'vertical', x, y: y0, len: y1 - y0 };
  }
  // Horizontal seam: a's bottom edge meets b's top edge (or vice versa).
  if (a.y + a.h === b.y || b.y + b.h === a.y) {
    const y = a.y + a.h === b.y ? b.y : a.y;
    const x0 = Math.max(a.x, b.x);
    const x1 = Math.min(a.x + a.w, b.x + b.w);
    if (x1 - x0 >= 1) return { orientation: 'horizontal', x: x0, y, len: x1 - x0 };
  }
  return null;
}

/** A seam annotated with the two placements that share it. */
export interface PlacementSeam extends Seam {
  aId: string;
  bId: string;
}

/** All seams among the given placements (each pair reported once). */
export function allSeams(placements: Placement[]): PlacementSeam[] {
  const seams: PlacementSeam[] = [];
  for (let i = 0; i < placements.length; i++) {
    const a = placementRect(placements[i]);
    if (!a) continue;
    for (let j = i + 1; j < placements.length; j++) {
      const b = placementRect(placements[j]);
      if (!b) continue;
      const seam = sharedSeam(a, b);
      if (seam) seams.push({ ...seam, aId: placements[i].id, bId: placements[j].id });
    }
  }
  return seams;
}

/**
 * Can a resident pass through this seam? ONE rule shared by the renderer
 * (doorways/ladderways are only drawn where it holds), the agent graph and
 * the challenge checker:
 *  - side by side: a doorway at floor level on the seam's bottom row. Every
 *    REGULAR room must have its floor on that row (a short room beside the
 *    upper half of a tall one gets a solid wall). A vertical connector can
 *    be stepped into from any floor it spans, so it needs no such check;
 *  - stacked: floors are solid (P4.0) unless one side is a vertical
 *    connector (elevator / stairs / ladder).
 */
export function seamPassable(seam: PlacementSeam, placements: Placement[]): boolean {
  const a = placements.find((p) => p.id === seam.aId);
  const b = placements.find((p) => p.id === seam.bId);
  const da = a && getDef(a.defId);
  const db = b && getDef(b.defId);
  if (!a || !b || !da || !db) return false;
  const va = VERTICAL_KINDS.has(da.kind);
  const vb = VERTICAL_KINDS.has(db.kind);
  if (seam.orientation === 'vertical') {
    const bottom = seam.y + seam.len;
    return (va || a.y + da.h === bottom) && (vb || b.y + db.h === bottom);
  }
  return va || vb;
}

/**
 * Column of the surface hatch (just right of the structure). The entrance
 * shaft drops from the hatch down this column to the first room built in it.
 */
export const HATCH_COL = Math.floor(COLS / 2) + 1;

/**
 * The room the entrance shaft connects to: the highest regular room that
 * covers HATCH_COL, or null if nothing is built under the hatch yet.
 */
export function entranceTarget(placements: Placement[]): Placement | null {
  let best: Placement | null = null;
  for (const p of placements) {
    const def = getDef(p.defId);
    if (!def || def.layer === 'decor') continue;
    if (p.x <= HATCH_COL && HATCH_COL < p.x + def.w && (!best || p.y < best.y)) best = p;
  }
  return best;
}

/** Topmost placement whose rect contains the given cell (decor wins), or null. */
export function placementAt(placements: Placement[], cx: number, cy: number): Placement | null {
  const hit = (wantDecor: boolean): Placement | null => {
    for (let i = placements.length - 1; i >= 0; i--) {
      const isDecor = getDef(placements[i].defId)?.layer === 'decor';
      if (isDecor !== wantDecor) continue;
      const r = placementRect(placements[i]);
      if (r && cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h) {
        return placements[i];
      }
    }
    return null;
  };
  return hit(true) ?? hit(false);
}

/**
 * An elevator shaft: elevator segments stacked edge-to-edge in one column
 * act as ONE shaft with ONE car (the renderer draws a single moving cab and
 * residents ride it). `top`/`bottom` are grid rows (bottom exclusive).
 */
export interface Shaft {
  col: number;
  top: number;
  bottom: number;
  /** Segment placement ids, top → bottom. */
  ids: string[];
}

export function elevatorShafts(placements: Placement[]): Shaft[] {
  const segs = placements
    .map((p) => ({ p, def: getDef(p.defId) }))
    .filter((s) => s.def?.kind === 'elevator')
    .sort((a, b) => a.p.x - b.p.x || a.p.y - b.p.y);
  const shafts: Shaft[] = [];
  for (const { p, def } of segs) {
    const last = shafts[shafts.length - 1];
    if (last && last.col === p.x && last.bottom === p.y) {
      last.bottom = p.y + def!.h;
      last.ids.push(p.id);
    } else {
      shafts.push({ col: p.x, top: p.y, bottom: p.y + def!.h, ids: [p.id] });
    }
  }
  return shafts;
}
