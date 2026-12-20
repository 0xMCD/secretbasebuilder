/**
 * Resident life (pure, DOM-free, tested): what each room kind is FOR, how a
 * resident picks where to go next, and how to get there over the room graph.
 *
 * render/agents.ts owns the moving bodies; this decides the errands:
 *  - every room kind maps to an activity (sleep / sit / watch / swim /
 *    bounce / use / play) with an appeal weight;
 *  - at night, beds win — everyone heads to a bedroom; by day a nap is rare;
 *  - closer rooms are a little more tempting than far ones;
 *  - `nextHop` is a BFS over the graph's links (doors + hatches + shafts).
 */

export type Activity = 'sleep' | 'sit' | 'watch' | 'swim' | 'bounce' | 'use' | 'play';

interface KindActivity {
  act: Activity;
  /** Daytime appeal (sleep's is its nap chance). */
  weight: number;
  /** Seconds spent doing it [min, max]. */
  time: [number, number];
}

const A = (act: Activity, weight: number, time: [number, number]): KindActivity => ({ act, weight, time });

/** Room kind → what residents do there. Kinds not listed are pass-through. */
export const KIND_ACTIVITY: Record<string, KindActivity> = {
  bedroom: A('sleep', 0.15, [6, 10]),
  living: A('sit', 1.2, [8, 15]),
  chill: A('sit', 1.2, [8, 15]),
  entertainment: A('sit', 1.2, [9, 16]),
  library: A('sit', 0.9, [9, 15]),
  theater: A('watch', 1.4, [12, 21]),
  pool: A('swim', 1.5, [10, 18]),
  trampoline: A('bounce', 1.4, [6, 12]),
  kitchen: A('use', 1, [6, 10]),
  dining: A('use', 0.9, [6, 10]),
  buffet: A('use', 1, [4, 9]),
  bathroom: A('use', 0.5, [3, 6]),
  closet: A('use', 0.4, [3, 6]),
  gameroom: A('use', 1.2, [8, 14]),
  arcade: A('use', 1.3, [8, 14]),
  gamingden: A('use', 1.2, [9, 15]),
  vrroom: A('use', 1.1, [8, 14]),
  lab: A('use', 1, [8, 14]),
  command: A('use', 1, [8, 14]),
  observatory: A('use', 0.9, [8, 14]),
  aquarium: A('use', 1, [6, 12]),
  dinoexhibit: A('use', 1, [6, 12]),
  petstore: A('use', 1.1, [6, 12]),
  greenhouse: A('use', 0.8, [6, 12]),
  classroom: A('use', 0.6, [8, 14]),
  storage: A('use', 0.3, [3, 6]),
  vault: A('use', 0.5, [4, 8]),
  garage: A('use', 0.6, [6, 10]),
  racegarage: A('use', 0.8, [6, 10]),
  silo: A('use', 0.6, [6, 10]),
  gemmine: A('use', 0.8, [6, 10]),
  football: A('play', 1.1, [8, 14]),
  soccer: A('play', 1.1, [8, 14]),
  basketball: A('play', 1.1, [8, 14]),
  baseball: A('play', 1, [8, 14]),
  nerf: A('play', 1.2, [8, 14]),
  dojo: A('play', 0.9, [6, 12]),
  skatepark: A('play', 1.1, [8, 14]),
  junglegym: A('play', 1.1, [6, 12]),
};

/** Is it bedtime? `night` is 0 = noon … 1 = midnight (environment.nightAmount). */
export const BEDTIME = 0.62;
/** Sleepers get up once the night fades below this. */
export const WAKE = 0.38;

export interface Candidate {
  id: string;
  kind: string;
  /** Hops away on the room graph. */
  hops: number;
  /** Free activity slots there right now (Infinity = no limit). */
  free: number;
}

/**
 * Weighted pick of a destination room. At bedtime only beds count (a
 * resident with no free bed anywhere just keeps wandering).
 */
export function chooseDestination(
  candidates: Candidate[],
  bedtime: boolean,
  rand: () => number,
): { id: string; act: Activity } | null {
  const weighted: { c: Candidate; w: number; act: Activity }[] = [];
  for (const c of candidates) {
    const ka = KIND_ACTIVITY[c.kind];
    if (!ka || c.free <= 0) continue;
    if (bedtime !== (ka.act === 'sleep')) continue;
    const appeal = bedtime ? 1 : ka.weight;
    weighted.push({ c, w: appeal / (1 + c.hops * 0.35), act: ka.act });
  }
  const total = weighted.reduce((s, x) => s + x.w, 0);
  if (total <= 0) return null;
  let roll = rand() * total;
  for (const x of weighted) {
    roll -= x.w;
    if (roll <= 0) return { id: x.c.id, act: x.act };
  }
  const last = weighted[weighted.length - 1];
  return { id: last.c.id, act: last.act };
}

/** How long to spend on an activity in a room of this kind. */
export function activityTime(kind: string, rand: () => number): number {
  const [lo, hi] = KIND_ACTIVITY[kind]?.time ?? [3, 6];
  return lo + rand() * (hi - lo);
}

/** Hop counts from `from` to every node it can reach. */
export function hopsFrom(links: Map<string, string[]>, from: string): Map<string, number> {
  const hops = new Map<string, number>([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    for (const next of links.get(at) ?? []) {
      if (hops.has(next)) continue;
      hops.set(next, hops.get(at)! + 1);
      queue.push(next);
    }
  }
  return hops;
}

/** The neighbour of `from` on a shortest path to `to` (null if unreachable
 * or already there). */
export function nextHop(links: Map<string, string[]>, from: string, to: string): string | null {
  if (from === to) return null;
  const back = hopsFrom(links, to); // distances TO the goal
  if (!back.has(from)) return null;
  let best: string | null = null;
  for (const next of links.get(from) ?? []) {
    const d = back.get(next);
    if (d !== undefined && (best === null || d < back.get(best)!)) best = next;
  }
  return best;
}
