/**
 * Newcomers, live (Adventure): two people wait by the hatch; when the chosen
 * one's three wishes are all true they move in, everybody dances, and off they
 * go to see the room they wished for. The rules are in core/newcomers.ts; the
 * wish bar and cards are ui/Newcomers.tsx.
 */
import { ART_CELL } from '../core/grid';
import { moveIn } from '../core/actions';
import { getDef } from '../core/catalog';
import { chosen, getNewcomer, granted, waiting, type Newcomer } from '../core/newcomers';
import { getState } from '../core/store';
import { sfx } from '../audio/sound';
import { addGuest, removeGuest, say, settleIn, startParty, type Guest } from './agents';
import { SHAFT_X } from './entrance';
import { celebrate } from './events';

/** Where they stand: next to the hatch, clear of the drone's crate. */
const STANDS = [SHAFT_X + ART_CELL * 0.55, SHAFT_X + ART_CELL * 1.1];
/** Seconds between the last wish coming true and the big moment. */
const SUSPENSE = 0.9;
/** Seconds after someone moves in before the next person turns up. */
const BREATHER = 7;

let here = new Map<string, Guest>();
let base = '';
let pause = 0;
let joy = 0;
let seen: { id: string | null; ticks: number; from: unknown[] } = { id: null, ticks: 0, from: [] };

const listeners = new Set<(who: Newcomer) => void>();
/** Someone just moved in. */
export function onMoveIn(fn: (who: Newcomer) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const askListeners = new Set<() => void>();
/** Someone waiting was tapped: time to choose. */
export function onNewcomerTap(fn: () => void): () => void {
  askListeners.add(fn);
  return () => askListeners.delete(fn);
}

function clear(): void {
  for (const g of here.values()) removeGuest(g);
  here = new Map();
  joy = pause = 0;
  seen = { id: null, ticks: 0, from: [] };
}

export function updateNewcomers(dt: number): void {
  const s = getState();
  const now = s.mode === 'adventure' && !s.needsEnvironmentPick ? String(s.digSeed) : '';
  const opened = now !== base;
  if (opened) {
    clear();
    base = now;
  }
  if (!now) return;
  pause = Math.max(0, pause - dt);

  const list = waiting(s);
  for (const [id, g] of here) {
    if (g.gone || !list.some((n) => n.id === id)) {
      removeGuest(g);
      here.delete(id);
    }
  }
  for (const n of list) {
    if (here.has(n.id) || pause > 0) continue;
    const stand = STANDS.find((x) => ![...here.values()].some((g) => g.stand === x))!;
    const g = addGuest('newcomer', [], { friend: n.id, stand, here: opened });
    if (!g) return; // no way in yet
    here.set(n.id, g);
    if (!opened) sfx.doorbell();
  }

  // is the chosen one's list filling up?
  const who = chosen(s);
  const g = who && here.get(who.id);
  if (!who || !g) {
    joy = 0;
    return;
  }
  const from = [s.placements, s.treasures, who.id];
  if (from.some((v, i) => v !== seen.from[i])) {
    const ticks = granted(who, s).filter(Boolean).length;
    if (seen.id === who.id && ticks > seen.ticks) {
      say(g, '<3', 2);
      sfx.wish();
    }
    joy = ticks === who.wishes.length ? joy || SUSPENSE : 0;
    seen = { id: who.id, ticks, from };
  }
  if (joy > 0 && (joy -= dt) <= 0) {
    joy = 0;
    if (moveIn() !== who.id) return;
    here.delete(who.id);
    settleIn(g, who.id, wishedRoom(who));
    celebrate(g.x, g.y - 90);
    startParty(4);
    sfx.fanfare();
    pause = BREATHER;
    listeners.forEach((fn) => fn(who));
  }
}

/** The first thing they'll want to see: a room they wished for. */
function wishedRoom(who: Newcomer): string | null {
  const kinds = who.wishes.flatMap((w) => (w.type === 'hasKind' ? [w.kind] : w.type === 'adjacentKinds' ? [w.a] : []));
  const rooms = getState().placements.filter((p) => getDef(p.defId)?.layer !== 'decor');
  for (const kind of kinds) {
    const room = rooms.filter((p) => getDef(p.defId)?.kind === kind).pop();
    if (room) return room.id;
  }
  return null;
}

/** A tap at a world point. True if it landed on someone waiting. */
export function tapNewcomer(x: number, y: number, reach: number): boolean {
  for (const [id, g] of here) {
    if (Math.abs(x - g.x) > 26 + reach || Math.abs(y - (g.y - 45)) > 50 + reach) continue;
    say(g, ['HI!', 'HELLO', '<3'][Math.floor(Math.random() * 3)]);
    sfx.tap();
    if (getNewcomer(id)) askListeners.forEach((fn) => fn());
    return true;
  }
  return false;
}
