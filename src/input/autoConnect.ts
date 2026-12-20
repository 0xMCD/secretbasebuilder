/**
 * Auto-connect ("auto-dig"): when a freshly placed room can't be reached,
 * build the cheapest hallway/shaft route to the base (core/routes) as its own
 * undo step, a beat after the room lands so the tunnel visibly "digs in"
 * second. The preference is per-device (localStorage), default ON; with it
 * off, stranded rooms just get the "can't reach" marker + Connect button.
 */
import { connectRoom } from '../core/actions';
import { CONNECTOR_KINDS, getDef } from '../core/catalog';
import { strandedIds } from '../core/routes';
import { getState } from '../core/store';
import type { Placement } from '../core/types';
import { sfx } from '../audio/sound';

const PREF_KEY = 'secret-base-builder:autoconnect';
/** Auto routes longer than this aren't built silently (Connect still can). */
const AUTO_MAX_CELLS = 30;
const DIG_DELAY_MS = 420;

export function getAutoConnect(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setAutoConnect(on: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, on ? '1' : '0');
  } catch {
    /* private mode: preference just won't persist */
  }
  for (const fn of listeners) fn(null);
}

export interface DigEvent {
  roomName: string;
  pieces: number;
}
type Listener = (e: DigEvent | null) => void;
const listeners = new Set<Listener>();

/** Subscribe to tunnel-dug events (null = preference changed). */
export function onDig(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Connect a room now (Connect button / auto). Returns true if it dug. */
export function digTo(id: string, maxCells = Infinity): boolean {
  const room = getState().placements.find((p) => p.id === id);
  const pieces = connectRoom(id, maxCells);
  if (!room || !pieces) return false;
  sfx.place();
  const name = getDef(room.defId)?.name ?? 'room';
  for (const fn of listeners) fn({ roomName: name, pieces: pieces.length });
  return true;
}

/** Call after a successful placeModule. */
export function afterPlace(p: Placement): void {
  if (!getAutoConnect()) return;
  const def = getDef(p.defId);
  // connectors are what kids use to build routes by hand: never second-guess them
  if (!def || def.layer === 'decor' || CONNECTOR_KINDS.has(def.kind)) return;
  setTimeout(() => {
    if (!strandedIds(getState().placements).includes(p.id)) return;
    digTo(p.id, AUTO_MAX_CELLS);
  }, DIG_DELAY_MS);
}
