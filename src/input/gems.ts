/**
 * Picking up gems (Adventure): tap a room with a pile, or loose gems in the
 * dirt. Building on top of loose gems picks them up too.
 */
import { collectLumps, collectPile } from '../core/actions';
import { looseLumps, lumpsUnder, type Lump } from '../core/economy';
import { ART_CELL } from '../core/grid';
import { getDef } from '../core/catalog';
import { getState, subscribe } from '../core/store';
import { sfx } from '../audio/sound';
import { flyGems, pileSpot } from '../render/gems';
import { dust } from '../render/juice';

/** The purse in the top bar, in canvas px (gems fly there). */
function purse(): { x: number; y: number } {
  const to = document.querySelector('.purse')?.getBoundingClientRect();
  const from = document.querySelector('canvas.world')?.getBoundingClientRect();
  return to && from ? { x: to.left + 18 - from.left, y: -12 } : { x: 60, y: -12 };
}

/** Collects the pile in the room at this cell. False: there isn't one. */
export function takePileAt(cx: number, cy: number): boolean {
  const { placements } = getState();
  const room = placements.find((p) => {
    const def = getDef(p.defId);
    return !!def && def.layer !== 'decor' && cx >= p.x && cx < p.x + def.w && cy >= p.y && cy < p.y + def.h;
  });
  const n = room ? collectPile(room.id) : 0;
  if (!room || n === 0) return false;
  const { x, y } = pileSpot(room);
  flyGems(n, x, y - 24, purse());
  sfx.gems(n);
  return true;
}

function takeLumps(found: Lump[]): void {
  const n = collectLumps(found.map((l) => l.id));
  if (n === 0) return;
  for (const l of found) {
    flyGems(Math.ceil(n / found.length), (l.x + 0.5) * ART_CELL, (l.y + 0.5) * ART_CELL, purse());
    dust(l.x + 0.2, l.y + 0.2, 0.6, 0.6, '#7ff0ff');
  }
  sfx.gems(n);
}

/** A tap on open ground (world px); `reachPx` is a finger's width there. */
export function takeLumpAt(wx: number, wy: number, reachPx: number): boolean {
  const far = (l: Lump) => Math.hypot(l.x + 0.5 - wx / ART_CELL, l.y + 0.5 - wy / ART_CELL);
  const near = looseLumps(getState()).sort((a, b) => far(a) - far(b))[0];
  if (!near || far(near) > Math.max(0.6, reachPx / ART_CELL)) return false;
  takeLumps([near]);
  return true;
}

/** Collects loose gems that something gets built on. */
export function startLumpWatch(): () => void {
  let seen: unknown[] = [];
  const check = () => {
    const s = getState();
    if (s.mode !== 'adventure' || s.needsEnvironmentPick) return;
    if (seen[0] === s.placements && seen[1] === s.digSeed) return;
    seen = [s.placements, s.digSeed];
    // next tick: never setState from inside a store notification
    if (lumpsUnder(s.placements, looseLumps(s)).length > 0) {
      setTimeout(() => takeLumps(lumpsUnder(getState().placements, looseLumps(getState()))), 250);
    }
  };
  check();
  return subscribe(check);
}
