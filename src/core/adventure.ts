/**
 * Adventure mode rules (pure, DOM-free, tested). Design:
 * docs/design/adventure.md. Creative has every room; Adventure starts with a
 * few and earns the rest.
 */
import adventureJson from '../content/adventure.json';
import { CONNECTOR_KINDS, KINDS } from './catalog';
import { broughtBy } from './newcomers';
import type { GameState, KindDef, KindId, Placement } from './types';

const byId = new Map(KINDS.map((k) => [k.id, k]));
const STARTERS = new Set<KindId>(adventureJson.starterRooms);

/** Can the player build this kind right now? (The catalog, the inspector's
 * wishes and placing all ask this.) */
export function isAvailable(kindId: KindId, { mode, gifts, friends }: Pick<GameState, 'mode' | 'gifts' | 'friends'>): boolean {
  const kind: KindDef | undefined = byId.get(kindId);
  if (!kind) return false;
  if (kind.gift && !gifts.includes(kindId)) return false; // the drone hasn't brought it yet
  if (mode === 'creative') return true;
  return kind.layer === 'decor' || CONNECTOR_KINDS.has(kindId) || STARTERS.has(kindId) || broughtBy(friends).includes(kindId);
}

/** What a brand-new Adventure base already has. */
export const startingRooms = (): Placement[] =>
  adventureJson.start.map((p, i) => ({ id: `start${i}`, ...p }));
