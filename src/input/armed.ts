/**
 * Tap-tap placement + "recently used". Both placement styles always work:
 *  - DRAG a card into the base (input/catalogDrag.ts), or
 *  - TAP a card to ARM it, then TAP a spot in the base (input/pointerController.ts).
 * Armed state is UI-only (never saved); recents persist in localStorage.
 */
import type { DefId, ThemeId } from '../core/types';

export interface Armed {
  defId: DefId;
  theme: ThemeId;
}

let armed: Armed | null = null;
const armedListeners = new Set<() => void>();

export function getArmed(): Armed | null {
  return armed;
}

export function arm(a: Armed | null): void {
  armed = a;
  for (const l of armedListeners) l();
}

/** Tapping the armed card again disarms it; tapping another switches. */
export function toggleArm(a: Armed): void {
  arm(armed && armed.defId === a.defId && armed.theme === a.theme ? null : a);
}

export function onArmedChange(l: () => void): () => void {
  armedListeners.add(l);
  return () => armedListeners.delete(l);
}

// --- recently used (persisted) ---

const RECENT_KEY = 'secret-base-builder:recent';
const MAX_RECENT = 6;
let recent: Armed[] = readRecent();
const recentListeners = new Set<() => void>();

function readRecent(): Armed[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    return Array.isArray(raw)
      ? raw.filter((r): r is Armed => typeof r?.defId === 'string' && typeof r?.theme === 'string').slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

export function getRecent(): Armed[] {
  return recent;
}

/** Call after a successful placement from the catalog (drag or tap-tap). */
export function recordRecent(a: Armed): void {
  recent = [a, ...recent.filter((r) => !(r.defId === a.defId && r.theme === a.theme))].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // storage blocked: recents still work this session
  }
  for (const l of recentListeners) l();
}

export function onRecentChange(l: () => void): () => void {
  recentListeners.add(l);
  return () => recentListeners.delete(l);
}
