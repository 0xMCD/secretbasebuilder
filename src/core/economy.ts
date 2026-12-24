/**
 * Adventure mode's gems (pure, DOM-free, tested).
 *
 * The purse is never stored: it's everything ever EARNED minus what's BOUGHT.
 * So placing, resizing, removing, undoing and redoing can't make it drift,
 * and taking anything away always gives back its full price.
 *
 * Gems are earned where they happen (a resident enjoys a room, a pile grows
 * there: `piles`) and count once collected. Creative has no prices at all.
 */
import adventureJson from '../content/adventure.json';
import { KIND_ACTIVITY } from './activities';
import { getDef } from './catalog';
import { COLS, GROUND_ROW, HATCH_COL } from './grid';
import { burials, stream } from './treasures';
import type { DefId, GameState, Placement } from './types';

type Wallet = Pick<GameState, 'mode' | 'placements' | 'earned' | 'tools'>;

const ROOMS: Record<string, { price: number; pays: number; digs?: number } | undefined> = adventureJson.rooms;
/** A pile stops growing at this many visits' worth, until it's collected. */
const PILE_VISITS = 10;

/** What a module costs (0: decorations, hallways, shafts, …). */
export function priceOf(defId: DefId): number {
  const def = getDef(defId);
  return def ? (ROOMS[def.kind]?.price ?? 0) * def.w * def.h : 0;
}

export const worth = (placements: Placement[]): number => placements.reduce((n, p) => n + priceOf(p.defId), 0);

// --- carrying tools: bought once, for good ---

export const TOOLS: Record<string, { price: number; carry: number }> = adventureJson.tools;
const toolsWorth = (tools: string[]): number => tools.reduce((n, id) => n + (TOOLS[id]?.price ?? 0), 0);

/** Gems a resident carries in one trip. */
export const carryLoad = (tools: string[]): number =>
  tools.reduce((n, id) => Math.max(n, TOOLS[id]?.carry ?? 0), adventureJson.carry);

/** Everything the player has paid for. */
export const spent = (s: Pick<GameState, 'placements' | 'tools'>): number => worth(s.placements) + toolsWorth(s.tools);

/** Gems to spend right now. */
export const gems = (s: Wallet): number => s.earned - spent(s);

/** Can this be built (or, given what's there now, swapped to)? */
export const canAfford = (s: Wallet, defId: DefId, instead?: DefId): boolean =>
  s.mode === 'creative' || priceOf(defId) - (instead ? priceOf(instead) : 0) <= Math.max(0, gems(s));

/** Is there an earlier room of the same kind? Those pay in full; copies half. */
export function isCopy(placements: Placement[], p: Placement): boolean {
  const kind = getDef(p.defId)?.kind;
  return placements.find((q) => getDef(q.defId)?.kind === kind)?.id !== p.id;
}

/** Gems a visit to this room leaves, on average. */
export function paysPerVisit(placements: Placement[], p: Placement): number {
  const def = getDef(p.defId);
  if (!def || !KIND_ACTIVITY[def.kind]) return 0;
  const full = (ROOMS[def.kind]?.pays ?? 0) * def.w * def.h;
  return isCopy(placements, p) ? full / 2 : full;
}

/** The pile after one more visit. `turn` (0 or 1) evens out half gems:
 * a copy that pays 1½ leaves 1, then 2. */
export function pileAfterVisit(placements: Placement[], p: Placement, pile: number, turn: number): number {
  const pays = paysPerVisit(placements, p);
  const n = turn % 2 === 0 ? Math.ceil(pays) : Math.floor(pays);
  return Math.max(pile, Math.min(pile + n, pileCap(placements, p)));
}

/** The most a pile grows to: 10 visits' worth, or 5 minutes of digging. */
export function pileCap(placements: Placement[], p: Placement): number {
  const def = getDef(p.defId);
  const digs = def ? (ROOMS[def.kind]?.digs ?? 0) * def.w * def.h : 0;
  return digs > 0 ? digs * 5 : Math.ceil(paysPerVisit(placements, p) * PILE_VISITS);
}

/** Piles whose room is gone go straight to the purse: nothing is ever lost. */
export function settle(
  s: Pick<GameState, 'piles' | 'earned'>,
  placements: Placement[],
): Pick<GameState, 'piles' | 'earned'> {
  const there = new Set(placements.map((p) => p.id));
  const gone = Object.keys(s.piles).filter((id) => !there.has(id));
  if (gone.length === 0) return { piles: s.piles, earned: s.earned };
  return {
    piles: Object.fromEntries(Object.entries(s.piles).filter(([id]) => there.has(id))),
    earned: gone.reduce((n, id) => n + s.piles[id], s.earned),
  };
}

/** The last vault stays: it's where the gems live. */
export function isLastVault({ mode, placements }: Pick<GameState, 'mode' | 'placements'>, id: string): boolean {
  if (mode !== 'adventure') return false;
  const vaults = placements.filter((p) => getDef(p.defId)?.kind === 'vault');
  return vaults.length === 1 && vaults[0].id === id;
}

// --- loose lumps: a new base's first gems ---

export const LUMP_GEMS = adventureJson.lumps.gems;
/** The first few are right by the elevator, and in the first camera view. */
export const NEAR_LUMPS = 5;

export interface Lump {
  id: number;
  x: number; // grid cell
  y: number;
}

let cached: { seed: number; lumps: Lump[] } | null = null;

/** Where the loose gems are for this seed: just under the lawn, near the
 * hatch, clear of the starting rooms, treasure and each other. */
export function lumps(seed: number): Lump[] {
  if (cached?.seed === seed) return cached.lumps;
  const next = stream(seed ^ 0x6e35);
  const out: Lump[] = [];
  const taken = [
    ...burials(seed),
    ...adventureJson.start.flatMap((p) => {
      const def = getDef(p.defId)!;
      return Array.from({ length: def.w * def.h }, (_, i) => ({ x: p.x + (i % def.w), y: p.y + Math.floor(i / def.w) }));
    }),
  ];
  for (let id = 0; id < adventureJson.lumps.count; id++) {
    const [spread, rows] = id < NEAR_LUMPS ? [2, 3] : [7, 4];
    for (let tries = 0; tries < 400; tries++) {
      const side = next() < 0.5 ? -1 : 1;
      const x = HATCH_COL + side * (1 + Math.floor(next() * spread));
      const y = GROUND_ROW + Math.floor(next() * rows);
      if (x < 0 || x >= COLS || taken.some((t) => t.x === x && t.y === y)) continue;
      if (tries < 300 && out.some((l) => Math.abs(l.x - x) + Math.abs(l.y - y) < 2)) continue;
      out.push({ id, x, y });
      taken.push({ x, y });
      break;
    }
  }
  cached = { seed, lumps: out };
  return out;
}

/** Lumps still in the ground. */
export const looseLumps = ({ mode, digSeed, lumps: got }: Pick<GameState, 'mode' | 'digSeed' | 'lumps'>): Lump[] =>
  mode === 'adventure' ? lumps(digSeed).filter((l) => !got.includes(l.id)) : [];

/** Lumps a room now sits on. */
export const lumpsUnder = (placements: Placement[], loose: Lump[]): Lump[] =>
  loose.filter((l) =>
    placements.some((p) => {
      const def = getDef(p.defId);
      return !!def && def.layer !== 'decor' && l.x >= p.x && l.x < p.x + def.w && l.y >= p.y && l.y < p.y + def.h;
    }),
  );
