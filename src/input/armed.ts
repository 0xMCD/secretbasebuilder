/**
 * Tap-tap placement. Both placement styles always work:
 *  - DRAG a tile into the base (input/catalogDrag.ts), or
 *  - TAP a tile to ARM it, then TAP a spot in the base (input/pointerController.ts).
 * Armed state is UI-only (never saved).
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

export function onArmedChange(l: () => void): () => void {
  armedListeners.add(l);
  return () => armedListeners.delete(l);
}
