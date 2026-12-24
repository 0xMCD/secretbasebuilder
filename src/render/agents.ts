/**
 * Inhabitants: little ambient residents (some in spy suits) that wander the
 * base. They walk room floors, pass through the doorway seams, and climb the
 * hatches/shafts — the same connection graph the seam renderer draws is their
 * pathfinding map. Never saved: Creative derives them from placements (1 per ~2
 * rooms, max 16); Adventure has one, plus every newcomer who moved in.
 *
 * Once a room is built under the surface hatch, the entrance shaft links it
 * to a SURFACE node: residents climb up, stroll around outside, pop into the
 * building's front door for a while ('away'), and come back down.
 *
 * Resident life (P4.4): most errands have a PURPOSE (core/activities.ts
 * picks a room by what it's for; at night everyone heads for a bed). The
 * resident routes there hop by hop over the graph, claims a free slot on one
 * of the room's activity spots (painted furniture, see render/spots.ts) and
 * does the thing — sleeps, sits, watches, swims, bounces, plays, tinkers —
 * then picks the next errand. A pet store adopts a pet that tags along.
 *
 * GUESTS (P4.5: the inspector, a lost dog) share the graph and the way of
 * getting around, but follow an itinerary set by render/events.ts.
 */
import { ART_CELL, COLS, entranceTarget, placementRect } from '../core/grid';
import { flood, isPole, passages, poleNode, POLE_KIND } from '../core/passages';
import { getDef } from '../core/catalog';
import type { EnvironmentDef, Placement } from '../core/types';
import { getState } from '../core/store';
import { deliverGems, leaveGems, takeGems } from '../core/actions';
import { carryLoad, paysPerVisit } from '../core/economy';
import { choosePile, nearestVault } from '../core/hauling';
import { crewSize, getNewcomer } from '../core/newcomers';
import { drawKitBack, drawKitFront } from './looks';
import { drawBarrow, drawGem, dropGem, pileSpot, toPurse } from './gems';
import { SURFACE_FLOOR_Y, structureDoorX } from './environment';
import { SHAFT_X } from './entrance';
import { sfx } from '../audio/sound';
import { pixelText } from './procedural/kit';
import { isCoreId } from '../core/coreShaft';
import {
  activityTime, BEDTIME, chooseDestination, hopsFrom, KIND_ACTIVITY, nextHop, WAKE,
  type Activity, type Candidate, type EnterCost,
} from '../core/activities';
import { spotSlots, type Spot, type SpotKind } from './spots';
import { getSprite, peekSprite, variantForId } from './sprites';
import { callCar, carState, holdCar, shaftOf, syncElevators, topStop, updateElevators } from './elevators';

const STAND_OFF = 48; // wall + floor band: feet sit on the visible floor (= elevators.STAND_OFF)
const WALK_SPEED = 110; // world px/s
const CLIMB_SPEED = 120;
const SLIDE_SPEED = 400; // whoosh
const SLIDE_FUN = 0.3; // chance of dropping everything to ride a pole in this room
const MAX_AGENTS = 16;
const SURFACE = '__surface';

interface Door {
  x: number;
  toId: string;
  /** Floor line of the doorway — a shaft can have doors on several floors. */
  y: number;
}
interface Hatch {
  x: number;
  toId: string;
  /** Down a fireman pole: one-way, and fast. */
  slide?: boolean;
}
interface RoomNode {
  id: string;
  left: number;
  right: number;
  floorY: number;
  doors: Door[];
  hatches: Hatch[];
  /** Surface only: x of the building's front door residents can go inside. */
  houseDoor?: number;
  /** Module kind (or 'surface') — elevators ding when someone arrives. */
  kind: string;
  /** One landing of a fireman pole (each row is its own node: core/passages). */
  pole?: boolean;
  /** The placement behind a regular room (not shafts / the surface). */
  place?: Placement;
  /** Its activity spots in world px (resolved lazily from the sprite). */
  spots?: Spot[];
}

interface Agent {
  roomId: string;
  x: number;
  y: number;
  tx: number;
  mode: 'idle' | 'walk' | 'climb' | 'away' | 'wait' | 'board' | 'ride' | 'act' | 'slide';
  /** Errand: the room node being headed for (null = just wandering). */
  goal: string | null;
  /** What to do there / what's being done now (mode 'act'). */
  act: Activity | null;
  /** Walking to the spot; the activity starts on arrival. */
  pendingAct: boolean;
  /** Claimed spot slot (released when done). */
  claim: string | null;
  /** Where the body rests while acting: seat / mattress / water line / mat. */
  restY: number;
  /** Swim/play: the span to move within. */
  spanL: number;
  spanR: number;
  /** Bed blanket colour. */
  blanket: string;
  /** Facing while acting (beds: the pillow side). */
  face: 1 | -1;
  /** Elevator trip: feet line to ride to (climbToId = node on arrival). */
  rideToY: number;
  pendingDoor: Door | null;
  /** Walking to the building's front door to go inside. */
  pendingHouse: boolean;
  pendingHatch: Hatch | null;
  climbToY: number;
  climbToId: string;
  timer: number;
  dir: 1 | -1;
  phase: number;
  spy: boolean;
  shirt: string;
  pants: string;
  skin: string;
  /** A newcomer who moved in (or wants to): who, and how they look. */
  friend?: string;
  hair?: string;
  kit?: string;
  /** Gems in hand, and the carrying errand they're on (Adventure). */
  load: number;
  haul?: 'fetch' | 'deliver' | null;
  /** A brand-new room they're off to try out. */
  trying?: string | null;
  bubble?: { text: string; until: number } | null;
  /** Guests only (see Guest). */
  guest?: 'inspector' | 'dog' | 'newcomer';
}

/** A visitor with places to be (`stops`: placement ids, in order). */
export interface Guest extends Agent {
  guest: 'inspector' | 'dog' | 'newcomer';
  stops: string[];
  /** Stops already visited. */
  seen: string[];
  /** Dog: sitting on the lawn, waiting for someone kind. */
  lost: boolean;
  /** Walking off the edge of the lawn; `gone` once out of sight. */
  leaving: boolean;
  gone: boolean;
  coat: string;
  /** Newcomer: where on the lawn they wait. */
  stand?: number;
  bubble: { text: string; until: number } | null;
}
const isGuest = (a: Agent): a is Guest => a.guest !== undefined;
let guests: Guest[] = [];
/** Meteor shower: some residents head up to watch until then. */
let skyShowUntil = 0;
const watchesSky = (a: Agent): boolean => !a.guest && performance.now() < skyShowUntil && agents.indexOf(a) % 2 === 0;
/** Rescued dogs, pottering about the pet store. */
let kennel: Pet[] = [];

const SHIRTS = ['#e86a5a', '#3a8fd4', '#7fc95c', '#ffd166', '#ff8fdc', '#c9a5ff'];
const PANTS = ['#2e3f52', '#4d3826', '#3a5f2a', '#5c2951'];
const SKINS = ['#ffd9b3', '#e8b088', '#c98a5c', '#8a5a3b'];

let rooms = new Map<string, RoomNode>();
let agents: Agent[] = [];
let signature = '';
let base = '';
let forcedCrew: number | null = null;
/** Dev (?perf): try a base with this many residents. */
export function forceCrew(n: number | null): void {
  forcedCrew = n;
  signature = '';
}
let partyUntil = 0;
/** Undirected room links (doors + hatches) for errand routing. */
let links = new Map<string, string[]>();
/** The same, for someone who doesn't know about bookcase doors. */
let publicLinks = new Map<string, string[]>();
const linksFor = (a: Agent) => (a.guest === 'inspector' ? publicLinks : links);
/** Claimed spot slots: `${nodeId}:${spotIndex}:${slot}`. */
const claims = new Set<string>();
/** Pets adopted from pet stores (one per store, max 2). */
let pets: Pet[] = [];

interface Pet {
  owner: number; // index into agents
  cat: boolean;
  coat: string;
  x: number;
  y: number;
  dir: 1 | -1;
  phase: number;
  moving: boolean;
  pose: 'stand' | 'sit' | 'sleep' | 'carried' | 'hidden';
  scale?: number;
}

const DOG_COATS = ['#c98a4b', '#e8d3a8', '#6b4a2e', '#f2efe8'];
const CAT_COATS = ['#ff9f43', '#6f6f7a', '#f5f5f5', '#2b2b30'];
const PET_SPEED = 150; // a bit quicker than residents, so it catches up

/** Which painted spots serve each activity. */
const SPOT_FOR: Record<Activity, SpotKind[]> = {
  sleep: ['sleep'],
  sit: ['sit', 'watch'],
  watch: ['watch', 'sit'],
  swim: ['swim'],
  bounce: ['bounce'],
  use: [],
  play: [],
};

/** Disco time: every resident drops what they're doing and dances. */
export function startParty(seconds: number): void {
  partyUntil = performance.now() + seconds * 1000;
}

function buildGraph(placements: Placement[], env: EnvironmentDef): void {
  rooms = new Map();
  const walkable = placements.filter((p) => {
    const def = getDef(p.defId);
    return def && def.layer !== 'decor';
  });
  // Stacked elevator segments are ONE shaft: one node (named after the
  // shaft's bottom segment), so residents ride a single car through it.
  syncElevators(walkable);
  const node = (id: string) => shaftOf(id) ?? id;
  for (const p of walkable) {
    const rect = placementRect(p)!;
    if (isPole(p)) {
      for (let row = rect.y; row < rect.y + rect.h; row++) {
        const id = poleNode(p.id, row);
        rooms.set(id, {
          id,
          left: rect.x * ART_CELL + 40,
          right: (rect.x + rect.w) * ART_CELL - 40,
          floorY: (row + 1) * ART_CELL - STAND_OFF,
          doors: [],
          hatches: [],
          kind: POLE_KIND,
          pole: true,
        });
      }
      continue;
    }
    const id = node(p.id);
    const prev = rooms.get(id);
    const floorY = (rect.y + rect.h) * ART_CELL - STAND_OFF;
    if (prev) {
      prev.floorY = Math.max(prev.floorY, floorY);
      continue;
    }
    rooms.set(id, {
      id,
      left: rect.x * ART_CELL + 40,
      right: (rect.x + rect.w) * ART_CELL - 40,
      floorY,
      doors: [],
      hatches: [],
      kind: getDef(p.defId)!.kind,
      place: id === p.id ? p : undefined, // merged shafts aren't destinations
    });
  }
  // core/passages is the one shared rule: doorways only where both floors
  // meet the seam, floors only open at vertical connectors, poles only go down.
  for (const { from, to, oneWay, seam } of passages(walkable)) {
    const a = rooms.get(node(from));
    const b = rooms.get(node(to));
    if (!a || !b || a === b) continue;
    if (seam?.orientation === 'vertical') {
      const x = seam.x * ART_CELL;
      const y = (seam.y + seam.len) * ART_CELL - STAND_OFF;
      a.doors.push({ x, toId: b.id, y });
      b.doors.push({ x, toId: a.id, y });
    } else {
      const x = seam ? (seam.x + seam.len / 2) * ART_CELL : (a.left + a.right) / 2;
      a.hatches.push({ x, toId: b.id, slide: oneWay });
      if (!oneWay) b.hatches.push({ x, toId: a.id });
    }
  }
  // The entrance shaft: hatch ⇄ the first room built under it.
  const target = entranceTarget(walkable);
  const targetNode = target && rooms.get(node(target.id));
  if (targetNode) {
    const mid = (COLS * ART_CELL) / 2; // the structure stands mid-world
    const door = structureDoorX(env);
    rooms.set(SURFACE, {
      id: SURFACE,
      left: mid - ART_CELL * 2.5,
      right: mid + ART_CELL * 2.5,
      floorY: SURFACE_FLOOR_Y,
      doors: [],
      hatches: [{ x: SHAFT_X, toId: targetNode.id }],
      houseDoor: door ?? undefined,
      kind: 'surface',
    });
    targetNode.hatches.push({ x: SHAFT_X, toId: SURFACE });
  }
  const relink = () => {
    links = new Map();
    for (const r of rooms.values()) {
      links.set(r.id, [...new Set([...r.doors.map((d) => d.toId), ...r.hatches.map((h) => h.toId)])]);
    }
  };
  relink();
  // Nobody slides where they couldn't get back from (the player sees a
  // "No way out" tag there instead of residents piling up at the bottom).
  for (const r of rooms.values()) {
    r.hatches = r.hatches.filter((h) => !h.slide || flood(links, h.toId).has(r.id));
  }
  relink();
  const secret = (id: string) => rooms.get(id)?.kind === 'secretdoor';
  publicLinks = new Map([...links].filter(([id]) => !secret(id)).map(([id, to]) => [id, to.filter((n) => !secret(n))]));
}

// --- errands (P4.4) ---

/** Routing costs: a pole is quick, an elevator means waiting for the car. */
const enterCost: EnterCost = (id) => {
  const kind = rooms.get(id)?.kind;
  return kind === POLE_KIND ? 0.2 : kind === 'elevator' ? 1.6 : 1;
};

/** Somewhere to be born: not the lawn, the core shaft, a pole or a secret passage. */
const isHome = (r: RoomNode): boolean =>
  r.id !== SURFACE && !isCoreId(r.id) && !r.pole && r.kind !== 'secretdoor';

/** A room's activity spots in world px: from the sprite if it's painted
 * (generating it if `force`), else null = unknown yet. */
function roomSpots(room: RoomNode, force: boolean): Spot[] | null {
  if (room.spots) return room.spots;
  if (!room.place) return (room.spots = []);
  const def = getDef(room.place.defId)!;
  const variant = variantForId(room.place.id);
  const sprite = force ? getSprite(def, room.place.theme, variant) : peekSprite(def, room.place.theme, variant);
  if (!sprite) return null;
  const ox = room.place.x * ART_CELL;
  const oy = room.place.y * ART_CELL;
  room.spots = sprite.spots.map((sp) => ({ ...sp, x: sp.x + ox, y: sp.y + oy }));
  return room.spots;
}

/** Free slots for an activity in a room (Infinity: done anywhere on the floor). */
function freeSlots(room: RoomNode, act: Activity): number {
  const kinds = SPOT_FOR[act];
  if (kinds.length === 0) return Infinity;
  const spots = roomSpots(room, false);
  if (spots === null) return 1; // not painted yet: assume there's room
  let free = 0;
  let any = false;
  spots.forEach((sp, i) => {
    if (!kinds.includes(sp.kind)) return;
    any = true;
    for (let k = 0; k < spotSlots(sp); k++) if (!claims.has(`${room.id}:${i}:${k}`)) free++;
  });
  if (!any) return Infinity;
  // residents already on their way there count as taken
  for (const other of agents) if (other.goal === room.id && !other.claim && other.act === act) free--;
  return Math.max(0, free);
}

/** Adventure: rooms just built that nobody has tried yet. */
let unseen: string[] = [];

/** Is there a brand-new room this resident can get to? The first to notice goes. */
function pickUnseen(a: Agent, room: RoomNode): boolean {
  if (unseen.length === 0) return false;
  const reach = hopsFrom(links, room.id, enterCost);
  const id = unseen.find((u) => reach.has(u));
  if (!id) return false; // not connected yet: somebody goes once it is
  if (room.id === SURFACE) return true; // come back down first
  unseen = unseen.filter((u) => u !== id);
  a.goal = a.trying = id;
  a.act = KIND_ACTIVITY[rooms.get(id)!.kind].act;
  return true;
}

// --- carrying gems (Adventure) ---

const vaults = (): string[] => [...rooms.values()].filter((r) => r.place && r.kind === 'vault').map((r) => r.id);

/** Gems in hand go in the vault: up to the purse they fly. */
function bank(a: Agent): number {
  const n = deliverGems(a.load);
  a.load = 0;
  return n;
}

/** Start (or carry on) a carrying errand from here? Sets the goal. */
function planHaul(a: Agent, room: RoomNode, bedtime: boolean): boolean {
  const { mode, piles, tools } = getState();
  if (mode !== 'adventure' || a.trying) return false;
  if (a.load > 0) {
    if (a.haul === 'deliver' && a.goal) return true;
    const to = nearestVault(links, room.id, vaults(), enterCost);
    if (!to) {
      bank(a); // the vault got cut off meanwhile: never leave anyone stuck with a load
      return false;
    }
    a.goal = to.id;
    a.haul = 'deliver';
    return true;
  }
  if (a.haul === 'fetch' && a.goal && (piles[a.goal] ?? 0) > 0) return true;
  if (a.haul) a.haul = a.goal = null; // somebody else got there first
  if (a.goal) return false;
  if (bedtime && [...rooms.values()].some((r) => r.kind === 'bedroom' && freeSlots(r, 'sleep') > 0)) return false;
  const carry = carryLoad(tools);
  const reach = hopsFrom(links, room.id, enterCost);
  const all = vaults();
  const options = Object.entries(piles).flatMap(([id, n]) => {
    const there = reach.get(id);
    const home = there === undefined ? null : nearestVault(links, id, all, enterCost);
    if (there === undefined || !home) return [];
    const coming = agents.filter((o) => o !== a && o.haul === 'fetch' && o.goal === id).length;
    return [{ id, gems: Math.max(0, n - coming * carry), there, home: home.cost }];
  });
  const id = choosePile(options, carry, Math.random, agents.length);
  if (!id) return false;
  a.goal = id;
  a.haul = 'fetch';
  return true;
}

/** At the pile, or at the vault: walk up to it. */
function startHaul(a: Agent, room: RoomNode): boolean {
  if (!room.place) return false;
  a.tx = Math.min(room.right, Math.max(room.left, pileSpot(room.place).x + (Math.random() * 50 - 25)));
  a.restY = room.floorY;
  a.face = a.dir;
  a.act = 'use';
  a.pendingAct = true;
  return true;
}

function finishHaul(a: Agent, room: RoomNode, audible: boolean): void {
  if (a.haul === 'fetch') {
    a.load = takeGems(room.id, carryLoad(getState().tools));
  } else {
    const n = bank(a);
    if (n > 0) toPurse(n, a.x, a.y - 70);
    if (audible && n > 0) sfx.gemsIn();
  }
  a.haul = null;
}

/** Pick the next errand from where the resident stands. */
function pickGoal(a: Agent, room: RoomNode, bedtime: boolean): void {
  a.goal = null; // don't count ourselves as already headed somewhere
  const { mode, placements } = getState();
  const adventure = mode === 'adventure';
  const cands: Candidate[] = [];
  for (const [id, hops] of hopsFrom(links, room.id, enterCost)) {
    const r = rooms.get(id);
    const ka = r?.place && KIND_ACTIVITY[r.kind];
    if (!r || !ka) continue;
    const free = freeSlots(r, ka.act);
    // Adventure: rooms that pay nothing (vaults, mines) are a rare stroll
    const dull = adventure && paysPerVisit(placements, r.place!) === 0;
    if (dull && Math.random() < 0.7) continue;
    cands.push({ id, kind: r.kind, hops, free });
  }
  // no free bed at bedtime? stay up a while longer (night owl)
  const pick = chooseDestination(cands, bedtime, Math.random) ?? (bedtime ? chooseDestination(cands, false, Math.random) : null);
  a.goal = pick?.id ?? null;
  a.act = pick?.act ?? null;
}

/** The link out of `room` toward the errand's goal (door preferred on this floor). */
function linkToward(a: Agent, room: RoomNode): { door?: Door; hatch?: Hatch } | null {
  if (!a.goal) return null;
  const hop = nextHop(linksFor(a), room.id, a.goal, enterCost);
  if (!hop) return null;
  const doors = room.doors.filter((d) => d.toId === hop);
  if (doors.length > 0) {
    doors.sort((p, q) => Math.abs(p.y - a.y) - Math.abs(q.y - a.y) || Math.abs(p.x - a.x) - Math.abs(q.x - a.x));
    return { door: doors[0] };
  }
  const hatch = room.hatches.find((h) => h.toId === hop);
  return hatch ? { hatch } : null;
}

/** Arrived in the goal room: claim a slot and walk to it. False = nothing free. */
function startActivity(a: Agent, room: RoomNode): boolean {
  let act: Activity = a.act ?? KIND_ACTIVITY[room.kind]?.act ?? 'use';
  const kinds = SPOT_FOR[act];
  const spots = roomSpots(room, true)!;
  let claimed = false;
  if (kinds.length > 0) {
    let any = false;
    for (let i = 0; i < spots.length && !claimed; i++) {
      const sp = spots[i];
      if (!kinds.includes(sp.kind)) continue;
      any = true;
      const n = spotSlots(sp);
      for (let k = 0; k < n; k++) {
        const key = `${room.id}:${i}:${k}`;
        if (claims.has(key)) continue;
        claims.add(key);
        a.claim = key;
        const sw = sp.w / n;
        a.spanL = sp.x + sw * k;
        a.spanR = a.spanL + sw;
        a.tx = a.spanL + sw / 2;
        a.restY = sp.y;
        a.face = sp.kind === 'sit' && n > 1 && k % 2 === 1 ? -1 : sp.face; // couch-mates chat
        a.blanket = sp.color ?? a.shirt;
        claimed = true;
        break;
      }
    }
    if (!claimed && any) return false; // every seat taken
  }
  if (!claimed) {
    // no furniture for it (or final PNG art): do it on the floor
    if (act !== 'sleep' && act !== 'play') act = 'use';
    a.spanL = room.left;
    a.spanR = room.right;
    a.tx = room.left + Math.random() * (room.right - room.left);
    a.restY = room.floorY;
    a.face = Math.random() < 0.5 ? 1 : -1;
    a.blanket = a.shirt;
  }
  a.act = act;
  a.tx = Math.min(room.right, Math.max(room.left, a.tx));
  a.pendingAct = true;
  return true;
}

function beginAct(a: Agent, room: RoomNode): void {
  a.mode = 'act';
  a.dir = a.face;
  if (a.haul) {
    a.timer = 0.7; // scoop them up / tip them in
    return;
  }
  a.timer = a.act === 'sleep' ? Infinity : activityTime(room.kind, Math.random);
  if (a.act === 'play') a.tx = a.spanL + Math.random() * (a.spanR - a.spanL);
  if (isGuest(a)) {
    a.timer = 4.5; // a good look round, a note, next room
    say(a, ['HMM', 'OOH', 'WOW', 'HA'][Math.floor(Math.random() * 4)], 2.6);
  } else if (a.trying === room.id) {
    a.timer = 4; // a quick go, so a new room pays off right away
    say(a, ['WOW', 'YAY', 'COOL', 'OOH'][Math.floor(Math.random() * 4)], 2.6);
  }
  a.trying = null;
}

function endAct(a: Agent): void {
  if (isGuest(a) && a.stops[0] === a.roomId) a.seen.push(a.stops.shift()!);
  if (a.claim) claims.delete(a.claim);
  a.claim = null;
  a.goal = null;
  a.act = null;
  a.haul = null;
  a.pendingAct = false;
  a.mode = 'idle';
  a.timer = 0.3 + Math.random() * 1.2;
}

function spawnAgent(seedIndex: number): Agent {
  // born underground, in a real room (not the core shaft)
  const ids = [...rooms.values()].filter(isHome).map((r) => r.id);
  const room = rooms.get(ids[Math.floor(Math.random() * ids.length)])!;
  const spy = seedIndex % 3 === 0; // every third resident is on duty
  return {
    roomId: room.id,
    x: room.left + Math.random() * (room.right - room.left),
    y: room.floorY,
    tx: 0,
    mode: 'idle',
    load: 0,
    pendingDoor: null,
    pendingHouse: false,
    pendingHatch: null,
    climbToY: 0,
    climbToId: '',
    rideToY: 0,
    goal: null,
    act: null,
    pendingAct: false,
    claim: null,
    restY: 0,
    spanL: 0,
    spanR: 0,
    blanket: '#888',
    face: 1,
    timer: 0.5 + Math.random() * 2,
    dir: Math.random() < 0.5 ? 1 : -1,
    phase: Math.random() * 10,
    spy,
    shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
    pants: PANTS[Math.floor(Math.random() * PANTS.length)],
    skin: SKINS[Math.floor(Math.random() * SKINS.length)],
  };
}

// --- guests (P4.5) ---

/** Pops a word over a guest's head. */
export function say(g: Agent, text: string, seconds = 1.6): void {
  g.bubble = { text, until: performance.now() + seconds * 1000 };
}

/** Puts on a newcomer's own clothes. */
function dress<T extends Agent>(a: T, friend: string): T {
  const look = getNewcomer(friend)?.look;
  return Object.assign(a, { friend, spy: false }, look && { shirt: look.shirt, pants: look.pants, skin: look.skin, hair: look.hair, kit: look.kit });
}

/** A newcomer stops waiting and lives here from now on. First stop: `room`. */
export function settleIn(g: Guest, friend: string, room: string | null): void {
  removeGuest(g);
  const a = dress({ ...spawnAgent(1), roomId: g.roomId, x: g.x, y: g.y, dir: g.dir, phase: g.phase }, friend);
  if (room && rooms.has(room) && KIND_ACTIVITY[rooms.get(room)!.kind]) {
    a.goal = a.trying = room;
    a.act = KIND_ACTIVITY[rooms.get(room)!.kind].act;
  }
  agents.push(a);
}

/** Where a newcomer who moved in is right now. */
export function whereIs(friend: string): { x: number; y: number } | null {
  const a = agents.find((o) => o.friend === friend);
  if (!a) return null;
  say(a, 'HI!', 3);
  return { x: a.x, y: a.y };
}

const portraits = new Map<string, string>();
/** A newcomer's face, as an image. */
export function portraitURL(friend: string): string {
  let url = portraits.get(friend);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const c = canvas.getContext('2d')!;
    c.scale(4, 4);
    c.translate(24, 94); // head and shoulders
    drawFigure(c, dress({ dir: 1 } as Agent, friend), { legs: STILL_LEGS, arms: STILL_ARMS, body: STAND_BODY, head: STAND_HEAD });
    portraits.set(friend, (url = canvas.toDataURL()));
  }
  return url;
}

/** Someone new walks onto the lawn. Null if there's no way into the base. */
export function addGuest(role: Guest['guest'], stops: string[], look: { coat?: string; friend?: string; stand?: number; here?: boolean } = {}): Guest | null {
  const lawn = rooms.get(SURFACE);
  if (!lawn || agents.length === 0) return null;
  const x = lawn.right + ART_CELL * 2; // the open side of the lawn
  const g: Guest = {
    ...spawnAgent(1),
    roomId: SURFACE,
    x,
    y: lawn.floorY,
    mode: 'walk',
    tx: SHAFT_X + ART_CELL * (role === 'dog' ? 1.1 : 0.7),
    dir: -1,
    shirt: '#b8935a', // trench coat
    pants: '#5d4a33',
    skin: SKINS[0],
    guest: role,
    stops,
    seen: [],
    lost: role === 'dog',
    leaving: false,
    gone: false,
    coat: look.coat ?? '#c98a4b',
    bubble: null,
  };
  if (look.friend) dress(g, look.friend);
  if (look.stand !== undefined) {
    g.stand = g.tx = look.stand;
    if (look.here) Object.assign(g, { x: look.stand, mode: 'idle' }); // been waiting a while
  }
  guests.push(g);
  return g;
}

export function removeGuest(g: Guest): void {
  guests = guests.filter((x) => x !== g);
}

/** What a guest does each time they're between steps. */
function guestIdle(g: Guest, room: RoomNode): void {
  const go = (x: number) => {
    g.tx = x;
    g.dir = g.tx >= g.x ? 1 : -1;
    g.mode = 'walk';
  };
  if (g.leaving) {
    g.gone = true;
    return;
  }
  if (g.guest === 'newcomer') {
    // waits by the hatch, shuffling and waving
    const home = g.stand ?? SHAFT_X;
    if (Math.random() < 0.3) say(g, 'HI!', 2);
    g.timer = 2.5 + Math.random() * 4;
    if (Math.abs(g.x - home) > 40) go(home);
    else if (Math.random() < 0.4) go(home + (Math.random() - 0.5) * 44);
    else g.dir = Math.random() < 0.75 ? -1 : 1; // mostly looking at the hatch
    return;
  }
  if (g.lost) {
    // stays near the hatch, sniffing about
    say(g, '?', 9);
    g.timer = 3 + Math.random() * 3;
    if (Math.random() < 0.5) go(SHAFT_X + ART_CELL * (0.7 + Math.random() * 1.2));
    return;
  }
  while (g.stops.length > 0) {
    const stop = g.stops[0];
    if (stop === room.id) {
      if (g.guest === 'dog') {
        g.seen.push(g.stops.shift()!); // home!
        g.gone = true;
        return;
      }
      g.act = 'use';
      startActivity(g, room);
      go(g.tx);
      return;
    }
    g.goal = stop;
    const toward = rooms.has(stop) ? linkToward(g, room) : null;
    if (toward) {
      g.pendingDoor = toward.door ?? null;
      g.pendingHatch = toward.hatch ?? null;
      go((toward.door ?? toward.hatch)!.x);
      return;
    }
    g.stops.shift(); // removed or cut off meanwhile: skip it
  }
  g.goal = null;
  if (room.id === SURFACE) {
    g.leaving = true;
    go(room.right + ART_CELL * 3);
    return;
  }
  g.goal = SURFACE;
  const out = linkToward(g, room);
  if (!out) {
    g.gone = true; // walled in by a rebuild: they slip out unseen
    return;
  }
  g.pendingDoor = out.door ?? null;
  g.pendingHatch = out.hatch ?? null;
  go((out.door ?? out.hatch)!.x);
}

/** Meteor shower: wake half the residents and send them up to the lawn. */
export function startSkyShow(seconds: number): void {
  skyShowUntil = performance.now() + seconds * 1000;
  for (const a of agents) if (watchesSky(a) && a.mode === 'act') endAct(a);
}

/** Keeps the rescued dogs at home in the pet store. */
function updateKennel(coats: string[], dt: number): void {
  const store = coats.length > 0 ? [...rooms.values()].find((r) => r.kind === 'petstore') : undefined;
  if (!store) {
    kennel = [];
    return;
  }
  while (kennel.length < coats.length) {
    const x = store.left + Math.random() * (store.right - store.left);
    kennel.push({ owner: -1, cat: false, coat: coats[kennel.length], x, y: store.floorY, dir: 1, scale: 1.35, phase: Math.random() * 9, moving: false, pose: 'sit' });
  }
  kennel.length = coats.length;
  kennel.forEach((p, i) => {
    p.coat = coats[i];
    p.y = store.floorY;
    p.x = Math.min(store.right, Math.max(store.left, p.x));
    p.phase += dt * (p.moving ? 12 : 3);
    if (p.moving) {
      p.x += p.dir * 90 * dt;
      if (p.x <= store.left || p.x >= store.right) p.dir = p.x <= store.left ? 1 : -1;
      if (Math.random() < dt * 0.7) p.moving = false;
      p.pose = 'stand';
    } else if (Math.random() < dt * 0.35) {
      p.moving = true;
      p.dir = Math.random() < 0.5 ? 1 : -1;
    } else if (p.pose === 'stand') {
      p.pose = Math.random() < 0.3 ? 'sleep' : 'sit';
    }
  });
}

/** Rebuilds the graph when the base changes; keeps surviving agents in place. */
function sync(placements: Placement[], env: EnvironmentDef): void {
  const { mode, digSeed } = getState();
  if (base !== `${mode}/${digSeed}`) {
    base = `${mode}/${digSeed}`;
    for (const a of agents) a.load = 0; // another base: those gems were saved with the last one
  }
  const { friends } = getState();
  const sig = env.id + '|' + friends.length + '|' + placements.map((p) => `${p.id}:${p.defId}:${p.x},${p.y}`).join('|');
  if (sig === signature) return;
  signature = sig;
  const before = new Map([...rooms].map(([id, r]) => [id, `${r.left},${r.right},${r.floorY}`]));
  buildGraph(placements, env);
  claims.clear();
  // Adventure: a room that was just built is somewhere everybody wants to see
  const isNew = [...rooms.values()].filter((r) => r.place && KIND_ACTIVITY[r.kind] && !before.has(r.id)).map((r) => r.id);
  unseen = unseen.filter((id) => rooms.has(id));
  if (getState().mode !== 'adventure') unseen = [];
  else if (before.size > 0 && isNew.length === 1) unseen.push(isNew[0]);
  if (![...rooms.values()].some(isHome)) {
    for (const a of agents) bank(a);
    agents = []; // nothing built (at most the bare core shaft): nobody lives here yet
    for (const g of guests) g.gone = true;
    return;
  }
  for (const g of guests) {
    // new layout: start again from this room (or the lawn, if it's gone)
    const room = rooms.get(g.roomId) ?? rooms.get(SURFACE);
    if (!room) {
      g.gone = true;
      continue;
    }
    if (room.id !== SURFACE || g.roomId !== SURFACE) {
      g.x = room.id === g.roomId ? Math.min(room.right, Math.max(room.left, g.x)) : SHAFT_X;
      g.y = room.floorY;
    }
    Object.assign(g, {
      roomId: room.id, mode: 'idle', timer: 0.3, leaving: false,
      pendingDoor: null, pendingHatch: null, goal: null, act: null, pendingAct: false, claim: null,
    });
  }
  // Keep agents whose room survived; re-home the rest.
  agents = agents.map((a) => {
    const room = rooms.get(a.roomId);
    if (room && a.mode === 'act' && before.get(a.roomId) === `${room.left},${room.right},${room.floorY}`) {
      if (a.claim) claims.add(a.claim); // their room didn't change: carry on
      return a;
    }
    if (room) {
      // The graph was rebuilt: old door/hatch targets may be gone. Settle
      // everyone onto their room's floor and let them pick a new errand.
      a.pendingDoor = null;
      a.pendingHatch = null;
      a.pendingHouse = false;
      if (a.trying && rooms.has(a.trying)) unseen.push(a.trying); // set off again
      a.trying = null;
      a.haul = null;
      a.goal = null; // errands restart on the new layout
      a.act = null;
      a.pendingAct = false;
      a.claim = null;
      a.x = Math.min(room.right, Math.max(room.left, a.x));
      a.y = room.floorY;
      if (a.mode !== 'idle') {
        a.mode = 'idle';
        a.timer = 0.3 + Math.random();
      }
      return a;
    }
    bank(a);
    return a.friend ? dress(spawnAgent(1), a.friend) : spawnAgent(Math.floor(Math.random() * 3));
  });
  // Creative fills up with rooms; Adventure with the people who moved in
  const homes = [...rooms.values()].filter(isHome).length;
  const live = mode === 'adventure' ? friends : [];
  const want = forcedCrew ?? Math.min(MAX_AGENTS, mode === 'adventure' ? crewSize(friends) : Math.max(1, Math.round(homes / 2)));
  const others = agents.filter((a) => !a.friend);
  while (others.length < want - live.length) others.push(spawnAgent(others.length));
  const crew = [
    ...others.slice(0, Math.max(0, want - live.length)),
    ...live.map((id) => agents.find((a) => a.friend === id) ?? dress(spawnAgent(1), id)),
  ].slice(0, want);
  for (const a of agents) if (!crew.includes(a)) bank(a);
  agents = crew;
  // one pet per pet store (max 2), each adopted by a resident
  const stores = placements.filter((p) => getDef(p.defId)?.kind === 'petstore').length;
  const petCount = Math.min(2, stores, agents.length);
  pets = pets.filter((p) => p.owner < agents.length).slice(0, petCount);
  while (pets.length < petCount) {
    const owner = pets.length === 0 ? 0 : agents.length - 1;
    const cat = pets.length % 2 === 1;
    const coats = cat ? CAT_COATS : DOG_COATS;
    pets.push({
      owner,
      cat,
      coat: coats[Math.floor(Math.random() * coats.length)],
      x: agents[owner].x - 30,
      y: agents[owner].y,
      dir: 1,
      phase: 0,
      moving: false,
      pose: 'stand',
    });
  }
}

/** Pets trail their owner: underfoot while walking, carried up ladders,
 * along for elevator rides, curled at the foot of the bed, waiting poolside. */
function updatePets(dt: number): void {
  for (const p of pets) {
    const o = agents[p.owner];
    if (!o) continue;
    p.phase += dt * (p.moving ? 12 : 3);
    if (o.mode === 'away') {
      p.pose = 'hidden';
      p.x = o.x;
      p.y = o.y;
      continue;
    }
    if (o.mode === 'climb' || o.mode === 'slide') {
      p.pose = 'carried';
      p.x = o.x;
      p.y = o.y;
      continue;
    }
    const room = rooms.get(o.roomId);
    const floor = room?.floorY ?? o.y;
    let tx = o.x - o.dir * 34;
    let ty = o.y;
    let rest: Pet['pose'] = 'sit';
    if (o.mode === 'act') {
      if (o.act === 'sleep') {
        tx = o.x - o.face * 50; // at the foot of the bed
        ty = o.restY;
        rest = 'sleep';
      } else if (o.act === 'swim') {
        tx = room ? room.left + 16 : o.x; // waits on the dry deck
        ty = floor;
      } else if (o.act === 'play') {
        tx = o.x - o.dir * 40; // joins in
        ty = floor;
      } else {
        tx = o.x + 30;
        ty = floor;
      }
    }
    if (room) tx = Math.min(room.right + 20, Math.max(room.left - 20, tx));
    if (Math.abs(p.x - o.x) > 700 || Math.abs(p.y - ty) > 400) p.x = tx; // fell behind: catch up
    const d = tx - p.x;
    p.moving = Math.abs(d) > 4;
    if (p.moving) {
      p.dir = d > 0 ? 1 : -1;
      p.x += p.dir * Math.min(Math.abs(d), PET_SPEED * dt);
      p.pose = 'stand';
    } else {
      p.dir = o.x >= p.x ? 1 : -1;
      p.pose = rest;
    }
    p.y = ty;
  }
}

/** What the player can currently hear: the visible world rect + whether
 * they're zoomed in enough for footsteps. Off-screen residents stay quiet. */
export interface Listener {
  view: { x0: number; y0: number; x1: number; y1: number };
  footsteps: boolean;
}

/** Step into an elevator shaft at the agent's current height: wait for the
 * car and ride it to `toY`, arriving in node `toId`. */
function startRide(a: Agent, toY: number, toId: string): void {
  const key = shaftOf(a.roomId);
  if (!key) {
    a.mode = 'climb'; // no car (shouldn't happen): fall back to climbing
    a.climbToY = toY;
    a.climbToId = toId;
    return;
  }
  a.mode = 'wait';
  a.rideToY = toY;
  a.climbToId = toId;
  callCar(key, a.y);
}

/** Just arrived inside a shaft above its bottom floor: pick a landing (another
 * floor's doorway, or the bottom) and ride there. */
function rideOnward(a: Agent, room: RoomNode): void {
  const toward = linkToward(a, room);
  if (toward?.door) {
    a.pendingDoor = toward.door; // on an errand: ride to the right landing
    startRide(a, toward.door.y, room.id);
    return;
  }
  if (toward?.hatch) {
    if (rooms.get(toward.hatch.toId)!.floorY < a.y) {
      a.pendingHatch = toward.hatch; // out through the top of the shaft
      a.tx = toward.hatch.x;
      a.dir = a.tx >= a.x ? 1 : -1;
      a.mode = 'walk';
    } else {
      startRide(a, room.floorY, room.id);
    }
    return;
  }
  const others = room.doors.filter((d) => Math.abs(d.y - a.y) > 1);
  if (others.length > 0 && Math.random() < 0.75) {
    a.pendingDoor = others[Math.floor(Math.random() * others.length)];
    startRide(a, a.pendingDoor.y, room.id);
  } else {
    startRide(a, room.floorY, room.id);
  }
}

/** On a pole landing: carry on down, or step off here. An errand decides;
 * wanderers mostly ride it out. False = nothing to do but stand there. */
function poleOnward(a: Agent, landing: RoomNode): boolean {
  let { door, hatch }: { door?: Door; hatch?: Hatch } = linkToward(a, landing) ?? {};
  if (!door && !hatch) {
    const { doors, hatches } = landing;
    if (hatches.length > 0 && (doors.length === 0 || Math.random() < 0.7)) hatch = hatches[0];
    else if (doors.length > 0) door = doors[Math.floor(Math.random() * doors.length)];
    else return false;
  }
  a.pendingDoor = door ?? null;
  a.pendingHatch = door ? null : hatch!;
  a.tx = door ? door.x : hatch!.x;
  a.dir = a.tx >= a.x ? 1 : -1;
  a.mode = 'walk';
  if (!door && Math.abs(a.tx - a.x) < 1) goThroughHatch(a, hatch!); // already holding on
  return true;
}

/** Leave through a floor/ceiling hatch: climb, or slide if it's a pole. */
function goThroughHatch(a: Agent, hatch: Hatch): void {
  a.pendingHatch = null;
  const next = rooms.get(hatch.toId);
  if (!next) return;
  if (hatch.slide && !rooms.get(a.roomId)?.pole) sfx.slide(); // jumping on
  a.mode = hatch.slide ? 'slide' : 'climb';
  // going DOWN into a shaft stops at its head; the car does the rest
  const key = next.kind === 'elevator' ? shaftOf(next.id) : null;
  const head = key ? topStop(key) : null;
  a.climbToY = head !== null && next.floorY > a.y && head > a.y ? head : next.floorY;
  a.climbToId = next.id;
}

/** Arrived at a climb/ride destination: carry on with the pending errand. */
function arrive(a: Agent, audible: boolean): void {
  a.roomId = a.climbToId;
  const room = rooms.get(a.roomId);
  if (room?.kind === 'elevator' && audible) sfx.ding();
  if (room?.pole && poleOnward(a, room)) return;
  if (a.pendingHatch) {
    // rode up to the shaft head: now climb out through the hatch
    const next = rooms.get(a.pendingHatch.toId);
    a.pendingHatch = null;
    if (next) {
      a.mode = 'climb';
      a.climbToY = next.floorY;
      a.climbToId = next.id;
      return;
    }
  }
  if (a.pendingDoor) {
    a.mode = 'walk';
    a.tx = a.pendingDoor.x;
    a.dir = a.tx >= a.x ? 1 : -1;
  } else if (room?.kind === 'elevator' && Math.abs(a.y - room.floorY) > 1) {
    rideOnward(a, room); // climbed into the shaft head: catch the car down
  } else {
    a.mode = 'idle';
    a.timer = a.haul ? 0.1 : 0.4 + Math.random() * 1.5;
  }
}

/**
 * Steps every resident. `night` is the day/night clock (environment
 * nightAmount: 0 = noon … 1 = midnight) — it decides bedtime.
 */
export function updateAgents(
  placements: Placement[],
  dt: number,
  env: EnvironmentDef,
  night: number,
  listen?: Listener,
  dogCoats: string[] = [],
): void {
  sync(placements, env);
  updateKennel(dogCoats, dt);
  updateElevators(dt);
  const audible = (a: Agent) =>
    !!listen && a.x > listen.view.x0 && a.x < listen.view.x1 && a.y > listen.view.y0 && a.y < listen.view.y1;
  const party = performance.now() < partyUntil;
  const bedtime = night > BEDTIME;
  for (const a of guests.length > 0 ? [...agents, ...guests] : agents) {
    const room = rooms.get(a.roomId);
    if (!room) continue;
    const speed =
      a.mode === 'walk' || a.mode === 'board' ? 9
      : a.mode === 'climb' ? 6
      : a.mode === 'act' ? (a.act === 'play' ? 13 : a.act === 'bounce' ? 3.2 : a.act === 'swim' ? 4 : a.act === 'use' ? 5 : 1.5)
      : party ? 10 : 1.5;
    a.phase += dt * speed;
    if (party && a.mode === 'act' && !a.guest) endAct(a); // the disco wakes everyone up
    if (party && a.mode === 'idle' && !a.guest) a.timer = Math.max(a.timer, 0.5); // stay put and dance
    if (a.mode === 'away') {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.mode = 'idle'; // back out the front door
        a.timer = 0.6 + Math.random() * 1.5;
      }
    } else if (a.mode === 'idle') {
      a.timer -= dt;
      if (a.timer <= 0) {
        if (isGuest(a)) {
          guestIdle(a, room);
          continue;
        }
        const stargazer = watchesSky(a);
        if (stargazer && room.id === SURFACE) {
          // spread out along the lawn, then stand and look up
          a.timer = 1 + Math.random() * 2;
          if (Math.abs(a.x - SHAFT_X) > 60) continue;
          a.tx = SHAFT_X + (100 + Math.random() * 360) * (Math.random() < 0.5 ? -1 : 1);
          a.dir = a.tx >= a.x ? 1 : -1;
          a.mode = 'walk';
          continue;
        }
        if (stargazer) {
          a.goal = SURFACE;
          a.act = null;
        }
        const curious = !stargazer && !a.goal && a.load === 0 && pickUnseen(a, room);
        const hauling = !stargazer && planHaul(a, room, bedtime);
        // Errand weights: residents roam enough that a kid sees them use
        // doors, shafts and the entrance within a minute of watching.
        const roll = Math.random();
        const pickHatch = () => {
          a.pendingHatch = room.hatches[Math.floor(Math.random() * room.hatches.length)];
          a.tx = a.pendingHatch.x;
        };
        // Purposeful errand first (always at bedtime): route to a room that's
        // for something, or start the activity if this is the room.
        const tempted = !a.trying && !hauling && !bedtime && !room.pole && Math.random() < SLIDE_FUN;
        const slide = tempted ? room.hatches.find((h) => h.slide) : undefined;
        const poleDoor = tempted && !slide
          ? room.doors.find((d) => rooms.get(d.toId)?.hatches.some((h) => h.slide && rooms.get(h.toId)?.pole))
          : undefined;
        if (room.id !== SURFACE && !slide && !poleDoor && !a.goal && (bedtime || Math.random() < 0.65)) pickGoal(a, room, bedtime);
        let errand = false;
        if (slide || poleDoor) {
          a.goal = null; // a pole! whatever it was can wait
          a.act = null;
          a.pendingHatch = slide ?? null;
          a.pendingDoor = poleDoor ?? null;
          a.tx = (slide ?? poleDoor)!.x;
          errand = true;
        } else if (room.id !== SURFACE && a.goal) {
          if (a.goal === room.id) {
            errand = hauling ? startHaul(a, room) : startActivity(a, room);
          } else {
            const toward = linkToward(a, room);
            if (toward?.door) {
              a.pendingDoor = toward.door;
              a.tx = toward.door.x;
              errand = true;
            } else if (toward?.hatch) {
              a.pendingHatch = toward.hatch;
              a.tx = toward.hatch.x;
              errand = true;
            }
          }
          if (!errand) {
            a.goal = a.trying = a.haul = null; // can't get there (or it's full): wander instead
            a.act = null;
          }
        }
        if (errand) {
          // set above
        } else if (room.id === SURFACE) {
          if (room.hatches.length > 0 && (curious || hauling || (bedtime && roll < 0.8))) {
            pickHatch(); // getting late: head back down
          } else if (room.houseDoor !== undefined && roll < 0.4) {
            a.pendingHouse = true; // pop inside the building for a bit
            a.tx = room.houseDoor;
          } else if (roll < 0.7) {
            pickHatch(); // back down the shaft
          } else {
            a.tx = room.left + Math.random() * (room.right - room.left);
          }
        } else if (!bedtime && room.hatches.some((h) => h.toId === SURFACE) && roll < 0.2) {
          a.pendingHatch = room.hatches.find((h) => h.toId === SURFACE)!; // up to the surface
          a.tx = a.pendingHatch.x;
        } else if (roll < 0.5 && room.doors.length > 0) {
          a.pendingDoor = room.doors[Math.floor(Math.random() * room.doors.length)];
          a.tx = a.pendingDoor.x;
        } else if (roll < 0.72 && room.hatches.length > 0) {
          pickHatch();
        } else {
          a.tx = room.left + Math.random() * (room.right - room.left);
        }
        a.dir = a.tx >= a.x ? 1 : -1;
        a.mode = 'walk';
      }
    } else if (a.mode === 'walk') {
      a.x += WALK_SPEED * (a.guest === 'dog' ? 2 : a.guest ? 1.4 : 1) * dt * a.dir;
      if (listen?.footsteps && audible(a)) sfx.footstep();
      if ((a.dir === 1 && a.x >= a.tx) || (a.dir === -1 && a.x <= a.tx)) {
        a.x = a.tx;
        if (a.pendingAct) {
          a.pendingAct = false;
          beginAct(a, room);
          continue;
        }
        if (a.pendingHouse) {
          a.pendingHouse = false;
          a.mode = 'away';
          a.timer = 3 + Math.random() * 5;
          continue;
        }
        if (a.pendingDoor) {
          const door = a.pendingDoor;
          if (Math.abs(a.y - door.y) > 1) {
            // inside a shaft and the door is on another floor: ride/climb to
            // it first (pendingDoor stays set; arrival hands back to us)
            if (room.kind === 'elevator') {
              startRide(a, door.y, a.roomId);
            } else {
              a.mode = 'climb';
              a.climbToY = door.y;
              a.climbToId = a.roomId;
            }
            continue;
          }
          const next = rooms.get(door.toId);
          a.pendingDoor = null;
          if (next) {
            a.roomId = next.id;
            a.y = door.y;
            if (next.pole && poleOnward(a, next)) continue; // grab the pole
            if (Math.abs(next.floorY - door.y) > 1) {
              // stepped into a shaft above its bottom: ride/climb down
              a.x = Math.min(next.right, Math.max(next.left, a.x));
              if (next.kind === 'elevator') {
                rideOnward(a, next);
                continue;
              }
              a.mode = 'climb';
              a.climbToY = next.floorY;
              a.climbToId = next.id;
              continue;
            }
            if (next.kind === 'secretdoor') {
              // no loitering in a secret passage: straight out the other side
              const others = next.doors.filter((d) => d.toId !== room.id);
              const on = linkToward(a, next)?.door ?? others[Math.floor(Math.random() * others.length)];
              if (on) {
                a.pendingDoor = on;
                a.tx = on.x;
                a.dir = a.tx >= a.x ? 1 : -1;
                continue;
              }
            }
            // straight on with a load; otherwise wander in
            a.tx = a.haul ? Math.min(next.right, Math.max(next.left, a.x)) : next.left + Math.random() * (next.right - next.left);
            a.dir = a.tx >= a.x ? 1 : -1;
            continue; // keep walking into the new room next frame
          }
        } else if (a.pendingHatch) {
          const next = rooms.get(a.pendingHatch.toId);
          if (next && room.kind === 'elevator' && next.floorY < a.y - 1) {
            // hatch is up at the shaft head: ride the car up, then climb out
            const key = shaftOf(room.id);
            const head = key ? topStop(key) : null;
            if (head !== null && a.y - head > 1) {
              startRide(a, head, room.id); // pendingHatch stays set
              continue;
            }
          }
          if (next) {
            goThroughHatch(a, a.pendingHatch);
            continue;
          }
          a.pendingHatch = null;
        }
        a.mode = 'idle';
        a.timer = a.guest ? 0.25 : a.haul ? 0.1 : 0.8 + Math.random() * 3;
      }
    } else if (a.mode === 'climb' || a.mode === 'slide') {
      const dirY = a.climbToY > a.y ? 1 : -1;
      a.y += (a.mode === 'slide' ? SLIDE_SPEED : CLIMB_SPEED) * dt * dirY;
      if ((dirY === 1 && a.y >= a.climbToY) || (dirY === -1 && a.y <= a.climbToY)) {
        a.y = a.climbToY;
        arrive(a, audible(a));
      }
    } else if (a.mode === 'act') {
      if (a.act === 'sleep') {
        // sleep through the night; get up (staggered) once it fades
        if (night < WAKE) {
          if (a.timer === Infinity) a.timer = Math.random() * 3;
          a.timer -= dt;
        }
      } else {
        a.timer -= dt;
      }
      if (a.act === 'play') {
        // run drills across the court/field/park
        a.x += WALK_SPEED * 1.5 * dt * a.dir;
        if (listen?.footsteps && audible(a)) sfx.footstep();
        if ((a.dir === 1 && a.x >= a.tx) || (a.dir === -1 && a.x <= a.tx)) {
          a.x = a.tx;
          a.tx = a.spanL + Math.random() * (a.spanR - a.spanL);
          a.dir = a.tx >= a.x ? 1 : -1;
        }
      } else if (a.act === 'swim') {
        // laps within the lane
        a.x += 34 * dt * a.dir;
        if (a.x > a.spanR - 8) a.dir = -1;
        else if (a.x < a.spanL + 8) a.dir = 1;
      }
      if (a.timer <= 0) {
        const hauled = !!a.haul;
        if (hauled) finishHaul(a, room, audible(a));
        // that was fun! (Adventure: they leave gems behind)
        else if (!isGuest(a) && leaveGems(a.roomId) > 0) {
          dropGem(a.roomId, a.x, a.y - 60);
          if (audible(a)) sfx.gemDrop();
        }
        endAct(a);
        if (hauled) a.timer = 0.15;
      }
    } else if (a.mode === 'wait') {
      const key = shaftOf(a.roomId);
      const car = key ? carState(key) : null;
      if (!key || !car) {
        a.mode = 'idle';
        a.timer = 0.5;
      } else if (Math.abs(car.y - a.y) < 1 && car.open) {
        a.mode = 'board'; // step into the cab
        a.tx = car.cx + (Math.random() * 40 - 20);
        a.dir = a.tx >= a.x ? 1 : -1;
      } else {
        callCar(key, a.y);
      }
    } else if (a.mode === 'board') {
      const key = shaftOf(a.roomId);
      if (key) holdCar(key);
      a.x += WALK_SPEED * dt * a.dir;
      if ((a.dir === 1 && a.x >= a.tx) || (a.dir === -1 && a.x <= a.tx)) {
        a.x = a.tx;
        a.mode = 'ride';
        if (key) callCar(key, a.rideToY);
      }
    } else if (a.mode === 'ride') {
      const key = shaftOf(a.roomId);
      const car = key ? carState(key) : null;
      if (!car) {
        a.y = a.rideToY;
        arrive(a, false);
      } else {
        a.y = car.y;
        if (Math.abs(car.y - a.rideToY) < 1 && car.open) arrive(a, audible(a));
        else if (key) callCar(key, a.rideToY); // deduped; reopens if parked there
      }
    }
  }
  updatePets(dt);
}

/** Residents are drawn 25% larger than their 66px base design. */
const SCALE = 1.25;
type Part = [number, number, number, number]; // local rect: x, y (feet = 0), w, h

interface Pose {
  legs: Part[];
  arms: Part[];
  body: Part;
  head: Part;
  eyesClosed?: boolean;
  /** False nose, glasses and moustache: nothing to see here, inspector. */
  disguise?: boolean;
}

const STAND_BODY: Part = [-10, -46, 20, 26];
const STAND_HEAD: Part = [-8, -64, 16, 18];
const STILL_LEGS: Part[] = [[-8, -20, 7, 20], [1, -20, 7, 20]];
const STILL_ARMS: Part[] = [[-14, -44, 5, 18], [9, -44, 5, 18]];

/** One outlined pixel person at the current transform's origin (= feet). */
function drawFigure(c: CanvasRenderingContext2D, a: Agent, pose: Pose): void {
  const { legs, arms, body, head } = pose;
  c.save();
  c.scale(SCALE, SCALE);
  // outline pass: every part, expanded, in near-black
  c.fillStyle = 'rgba(16,20,26,0.92)';
  for (const [px, py, pw, ph] of [...legs, ...arms, body, head]) c.fillRect(px - 1.6, py - 1.6, pw + 3.2, ph + 3.2);
  const hair = a.hair ?? (a.spy ? '#14181d' : a.pants);
  if (a.kit) drawKitBack(c, a.kit, head[1], hair, a.dir);
  // fill pass
  const cloth = a.spy ? '#1c222b' : a.shirt;
  c.fillStyle = a.spy ? '#14181d' : a.pants;
  for (const [px, py, pw, ph] of legs) c.fillRect(px, py, pw, ph);
  c.fillStyle = '#2a2420'; // shoes
  for (const [px, py, pw, ph] of legs) c.fillRect(px - 1, py + ph - 3, pw + 2, 3);
  c.fillStyle = cloth;
  c.fillRect(...body);
  for (const [px, py, pw, ph] of arms) c.fillRect(px, py, pw, ph);
  c.fillStyle = a.skin; // hands
  for (const [px, py, pw, ph] of arms) c.fillRect(px, py + ph - 4, pw, 4);
  c.fillStyle = 'rgba(255,255,255,0.18)'; // lit side
  c.fillRect(body[0], body[1], 3, body[3]);
  if (a.spy) {
    c.fillStyle = '#e8eef5';
    c.fillRect(-2, body[1], 4, 10); // shirt V
    c.fillStyle = '#8e2f3c';
    c.fillRect(-1, body[1] + 2, 2, 12); // tie
  }
  const hy = head[1];
  c.fillStyle = a.skin;
  c.fillRect(...head);
  c.fillStyle = hair;
  c.fillRect(-8, hy, 16, 5);
  c.fillRect(a.dir === 1 ? -8 : 5, hy + 4, 3, 4); // hair falls behind the face
  const look = a.dir === 1 ? 2 : 0;
  if (pose.eyesClosed) {
    c.fillStyle = '#14181d';
    c.fillRect(-5 + look, hy + 9, 3, 1); // closed eyes
    c.fillRect(2 + look, hy + 9, 3, 1);
  } else if (a.spy) {
    c.fillStyle = '#14181d';
    c.fillRect(-8, hy + 7, 16, 5); // shades
    c.fillStyle = '#38e1ff';
    c.fillRect(-6, hy + 8, 4, 2);
    c.fillRect(2, hy + 8, 4, 2);
  } else {
    c.fillStyle = '#14181d';
    c.fillRect(-5 + look, hy + 7, 2, 3); // eyes
    c.fillRect(2 + look, hy + 7, 2, 3);
  }
  if (pose.disguise) {
    c.fillStyle = '#ff9d8a';
    c.fillRect(a.dir === 1 ? 2 : -6, hy + 8, 4, 5); // big rubber nose
    c.fillStyle = '#3a2418';
    c.fillRect(-7 + look, hy + 12, 12, 3); // moustache
    c.fillRect(-7, hy + 4, 5, 2); // bushy eyebrows
    c.fillRect(2, hy + 4, 5, 2);
  }
  if (a.kit) drawKitFront(c, a.kit, hy, hair, a.dir, look);
  if (a.guest === 'inspector') drawInspectorKit(c, a, hy);
  if (!a.spy || pose.eyesClosed) {
    c.fillStyle = 'rgba(232,106,90,0.45)';
    c.fillRect(-6 + look, hy + 12, 3, 2); // rosy cheeks
    c.fillRect(4 + look, hy + 12, 3, 2);
  }
  c.restore();
}

/** Hat, moustache, belted trench coat and an official clipboard. */
function drawInspectorKit(c: CanvasRenderingContext2D, a: Agent, hy: number): void {
  c.fillStyle = 'rgba(16,20,26,0.92)';
  c.fillRect(-14.6, hy - 2.6, 29.2, 7.2); // hat outline
  c.fillRect(-10.6, hy - 11.6, 21.2, 11);
  c.fillRect(-12.6, -21, 25.2, 13.6); // coat tails outline
  c.fillStyle = '#7a5c36';
  c.fillRect(-13, hy - 1, 26, 4);
  c.fillRect(-9, hy - 10, 18, 9);
  c.fillStyle = '#3a2a1a';
  c.fillRect(-9, hy - 3, 18, 2.5); // hat band
  c.fillStyle = a.shirt;
  c.fillRect(-11, -20, 22, 11);
  c.fillStyle = 'rgba(0,0,0,0.22)';
  c.fillRect(-1, -44, 2, 35); // coat front
  c.fillStyle = '#5d4226';
  c.fillRect(-10, -25, 20, 4); // belt
  c.fillStyle = '#f5c542';
  c.fillRect(-2, -25, 4, 4);
  c.fillStyle = '#4a3524';
  c.fillRect(a.dir === 1 ? -3 : -7, hy + 12, 10, 3); // moustache
  // clipboard: up in front while taking notes, tucked under an arm otherwise
  const noting = a.mode === 'act';
  const bx = noting ? (a.dir === 1 ? 12 : -24) : a.dir === 1 ? -20 : 8;
  const by = noting ? -52 : -36;
  c.fillStyle = 'rgba(16,20,26,0.92)';
  c.fillRect(bx - 1.6, by - 1.6, 15.2, 19.2);
  c.fillStyle = '#8a5f3c';
  c.fillRect(bx, by, 12, 16);
  c.fillStyle = '#f7f3e6';
  c.fillRect(bx + 1.5, by + 3, 9, 11.5);
  c.fillStyle = '#9aa5b1';
  c.fillRect(bx + 3.5, by, 5, 3);
  c.fillRect(bx + 3, by + 5.5, 6, 1);
  c.fillRect(bx + 3, by + 8, 5, 1);
  if (noting && Math.sin(a.phase * 2) > 0) c.fillRect(bx + 3, by + 10.5, 6, 1);
}

/** Speech bubble with one pixel word, over (x, y) = top of the head. */
function drawBubble(c: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  const px = 5;
  const w = text.length * 4 * px - px + 24;
  const h = 5 * px + 20;
  const bx = Math.round(x - w / 2);
  const by = Math.round(y - h - 14);
  c.fillStyle = 'rgba(16,20,26,0.92)';
  c.fillRect(bx - 3, by + 1, w + 6, h - 2);
  c.fillRect(bx + 1, by - 3, w - 2, h + 6);
  c.fillRect(x - 7, by + h, 14, 9);
  c.fillRect(x - 4, by + h + 9, 8, 5);
  c.fillStyle = '#ffffff';
  c.fillRect(bx, by, w, h);
  c.fillRect(x - 4, by + h, 8, 7);
  if (text === '?') {
    c.fillStyle = '#1b2430';
    for (const [dx, dy, dw, dh] of [[-1.5, 0, 3, 1], [0.5, 1, 1, 1], [-0.5, 2, 1, 1], [-0.5, 4, 1, 1]]) {
      c.fillRect(x + dx * px, by + 10 + dy * px, dw * px, dh * px);
    }
    return;
  }
  if (text === '<3') {
    c.fillStyle = '#ff5d7a';
    for (const [dx, dy, dw, dh] of [[-2.5, 0, 2, 1], [0.5, 0, 2, 1], [-3.5, 1, 7, 1], [-2.5, 2, 5, 1], [-1.5, 3, 3, 1], [-0.5, 4, 1, 1]]) {
      c.fillRect(x + dx * px, by + 10 + dy * px, dw * px, dh * px);
    }
    return;
  }
  pixelText(c, '#1b2430', text, bx + 12, by + 10, px);
}

/** A pixel "Z" (sleep bubble) of size s at (x, y). */
function zee(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const t = Math.max(2, Math.round(s / 4));
  c.fillRect(x, y, s, t);
  c.fillRect(x, y + s - t, s, t);
  for (let i = 1; i < 3; i++) c.fillRect(x + s - t - (i * (s - t)) / 3, y + (i * (s - t)) / 3, t, t);
}

/** Tucked into bed: lying on the mattress under the blanket, Zzz rising. */
function drawSleeper(c: CanvasRenderingContext2D, a: Agent, now: number): void {
  const x = Math.round(a.x);
  const y = Math.round(a.restY);
  const f = a.face; // the pillow side
  c.save();
  c.translate(x - f * 40, y - 18); // feet end; the head lies toward f
  c.rotate(f === -1 ? -Math.PI / 2 : Math.PI / 2);
  drawFigure(c, a, { legs: STILL_LEGS, arms: STILL_ARMS, body: STAND_BODY, head: STAND_HEAD, eyesClosed: true });
  c.restore();
  // blanket from the shoulders to past the toes
  const bx0 = f === -1 ? x - 12 : x - 46;
  c.fillStyle = 'rgba(16,20,26,0.92)';
  c.fillRect(bx0 - 2, y - 38, 60, 38);
  c.fillStyle = a.blanket;
  c.fillRect(bx0, y - 36, 56, 34);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(bx0, y - 36, 56, 4);
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.fillRect(bx0, y - 10, 56, 8);
  // Zzz drifting up from the head
  const hx = x + f * 30;
  for (let i = 0; i < 3; i++) {
    const t = (now / 2400 + i / 3 + (a.phase % 1)) % 1;
    const sz = Math.round(7 + t * 7);
    c.globalAlpha = Math.min(1, (1 - t) * 1.6);
    const zx = Math.round(hx + f * (6 + t * 16) - sz / 2);
    const zy = Math.round(y - 52 - t * 46);
    c.fillStyle = 'rgba(16,20,26,0.8)';
    zee(c, zx + 2, zy + 2, sz);
    c.fillStyle = '#e8eef5';
    zee(c, zx, zy, sz);
  }
  c.globalAlpha = 1;
}

/** Draws all agents in ART_CELL world space: outlined pixel people with a
 * two-frame walk and a pose per activity, so they read at any zoom. */
export function drawAgents(c: CanvasRenderingContext2D): void {
  const party = performance.now() < partyUntil;
  const now = performance.now();
  const inspected = new Set(guests.filter((g) => g.guest === 'inspector' && g.roomId !== SURFACE).map((g) => g.roomId));
  for (const a of guests.length > 0 ? [...agents, ...guests] : agents) {
    if (a.mode === 'away') continue; // inside the building
    if (a.guest === 'dog') continue; // drawn with the pets
    const acting = a.mode === 'act' ? a.act : null;
    if (acting === 'sleep') {
      drawSleeper(c, a, now);
      continue;
    }
    const gazing = a.mode === 'idle' && a.roomId === SURFACE && watchesSky(a);
    const dancing = party && !a.guest && a.mode !== 'climb' && a.mode !== 'slide';
    const bounce = dancing ? Math.abs(Math.sin(a.phase * 1.6)) * 9 : 0;
    const step = Math.floor(a.phase / 1.6) % 2; // 2-frame walk/climb cycle
    const walking = a.mode === 'walk' || a.mode === 'board' || acting === 'play';
    const x = Math.round(a.mode === 'slide' ? a.x - a.dir * 17 : a.x); // beside the pole, arms round it
    let feet = Math.round(a.y - bounce);
    let shadowY: number | null = Math.round(a.y);
    let shadowW = 30;
    let waterY: number | null = null;
    let pose: Pose = { legs: STILL_LEGS, arms: STILL_ARMS, body: STAND_BODY, head: STAND_HEAD };

    if (acting === 'sit' || acting === 'watch') {
      // seated, side on (origin = seat line): thighs forward, shins down
      feet = Math.round(a.restY);
      shadowY = null;
      const m = (p: Part): Part => (a.dir === 1 ? p : [-p[0] - p[2], p[1], p[2], p[3]]);
      pose = {
        legs: [m([-2, -7, 18, 7]), m([10, -7, 7, 18])],
        arms: [m([-12, -24, 5, 16]), m([4, -22, 12, 5])], // one hand in the lap
        body: m([-10, -26, 18, 26]),
        head: m([-8, -44, 16, 18]),
      };
    } else if (acting === 'swim') {
      // treading water: only head + shoulders above the line, arms stroking
      waterY = Math.round(a.restY);
      feet = waterY + 34;
      shadowY = null;
      pose.arms = step === 0 ? [[-14, -62, 5, 16], [9, -40, 5, 14]] : [[-14, -40, 5, 14], [9, -62, 5, 16]];
    } else if (acting === 'bounce') {
      const lift = Math.abs(Math.sin(a.phase)) * 80;
      feet = Math.round(a.restY - lift);
      shadowY = Math.round(a.restY);
      shadowW = Math.round(30 - lift * 0.2);
      pose.arms = lift > 24 ? [[-15, -64, 5, 18], [10, -64, 5, 18]] : STILL_ARMS;
      pose.legs = lift > 40 ? [[-8, -24, 7, 16], [1, -24, 7, 16]] : STILL_LEGS; // knees tucked
    } else if (acting === 'use') {
      // busy hands: tinkering with whatever the room has
      const up = Math.sin(a.phase * 2) > 0;
      pose.arms = a.dir === 1
        ? [[-14, -44, 5, 18], [9, up ? -46 : -42, 14, 5]]
        : [[-19, up ? -46 : -42, 14, 5], [9, -44, 5, 18]];
    } else if (walking) {
      pose.legs = step === 0 ? [[-10, -20, 7, 20], [2, -22, 7, 20]] : [[-7, -22, 7, 20], [-1, -20, 7, 20]];
      pose.arms = step === 0 ? [[-14, -46, 5, 18], [9, -42, 5, 18]] : [[-14, -42, 5, 18], [9, -46, 5, 18]];
    } else if (a.mode === 'slide') {
      // hugging the pole, legs wrapped round, whoosh lines above
      const m = (p: Part): Part => (a.dir === 1 ? p : [-p[0] - p[2], p[1], p[2], p[3]]);
      pose.arms = [m([2, -54, 15, 5]), m([2, -42, 15, 5])];
      pose.legs = [m([-6, -22, 7, 18]), m([2, -20, 12, 7])];
      shadowY = null;
      c.fillStyle = 'rgba(255,255,255,0.45)';
      for (const [dx, len] of [[-20, 34], [-2, 50], [16, 30]]) c.fillRect(x + dx, feet - 100 - len, 4, len);
    } else if (a.mode === 'climb') {
      pose.legs = step === 0 ? [[-8, -24, 7, 20], [1, -20, 7, 20]] : [[-8, -20, 7, 20], [1, -24, 7, 20]];
      pose.arms = step === 0 ? [[-14, -60, 5, 16], [9, -56, 5, 16]] : [[-14, -56, 5, 16], [9, -60, 5, 16]];
    } else if (gazing) {
      // look at that one!
      pose.head = [-8, -65, 16, 18];
      if (Math.sin(a.phase * 0.7) > 0) pose.arms = a.dir === 1 ? [[-14, -44, 5, 18], [9, -62, 5, 20]] : [[-14, -62, 5, 20], [9, -44, 5, 18]];
    } else if (dancing) {
      const wave = Math.sin(a.phase * 1.6) > 0;
      pose.arms = [[-14, wave ? -60 : -44, 5, 16], [9, wave ? -44 : -60, 5, 16]];
    }

    const barrow = (a.haul || a.load > 0) && getState().tools.includes('wheelbarrow') && a.mode !== 'climb' && a.mode !== 'slide';
    if (barrow) pose.arms = a.dir === 1 ? [[-6, -42, 16, 5], [2, -38, 16, 5]] : [[-10, -42, 16, 5], [-18, -38, 16, 5]];
    else if (a.load > 0) pose.arms = [[-15, -66, 5, 20], [10, -66, 5, 20]]; // held up high
    pose.disguise = a.spy && inspected.has(a.roomId);
    if (shadowY !== null) {
      c.fillStyle = 'rgba(0,0,0,0.22)';
      c.fillRect(x - shadowW / 2, shadowY - 3, shadowW, 4); // ground shadow
    }
    c.save();
    if (waterY !== null) {
      c.beginPath();
      c.rect(x - 60, waterY - 140, 120, 140); // the rest is under water
      c.clip();
    }
    c.translate(x, feet);
    drawFigure(c, a, pose);
    c.restore();
    if (barrow) drawBarrow(c, x, feet, a.dir, a.load);
    else if (a.load > 0) {
      for (const [dx, dy] of [[-15, 0], [15, 0], [0, -21]].slice(0, a.load > 2 ? 3 : a.load)) drawGem(c, x + dx, feet - 118 + dy, 0.95);
    }
    if (waterY !== null) {
      // ripples around the swimmer
      const wob = Math.sin(a.phase * 2) * 3;
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.fillRect(x - 24 + wob, waterY - 2, 14, 3);
      c.fillRect(x + 10 - wob, waterY - 2, 14, 3);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(x - a.dir * 40, waterY, 18, 2); // wake
    }
  }
  for (const p of pets) drawPet(c, p, now);
  for (const p of kennel) drawPet(c, p, now);
  for (const g of guests) {
    if (g.guest === 'dog') {
      const moving = g.mode === 'walk' || g.mode === 'board' || g.mode === 'climb';
      drawPet(c, { ...g, owner: -1, cat: false, moving, scale: 1.35, pose: moving || g.mode === 'slide' ? 'stand' : 'sit' }, now);
    }
    if (g.bubble && now < g.bubble.until) drawBubble(c, g.bubble.text, Math.round(g.x), g.y - (g.guest === 'dog' ? 54 : 104));
  }
  for (const a of agents) {
    if (a.bubble && now < a.bubble.until) drawBubble(c, a.bubble.text, Math.round(a.x), a.y - 104);
  }
}

type ColoredPart = [number, number, number, number, string];

/** A side-view dog or cat (faces right in local space; mirrored by dir). */
function drawPet(c: CanvasRenderingContext2D, p: Pet, now: number): void {
  if (p.pose === 'hidden') return;
  const owner = agents[p.owner];
  let x = Math.round(p.x);
  let y = Math.round(p.y);
  if (p.pose === 'carried' && owner) {
    x = Math.round(owner.x + owner.dir * 4); // tucked under an arm
    y = Math.round(owner.y - 40);
  }
  const coat = p.coat;
  const dark = 'rgba(0,0,0,0.35)';
  const step = Math.floor(p.phase / 1.6) % 2;
  const wag = Math.sin(p.phase * 3) > 0 ? -1 : 1;
  let parts: ColoredPart[];
  if (p.pose === 'sleep') {
    parts = [
      [-12, -10, 24, 10, coat], // curled up
      [6, -12, 10, 8, coat],
      [-12, -3, 22, 3, dark], // tail wrapped round
      [10, -9, 3, 1, '#14181d'], // closed eye
    ];
  } else if (p.cat) {
    const legs: ColoredPart[] = p.moving
      ? [[-10, step ? -7 : -6, 3, step ? 7 : 6, coat], [-5, -7, 3, 7, coat], [4, -7, 3, 7, coat], [8, step ? -6 : -7, 3, step ? 6 : 7, coat]]
      : [[-9, -7, 3, 7, coat], [6, -7, 3, 7, coat]];
    parts = [
      ...legs,
      [-12, -15, 22, 8, coat], // body
      [-15, p.pose === 'sit' ? -26 : -28, 3, 14, coat], // tail up
      [-15 + (wag > 0 ? 0 : 1), p.pose === 'sit' ? -28 : -30, 6, 3, coat], // tail tip
      [8, -23, 11, 10, coat], // head
      [9, -26, 3, 3, coat], // ears
      [15, -26, 3, 3, coat],
      [15, -20, 2, 2, '#7fc95c'], // eye
      [18, -17, 2, 1, '#ff8fdc'], // nose
    ];
  } else {
    const legs: ColoredPart[] = p.moving
      ? [[-12, step ? -8 : -7, 4, step ? 8 : 7, coat], [-6, -8, 4, 8, coat], [4, -8, 4, 8, coat], [9, step ? -7 : -8, 4, step ? 7 : 8, coat]]
      : p.pose === 'sit'
        ? [[-10, -6, 6, 6, coat], [6, -10, 4, 10, coat]]
        : [[-12, -8, 4, 8, coat], [9, -8, 4, 8, coat]];
    const sitting = p.pose === 'sit';
    parts = [
      ...legs,
      sitting ? [-10, -18, 18, 12, coat] : [-14, -18, 28, 10, coat], // body
      sitting ? [-15, -8 + wag, 6, 3, coat] : [-19, -20 + wag * 2, 6, 3, coat], // wagging tail
      [sitting ? 4 : 10, sitting ? -28 : -26, 12, 11, coat], // head
      [sitting ? 14 : 20, sitting ? -23 : -21, 5, 5, coat], // snout
      [sitting ? 5 : 11, sitting ? -29 : -27, 4, 9, dark], // floppy ear
      [sitting ? 11 : 17, sitting ? -25 : -23, 2, 2, '#14181d'], // eye
      [sitting ? 18 : 24, sitting ? -23 : -21, 2, 2, '#14181d'], // nose
    ];
  }
  if (p.pose !== 'carried') {
    c.fillStyle = 'rgba(0,0,0,0.2)';
    c.fillRect(x - 14, y - 2, 28, 3);
  }
  c.save();
  c.translate(x, y);
  const k = SCALE * (p.scale ?? 1);
  c.scale(p.dir * k, k);
  c.fillStyle = 'rgba(16,20,26,0.92)';
  for (const [px, py, pw, ph] of parts) c.fillRect(px - 1.4, py - 1.4, pw + 2.8, ph + 2.8);
  for (const [px, py, pw, ph, col] of parts) {
    c.fillStyle = col === dark ? coat : col;
    c.fillRect(px, py, pw, ph);
    if (col === dark) {
      c.fillStyle = dark;
      c.fillRect(px, py, pw, ph);
    }
  }
  c.restore();
  if (p.pose === 'sleep') {
    const t = (now / 2600 + p.phase) % 1;
    c.globalAlpha = 1 - t;
    c.fillStyle = '#e8eef5';
    zee(c, Math.round(x + p.dir * 10), Math.round(y - 22 - t * 26), 6);
    c.globalAlpha = 1;
  }
}

/** Is anyone in, right by, or about to enter this bookcase door? */
export function secretDoorInUse(id: string): boolean {
  const room = rooms.get(id);
  if (!room) return false;
  const near = ART_CELL * 0.55;
  const inside = (x: number) => x > room.left - near && x < room.right + near;
  return (
    agents.some((a) => {
      if (a.roomId === id) return true;
      if (Math.abs(a.y - room.floorY) > 4 || !inside(a.x) || a.mode !== 'walk') return false;
      // coming in, or just out and still walking away
      return a.pendingDoor?.toId === id || Math.sign(a.x - (room.left + room.right) / 2) === a.dir;
    }) || pets.some((p) => Math.abs(p.y - room.floorY) < 4 && p.x > room.left - 40 && p.x < room.right + 40)
  );
}

/** How many residents are currently home (for UI/curiosity). */
export function agentCount(): number {
  return agents.length;
}

/** Dev probe (?perf): where everyone is, what they're doing, and the graph. */
export function agentDebug(): {
  agents: { friend: string | null; load: number; haul: string | null; roomId: string; mode: string; act: string | null; goal: string | null; x: number; y: number; restY: number }[];
  pets: { owner: number; cat: boolean; pose: string }[];
  guests: object[];
  rooms: { id: string; doors: string[]; hatches: string[] }[];
} {
  return {
    agents: agents.map((a) => ({ friend: a.friend ?? null, load: a.load, haul: a.haul ?? null, roomId: a.roomId, mode: a.mode, act: a.act, goal: a.goal, x: Math.round(a.x), y: Math.round(a.y), restY: Math.round(a.restY) })),
    pets: [...pets, ...kennel].map((p) => ({ owner: p.owner, cat: p.cat, pose: p.pose })),
    guests: guests.map((g) => ({ guest: g.guest, roomId: g.roomId, mode: g.mode, stops: g.stops, seen: g.seen, x: Math.round(g.x), y: Math.round(g.y) })),
    rooms: [...rooms.values()].map((r) => ({
      id: r.id,
      doors: r.doors.map((d) => d.toId),
      hatches: r.hatches.map((h) => h.toId),
    })),
  };
}
