/**
 * Canvas gestures via Pointer Events (mouse + touch unified):
 *   drag empty space → pan · drag a placed module → move it · tap → select
 *   tap with a catalog card ARMED → place it there (tap-tap placement)
 *   tap a visitor, delivery or falling star → render/events.ts
 *   tap a room with gems in it → collect them (input/gems.ts)
 *   tap a lump in the dirt → dig (input/digging.ts)
 *   wheel / trackpad swipe → pan (zoom mode: wheel zooms, double-tap a room
 *   glides in) · two-finger pinch / trackpad pinch → zoom, always
 */
import { ART_CELL, placementAt } from '../core/grid';
import { getDef } from '../core/catalog';
import { getState } from '../core/store';
import { moveModule, placeModule, select } from '../core/actions';
import { arm, getArmed, onArmedChange } from './armed';
import { triggerReaction } from '../render/reactions';
import { reject } from '../render/juice';
import { sfx, unlockAudio } from '../audio/sound';
import { panBy, screenToCell, zoomAt } from '../render/camera';
import {
  cancelCameraAnim, getCamera, getGhost, getViewSize, requestRedraw, setGhost, zoomToPlacement,
} from '../render/renderer';
import { afterPlace } from './autoConnect';
import { getZoomMode } from './zoomMode';
import { digAt } from './digging';
import { takeLumpAt, takePileAt, tapSeam } from './gems';
import { tapEvent } from '../render/events';
import { fitAround } from '../core/mines';
import { tapNewcomer } from '../render/newcomers';

const TAP_SLOP = 6; // px before a press becomes a drag
const DOUBLE_TAP_MS = 320;
const FINGER = 24; // px: how far off a buried treasure a tap can land

interface PointerInfo {
  x: number;
  y: number;
}

export function attachPointerController(canvas: HTMLCanvasElement): () => void {
  const pointers = new Map<number, PointerInfo>();
  let mode: 'idle' | 'pan' | 'move' | 'pinch' = 'idle';
  let downX = 0;
  let downY = 0;
  let movedPastSlop = false;
  let movingId: string | null = null;
  let grabDx = 0; // grab offset in cells, keeps the module under the finger
  let grabDy = 0;
  let pinchDist = 0;
  let lastTap = { at: 0, id: '' as string | null };

  /** Armed card footprint centered on a screen point (same rule as dragging). */
  const armedCell = (sx: number, sy: number): [number, number] | null => {
    const a = getArmed();
    const def = a && getDef(a.defId);
    if (!def) return null;
    const [cx, cy] = screenToCell(getCamera(), sx, sy);
    return fitAround(getState(), def, cx, cy);
  };

  /** Mouse/pen hovering with a card armed: preview where it would land. */
  const hoverGhost = (p: PointerInfo) => {
    const a = getArmed();
    const cell = armedCell(p.x, p.y);
    if (a && cell) setGhost({ defId: a.defId, theme: a.theme, cx: cell[0], cy: cell[1] });
  };
  const clearHoverGhost = () => {
    if (pointers.size === 0 && !getGhost()?.moveId) setGhost(null);
  };
  const offArmed = onArmedChange(() => {
    if (!getArmed()) clearHoverGhost();
  });

  const pos = (e: PointerEvent): PointerInfo => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const tapVisitor = (e: PointerEvent): boolean => {
    const cam = getCamera();
    const p = pos(e);
    const at = [cam.offsetX + p.x / cam.zoom, cam.offsetY + p.y / cam.zoom, FINGER / 2 / cam.zoom] as const;
    return tapNewcomer(...at) || tapEvent(...at);
  };

  const onDown = (e: PointerEvent) => {
    unlockAudio(); // browsers only allow audio after a user gesture
    cancelCameraAnim();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pos(e));
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      mode = 'pinch';
      setGhost(null);
      return;
    }
    const p = pos(e);
    downX = p.x;
    downY = p.y;
    movedPastSlop = false;
    mode = 'idle';
    const [cx, cy] = screenToCell(getCamera(), p.x, p.y);
    const hit = placementAt(getState().placements, cx, cy);
    if (hit) {
      movingId = hit.id;
      grabDx = cx - hit.x;
      grabDy = cy - hit.y;
    } else {
      movingId = null;
    }
  };

  const onMove = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType !== 'touch' && pointers.size === 0) hoverGhost(pos(e));
      return;
    }
    const prev = pointers.get(e.pointerId)!;
    const p = pos(e);
    pointers.set(e.pointerId, p);

    if (mode === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const { w, h } = getViewSize();
      if (pinchDist > 0) zoomAt(getCamera(), midX, midY, dist / pinchDist, w, h);
      pinchDist = dist;
      requestRedraw();
      return;
    }

    if (!movedPastSlop && Math.hypot(p.x - downX, p.y - downY) > TAP_SLOP) {
      movedPastSlop = true;
      if (movingId) {
        const placement = getState().placements.find((pl) => pl.id === movingId);
        if (placement) {
          mode = 'move';
          setGhost({
            defId: placement.defId,
            theme: placement.theme,
            cx: placement.x,
            cy: placement.y,
            moveId: placement.id,
          });
        }
      } else {
        mode = 'pan';
        if (!getGhost()?.moveId) setGhost(null); // hide the armed hover preview while panning
      }
    }

    if (mode === 'pan') {
      const { w, h } = getViewSize();
      panBy(getCamera(), p.x - prev.x, p.y - prev.y, w, h);
      requestRedraw();
    } else if (mode === 'move') {
      const [cx, cy] = screenToCell(getCamera(), p.x, p.y);
      const g = getGhost();
      if (g) setGhost({ ...g, cx: cx - grabDx, cy: cy - grabDy });
    }
  };

  const onUp = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);

    if (mode === 'pinch') {
      if (pointers.size < 2) mode = pointers.size === 1 ? 'pan' : 'idle';
      return;
    }

    if (mode === 'move') {
      const g = getGhost();
      if (g?.moveId) {
        if (!moveModule(g.moveId, g.cx, g.cy)) {
          reject(g.defId, g.theme, g.cx, g.cy); // didn't fit: wobble back
          sfx.invalid();
        }
        select(g.moveId);
      }
      setGhost(null);
    } else if (e.type === 'pointercancel') {
      // the browser took the gesture: never place or select on a cancel
    } else if (!movedPastSlop && tapVisitor(e)) {
      // the inspector, a delivery, a lost dog or a falling star took it
    } else if (!movedPastSlop && getArmed()) {
      // Tap-tap placement: a card is armed, so this tap drops it here.
      const a = getArmed()!;
      const p = pos(e);
      const cell = armedCell(p.x, p.y);
      const placed = cell ? placeModule(a.defId, a.theme, cell[0], cell[1]) : null;
      if (placed) {
        afterPlace(placed);
        arm(null);
        setGhost(null);
      } else if (cell) {
        reject(a.defId, a.theme, cell[0], cell[1]); // stays armed: try another spot
        sfx.invalid();
      }
    } else if (!movedPastSlop && takePileAt(...screenToCell(getCamera(), downX, downY))) {
      // gems first; the next tap opens the room's panel
    } else if (!movedPastSlop) {
      // Tap: select module under pointer, or clear selection — and if the
      // module has a tap reaction (rocket test-fire, disco party, feeding
      // time, bounce show), set it off. A quick second tap on the same room
      // glides the camera in to it.
      const now = performance.now();
      const placement = movingId ? getState().placements.find((p) => p.id === movingId) : undefined;
      const isDouble = getZoomMode() && !!placement && lastTap.id === movingId && now - lastTap.at < DOUBLE_TAP_MS;
      lastTap = isDouble ? { at: 0, id: null } : { at: now, id: movingId };
      select(movingId);
      if (!placement && e.type === 'pointerup') {
        // open ground: maybe there's treasure under that finger
        const cam = getCamera();
        const p = pos(e);
        const wx = cam.offsetX + p.x / cam.zoom;
        const wy = cam.offsetY + p.y / cam.zoom;
        if (!takeLumpAt(wx, wy, FINGER / cam.zoom) && !tapSeam(Math.floor(wx / ART_CELL), Math.floor(wy / ART_CELL))) digAt(wx, wy, FINGER / cam.zoom);
      }
      if (placement) {
        if (isDouble) {
          zoomToPlacement(placement);
        } else {
          sfx.tap();
          triggerReaction(placement);
        }
      }
    }
    mode = 'idle';
    movingId = null;
    if (e.pointerType !== 'touch') hoverGhost(pos(e));
  };

  const onLeave = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') clearHoverGhost();
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    cancelCameraAnim();
    const rect = canvas.getBoundingClientRect();
    const { w, h } = getViewSize();
    // deltaMode 1 = lines (some mice), 2 = pages
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1;
    if (e.ctrlKey || getZoomMode()) {
      // trackpad pinch arrives as ctrl+wheel: an explicit zoom, always honoured
      const factor = Math.pow(e.ctrlKey ? 1.01 : 1.0015, -e.deltaY * unit);
      zoomAt(getCamera(), e.clientX - rect.left, e.clientY - rect.top, factor, w, h);
    } else {
      // getting around: wheel scrolls the view, shift+wheel scrolls sideways
      let dx = e.deltaX * unit;
      let dy = e.deltaY * unit;
      if (e.shiftKey && dx === 0) {
        dx = dy;
        dy = 0;
      }
      panBy(getCamera(), -dx, -dy, w, h);
    }
    requestRedraw();
  };

  // After a touch the browser also sends a click, aimed at whatever is under the
  // finger by then. A tap here can open a room's panel right there,
  // and the click would press one of its buttons. Nothing here needs clicks.
  const noClick = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
  };
  canvas.addEventListener('touchend', noClick, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.style.touchAction = 'none'; // we own all gestures

  return () => {
    canvas.removeEventListener('touchend', noClick);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('wheel', onWheel);
    offArmed();
  };
}
