/**
 * The entrance: a timber-lined ladder shaft from the surface hatch down to
 * the first room built under it (core/grid: entranceTarget). Until something
 * is built there it's a short dug stub ending in rubble — an invitation to
 * build below. Drawn in ART_CELL world space every frame (it's ~30 rects and
 * its depth depends on what's built).
 *
 *   drawEntranceShaft()   — after the excavation rims, before room sprites
 *   drawEntranceOpening() — after room sprites: the hole through the target
 *                           room's ceiling + the ladder down its back wall
 */
import { ART_CELL, GROUND_ROW, HATCH_COL, entranceTarget } from '../core/grid';
import { getDef, VERTICAL_KINDS } from '../core/catalog';
import type { Placement } from '../core/types';

const U = ART_CELL / 128;
/** World x (ART_CELL px) of the shaft/ladder center. */
export const SHAFT_X = (HATCH_COL + 0.5) * ART_CELL;
const TOP = GROUND_ROW * ART_CELL;
const HALF = 22 * U; // interior half-width (matches the hatch opening)
const LINING = 6 * U;

function ladder(c: CanvasRenderingContext2D, y0: number, y1: number, rail: string, rung: string): void {
  c.fillStyle = rail;
  c.fillRect(SHAFT_X - 13 * U, y0, 2.5 * U, y1 - y0);
  c.fillRect(SHAFT_X + 10.5 * U, y0, 2.5 * U, y1 - y0);
  c.fillStyle = rung;
  for (let y = y0 + 8 * U; y < y1 - 2 * U; y += 17 * U) c.fillRect(SHAFT_X - 11 * U, y, 22 * U, 2.5 * U);
}

export function drawEntranceShaft(c: CanvasRenderingContext2D, rooms: Placement[]): void {
  const target = entranceTarget(rooms);
  const bottom = target ? target.y * ART_CELL : TOP + ART_CELL * 0.75;
  if (bottom <= TOP) return; // the room touches the surface: hatch opens straight in
  const h = bottom - TOP;
  // dug-out shadow either side
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.fillRect(SHAFT_X - HALF - LINING - 6 * U, TOP, (HALF + LINING + 6 * U) * 2, h);
  // timber lining + dark interior
  c.fillStyle = '#5a4630';
  c.fillRect(SHAFT_X - HALF - LINING, TOP, LINING, h);
  c.fillRect(SHAFT_X + HALF, TOP, LINING, h);
  c.fillStyle = 'rgba(255,255,255,0.12)';
  c.fillRect(SHAFT_X - HALF - LINING, TOP, 1.5 * U, h);
  c.fillStyle = '#17130f';
  c.fillRect(SHAFT_X - HALF, TOP, HALF * 2, h);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.fillRect(SHAFT_X + HALF - 6 * U, TOP, 6 * U, h); // inner shade
  // cross beams
  for (let y = TOP + 30 * U; y < bottom - 6 * U; y += 52 * U) {
    c.fillStyle = '#6b5238';
    c.fillRect(SHAFT_X - HALF - LINING, y, (HALF + LINING) * 2, 4 * U);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(SHAFT_X - HALF - LINING, y, (HALF + LINING) * 2, 1 * U);
  }
  ladder(c, TOP, bottom, '#8a9097', '#b8bec5');
  // a caged work lamp partway down
  const ly = TOP + Math.min(h * 0.5, 70 * U);
  c.fillStyle = 'rgba(255,214,140,0.16)';
  c.fillRect(SHAFT_X - HALF, ly - 10 * U, HALF * 2, 26 * U);
  c.fillStyle = '#ffd166';
  c.fillRect(SHAFT_X + HALF - 7 * U, ly, 5 * U, 5 * U);
  c.fillStyle = '#3a3f45';
  c.fillRect(SHAFT_X + HALF - 8 * U, ly - 1 * U, 7 * U, 1.5 * U);
  if (!target) {
    // nothing built below yet: the shaft stops in a pile of dug rubble
    for (const [dx, dy, s, col] of [
      [-14, -6, 9, '#6e6a64'],
      [2, -4, 7, '#8a857e'],
      [12, -7, 8, '#5e5a54'],
      [-4, -11, 6, '#9a958c'],
      [-18, -2, 6, '#7a756e'],
    ] as const) {
      c.fillStyle = col;
      c.fillRect(SHAFT_X + dx * U, bottom + dy * U - s * U, s * 1.4 * U, s * U);
    }
  }
}

export function drawEntranceOpening(c: CanvasRenderingContext2D, rooms: Placement[]): void {
  const target = entranceTarget(rooms);
  if (!target) return;
  const def = getDef(target.defId)!;
  const y = target.y * ART_CELL;
  // hole through the ceiling slab
  c.fillStyle = 'rgba(13,16,20,0.92)';
  c.fillRect(SHAFT_X - HALF, y, HALF * 2, 9 * U);
  c.fillStyle = 'rgba(255,255,255,0.14)';
  c.fillRect(SHAFT_X - HALF, y + 9 * U, HALF * 2, 1 * U);
  // a shaft room (ladder/elevator/stairs) brings its own way down
  if (VERTICAL_KINDS.has(def.kind)) return;
  const floor = (target.y + def.h) * ART_CELL - 48; // the room's floor line
  ladder(c, y, floor, 'rgba(138,144,151,0.95)', 'rgba(184,190,197,0.95)');
}
