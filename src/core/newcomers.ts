/**
 * Newcomers (Adventure; pure, DOM-free, tested): who's waiting at the hatch,
 * what they wish for, and which rooms they bring when they move in. They never
 * leave, and there's no hurry. render/newcomers.ts puts on the show.
 */
import newcomersJson from '../content/newcomers.json';
import adventureJson from '../content/adventure.json';
import { checkCondition, type Condition } from './challenges';
import { CONNECTOR_KINDS, getDef, KINDS } from './catalog';
import type { GameState, KindId } from './types';

export interface Look {
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  /** Something of their own to wear (render/looks.ts draws it). */
  kit: string;
}

export interface Newcomer {
  id: string;
  name: string;
  says: string;
  note: string;
  style: string;
  look: Look;
  wishes: Condition[];
  brings: KindId[];
}

export const NEWCOMERS: Newcomer[] = newcomersJson.newcomers as Newcomer[];
export const getNewcomer = (id: string): Newcomer | undefined => NEWCOMERS.find((n) => n.id === id);

/** Rooms you have because of who has moved in. */
export const broughtBy = (friends: string[]): KindId[] => friends.flatMap((id) => getNewcomer(id)?.brings ?? []);

const kindById = new Map(KINDS.map((k) => [k.id, k]));

/** Could this wish come true with the rooms there are so far? */
function possible(c: Condition, friends: string[]): boolean {
  const have = (kind: KindId) =>
    kindById.get(kind)?.layer === 'decor' || adventureJson.starterRooms.includes(kind) || broughtBy(friends).includes(kind);
  if (c.type === 'hasKind') return have(c.kind);
  if (c.type === 'adjacentKinds') return have(c.a) && have(c.b);
  return true;
}

type Who = Pick<GameState, 'mode' | 'friends' | 'wishing' | 'placements'>;

/** The (up to) two people waiting at the hatch. Nobody comes until there's
 * a room besides the starting ones. */
export function waiting({ mode, friends, placements }: Omit<Who, 'wishing'>): Newcomer[] {
  if (mode !== 'adventure') return [];
  const built = placements.filter((p) => adventureJson.rooms[getDef(p.defId)?.kind as keyof typeof adventureJson.rooms]);
  if (friends.length === 0 && built.length <= adventureJson.start.length) return [];
  return NEWCOMERS.filter((n) => !friends.includes(n.id) && n.wishes.every((w) => possible(w, friends))).slice(0, 2);
}

/** Whose wishes the player is working on (the last one needs no choosing). */
export function chosen(s: Who): Newcomer | null {
  const here = waiting(s);
  return here.find((n) => n.id === s.wishing) ?? (here.length === 1 ? here[0] : null);
}

/** Which of someone's wishes have come true, in order. */
export const granted = (n: Newcomer, s: Pick<GameState, 'placements' | 'treasures'>): boolean[] =>
  n.wishes.map((w) => checkCondition(w, s.placements, s.treasures));

/** How many people live here: you start with one, and everyone who moves in. */
export const crewSize = (friends: string[]): number => 1 + friends.length;

/** "1 of 2" for a wish that counts something. */
export function wishProgress(w: Condition, { placements, treasures }: Pick<GameState, 'placements' | 'treasures'>): { have: number; need: number } {
  const rooms = placements.map((p) => ({ p, def: getDef(p.defId) }));
  const counted = rooms.filter(({ def }) => def && def.layer !== 'decor' && !CONNECTOR_KINDS.has(def.kind));
  const of = (have: number, need: number) => ({ have: Math.min(have, need), need });
  switch (w.type) {
    case 'hasKind':
      return of(rooms.filter(({ def }) => def?.kind === w.kind).length, w.count ?? 1);
    case 'floors':
      return of(new Set(counted.map(({ p }) => p.y)).size, w.count);
    case 'roomKinds':
      return of(new Set(counted.map(({ def }) => def!.kind)).size, w.count);
    case 'minRooms':
      return of(counted.length, w.count);
    case 'treasures':
      return of(treasures.length, w.count);
    default:
      return of(checkCondition(w, placements, treasures) ? 1 : 0, 1);
  }
}

/** What to build next for this wish (null: it isn't about one kind of room). */
export function wishNeeds(w: Condition, placements: GameState['placements']): KindId | null {
  const has = (kind: KindId) => placements.some((p) => getDef(p.defId)?.kind === kind);
  if (w.type === 'hasKind') return w.kind;
  if (w.type === 'adjacentKinds') return !has(w.a) ? w.a : w.b;
  return null;
}
