/**
 * The passage graph (pure, DOM-free, tested): which way residents can move
 * between modules. Built on the one shared rule (grid.seamPassable), plus
 * DIRECTION — a fireman pole only goes down.
 *
 * Ordinary modules are one node (their placement id). A pole is one node per
 * row (`poleNode`), because where you grab it matters: from row r you can
 * step off at r or slide to any row below, never back up.
 */
import { getDef } from './catalog';
import { allSeams, seamPassable, type PlacementSeam } from './grid';
import type { Placement } from './types';

export const POLE_KIND = 'firepole';

export const isPole = (p: Placement): boolean => getDef(p.defId)?.kind === POLE_KIND;

/** Node id of a pole's landing on grid row `row`. */
export const poleNode = (id: string, row: number): string => `${id}#${row}`;

/** A module's node on a given grid row (its only node, unless it's a pole). */
export const nodeAt = (p: Placement, row: number): string => (isPole(p) ? poleNode(p.id, row) : p.id);

/** All of a module's nodes, top → bottom. */
export function nodesOf(p: Placement): string[] {
  if (!isPole(p)) return [p.id];
  return Array.from({ length: getDef(p.defId)!.h }, (_, i) => poleNode(p.id, p.y + i));
}

export interface Passage {
  from: string;
  to: string;
  /** True: only from → to (sliding down a pole). */
  oneWay: boolean;
  /** The seam it goes through (none between a pole's own rows). */
  seam?: PlacementSeam;
}

/** Every way through the base, among non-decor placements. */
export function passages(rooms: Placement[]): Passage[] {
  const out: Passage[] = [];
  const byId = new Map(rooms.map((p) => [p.id, p]));
  for (const p of rooms) {
    const nodes = nodesOf(p);
    for (let i = 1; i < nodes.length; i++) out.push({ from: nodes[i - 1], to: nodes[i], oneWay: true });
  }
  for (const seam of allSeams(rooms)) {
    if (!seamPassable(seam, rooms)) continue;
    const a = byId.get(seam.aId)!;
    const b = byId.get(seam.bId)!;
    if (seam.orientation === 'vertical') {
      const row = seam.y + seam.len - 1; // the doorway's floor
      out.push({ from: nodeAt(a, row), to: nodeAt(b, row), oneWay: false, seam });
    } else {
      const [up, low] = a.y < b.y ? [a, b] : [b, a];
      out.push({ from: nodeAt(up, seam.y - 1), to: nodeAt(low, seam.y), oneWay: isPole(up) || isPole(low), seam });
    }
  }
  return out;
}

export type Links = Map<string, string[]>;

/** Adjacency lists forward (where can I go) and back (who can reach me). */
export function passageLinks(rooms: Placement[]): { out: Links; back: Links } {
  const out: Links = new Map();
  const back: Links = new Map();
  for (const p of rooms) for (const n of nodesOf(p)) out.set(n, []), back.set(n, []);
  const link = (a: string, b: string) => {
    out.get(a)!.push(b);
    back.get(b)!.push(a);
  };
  for (const e of passages(rooms)) {
    link(e.from, e.to);
    if (!e.oneWay) link(e.to, e.from);
  }
  return { out, back };
}

/** Every node reachable from `start` along `links` (including itself). */
export function flood(links: Links, start: string): Set<string> {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length > 0) {
    for (const next of links.get(stack.pop()!) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(next);
    }
  }
  return seen;
}

/** Nodes with a round trip to `start`: reachable from it AND able to return. */
export function roundTrip({ out, back }: { out: Links; back: Links }, start: string): Set<string> {
  const returns = flood(back, start);
  return new Set([...flood(out, start)].filter((n) => returns.has(n)));
}
