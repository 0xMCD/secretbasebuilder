/**
 * Zoom mode (per-device preference, default OFF). Getting around is always
 * pan: drag / one-finger swipe, and the mouse wheel or a two-finger trackpad
 * swipe scrolls the view. With zoom mode ON the wheel zooms instead and a
 * double-tap on a room glides in to it. Explicit zoom gestures (+ / − / ⤢
 * buttons, touch pinch, trackpad pinch = ctrl+wheel) always work.
 */
const KEY = 'secret-base-builder:zoommode';
const listeners = new Set<() => void>();

export function getZoomMode(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setZoomMode(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* private mode: just won't persist */
  }
  for (const fn of listeners) fn();
}

export function onZoomModeChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
