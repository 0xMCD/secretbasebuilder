/**
 * Periscope rooms, live parts:
 *  - drawScopeTubes(): the tube from the room's ceiling up through the soil
 *    (rooms in the way hide it) to a head poking out of the ground, looking
 *    around;
 *  - drawScopeScreens(): the room's round screen, showing what it sees — a
 *    slow pan along this environment's real surface.
 */
import { getDef } from '../core/catalog';
import { ART_CELL, COLS, GROUND_ROW } from '../core/grid';
import type { EnvironmentDef, Placement } from '../core/types';
import { getEnvironmentCanvas, LCELL } from './environment';
import type { Spot } from './spots';
import { getSprite, variantForId } from './sprites';

export const SCOPE_KIND = 'periscope';
const isScope = (p: Placement): boolean => getDef(p.defId)?.kind === SCOPE_KIND;

function spotOf(p: Placement, kind: Spot['kind']): Spot | undefined {
  return getSprite(getDef(p.defId)!, p.theme, variantForId(p.id)).spots.find((s) => s.kind === kind);
}

const phase = (p: Placement): number => (p.x * 7 + p.y * 13) % 10;
/** Where it's looking: -1 (left) … 1 (right), with pauses at the ends. */
const look = (p: Placement, t: number): number => Math.max(-1, Math.min(1, 1.5 * Math.sin(t * 0.35 + phase(p))));

/** Draw after the environment, before rooms. */
export function drawScopeTubes(c: CanvasRenderingContext2D, rooms: Placement[], t: number): void {
  for (const p of rooms) {
    if (!isScope(p)) continue;
    const s = spotOf(p, 'scope');
    if (!s) continue;
    const x = Math.round(p.x * ART_CELL + s.x);
    const ground = GROUND_ROW * ART_CELL;
    const top = ground - 210;
    const bottom = p.y * ART_CELL + 20;
    c.fillStyle = '#12161b';
    c.fillRect(x - 17, top + 30, 34, bottom - top - 30);
    c.fillStyle = '#7f8c99';
    c.fillRect(x - 13, top + 30, 26, bottom - top - 30);
    c.fillStyle = '#c2ced8';
    c.fillRect(x - 9, top + 30, 6, bottom - top - 30);
    c.fillStyle = '#55626e';
    c.fillRect(x + 8, top + 30, 5, bottom - top - 30);
    c.fillStyle = '#c9973a';
    for (let y = ground - 60; y < bottom - 20; y += 128) c.fillRect(x - 15, y, 30, 8);
    // the head swivels: its lens slides across and foreshortens
    const f = look(p, t);
    c.fillStyle = '#12161b';
    c.fillRect(x - 28, top - 6, 56, 54);
    c.fillStyle = '#5f7a52';
    c.fillRect(x - 24, top - 2, 48, 46);
    c.fillStyle = '#7f9d6e';
    c.fillRect(x - 24, top - 2, 48, 8);
    const lw = 12 + 16 * (1 - Math.abs(f));
    const lx = x + f * 26;
    c.fillStyle = '#12161b';
    c.fillRect(lx - lw / 2 - 5, top + 8, lw + 10, 28);
    c.fillStyle = '#7fe6ff';
    c.fillRect(lx - lw / 2, top + 13, lw, 18);
    c.fillStyle = '#ffffff';
    c.fillRect(lx - lw / 2 + 2, top + 15, 5, 6);
  }
}

export function drawScopeScreens(
  c: CanvasRenderingContext2D,
  rooms: Placement[],
  env: EnvironmentDef,
  t: number,
  night: number,
  visible: (p: Placement) => boolean = () => true,
): void {
  for (const p of rooms) {
    if (!isScope(p) || !visible(p)) continue;
    const s = spotOf(p, 'lens');
    if (!s) continue;
    const rad = s.w / 2 - 3;
    const cx = p.x * ART_CELL + s.x + s.w / 2;
    const cy = p.y * ART_CELL + s.y;
    c.save();
    c.beginPath();
    c.arc(cx, cy, rad, 0, Math.PI * 2);
    c.clip();
    const sky = c.createLinearGradient(0, cy - rad, 0, cy + rad);
    sky.addColorStop(0, env.palette.skyTop);
    sky.addColorStop(1, env.palette.skyBottom);
    c.fillStyle = sky;
    c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    // a 4-cell-wide window on the surface, horizon low in the glass
    const view = 4 * LCELL;
    const mid = (COLS / 2 + look(p, t) * 5) * LCELL;
    const k = (rad * 2) / view;
    c.drawImage(getEnvironmentCanvas(env), mid - view / 2, GROUND_ROW * LCELL - view * 0.8, view, view * 0.9, cx - rad, cy - rad, rad * 2, view * 0.9 * k);
    c.fillStyle = `rgba(8,14,40,${0.55 * night})`;
    c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    c.fillStyle = 'rgba(80,255,180,0.10)'; // glass tint + crosshair
    c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    c.fillStyle = 'rgba(10,30,24,0.55)';
    c.fillRect(cx - rad, cy - 1, rad * 2, 2);
    c.fillRect(cx - 1, cy - rad, 2, rad * 2);
    for (let i = -4; i <= 4; i++) c.fillRect(cx + i * 12 - 1, cy - 4, 2, 8);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(cx - rad * 0.6, cy - rad * 0.7, rad * 0.5, 5);
    c.restore();
  }
}
