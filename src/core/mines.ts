/**
 * Mines and the sparkly seams they stand on (Adventure; pure, DOM-free,
 * tested). Seams are dealt from the base's `digSeed`, like treasure, so they
 * are never saved. A mine digs all the time, whether or not anyone can reach
 * it, until its pile is full; it never runs dry.
 */
import adventureJson from '../content/adventure.json';
import { getDef } from './catalog';
import { lumps } from './economy';
import { canPlace, GROUND_ROW, HATCH_COL } from './grid';
import { burials, stream } from './treasures';
import type { DefId, GameState, KindId, ModuleDef, Placement } from './types';

type RoomRule = { price: number; pays: number; digs?: number; sizes?: string[] };
const ROOMS: Record<string, RoomRule | undefined> = adventureJson.rooms;

export interface Seam {
  x: number; // grid cell
  y: number;
}

/** Where each seam can be: [nearest, farthest] cells from the elevator, and
 * how many rows deep. The first is in a new base's opening view. */
const REACH = [[3, 4, 2, 3], [4, 7, 2, 4], [7, 10, 2, 4]];

let cached: { seed: number; seams: Seam[] } | null = null;

export function seams(seed: number): Seam[] {
  if (cached?.seed === seed) return cached.seams;
  const next = stream(seed ^ 0x3a7d);
  const taken = [...burials(seed), ...lumps(seed)];
  const out: Seam[] = [];
  let side = next() < 0.5 ? -1 : 1;
  for (const [near, far, top, bottom] of REACH) {
    let spot: Seam | null = null;
    for (let tries = 0; tries < 300 && !spot; tries++) {
      const x = HATCH_COL + (tries < 200 ? side : -side) * (near + Math.floor(next() * (far - near + 1)));
      const y = GROUND_ROW + top + Math.floor(next() * (bottom - top + 1));
      if (taken.some((t) => t.x === x && t.y === y)) continue;
      if (out.some((o) => Math.abs(o.x - x) < 3 && Math.abs(o.y - y) < 2)) continue;
      spot = { x, y };
    }
    if (spot) out.push(spot);
    side = -side; // one each way, then a far one
  }
  cached = { seed, seams: out };
  return out;
}

const covers = (def: ModuleDef, x: number, y: number, s: Seam): boolean =>
  s.x >= x && s.x < x + def.w && s.y >= y && s.y < y + def.h;

/** Seams with nothing built on them. */
export function openSeams({ mode, digSeed, placements }: Pick<GameState, 'mode' | 'digSeed' | 'placements'>): Seam[] {
  if (mode !== 'adventure') return [];
  return seams(digSeed).filter(
    (s) => !placements.some((p) => {
      const def = getDef(p.defId);
      return !!def && def.layer !== 'decor' && covers(def, p.x, p.y, s);
    }),
  );
}

export const isMine = (kind: KindId): boolean => (ROOMS[kind]?.digs ?? 0) > 0;

/** canPlace, plus Adventure's own rule: a mine has to stand on a seam. */
export function canBuildAt(
  s: Pick<GameState, 'mode' | 'digSeed' | 'placements'>,
  def: ModuleDef,
  x: number,
  y: number,
  ignoreId?: string,
): boolean {
  if (!canPlace(s.placements, def, x, y, ignoreId)) return false;
  return s.mode !== 'adventure' || !isMine(def.kind) || seams(s.digSeed).some((seam) => covers(def, x, y, seam));
}

/** Some sizes come later in Adventure. */
export const sizeAllowed = (defId: DefId, mode: GameState['mode']): boolean => {
  const def = getDef(defId);
  const sizes = def && ROOMS[def.kind]?.sizes;
  return mode === 'creative' || !sizes || sizes.includes(`${def.w}x${def.h}`);
};

/** Gems a minute this mine digs. */
export function digsPerMinute(p: Placement): number {
  const def = getDef(p.defId);
  return def ? (ROOMS[def.kind]?.digs ?? 0) * def.w * def.h : 0;
}

/** Where a room goes when you tap cell (cx, cy): centred on it, or slid over to
 * fit as long as it still covers the tapped cell. */
export function fitAround(s: Parameters<typeof canBuildAt>[0], def: ModuleDef, cx: number, cy: number): [number, number] {
  const mx = cx - Math.floor((def.w - 1) / 2);
  const my = cy - Math.floor((def.h - 1) / 2);
  const spots: [number, number][] = [];
  for (let x = cx - def.w + 1; x <= cx; x++) for (let y = cy - def.h + 1; y <= cy; y++) spots.push([x, y]);
  const off = ([x, y]: [number, number]) => Math.abs(x - mx) + Math.abs(y - my);
  return spots.sort((a, b) => off(a) - off(b)).find(([x, y]) => canBuildAt(s, def, x, y)) ?? [mx, my];
}
