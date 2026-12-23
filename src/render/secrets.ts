/**
 * Bookcase doors (kind "secretdoor"). The sprite IS the disguise — a wall-to-
 * wall bookcase, no doorways either side — so thumbnails, the ghost and the
 * photo export keep the secret for free. This live pass blows it: when a
 * resident comes through, the bookcase swings on its hinge, the passage
 * behind shows, and the side doorways appear. Then it all shuts again.
 */
import { getDef, getTheme } from '../core/catalog';
import { allSeams, ART_CELL, seamPassable, type PlacementSeam } from '../core/grid';
import type { Placement, ThemePalette } from '../core/types';
import { sfx } from '../audio/sound';
import { secretDoorInUse } from './agents';
import { FLOOR_BAND, WALL } from './procedural/shells';
import { getSprite, variantForId } from './sprites';

export const SECRET_KIND = 'secretdoor';
const SWING_SECONDS = 0.35;
const LINGER_SECONDS = 0.25; // holds a beat after the last one through

export const isSecret = (p: Placement | undefined): boolean => !!p && getDef(p.defId)?.kind === SECRET_KIND;

interface Swing {
  open: number; // 0 shut … 1 open
  linger: number;
}
const swings = new Map<string, Swing>();

let seamsFor: Placement[] | null = null;
let doors: Placement[] = [];
let seams: PlacementSeam[] = [];

function index(rooms: Placement[]): void {
  if (rooms === seamsFor) return;
  seamsFor = rooms;
  doors = rooms.filter(isSecret);
  const ids = new Set(doors.map((p) => p.id));
  for (const id of swings.keys()) if (!ids.has(id)) swings.delete(id);
  seams = doors.length === 0 ? [] : allSeams(rooms).filter(
    (s) => s.orientation === 'vertical' && (ids.has(s.aId) || ids.has(s.bId)) && seamPassable(s, rooms),
  );
}

/** What's behind the books: rough stone, a lantern, cobwebs. */
function drawPassage(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pal: ThemePalette): void {
  c.fillStyle = '#17120f';
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  for (let row = 0; row * 24 < h; row++) {
    const bh = Math.min(20, h - row * 24);
    for (let bx = row % 2 ? -22 : 0; bx < w; bx += 48) {
      const x0 = Math.max(0, bx);
      c.fillRect(x + x0, y + row * 24, Math.min(w, bx + 44) - x0, bh);
    }
  }
  const cx = x + w / 2;
  const glow = c.createRadialGradient(cx, y + 40, 4, cx, y + 40, 130);
  glow.addColorStop(0, 'rgba(255,190,100,0.42)');
  glow.addColorStop(1, 'rgba(255,190,100,0)');
  c.fillStyle = glow;
  c.fillRect(x, y, w, h);
  c.fillStyle = pal.trim; // lantern on a chain
  c.fillRect(cx - 1, y, 3, 26);
  c.fillRect(cx - 10, y + 26, 20, 4);
  c.fillRect(cx - 10, y + 50, 20, 4);
  c.fillStyle = '#ffd98a';
  c.fillRect(cx - 7, y + 30, 14, 20);
  c.fillStyle = 'rgba(0,0,0,0.35)'; // footing shadow
  c.fillRect(x, y + h - 6, w, 6);
}

/**
 * Step + draw every bookcase door. Call after drawConnectors (which leaves
 * these seams solid); `doorway` paints the ordinary doorway for a seam.
 */
export function drawSecretDoors(
  c: CanvasRenderingContext2D,
  rooms: Placement[],
  dt: number,
  visible: (p: Placement) => boolean,
  doorway: (seam: PlacementSeam) => void,
): void {
  index(rooms);
  if (doors.length === 0) return;
  for (const p of doors) {
    let s = swings.get(p.id);
    if (!s) swings.set(p.id, (s = { open: 0, linger: 0 }));
    if (secretDoorInUse(p.id)) {
      if (s.open === 0 && visible(p)) sfx.creak();
      s.linger = LINGER_SECONDS;
    } else {
      s.linger -= dt;
    }
    s.open = Math.min(1, Math.max(0, s.open + (s.linger > 0 ? dt : -dt) / SWING_SECONDS));
    if (s.open === 0 || !visible(p)) continue;

    const def = getDef(p.defId)!;
    const w = def.w * ART_CELL - 2 * WALL;
    const h = def.h * ART_CELL - 2 * WALL - FLOOR_BAND;
    const x = p.x * ART_CELL + WALL;
    const y = p.y * ART_CELL + WALL;
    drawPassage(c, x, y, w, h, getTheme(p.theme)!.palette);
    // the bookcase itself, foreshortening toward its hinge on the right
    const e = s.open * s.open * (3 - 2 * s.open);
    const leaf = Math.max(16, w * Math.cos(e * 1.45));
    c.drawImage(getSprite(def, p.theme, variantForId(p.id)).image, WALL, WALL, w, h, x + w - leaf, y, leaf, h);
    c.fillStyle = `rgba(0,0,0,${0.45 * e})`;
    c.fillRect(x + w - leaf, y, leaf, h);
    c.fillStyle = 'rgba(255,255,255,0.25)'; // its lit leading edge
    c.fillRect(x + w - leaf, y, 3, h);
  }
  for (const seam of seams) {
    const open = Math.max(swings.get(seam.aId)?.open ?? 0, swings.get(seam.bId)?.open ?? 0);
    if (open === 0) continue;
    c.globalAlpha = open;
    doorway(seam);
    c.globalAlpha = 1;
  }
}

/** Dev probe: how far open each bookcase is. */
export const secretDebug = (): Record<string, number> =>
  Object.fromEntries([...swings].map(([id, s]) => [id, s.open]));
