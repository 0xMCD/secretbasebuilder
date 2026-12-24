/**
 * Who carries what (Adventure; pure, tested). Residents take gems from a pile
 * to the nearest vault between their other errands. render/agents.ts does the
 * walking; this decides whether a trip is worth it, and to which pile.
 */
import type { EnterCost } from './activities';
import { hopsFrom } from './activities';

export interface Pile {
  id: string;
  /** Gems there that nobody else is already coming for. */
  gems: number;
  /** Travel cost to the pile, then from it to the nearest vault. */
  there: number;
  home: number;
}

/** Gems collected per bit of effort. */
const value = (p: Pile, carry: number): number => Math.min(p.gems, carry) / (3 + p.there + p.home);

/**
 * The pile to fetch, or null to do something fun instead. Most of a load is
 * nearly always worth a trip; a gem or two mostly waits for company, so
 * residents don't spend all day carrying (enjoying rooms is what earns). In a
 * new base (`crew` of 3 or fewer) every gem counts, so they wait less.
 */
export function choosePile(piles: Pile[], carry: number, rand: () => number, crew = Infinity): string | null {
  const best = piles.filter((p) => p.gems > 0).reduce<Pile | null>((b, p) => (!b || value(p, carry) > value(b, carry) ? p : b), null);
  if (!best) return null;
  const chance = best.gems >= carry * 0.8 ? 0.9 : (crew <= 3 ? 0.12 : 0.03) * best.gems;
  return rand() < chance ? best.id : null;
}

/** The nearest of `vaults` from a room, and how far; null if none can be reached. */
export function nearestVault(
  links: Map<string, string[]>,
  from: string,
  vaults: string[],
  enter?: EnterCost,
): { id: string; cost: number } | null {
  const reach = hopsFrom(links, from, enter);
  let best: { id: string; cost: number } | null = null;
  for (const id of vaults) {
    const cost = reach.get(id);
    if (cost !== undefined && (!best || cost < best.cost)) best = { id, cost };
  }
  return best;
}
