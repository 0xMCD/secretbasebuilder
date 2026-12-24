/**
 * Elevator cars: every elevator SHAFT (stacked segments, core/grid
 * elevatorShafts) gets exactly one cab that travels between stops, opens its
 * glass doors, and carries residents (render/agents.ts calls and rides it).
 * Derived from placements, never saved. The shaft sprite itself only paints
 * rails; the cab, its cables and its riders are drawn live here:
 *   drawCarsBack → residents → drawCarsFront
 * so riders stand INSIDE the cab, behind its glass doors.
 */
import { ART_CELL, elevatorShafts, type Shaft } from '../core/grid';
import { CORE_PREFIX, isCoreId } from '../core/coreShaft';
import { getTheme } from '../core/catalog';
import type { Placement, ThemePalette } from '../core/types';

/** Feet sit this far above a row's bottom edge (wall + floor band) — keep in
 * sync with agents.ts STAND_OFF. */
export const STAND_OFF = 48;
const CAB_H = 150; // interior height above the riders' feet
const CAB_INSET = 40; // between the shaft's rails
const MAX_SPEED = 640;
const DOOR_SPEED = 4;
const HOLD = 0.6;
/** Tall shafts get an express car (up to twice as quick from 6 to 16 floors)… */
const express = (car: Car): number => 1 + Math.min(1, Math.max(0, (car.shaft.bottom - car.shaft.top - 6) / 10));
/** …and a car with people waiting doesn't dawdle at each stop. */
const hurry = (car: Car): number => (car.queue.length >= 2 ? 1.8 : 1);

interface Car {
  key: string;
  shaft: Shaft;
  pal: ThemePalette;
  x0: number;
  x1: number;
  /** Feet line of the cab floor (world px). */
  y: number;
  minY: number;
  maxY: number;
  queue: number[];
  doors: number; // 0 closed … 1 open
  state: 'idle' | 'moving' | 'opening' | 'holding' | 'closing';
  /** Direction of travel: -1 up, 1 down, 0 parked. */
  dir: number;
  hold: number;
}

let cars = new Map<string, Car>();
let byPlacement = new Map<string, string>();
let signature = '';

const feetY = (row: number) => row * ART_CELL - STAND_OFF;
const near = (a: number, b: number) => Math.abs(a - b) < 1;

/** Rebuilds shafts when the base changes; cars that survive keep moving. */
export function syncElevators(placements: Placement[]): void {
  const shafts = elevatorShafts(placements);
  const sig = shafts.map((s) => `${s.col}:${s.top}-${s.bottom}:${s.ids.join(',')}`).join('|');
  if (sig === signature) return;
  signature = sig;
  const old = cars;
  cars = new Map();
  byPlacement = new Map();
  for (const shaft of shafts) {
    // the bottom segment names a shaft — except the core shaft, whose bottom
    // changes as it grows: its car keeps one name so it never resets
    const key = isCoreId(shaft.ids[0]) ? CORE_PREFIX : shaft.ids[shaft.ids.length - 1];
    const bottomSeg = placements.find((p) => p.id === shaft.ids[shaft.ids.length - 1]);
    const pal = getTheme(bottomSeg?.theme ?? 'tech')!.palette;
    const minY = feetY(shaft.top + 1);
    const maxY = feetY(shaft.bottom);
    const prev = old.get(key);
    const y = prev ? Math.min(maxY, Math.max(minY, prev.y)) : maxY;
    cars.set(key, {
      key,
      shaft,
      pal,
      x0: shaft.col * ART_CELL + CAB_INSET,
      x1: (shaft.col + 1) * ART_CELL - CAB_INSET,
      y,
      minY,
      maxY,
      queue: [],
      doors: 0,
      state: 'idle',
      dir: 0,
      hold: 0,
    });
    for (const id of shaft.ids) byPlacement.set(id, key);
    byPlacement.set(key, key); // the merged node's own name resolves too
  }
}

/** The shaft key for an elevator segment (or the merged shaft node) id. */
export function shaftOf(placementId: string): string | null {
  return byPlacement.get(placementId) ?? null;
}

/** Highest stop of the shaft (feet line of its top row). */
export function topStop(key: string): number | null {
  return cars.get(key)?.minY ?? null;
}

/** Ask the car to stop at feet line `y` (deduped; reopens if it's already there). */
export function callCar(key: string, y: number): void {
  const car = cars.get(key);
  if (!car) return;
  const yy = Math.min(car.maxY, Math.max(car.minY, y));
  if (near(car.y, yy) && car.state !== 'moving') {
    if (car.state === 'closing' || car.state === 'idle') car.state = 'opening';
    else if (car.state === 'holding') car.hold = Math.max(car.hold, HOLD * 0.6);
    return;
  }
  if (!car.queue.some((q) => near(q, yy))) car.queue.push(yy);
}

/** Keep the doors open a moment longer (someone is stepping in). */
export function holdCar(key: string): void {
  const car = cars.get(key);
  if (!car) return;
  if (car.state === 'holding') car.hold = Math.max(car.hold, 0.4);
  else if (car.state === 'closing' || car.state === 'idle') car.state = 'opening';
}

export function carState(key: string): { y: number; open: boolean; cx: number } | null {
  const car = cars.get(key);
  if (!car) return null;
  return { y: car.y, open: car.doors > 0.95 && car.state !== 'moving', cx: (car.x0 + car.x1) / 2 };
}

export function updateElevators(dt: number): void {
  for (const car of cars.values()) {
    switch (car.state) {
      case 'idle':
        if (car.queue.length > 0) car.state = 'moving';
        break;
      case 'moving': {
        if (car.queue.length === 0) {
          car.state = 'idle';
          break;
        }
        // like a real lift: next stop ahead in the direction of travel,
        // else the nearest stop overall
        const ahead = car.queue.filter((q) => car.dir !== 0 && Math.sign(q - car.y) === car.dir);
        const pool = ahead.length > 0 ? ahead : car.queue;
        const target = pool.reduce((b, q) => (Math.abs(q - car.y) < Math.abs(b - car.y) ? q : b));
        car.dir = Math.sign(target - car.y);
        const dist = target - car.y;
        const speed = Math.min(MAX_SPEED, 110 + Math.abs(dist) * 4) * express(car); // ease into stops
        const step = Math.sign(dist) * Math.min(Math.abs(dist), speed * dt);
        car.y += step;
        if (near(car.y, target)) {
          car.y = target;
          car.queue = car.queue.filter((q) => !near(q, target));
          car.state = 'opening';
        }
        break;
      }
      case 'opening':
        car.doors = Math.min(1, car.doors + DOOR_SPEED * hurry(car) * dt);
        if (car.doors >= 1) {
          car.state = 'holding';
          car.hold = HOLD / hurry(car);
        }
        break;
      case 'holding':
        car.hold -= dt;
        if (car.hold <= 0) car.state = 'closing';
        break;
      case 'closing':
        car.doors = Math.max(0, car.doors - DOOR_SPEED * hurry(car) * dt);
        if (car.doors <= 0) {
          // drop stops for the floor we're already on
          car.queue = car.queue.filter((q) => !near(q, car.y));
          car.state = car.queue.length > 0 ? 'moving' : 'idle';
        }
        break;
    }
  }
}

// --- drawing (ART_CELL world space) ---

function cabRect(car: Car) {
  return { x: car.x0, w: car.x1 - car.x0, top: car.y - CAB_H, floor: car.y };
}

/** Cables + the cab's back wall, handrail and ceiling light (behind riders). */
function drawBack(c: CanvasRenderingContext2D, car: Car): void {
  const { x, w, top, floor } = cabRect(car);
  const pal = car.pal;
  const cx = x + w / 2;
  // hoist cables from the shaft head down to the cab roof
  const head = car.shaft.top * ART_CELL + 16;
  c.fillStyle = pal.furnitureDark;
  c.fillRect(cx - 10, head, 4, top - 14 - head);
  c.fillRect(cx + 6, head, 4, top - 14 - head);
  c.fillStyle = 'rgba(255,255,255,0.12)';
  c.fillRect(cx - 10, head, 1, top - 14 - head);
  // back wall
  c.fillStyle = pal.roomBg;
  c.fillRect(x, top, w, CAB_H);
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.fillRect(x, top, 10, CAB_H);
  c.fillRect(x + w - 10, top, 10, CAB_H);
  // wood/metal panel seams
  c.fillStyle = 'rgba(255,255,255,0.06)';
  c.fillRect(x + w / 3, top + 8, 2, CAB_H - 16);
  c.fillRect(x + (2 * w) / 3, top + 8, 2, CAB_H - 16);
  // handrail
  c.fillStyle = pal.trim;
  c.fillRect(x + 12, floor - 58, w - 24, 5);
  // ceiling light wash
  c.fillStyle = pal.glow;
  c.fillRect(x + 24, top + 4, w - 48, 4);
  c.globalAlpha = 0.12;
  c.fillRect(x + 8, top + 8, w - 16, CAB_H * 0.55);
  c.globalAlpha = 1;
}

/** Cab frame, floor slab, roof beam, glass doors and the floor lamp (in front). */
function drawFront(c: CanvasRenderingContext2D, car: Car): void {
  const { x, w, top, floor } = cabRect(car);
  const pal = car.pal;
  const OUT = 'rgba(16,20,26,0.9)';
  // outline
  c.fillStyle = OUT;
  c.fillRect(x - 8, top - 18, w + 16, 3);
  c.fillRect(x - 8, top - 18, 3, CAB_H + 34);
  c.fillRect(x + w + 5, top - 18, 3, CAB_H + 34);
  c.fillRect(x - 8, floor + 13, w + 16, 3);
  // roof beam with the hoist shackle
  c.fillStyle = pal.furniture;
  c.fillRect(x - 5, top - 15, w + 10, 15);
  c.fillStyle = 'rgba(255,255,255,0.2)';
  c.fillRect(x - 5, top - 15, w + 10, 3);
  c.fillStyle = pal.furnitureDark;
  c.fillRect(x + w / 2 - 12, top - 22, 24, 8);
  // side posts
  c.fillStyle = pal.furniture;
  c.fillRect(x - 5, top, 9, CAB_H);
  c.fillRect(x + w - 4, top, 9, CAB_H);
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.fillRect(x + w - 4, top, 3, CAB_H);
  // floor slab
  c.fillStyle = pal.furnitureDark;
  c.fillRect(x - 5, floor, w + 10, 13);
  c.fillStyle = pal.accent;
  c.fillRect(x + 6, floor + 4, w - 12, 2);
  // sliding glass doors: each leaf slides into its side post as `doors` → 1
  const leaf = (w / 2 - 4) * (1 - car.doors);
  if (leaf > 1) {
    for (const [lx, lw] of [
      [x + 4, leaf],
      [x + w - 4 - leaf, leaf],
    ] as const) {
      c.fillStyle = 'rgba(190,225,240,0.22)';
      c.fillRect(lx, top + 2, lw, CAB_H - 2);
      c.fillStyle = pal.trim;
      c.fillRect(lx, top + 2, lw, 4);
      c.fillRect(lx, floor - 6, lw, 6);
      c.fillRect(lx === x + 4 ? lx + lw - 3 : lx, top + 2, 3, CAB_H - 2); // meeting edge
      c.fillStyle = 'rgba(255,255,255,0.28)';
      c.fillRect(lx + Math.min(10, lw * 0.3), top + 14, 3, CAB_H * 0.5); // glint
    }
  }
  // floor lamp on the roof: green while the doors are open
  c.fillStyle = car.doors > 0.5 ? '#5dff9a' : '#ffd166';
  c.fillRect(x + w - 26, top - 12, 12, 7);
  c.fillStyle = car.doors > 0.5 ? 'rgba(93,255,154,0.25)' : 'rgba(255,209,102,0.22)';
  c.fillRect(x + w - 32, top - 18, 24, 18);
}

export function drawCarsBack(c: CanvasRenderingContext2D): void {
  for (const car of cars.values()) drawBack(c, car);
}

export function drawCarsFront(c: CanvasRenderingContext2D): void {
  for (const car of cars.values()) drawFront(c, car);
}

/** Snapshot export: each shaft's car parked at its bottom stop, doors shut. */
export function drawCarsStatic(c: CanvasRenderingContext2D, placements: Placement[]): void {
  syncElevators(placements);
  for (const car of cars.values()) {
    const live = { ...car, y: car.maxY, doors: 0 };
    drawBack(c, live);
    drawFront(c, live);
  }
}
