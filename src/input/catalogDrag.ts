/**
 * Custom drag from the build bar (HTML5 drag-and-drop doesn't work on touch).
 * A press on a tile becomes a DRAG once the pointer travels past a small
 * slop: a floating thumbnail follows it; over the canvas it becomes a
 * grid-snapped ghost; releasing places the module (centered on the pointer).
 * A press released WITHOUT travelling is a TAP, which the tile's own click
 * handler takes (ui/BuildBar.tsx) to arm it for tap-tap placement. Not on
 * pointerup: that swaps the row for the picked panel, and on touch the click
 * that follows would land on whatever size or style is now under the finger.
 *
 * Touch coexistence: tiles use `touch-action: pan-x`, so swiping along the
 * row stays a native browser gesture. When the browser claims the gesture it
 * fires pointercancel — that ABORTS the drag (never places). Only a drag the
 * browser leaves to us (up toward the canvas) can place a module.
 */
import type { DefId, ThemeId } from '../core/types';
import { getDef } from '../core/catalog';
import { placeModule } from '../core/actions';
import { screenToCell } from '../render/camera';
import { getCamera, setGhost } from '../render/renderer';
import { getThumbnailURL } from '../render/sprites';
import { reject } from '../render/juice';
import { sfx, unlockAudio } from '../audio/sound';
import { arm } from './armed';
import { afterPlace } from './autoConnect';

const DRAG_SLOP = 8; // px a press must travel before it's a drag, not a tap

let dragged = false;
/** Did the last press on a tile turn into a drag? (Then its click isn't a tap.) */
export const wasDrag = (): boolean => dragged;

export function beginCatalogDrag(
  defId: DefId,
  theme: ThemeId,
  e: PointerEvent,
  canvas: HTMLCanvasElement,
): void {
  const def = getDef(defId);
  if (!def) return;
  e.preventDefault();
  unlockAudio();
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;
  dragged = false;

  // Floating preview that follows the pointer until it's over the canvas.
  const preview = document.createElement('img');
  preview.src = getThumbnailURL(def, theme);
  preview.style.cssText =
    'position:fixed;pointer-events:none;z-index:1000;opacity:0.85;height:48px;transform:translate(-50%,-50%);display:none;';
  document.body.appendChild(preview);

  const cellFor = (ev: PointerEvent): [number, number] | null => {
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    if (sx < 0 || sy < 0 || sx > rect.width || sy > rect.height) return null;
    const [cx, cy] = screenToCell(getCamera(), sx, sy);
    // Center the module footprint on the pointer.
    return [cx - Math.floor((def.w - 1) / 2), cy - Math.floor((def.h - 1) / 2)];
  };

  const onMove = (ev: PointerEvent) => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_SLOP) return;
      dragging = true;
      dragged = true;
    }
    preview.style.left = `${ev.clientX}px`;
    preview.style.top = `${ev.clientY}px`;
    const cell = cellFor(ev);
    if (cell) {
      preview.style.display = 'none'; // the canvas ghost takes over
      setGhost({ defId, theme, cx: cell[0], cy: cell[1] });
    } else {
      preview.style.display = '';
      setGhost(null);
    }
  };

  const cleanup = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    preview.remove();
    setGhost(null);
    // A drag supersedes whatever was armed. Not before it ends: disarming takes
    // the picked tile off the page, and a touch drag ends with its element.
    if (dragging) arm(null);
  };

  const onUp = (ev: PointerEvent) => {
    cleanup();
    if (!dragging) return;
    const cell = cellFor(ev);
    if (!cell) return;
    // Placing plays its own landing effects (the renderer sees the new room);
    // a drop that doesn't fit wobbles red with a gentle "nope".
    const placed = placeModule(defId, theme, cell[0], cell[1]);
    if (placed) afterPlace(placed);
    else {
      reject(defId, theme, cell[0], cell[1]);
      sfx.invalid();
    }
  };

  /** Browser took the gesture over (e.g. the list started scrolling). */
  const onCancel = () => cleanup();

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  onMove(e);
}
