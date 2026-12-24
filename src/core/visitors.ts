/**
 * Visitors & events (pure, DOM-free, tested): what can happen next, where the
 * inspector goes, and what ends up on the report card. render/events.ts runs
 * the show. Every event is good news — nothing here can hurt a base.
 */
import visitorsJson from '../content/visitors.json';
import { CONNECTOR_KINDS, getDef, KINDS } from './catalog';
import { withCore } from './coreShaft';
import { flood, nodesOf, passageLinks, roundTrip } from './passages';
import { anchorRoom, reachableIds } from './routes';
import type { KindId, Placement } from './types';

export type EventKind = 'inspector' | 'drone' | 'meteors' | 'dog';

export interface DogDef {
  id: string;
  name: string;
  coat: string;
  note: string;
}
export const DOGS: DogDef[] = visitorsJson.dogs;
export const getDog = (id: string): DogDef | undefined => DOGS.find((d) => d.id === id);

const GIFT_KINDS = KINDS.filter((k) => k.gift).map((k) => k.id);
export const isGift = (kind: string): boolean => GIFT_KINDS.includes(kind);

const kindOf = (p: Placement): KindId => getDef(p.defId)?.kind ?? '';
const isDecor = (p: Placement): boolean => getDef(p.defId)?.layer === 'decor';
const isPlace = (p: Placement): boolean => !isDecor(p) && !CONNECTOR_KINDS.has(kindOf(p));

const pickOne = <T>(list: T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

// --- what happens next ---

/** Seconds of play before the first event, and between events after that. */
export const FIRST_EVENT: [number, number] = [40, 65];
export const EVENT_GAP: [number, number] = [75, 130];

export interface EventContext {
  placements: Placement[];
  dogs: string[];
  /** Early in the night: dark enough for meteors, with time to enjoy them. */
  dusk: boolean;
  /** Still going on (or still waiting to be tapped). */
  busy: EventKind[];
  last: EventKind | null;
}

/** Rooms the inspector needs before a tour is worth the trip. */
export const MIN_TOUR = 3;

/** A pet store a lost dog could walk to from the surface. */
export function dogHome(placements: Placement[]): string | null {
  const stores = placements.filter((p) => kindOf(p) === 'petstore');
  if (stores.length === 0) return null;
  const ok = reachableIds(placements);
  return stores.find((p) => ok.has(p.id))?.id ?? null;
}

export function possibleEvents({ placements, dogs, dusk, busy }: EventContext): EventKind[] {
  if (!placements.some(isPlace)) return [];
  const out: EventKind[] = ['drone'];
  if (dusk) out.push('meteors');
  if (publicRooms(placements).length >= MIN_TOUR) out.push('inspector');
  if (dogs.length < DOGS.length && dogHome(placements)) out.push('dog');
  return out.filter((k) => !busy.includes(k));
}

/** Picks the next event: never the same twice running if there's a choice. */
export function chooseEvent(ctx: EventContext, rand: () => number): EventKind | null {
  const options = possibleEvents(ctx);
  const fresh = options.filter((k) => k !== ctx.last);
  const list = fresh.length > 0 ? fresh : options;
  if (list.length === 0) return null;
  // nights are short: when it's dark, meteors usually win
  if (list.includes('meteors') && rand() < 0.6) return 'meteors';
  return pickOne(list, rand);
}

/** What the drone brings: something new while there is anything new. */
export function chooseGift(gifts: string[], rand: () => number): KindId {
  const fresh = GIFT_KINDS.filter((k) => !gifts.includes(k));
  return pickOne(fresh.length > 0 ? fresh : KINDS.filter((k) => k.layer === 'decor').map((k) => k.id), rand);
}

// --- the inspector ---

/** Rooms someone can visit (and leave) without knowing about bookcase doors. */
export function publicRooms(placements: Placement[]): Placement[] {
  const rooms = withCore(placements).filter((p) => !isDecor(p) && kindOf(p) !== 'secretdoor');
  const anchor = anchorRoom(rooms);
  if (!anchor) return [];
  const ok = roundTrip(passageLinks(rooms), nodesOf(anchor)[0]);
  return rooms.filter((p) => isPlace(p) && ok.has(p.id));
}

/** Rooms only reachable through a bookcase door: the inspector's blind spot. */
export function hiddenRooms(placements: Placement[]): Placement[] {
  const seen = new Set(publicRooms(placements).map((p) => p.id));
  const reachable = flood(passageLinks(withCore(placements).filter((p) => !isDecor(p))).out, startNode(placements));
  return placements.filter((p) => isPlace(p) && !seen.has(p.id) && reachable.has(p.id));
}
const startNode = (placements: Placement[]): string => {
  const a = anchorRoom(placements);
  return a ? nodesOf(a)[0] : '';
};

/** Which rooms to inspect: different kinds first, then top floor to bottom. */
export function tourStops(placements: Placement[], rand: () => number, max = 4): string[] {
  const pool = publicRooms(placements).map((p) => ({ p, r: rand() })).sort((a, b) => a.r - b.r).map((x) => x.p);
  const kinds = new Set<string>();
  const first = pool.filter((p) => !kinds.has(kindOf(p)) && kinds.add(kindOf(p)));
  return [...first, ...pool.filter((p) => !first.includes(p))]
    .slice(0, max)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((p) => p.id);
}

export interface Report {
  grade: string;
  title: string;
  scores: { id: string; emoji: string; label: string; stars: number; note: string }[];
  notes: { room: string; text: string }[];
  /** Rooms the inspector never found. */
  missed: number;
  bookcase: boolean;
  wish: { kind: KindId; text: string } | null;
}

const COMFY = ['bedroom', 'living', 'chill', 'bathroom', 'library', 'closet'];
const FOOD = ['kitchen', 'buffet', 'dining'];

/** Writes the card. `seen` = placement ids actually inspected; it only wishes
 * for `buildable` rooms. */
export function writeReport(
  placements: Placement[],
  seen: string[],
  rand: () => number,
  buildable: (kind: KindId) => boolean = () => true,
): Report {
  const places = placements.filter(isPlace);
  const has = (kind: string) => placements.some((p) => kindOf(p) === kind);
  const count = (test: (p: Placement) => boolean) => places.filter(test).length;
  const missed = hiddenRooms(placements).length;
  const points: Record<string, number> = {
    fun: count((p) => ['fun', 'sports'].includes(getDef(p.defId)!.category)),
    snacks: FOOD.filter(has).length * 2,
    comfort: count((p) => COMFY.includes(kindOf(p))) + Math.floor(placements.filter(isDecor).length / 3),
    sneaky: (missed > 0 ? 2 : 0) + ['secretdoor', 'firepole', 'periscope', 'command'].filter(has).length,
  };
  const scores = visitorsJson.scores.map(({ id, emoji, label, notes }) => {
    const stars = 1 + Math.min(4, points[id] ?? 0);
    return { id, emoji, label, stars, note: notes[stars <= 2 ? 0 : stars <= 4 ? 1 : 2] };
  });
  const total = scores.reduce((n, s) => n + s.stars, 0);
  const { grade, title } = [...visitorsJson.grades].sort((a, b) => b.min - a.min).find((g) => total >= g.min)!;
  const comments = visitorsJson.comments as Record<string, string>;
  const kindsSeen = [...new Set(seen.map((id) => placements.find((p) => p.id === id)).filter((p) => !!p).map(kindOf))];
  const wishes = visitorsJson.wishes.filter((w) => !has(w.kind) && buildable(w.kind));
  return {
    grade,
    title,
    scores,
    notes: kindsSeen
      .filter((k) => comments[k])
      .map((k) => ({ room: KINDS.find((d) => d.id === k)!.name, text: comments[k] })),
    missed,
    bookcase: has('secretdoor'),
    // the first few wishes are the basics: ask for those before the treats
    wish: wishes.length > 0 ? pickOne(wishes.slice(0, 3), rand) : null,
  };
}
