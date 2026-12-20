/**
 * Inhabitants: little ambient residents (some in spy suits) that wander the
 * base. They walk room floors, pass through the doorway seams, and climb the
 * hatches/shafts — the same connection graph the seam renderer draws is their
 * pathfinding map. Derived from placements (1 per ~2 rooms, max 8), never
 * saved: every base is simply lived-in.
 *
 * Once a room is built under the surface hatch, the entrance shaft links it
 * to a SURFACE node: residents climb up, stroll around outside, pop into the
 * building's front door for a while ('away'), and come back down.
 */
import { ART_CELL, COLS, allSeams, entranceTarget, placementRect, seamPassable } from '../core/grid';
import { getDef } from '../core/catalog';
import type { EnvironmentDef, Placement } from '../core/types';
import { SURFACE_FLOOR_Y, structureDoorX } from './environment';
import { SHAFT_X } from './entrance';
import { sfx } from '../audio/sound';
import { isCoreId } from '../core/coreShaft';
import { callCar, carState, holdCar, shaftOf, syncElevators, topStop, updateElevators } from './elevators';

const STAND_OFF = 48; // wall + floor band: feet sit on the visible floor (= elevators.STAND_OFF)
const WALK_SPEED = 110; // world px/s
const CLIMB_SPEED = 120;
const MAX_AGENTS = 8;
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
}

interface Agent {
  roomId: string;
  x: number;
  y: number;
  tx: number;
  mode: 'idle' | 'walk' | 'climb' | 'away' | 'wait' | 'board' | 'ride';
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
}

const SHIRTS = ['#e86a5a', '#3a8fd4', '#7fc95c', '#ffd166', '#ff8fdc', '#c9a5ff'];
const PANTS = ['#2e3f52', '#4d3826', '#3a5f2a', '#5c2951'];
const SKINS = ['#ffd9b3', '#e8b088', '#c98a5c', '#8a5a3b'];

let rooms = new Map<string, RoomNode>();
let agents: Agent[] = [];
let signature = '';
let partyUntil = 0;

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
    });
  }
  // seamPassable is the one shared rule: doorways only where both floors
  // meet the seam; floors only open where a vertical connector touches.
  for (const seam of allSeams(walkable)) {
    const a = rooms.get(node(seam.aId));
    const b = rooms.get(node(seam.bId));
    if (!a || !b || a === b || !seamPassable(seam, walkable)) continue;
    if (seam.orientation === 'vertical') {
      const x = seam.x * ART_CELL;
      const y = (seam.y + seam.len) * ART_CELL - STAND_OFF;
      a.doors.push({ x, toId: b.id, y });
      b.doors.push({ x, toId: a.id, y });
    } else {
      const x = (seam.x + seam.len / 2) * ART_CELL;
      a.hatches.push({ x, toId: b.id });
      b.hatches.push({ x, toId: a.id });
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
}

function spawnAgent(seedIndex: number): Agent {
  // born underground, in a real room (not the core shaft)
  const ids = [...rooms.keys()].filter((id) => id !== SURFACE && !isCoreId(id));
  const room = rooms.get(ids[Math.floor(Math.random() * ids.length)])!;
  const spy = seedIndex % 3 === 0; // every third resident is on duty
  return {
    roomId: room.id,
    x: room.left + Math.random() * (room.right - room.left),
    y: room.floorY,
    tx: 0,
    mode: 'idle',
    pendingDoor: null,
    pendingHouse: false,
    pendingHatch: null,
    climbToY: 0,
    climbToId: '',
    rideToY: 0,
    timer: 0.5 + Math.random() * 2,
    dir: Math.random() < 0.5 ? 1 : -1,
    phase: Math.random() * 10,
    spy,
    shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)],
    pants: PANTS[Math.floor(Math.random() * PANTS.length)],
    skin: SKINS[Math.floor(Math.random() * SKINS.length)],
  };
}

/** Rebuilds the graph when the base changes; keeps surviving agents in place. */
function sync(placements: Placement[], env: EnvironmentDef): void {
  const sig = env.id + '|' + placements.map((p) => `${p.id}:${p.defId}:${p.x},${p.y}`).join('|');
  if (sig === signature) return;
  signature = sig;
  buildGraph(placements, env);
  if (![...rooms.keys()].some((id) => id !== SURFACE && !isCoreId(id))) {
    agents = []; // nothing built (at most the bare core shaft): nobody lives here yet
    return;
  }
  // Keep agents whose room survived; re-home the rest.
  agents = agents.map((a) => {
    const room = rooms.get(a.roomId);
    if (room) {
      // The graph was rebuilt: old door/hatch targets may be gone. Settle
      // everyone onto their room's floor and let them pick a new errand.
      a.pendingDoor = null;
      a.pendingHatch = null;
      a.pendingHouse = false;
      a.x = Math.min(room.right, Math.max(room.left, a.x));
      a.y = room.floorY;
      if (a.mode !== 'idle') {
        a.mode = 'idle';
        a.timer = 0.3 + Math.random();
      }
      return a;
    }
    return spawnAgent(Math.floor(Math.random() * 3));
  });
  const homes = [...rooms.keys()].filter((id) => id !== SURFACE && !isCoreId(id)).length;
  const want = Math.min(MAX_AGENTS, Math.max(1, Math.round(homes / 2)));
  while (agents.length < want) agents.push(spawnAgent(agents.length));
  agents.length = want;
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
  const others = room.doors.filter((d) => Math.abs(d.y - a.y) > 1);
  if (others.length > 0 && Math.random() < 0.75) {
    a.pendingDoor = others[Math.floor(Math.random() * others.length)];
    startRide(a, a.pendingDoor.y, room.id);
  } else {
    startRide(a, room.floorY, room.id);
  }
}

/** Arrived at a climb/ride destination: carry on with the pending errand. */
function arrive(a: Agent, audible: boolean): void {
  a.roomId = a.climbToId;
  const room = rooms.get(a.roomId);
  if (room?.kind === 'elevator' && audible) sfx.ding();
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
    a.timer = 0.4 + Math.random() * 1.5;
  }
}

export function updateAgents(placements: Placement[], dt: number, env: EnvironmentDef, listen?: Listener): void {
  sync(placements, env);
  updateElevators(dt);
  const audible = (a: Agent) =>
    !!listen && a.x > listen.view.x0 && a.x < listen.view.x1 && a.y > listen.view.y0 && a.y < listen.view.y1;
  const party = performance.now() < partyUntil;
  for (const a of agents) {
    const room = rooms.get(a.roomId);
    if (!room) continue;
    a.phase += dt * (a.mode === 'walk' || a.mode === 'board' ? 9 : a.mode === 'climb' ? 6 : party ? 10 : 1.5);
    if (party && a.mode === 'idle') a.timer = Math.max(a.timer, 0.5); // stay put and dance
    if (a.mode === 'away') {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.mode = 'idle'; // back out the front door
        a.timer = 0.6 + Math.random() * 1.5;
      }
    } else if (a.mode === 'idle') {
      a.timer -= dt;
      if (a.timer <= 0) {
        // Errand weights: residents roam enough that a kid sees them use
        // doors, shafts and the entrance within a minute of watching.
        const roll = Math.random();
        const pickHatch = () => {
          a.pendingHatch = room.hatches[Math.floor(Math.random() * room.hatches.length)];
          a.tx = a.pendingHatch.x;
        };
        if (room.id === SURFACE) {
          if (room.houseDoor !== undefined && roll < 0.4) {
            a.pendingHouse = true; // pop inside the building for a bit
            a.tx = room.houseDoor;
          } else if (roll < 0.7) {
            pickHatch(); // back down the shaft
          } else {
            a.tx = room.left + Math.random() * (room.right - room.left);
          }
        } else if (room.hatches.some((h) => h.toId === SURFACE) && roll < 0.2) {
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
      a.x += WALK_SPEED * dt * a.dir;
      if (listen?.footsteps && audible(a)) sfx.footstep();
      if ((a.dir === 1 && a.x >= a.tx) || (a.dir === -1 && a.x <= a.tx)) {
        a.x = a.tx;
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
            a.x = Math.min(next.right, Math.max(next.left, a.x));
            if (Math.abs(next.floorY - door.y) > 1) {
              // stepped into a shaft above its bottom: ride/climb down
              if (next.kind === 'elevator') {
                rideOnward(a, next);
                continue;
              }
              a.mode = 'climb';
              a.climbToY = next.floorY;
              a.climbToId = next.id;
              continue;
            }
            a.tx = next.left + Math.random() * (next.right - next.left);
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
          a.pendingHatch = null;
          if (next) {
            a.mode = 'climb';
            // climbing DOWN into a shaft stops at its head; the car does the rest
            const key = next.kind === 'elevator' ? shaftOf(next.id) : null;
            const head = key ? topStop(key) : null;
            a.climbToY = head !== null && next.floorY > a.y && head > a.y ? head : next.floorY;
            a.climbToId = next.id;
            continue;
          }
        }
        a.mode = 'idle';
        a.timer = 0.8 + Math.random() * 3;
      }
    } else if (a.mode === 'climb') {
      const dirY = a.climbToY > a.y ? 1 : -1;
      a.y += CLIMB_SPEED * dt * dirY;
      if ((dirY === 1 && a.y >= a.climbToY) || (dirY === -1 && a.y <= a.climbToY)) {
        a.y = a.climbToY;
        arrive(a, audible(a));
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
}

/** Draws all agents in ART_CELL world space (~66px tall pixel people). */
/** Residents are drawn 25% larger than their 66px base design. */
const SCALE = 1.25;
type Part = [number, number, number, number]; // local rect: x, y (feet = 0), w, h

/** Draws all agents in ART_CELL world space: outlined pixel people with a
 * two-frame walk, so they read at any zoom and against any room. */
export function drawAgents(c: CanvasRenderingContext2D): void {
  const party = performance.now() < partyUntil;
  for (const a of agents) {
    if (a.mode === 'away') continue; // inside the building
    const dancing = party && a.mode !== 'climb';
    const bounce = dancing ? Math.abs(Math.sin(a.phase * 1.6)) * 9 : 0;
    const step = Math.floor(a.phase / 1.6) % 2; // 2-frame walk/climb cycle
    const x = Math.round(a.x);
    const feet = Math.round(a.y - bounce);
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.fillRect(x - 15, Math.round(a.y) - 3, 30, 4); // ground shadow

    // legs: walking alternates a planted leg and a lifted, swung one
    let legs: Part[];
    if (a.mode === 'walk' || a.mode === 'board') {
      legs = step === 0
        ? [[-10, -20, 7, 20], [2, -22, 7, 20]]
        : [[-7, -22, 7, 20], [-1, -20, 7, 20]];
    } else if (a.mode === 'climb') {
      legs = step === 0 ? [[-8, -24, 7, 20], [1, -20, 7, 20]] : [[-8, -20, 7, 20], [1, -24, 7, 20]];
    } else {
      legs = [[-8, -20, 7, 20], [1, -20, 7, 20]];
    }
    // arms: swing opposite the legs; up while climbing; one waves at the disco
    let arms: Part[];
    if (a.mode === 'climb') {
      arms = step === 0 ? [[-14, -60, 5, 16], [9, -56, 5, 16]] : [[-14, -56, 5, 16], [9, -60, 5, 16]];
    } else if (dancing) {
      const wave = Math.sin(a.phase * 1.6) > 0;
      arms = [[-14, wave ? -60 : -44, 5, 16], [9, wave ? -44 : -60, 5, 16]];
    } else if (a.mode === 'walk' || a.mode === 'board') {
      arms = step === 0 ? [[-14, -46, 5, 18], [9, -42, 5, 18]] : [[-14, -42, 5, 18], [9, -46, 5, 18]];
    } else {
      arms = [[-14, -44, 5, 18], [9, -44, 5, 18]];
    }
    const body: Part = [-10, -46, 20, 26];
    const head: Part = [-8, -64, 16, 18];

    c.save();
    c.translate(x, feet);
    c.scale(SCALE, SCALE);
    // outline pass: every part, expanded, in near-black
    c.fillStyle = 'rgba(16,20,26,0.92)';
    for (const [px, py, pw, ph] of [...legs, ...arms, body, head]) c.fillRect(px - 1.6, py - 1.6, pw + 3.2, ph + 3.2);
    // fill pass
    const cloth = a.spy ? '#1c222b' : a.shirt;
    c.fillStyle = a.spy ? '#14181d' : a.pants;
    for (const [px, py, pw, ph] of legs) c.fillRect(px, py, pw, ph);
    c.fillStyle = '#2a2420'; // shoes
    for (const [px, py, pw] of legs) c.fillRect(px - 1, py + 17, pw + 2, 3);
    c.fillStyle = cloth;
    c.fillRect(...body);
    for (const [px, py, pw, ph] of arms) c.fillRect(px, py, pw, ph);
    c.fillStyle = a.skin; // hands
    for (const [px, py, pw, ph] of arms) c.fillRect(px, py + ph - 4, pw, 4);
    c.fillStyle = 'rgba(255,255,255,0.18)'; // lit side
    c.fillRect(body[0], body[1], 3, body[3]);
    if (a.spy) {
      c.fillStyle = '#e8eef5';
      c.fillRect(-2, -46, 4, 10); // shirt V
      c.fillStyle = '#8e2f3c';
      c.fillRect(-1, -44, 2, 12); // tie
    }
    c.fillStyle = a.skin;
    c.fillRect(...head);
    c.fillStyle = a.spy ? '#14181d' : a.pants; // hair
    c.fillRect(-8, -64, 16, 5);
    c.fillRect(a.dir === 1 ? -8 : 5, -60, 3, 4); // hair falls behind the face
    if (a.spy) {
      c.fillStyle = '#14181d';
      c.fillRect(-8, -57, 16, 5); // shades
      c.fillStyle = '#38e1ff';
      c.fillRect(-6, -56, 4, 2);
      c.fillRect(2, -56, 4, 2);
    } else {
      c.fillStyle = '#14181d';
      const look = a.dir === 1 ? 2 : 0;
      c.fillRect(-5 + look, -57, 2, 3); // eyes
      c.fillRect(2 + look, -57, 2, 3);
      c.fillStyle = 'rgba(232,106,90,0.45)';
      c.fillRect(-6 + look, -52, 3, 2); // rosy cheeks
      c.fillRect(4 + look, -52, 3, 2);
    }
    c.restore();
  }
}

/** How many residents are currently home (for UI/curiosity). */
export function agentCount(): number {
  return agents.length;
}

/** Dev probe (?perf): where everyone is, what they're doing, and the graph. */
export function agentDebug(): {
  agents: { roomId: string; mode: string }[];
  rooms: { id: string; doors: string[]; hatches: string[] }[];
} {
  return {
    agents: agents.map((a) => ({ roomId: a.roomId, mode: a.mode })),
    rooms: [...rooms.values()].map((r) => ({
      id: r.id,
      doors: r.doors.map((d) => d.toId),
      hatches: r.hatches.map((h) => h.toId),
    })),
  };
}
