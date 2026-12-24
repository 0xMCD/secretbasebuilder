/**
 * Reachability + auto-connect route planning (pure, DOM-free, tested).
 *
 * "Reachable" uses the one shared passage rule (grid.seamPassable): side
 * doorways where floors line up, floors only open through vertical
 * connectors. The base's ANCHOR is the core shaft under the surface hatch
 * (core/coreShaft — every function here adds it to the placements itself),
 * or in an old save whose hatch column is built over, the room under the
 * hatch; a room is STRANDED when residents can't walk to it from the anchor
 * AND back. The return trip matters because fireman poles are one-way
 * (core/passages): a pole is a shortcut, never a room's only connection.
 *
 * planConnection finds the cheapest run of new connector pieces — hallways
 * along a floor, ladders/elevators up and down — that joins a stranded room
 * to the anchor's network, as ordinary placements.
 */
import { CONNECTOR_KINDS, getDef, VERTICAL_KINDS } from './catalog';
import { isCoreId, withCore } from './coreShaft';
import { canPlace, COLS, entranceTarget, GROUND_ROW, HATCH_COL, ROWS } from './grid';
import { flood, isPole, nodeAt, nodesOf, passageLinks, roundTrip } from './passages';
import type { DefId, Placement } from './types';

const isRoom = (p: Placement) => {
  const def = getDef(p.defId);
  return !!def && def.layer !== 'decor';
};

/** The room the base grows from: the core shaft / whatever is under the
 * hatch, else the first one built. */
export function anchorRoom(placements: Placement[]): Placement | null {
  const rooms = withCore(placements).filter(isRoom);
  return entranceTarget(rooms) ?? rooms[0] ?? null;
}

/** What's wrong with a module's access: residents can't get in, or (at the
 * bottom of a one-way fireman pole) can't get back out. */
export type AccessIssue = 'in' | 'out';

/** Every module residents can't come AND go from (decor excluded). */
export function accessIssues(placements: Placement[]): Map<string, AccessIssue> {
  const rooms = withCore(placements).filter(isRoom);
  const issues = new Map<string, AccessIssue>();
  const anchor = anchorRoom(rooms);
  if (!anchor) return issues;
  const links = passageLinks(rooms);
  const start = nodesOf(anchor)[0];
  const into = flood(links.out, start);
  const outOf = flood(links.back, start);
  for (const p of rooms) {
    if (isCoreId(p.id)) continue;
    const nodes = nodesOf(p); // a pole: in at any landing, out from the bottom
    if (!nodes.some((n) => into.has(n))) issues.set(p.id, 'in');
    else if (!outOf.has(nodes[nodes.length - 1])) issues.set(p.id, 'out');
  }
  return issues;
}

/** Ids of rooms residents can walk to from the anchor and back again. */
export function reachableIds(placements: Placement[]): Set<string> {
  const issues = accessIssues(placements);
  return new Set(withCore(placements).filter((p) => isRoom(p) && !issues.has(p.id)).map((p) => p.id));
}

/** Rooms without a round trip to the anchor (decor excluded). */
export function strandedIds(placements: Placement[]): string[] {
  return [...accessIssues(placements).keys()];
}

export interface PlannedPiece {
  defId: DefId;
  x: number;
  y: number;
}

// --- route search over empty cells ---

const H = 0; // hallway cell: walks sideways along its floor
const V = 1; // shaft cell: ladder/elevator, passes floors and sideways
const COST = [1, 1.35];
const TURN = 0.7;
/** Extra cost for passing through a floor/ceiling hatch instead of a side door:
 * routes should stand shafts BESIDE the rooms they serve. */
const HATCH = 1.6;

interface RoomBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vertical: boolean;
  /** One-way pole: only its side doors count as a real (two-way) link. */
  pole: boolean;
  nodeAt: (row: number) => string;
}

/**
 * Cheapest connector route from room `targetId` to the anchor's network, as
 * placements to add (hallway runs + ladder/elevator stacks), or null if there
 * is no route within `maxCells`. Returns [] if it's already reachable.
 */
export function planConnection(placements: Placement[], targetId: string, maxCells = Infinity, avoid: { x: number; y: number }[] = []): PlannedPiece[] | null {
  const rooms = withCore(placements).filter(isRoom);
  const target = rooms.find((p) => p.id === targetId);
  const anchor = anchorRoom(rooms);
  if (!target || !anchor) return null;
  const issue = accessIssues(placements).get(targetId);
  if (!issue) return [];
  // Join two groups of rooms that each already come and go freely. (A pole
  // that can be entered but not left is joined at its foot.)
  const links = passageLinks(rooms);
  const goalComp = roundTrip(links, nodesOf(anchor)[0]);
  const targetNodes = nodesOf(target);
  const targetNode = targetNodes[issue === 'out' ? targetNodes.length - 1 : 0];
  const startComp = roundTrip(links, targetNode);

  // occupancy: which room box covers each cell
  const occ: (RoomBox | null)[] = new Array(COLS * ROWS).fill(null);
  for (const p of rooms) {
    const def = getDef(p.defId)!;
    const box: RoomBox = { id: p.id, x: p.x, y: p.y, w: def.w, h: def.h, vertical: VERTICAL_KINDS.has(def.kind), pole: isPole(p), nodeAt: (row) => nodeAt(p, row) };
    for (let y = p.y; y < p.y + def.h; y++) for (let x = p.x; x < p.x + def.w; x++) occ[y * COLS + x] = box;
  }
  const inside = (x: number, y: number) => x >= 0 && x < COLS && y >= GROUND_ROW && y < ROWS;
  // nothing can be built in the hatch column: the core shaft owns it
  const empty = (x: number, y: number) => inside(x, y) && x !== HATCH_COL && occ[y * COLS + x] === null && !avoid.some((a) => a.x === x && a.y === y);
  const roomAt = (x: number, y: number) => (inside(x, y) ? occ[y * COLS + x] : null);

  /** Cheapest way a new piece of type t at (x,y) opens onto component `c`:
   * 0 by a side door, HATCH through a floor, Infinity if it doesn't. */
  const openCost = (x: number, y: number, t: number, c: Set<string>): number => {
    for (const dx of [-1, 1]) {
      const r = roomAt(x + dx, y);
      // side door: at that room's floor (its bottom row) — or any row of a shaft
      if (r && c.has(r.nodeAt(y)) && (r.vertical || y === r.y + r.h - 1)) return 0;
    }
    for (const dy of [-1, 1]) {
      const r = roomAt(x, y + dy);
      // through a floor: only if one side is a vertical connector
      if (r && !r.pole && c.has(r.id) && (t === V || r.vertical)) return HATCH;
    }
    return Infinity;
  };

  // Dijkstra over (cell, type)
  const N = COLS * ROWS * 2;
  const dist = new Float64Array(N).fill(Infinity);
  const steps = new Int32Array(N);
  const prev = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  const open: number[] = [];
  const key = (x: number, y: number, t: number) => (y * COLS + x) * 2 + t;
  const push = (k: number, d: number, from: number, n: number) => {
    if (d >= dist[k] || n > maxCells) return;
    dist[k] = d;
    prev[k] = from;
    steps[k] = n;
    open.push(k);
  };
  for (let y = GROUND_ROW; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!empty(x, y)) continue;
      for (const t of [H, V]) {
        const oc = openCost(x, y, t, startComp);
        if (oc < Infinity) push(key(x, y, t), COST[t] + oc, -1, 1);
      }
    }
  }
  let goal = -1;
  let goalCost = Infinity;
  while (open.length > 0) {
    // small graphs (≤ 2k nodes): a linear-scan priority queue is plenty
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[bi]]) bi = i;
    const k = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    if (done[k]) continue;
    done[k] = 1;
    const d = dist[k];
    if (d >= goalCost) break; // nothing cheaper left to find
    const t = k % 2;
    const cell = (k - t) / 2;
    const x = cell % COLS;
    const y = (cell - x) / COLS;
    const gc = openCost(x, y, t, goalComp);
    if (d + gc < goalCost) {
      goalCost = d + gc;
      goal = k;
    }
    const n = steps[k] + 1;
    // sideways: hallway↔hallway, hallway↔shaft (never two shafts side by side)
    for (const dx of [-1, 1]) {
      if (!empty(x + dx, y)) continue;
      push(key(x + dx, y, H), d + COST[H] + (t === V ? TURN : 0), k, n);
      if (t === H) push(key(x + dx, y, V), d + COST[V] + TURN, k, n);
    }
    // up/down: shaft↔shaft, or a hallway sitting on/under a shaft
    for (const dy of [-1, 1]) {
      if (!empty(x, y + dy)) continue;
      if (t === V) {
        push(key(x, y + dy, V), d + COST[V], k, n);
        push(key(x, y + dy, H), d + COST[H] + TURN + HATCH, k, n);
      } else {
        push(key(x, y + dy, V), d + COST[V] + TURN + HATCH, k, n);
      }
    }
  }
  if (goal < 0) return null;

  // walk back: cell → type (a cell seen twice becomes a shaft, which passes all)
  const cells = new Map<number, number>();
  for (let k = goal; k >= 0; k = prev[k]) {
    const t = k % 2;
    const cell = (k - t) / 2;
    cells.set(cell, Math.max(cells.get(cell) ?? 0, t));
  }
  const pieces = segment(cells);
  // safety net: every piece must fit, and the room must really be reachable
  let next = placements;
  for (const [i, pc] of pieces.entries()) {
    const def = getDef(pc.defId);
    if (!def || !canPlace(next, def, pc.x, pc.y)) return null;
    next = [...next, { id: `__plan${i}`, defId: pc.defId, theme: target.theme, x: pc.x, y: pc.y }];
  }
  const joined = roundTrip(passageLinks(withCore(next).filter(isRoom)), nodesOf(anchor)[0]);
  return joined.has(targetNode) ? pieces : null;
}

/** Route cells → placements: shaft runs become ladders (1–2 tall) or stacked
 * elevator segments (3+, one shaft/one car); hallway runs become 3/2/1-wide
 * hallway pieces. */
function segment(cells: Map<number, number>): PlannedPiece[] {
  const pieces: PlannedPiece[] = [];
  const at = (x: number, y: number) => cells.get(y * COLS + x);
  const used = new Set<number>();
  const sorted = [...cells.keys()].sort((a, b) => a - b);
  // vertical runs (column-major scan from each run's top)
  for (const cell of sorted) {
    if (cells.get(cell) !== V || used.has(cell)) continue;
    const x = cell % COLS;
    let y = (cell - x) / COLS;
    if (at(x, y - 1) === V) continue; // not the top of its run
    let k = 0;
    while (at(x, y + k) === V) used.add((y + k++) * COLS + x);
    if (k <= 2) {
      pieces.push({ defId: `ladder_1x${k}`, x, y });
      continue;
    }
    while (k > 0) {
      const h = k === 4 || k === 2 ? 2 : 3;
      pieces.push({ defId: `elevator_1x${h}`, x, y });
      y += h;
      k -= h;
    }
  }
  // horizontal runs (row-major: sorted order walks left → right)
  for (const cell of sorted) {
    if (cells.get(cell) !== H || used.has(cell)) continue;
    const x0 = cell % COLS;
    const y = (cell - x0) / COLS;
    if (at(x0 - 1, y) === H && !used.has(cell - 1)) continue;
    let k = 0;
    while (at(x0 + k, y) === H) used.add(y * COLS + x0 + k++);
    let x = x0;
    while (k > 0) {
      const w = Math.min(3, k);
      pieces.push({ defId: `hallway_${w}x1`, x, y });
      x += w;
      k -= w;
    }
  }
  return pieces;
}

/** Circulation pieces (hallways, stairs, ladders, elevators) aren't "rooms"
 * for counting purposes. */
export function isConnectorPlacement(p: Placement): boolean {
  const def = getDef(p.defId);
  return !!def && CONNECTOR_KINDS.has(def.kind);
}
