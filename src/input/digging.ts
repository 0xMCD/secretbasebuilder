/**
 * Digging up buried treasure, two ways:
 *  - tap a lump in the dirt (three taps and it pops out);
 *  - build on top of it — any room, tunnel or shaft landing on it counts.
 * core/treasures.ts knows where things are; the UI shows finds via onFind().
 */
import { getEnvironment } from '../core/catalog';
import { ART_CELL, GROUND_ROW } from '../core/grid';
import { collectTreasures } from '../core/actions';
import { getState, subscribe } from '../core/store';
import { burialNear, stillBuried, unearthedBy } from '../core/treasures';
import { sfx } from '../audio/sound';
import { dust, shake } from '../render/juice';
import { DIG_HITS, popTreasure, strike } from '../render/treasures';

type FindListener = (ids: string[]) => void;
const listeners = new Set<FindListener>();

/** Subscribe to newly found treasures (several at once when building). */
export function onFind(fn: FindListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const buriedNow = () => {
  const s = getState();
  return stillBuried(s.digSeed, s.environmentId, s.treasures);
};

function unearth(ids: string[]): void {
  const spots = buriedNow().filter((b) => ids.includes(b.id));
  const fresh = collectTreasures(ids);
  if (fresh.length === 0) return;
  for (const b of spots) if (fresh.includes(b.id)) popTreasure(b);
  sfx.treasure();
  for (const fn of listeners) fn(fresh);
}

/** A tap on open ground at a world point (px). `reachPx` is a finger's width
 * in world px, so lumps stay tappable when zoomed out. True if it hit one. */
export function digAt(wx: number, wy: number, reachPx: number): boolean {
  if (wy < GROUND_ROW * ART_CELL) return false;
  const reach = Math.max(0.6, reachPx / ART_CELL);
  const b = burialNear(buriedNow(), wx / ART_CELL, wy / ART_CELL, reach);
  if (!b) return false;
  const color = getEnvironment(getState().environmentId)!.palette.dirtSpeckle;
  dust(b.x + 0.2, b.y + 0.2, 0.6, 0.6, color);
  if (strike(b.id) >= DIG_HITS) {
    shake(4);
    unearth([b.id]);
  } else {
    shake(1.5);
    sfx.dig();
  }
  return true;
}

/** Collects whatever rooms get built on (or were already sitting on). */
export function startDigWatch(): () => void {
  let seen: unknown[] = [];
  const check = () => {
    const s = getState();
    if (s.needsEnvironmentPick) return;
    const key = [s.placements, s.environmentId, s.digSeed];
    if (key.every((k, i) => k === seen[i])) return;
    seen = key;
    const ids = unearthedBy(s.placements, buriedNow());
    // next tick: never setState from inside a store notification
    if (ids.length > 0) setTimeout(() => unearth(ids), 250);
  };
  check();
  return subscribe(check);
}
