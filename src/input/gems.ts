/**
 * Picking up gems (Adventure): tap a room with a pile, or loose gems in the
 * dirt. Building on top of loose gems picks them up too.
 */
import { collectLumps, collectPile } from '../core/actions';
import { looseLumps, lumpsUnder, type Lump } from '../core/economy';
import { ART_CELL } from '../core/grid';
import { getDef } from '../core/catalog';
import { getState, subscribe } from '../core/store';
import { openSeams } from '../core/mines';
import { priceOf, canAfford, gems } from '../core/economy';
import { arm } from './armed';
import { sfx } from '../audio/sound';
import { pileSpot, toPurse } from '../render/gems';
import { dust } from '../render/juice';

/** Kids mash: taps on a room whose gems were just grabbed don't open its panel. */
const MASH_MS = 700;
let grabbed = { id: '', at: -Infinity };

/** Collects the pile in the room at this cell. False: there isn't one. */
export function takePileAt(cx: number, cy: number): boolean {
  const { placements } = getState();
  const room = placements.find((p) => {
    const def = getDef(p.defId);
    return !!def && def.layer !== 'decor' && cx >= p.x && cx < p.x + def.w && cy >= p.y && cy < p.y + def.h;
  });
  const n = room ? collectPile(room.id) : 0;
  if (!room) return false;
  if (n === 0) {
    const mash = grabbed.id === room.id && performance.now() - grabbed.at < MASH_MS;
    if (mash) grabbed.at = performance.now();
    return mash;
  }
  grabbed = { id: room.id, at: performance.now() };
  const { x, y } = pileSpot(room);
  toPurse(n, x, y - 24);
  sfx.gems(n);
  return true;
}

function takeLumps(found: Lump[]): void {
  const n = collectLumps(found.map((l) => l.id));
  if (n === 0) return;
  for (const l of found) {
    toPurse(Math.ceil(n / found.length), (l.x + 0.5) * ART_CELL, (l.y + 0.5) * ART_CELL);
    dust(l.x + 0.2, l.y + 0.2, 0.6, 0.6, '#7ff0ff');
  }
  sfx.gems(n);
}

/** A tap on open ground (world px); `reachPx` is a finger's width there. */
export function takeLumpAt(wx: number, wy: number, reachPx: number): boolean {
  const far = (l: Lump) => Math.hypot(l.x + 0.5 - wx / ART_CELL, l.y + 0.5 - wy / ART_CELL);
  const near = looseLumps(getState()).sort((a, b) => far(a) - far(b))[0];
  if (!near || far(near) > Math.max(0.6, reachPx / ART_CELL)) return false;
  takeLumps([near]);
  return true;
}

/** Collects loose gems that something gets built on. */
export function startLumpWatch(): () => void {
  let seen: unknown[] = [];
  const check = () => {
    const s = getState();
    if (s.mode !== 'adventure' || s.needsEnvironmentPick) return;
    if (seen[0] === s.placements && seen[1] === s.digSeed) return;
    seen = [s.placements, s.digSeed];
    // next tick: never setState from inside a store notification
    if (lumpsUnder(s.placements, looseLumps(s)).length > 0) {
      setTimeout(() => takeLumps(lumpsUnder(getState().placements, looseLumps(getState()))), 250);
    }
  };
  check();
  return subscribe(check);
}

// --- seams ---

const MINE = 'gemmine_2x1';
let notice: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const noticeListeners = new Set<() => void>();
export const getNotice = (): string | null => notice;
export function onNotice(fn: () => void): () => void {
  noticeListeners.add(fn);
  return () => noticeListeners.delete(fn);
}
/** Says something short in the hint's place. */
export function notify(text: string | null): void {
  notice = text;
  clearTimeout(timer);
  if (text) timer = setTimeout(() => notify(null), 3000);
  for (const fn of noticeListeners) fn();
}

/** A tap on a bare seam: hand over a mine to put there (or say what's missing). */
export function tapSeam(cx: number, cy: number): boolean {
  const s = getState();
  if (!openSeams(s).some((o) => o.x === cx && o.y === cy)) return false;
  if (canAfford(s, MINE)) {
    arm({ defId: MINE, theme: 'cozy' });
    sfx.tap();
  } else {
    notify(`⛏️ A Gem Mine goes here! Save up ${priceOf(MINE) - gems(s)} more 💎`);
    sfx.invalid();
  }
  return true;
}
