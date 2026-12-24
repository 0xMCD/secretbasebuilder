/**
 * Save slots: one localStorage autosave per mode, so Creative and Adventure
 * are two separate bases. Switching writes the current one first and never
 * touches the other. If the browser won't store anything (full, or a
 * sandboxed iframe), the slot is kept in memory so switching still loses
 * nothing while the page is open.
 */
import { loadBase, openSharedBase, startNew, startOver } from '../core/actions';
import { getState, subscribe } from '../core/store';
import type { Mode, SaveFile } from '../core/types';
import { deserialize, serialize } from './save';

const SLOT_KEY: Record<Mode, string> = {
  creative: 'secret-base-builder:save:v1', // the only slot there used to be
  adventure: 'secret-base-builder:adventure:v1',
};
const MODE_KEY = 'secret-base-builder:mode';
const DEBOUNCE_MS = 400;

const unsaved = new Map<Mode, string>();
let timer: ReturnType<typeof setTimeout> | undefined;

function remember(mode: Mode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // next visit just opens Creative first
  }
}

/** Writes the open base to its slot now. */
export function saveNow(): void {
  clearTimeout(timer);
  const s = getState();
  // Nothing to save while the start screen is up — otherwise starting over
  // would immediately re-write the slot it just cleared.
  if (s.needsEnvironmentPick) return;
  const json = JSON.stringify(serialize(s));
  try {
    localStorage.setItem(SLOT_KEY[s.mode], json);
    unsaved.delete(s.mode);
  } catch {
    unsaved.set(s.mode, json);
  }
  remember(s.mode);
}

/** Starts debounced autosave; returns an unsubscribe/cleanup function. */
export function startAutosave(): () => void {
  const unsubscribe = subscribe(() => {
    clearTimeout(timer);
    if (!getState().needsEnvironmentPick) timer = setTimeout(saveNow, DEBOUNCE_MS);
  });
  return () => {
    unsubscribe();
    clearTimeout(timer);
  };
}

/** The base saved in a slot, or null if it's empty or unreadable. */
export function readSlot(mode: Mode): SaveFile | null {
  try {
    const json = unsaved.get(mode) ?? localStorage.getItem(SLOT_KEY[mode]);
    return json ? { ...deserialize(json).save, mode } : null;
  } catch {
    return null;
  }
}

/** Opens the base played last (or the other one). False: neither exists. */
export function loadLastBase(): boolean {
  let last: Mode = 'creative';
  try {
    if (localStorage.getItem(MODE_KEY) === 'adventure') last = 'adventure';
  } catch {
    // storage blocked: nothing to load either
  }
  const save = readSlot(last) ?? readSlot(last === 'creative' ? 'adventure' : 'creative');
  if (save) loadBase(save);
  return save !== null;
}

/** Leaves the open base (saved) for the other mode's: carries on with the one
 * in that slot, or goes to pick a place for a new one. */
export function switchMode(mode: Mode): void {
  saveNow();
  const save = readSlot(mode);
  if (save) loadBase(save);
  else startNew(mode);
  remember(mode);
}

/** Deletes the open base and goes back to the start screen. */
export function deleteBase(): void {
  const { mode } = getState();
  clearTimeout(timer);
  unsaved.delete(mode);
  try {
    localStorage.removeItem(SLOT_KEY[mode]);
  } catch {
    // Storage unavailable — nothing to clear.
  }
  startOver();
}

/** Is there a base this one would replace? */
export const wouldReplace = (mode: Mode): SaveFile | null => {
  const s = getState();
  const own = s.mode === mode && !s.needsEnvironmentPick ? serialize(s) : readSlot(mode);
  return own && own.placements.length > 0 ? own : null;
};

/** Opens a save file in its own mode's slot, or a friend's shared base in
 * Creative (keeping the player's own progress there). */
export function openBase(save: SaveFile, shared: boolean): void {
  const mode: Mode = shared ? 'creative' : save.mode;
  if (getState().mode !== mode || getState().needsEnvironmentPick) switchMode(mode);
  if (shared) openSharedBase(save);
  else loadBase(save);
}
