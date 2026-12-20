/**
 * Inhabitants: little ambient residents (some in spy suits) that wander the
 * base. They walk room floors, pass through the doorway seams, and climb the
 * hatches/shafts — the same connection graph the seam renderer draws is their
 * pathfinding map. Derived from placements (1 per ~2 rooms, max 8), never
 * saved: every base is simply lived-in.
 */
import { ART_CELL, allSeams, placementRect, seamPassable } from '../core/grid';
import { getDef } from '../core/catalog';
import type { Placement } from '../core/types';

const STAND_OFF = 48; // wall + floor band: feet sit on the visible floor
const WALK_SPEED = 110; // world px/s
const CLIMB_SPEED = 80;
const MAX_AGENTS = 8;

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
}

interface Agent {
  roomId: string;
  x: number;
  y: number;
  tx: number;
  mode: 'idle' | 'walk' | 'climb';
  pendingDoor: Door | null;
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

function buildGraph(placements: Placement[]): void {
  rooms = new Map();
  const walkable = placements.filter((p) => {
    const def = getDef(p.defId);
    return def && def.layer !== 'decor';
  });
  for (const p of walkable) {
    const rect = placementRect(p)!;
    rooms.set(p.id, {
      id: p.id,
      left: rect.x * ART_CELL + 40,
      right: (rect.x + rect.w) * ART_CELL - 40,
      floorY: (rect.y + rect.h) * ART_CELL - STAND_OFF,
      doors: [],
      hatches: [],
    });
  }
  // seamPassable is the one shared rule: doorways only where both floors
  // meet the seam; floors only open where a vertical connector touches.
  for (const seam of allSeams(walkable)) {
    const a = rooms.get(seam.aId);
    const b = rooms.get(seam.bId);
    if (!a || !b || !seamPassable(seam, walkable)) continue;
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
}

function spawnAgent(seedIndex: number): Agent {
  const ids = [...rooms.keys()];
  const room = rooms.get(ids[Math.floor(Math.random() * ids.length)])!;
  const spy = seedIndex % 3 === 0; // every third resident is on duty
  return {
    roomId: room.id,
    x: room.left + Math.random() * (room.right - room.left),
    y: room.floorY,
    tx: 0,
    mode: 'idle',
    pendingDoor: null,
    pendingHatch: null,
    climbToY: 0,
    climbToId: '',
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
function sync(placements: Placement[]): void {
  const sig = placements.map((p) => `${p.id}:${p.defId}:${p.x},${p.y}`).join('|');
  if (sig === signature) return;
  signature = sig;
  buildGraph(placements);
  if (rooms.size === 0) {
    agents = [];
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
  const want = Math.min(MAX_AGENTS, Math.max(1, Math.round(rooms.size / 2)));
  while (agents.length < want) agents.push(spawnAgent(agents.length));
  agents.length = want;
}

export function updateAgents(placements: Placement[], dt: number): void {
  sync(placements);
  const party = performance.now() < partyUntil;
  for (const a of agents) {
    const room = rooms.get(a.roomId);
    if (!room) continue;
    a.phase += dt * (a.mode === 'walk' ? 9 : a.mode === 'climb' ? 6 : party ? 10 : 1.5);
    if (party && a.mode === 'idle') a.timer = Math.max(a.timer, 0.5); // stay put and dance
    if (a.mode === 'idle') {
      a.timer -= dt;
      if (a.timer <= 0) {
        const roll = Math.random();
        if (roll < 0.22 && room.doors.length > 0) {
          a.pendingDoor = room.doors[Math.floor(Math.random() * room.doors.length)];
          a.tx = a.pendingDoor.x;
        } else if (roll < 0.4 && room.hatches.length > 0) {
          a.pendingHatch = room.hatches[Math.floor(Math.random() * room.hatches.length)];
          a.tx = a.pendingHatch.x;
        } else {
          a.tx = room.left + Math.random() * (room.right - room.left);
        }
        a.dir = a.tx >= a.x ? 1 : -1;
        a.mode = 'walk';
      }
    } else if (a.mode === 'walk') {
      a.x += WALK_SPEED * dt * a.dir;
      if ((a.dir === 1 && a.x >= a.tx) || (a.dir === -1 && a.x <= a.tx)) {
        a.x = a.tx;
        if (a.pendingDoor) {
          const door = a.pendingDoor;
          if (Math.abs(a.y - door.y) > 1) {
            // inside a shaft and the door is on another floor: climb to it
            // first (pendingDoor stays set; the climb hands back to us)
            a.mode = 'climb';
            a.climbToY = door.y;
            a.climbToId = a.roomId;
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
          a.pendingHatch = null;
          if (next) {
            a.mode = 'climb';
            a.climbToY = next.floorY;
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
        a.roomId = a.climbToId;
        if (a.pendingDoor) {
          // reached the door's floor inside the shaft: step through it
          a.mode = 'walk';
          a.tx = a.pendingDoor.x;
          a.dir = a.tx >= a.x ? 1 : -1;
        } else {
          a.mode = 'idle';
          a.timer = 0.4 + Math.random() * 1.5;
        }
      }
    }
  }
}

/** Draws all agents in ART_CELL world space (~66px tall pixel people). */
export function drawAgents(c: CanvasRenderingContext2D): void {
  const party = performance.now() < partyUntil;
  for (const a of agents) {
    const dancing = party && a.mode !== 'climb';
    const bounce = dancing ? Math.abs(Math.sin(a.phase * 1.6)) * 9 : 0;
    const walkBob = a.mode === 'walk' ? Math.sin(a.phase * 2) * 2 : 0;
    const x = Math.round(a.x);
    const feet = Math.round(a.y + walkBob - bounce);
    const legSwing = a.mode === 'walk' ? Math.sin(a.phase * 2) * 6 : a.mode === 'climb' ? Math.sin(a.phase * 2) * 4 : 0;
    c.fillStyle = 'rgba(0,0,0,0.2)';
    c.fillRect(x - 12, Math.round(a.y) - 2, 24, 3); // ground shadow
    // legs
    c.fillStyle = a.spy ? '#14181d' : a.pants;
    c.fillRect(x - 8 + legSwing / 2, feet - 20, 7, 20);
    c.fillRect(x + 1 - legSwing / 2, feet - 20, 7, 20);
    // body
    c.fillStyle = a.spy ? '#1c222b' : a.shirt;
    c.fillRect(x - 10, feet - 46, 20, 26);
    if (a.spy) {
      c.fillStyle = '#e8eef5';
      c.fillRect(x - 2, feet - 46, 4, 10); // shirt V
      c.fillStyle = '#8e2f3c';
      c.fillRect(x - 1, feet - 44, 2, 12); // tie
    }
    // arms (up while climbing or dancing — one arm waves at the disco)
    c.fillStyle = a.spy ? '#1c222b' : a.shirt;
    if (a.mode === 'climb') {
      c.fillRect(x - 14, feet - 58, 5, 16);
      c.fillRect(x + 9, feet - 58, 5, 16);
    } else if (dancing) {
      const wave = Math.sin(a.phase * 1.6) > 0;
      c.fillRect(x - 14, feet - (wave ? 60 : 44), 5, 16);
      c.fillRect(x + 9, feet - (wave ? 44 : 60), 5, 16);
    } else {
      c.fillRect(x - 14, feet - 44, 5, 18);
      c.fillRect(x + 9, feet - 44, 5, 18);
    }
    // head
    c.fillStyle = a.skin;
    c.fillRect(x - 8, feet - 64, 16, 18);
    c.fillStyle = a.spy ? '#14181d' : a.pants; // hair
    c.fillRect(x - 8, feet - 64, 16, 5);
    if (a.spy) {
      c.fillStyle = '#14181d';
      c.fillRect(x - 8, feet - 57, 16, 5); // shades
      c.fillStyle = '#38e1ff';
      c.fillRect(x - 6, feet - 56, 4, 2);
      c.fillRect(x + 2, feet - 56, 4, 2);
    } else {
      c.fillStyle = '#14181d';
      c.fillRect(x - 5 + (a.dir === 1 ? 2 : 0), feet - 57, 2, 3); // eyes
      c.fillRect(x + 2 + (a.dir === 1 ? 2 : 0), feet - 57, 2, 3);
    }
  }
}

/** How many residents are currently home (for UI/curiosity). */
export function agentCount(): number {
  return agents.length;
}
