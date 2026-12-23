import { useEffect, useRef, useState } from 'react';
import { openSharedBase, removeModule } from '../core/actions';
import { getState } from '../core/store';
import type { SaveFile } from '../core/types';
import { redo, undo } from '../core/undo';
import { attachPointerController } from '../input/pointerController';
import { fitWholeBase, initRenderer, zoomBy } from '../render/renderer';
import { arm } from '../input/armed';
import { startDigWatch } from '../input/digging';
import { getDef } from '../core/catalog';
import { deserialize, loadAutosave, startAutosave } from '../persistence/save';
import { decodeShare, shareCodeFromHash } from '../persistence/share';
import { useArmed, useGameState } from './hooks';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { EnvironmentPicker } from './EnvironmentPicker';
import { Inspector } from './Inspector';
import { DigToast } from './DigToast';
import { EventCenter } from './Events';
import { AutoDigToggle, ZoomModeButton } from './CanvasToggles';

// Restore before first render so returning players skip the start screen.
loadAutosave();

export function App() {
  const state = useGameState();
  const armed = useArmed();
  const armedDef = armed ? getDef(armed.defId) : undefined;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // A base arriving via share link, awaiting the player's OK to replace theirs.
  const [pendingShare, setPendingShare] = useState<SaveFile | null>(null);

  useEffect(() => {
    const code = shareCodeFromHash(location.hash);
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.search);
    void decodeShare(code)
      .then((json) => {
        const { save } = deserialize(json);
        if (getState().placements.length > 0) {
          setPendingShare(save); // don't silently clobber their base
        } else {
          openSharedBase(save);
        }
      })
      .catch(() => {
        // Mangled link — ignore and start normally.
      });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const stopRenderer = initRenderer(canvas);
    const stopPointer = attachPointerController(canvas);
    const stopAutosave = startAutosave();
    const stopDigWatch = startDigWatch();

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        arm(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && getState().selectedId) {
        removeModule(getState().selectedId!);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      stopDigWatch();
      stopAutosave();
      stopPointer();
      stopRenderer();
    };
  }, []);

  return (
    <div className="app">
      <TopBar />
      <div className="main">
        <div className="canvas-wrap">
          <canvas ref={canvasRef} className="world" />
          {armedDef ? (
            <div className="armed-banner" role="status">
              <span>
                Tap a spot to place <b>{armedDef.name}</b>
              </span>
              <button className="armed-cancel" onClick={() => arm(null)} aria-label="Stop placing">
                ✕
              </button>
            </div>
          ) : (
            state.placements.length === 0 &&
            !state.needsEnvironmentPick && (
              <div className="hint">Tap a room card, then tap the glowing spot — or drag it in!</div>
            )
          )}
          <AutoDigToggle />
          <div className="cam-controls">
            <ZoomModeButton />
            <button className="cam-btn" onClick={() => zoomBy(1.5)} title="Zoom in" aria-label="Zoom in">
              +
            </button>
            <button className="cam-btn" onClick={() => zoomBy(1 / 1.5)} title="Zoom out" aria-label="Zoom out">
              −
            </button>
            <button className="cam-btn" onClick={fitWholeBase} title="See the whole base" aria-label="See the whole base">
              ⤢
            </button>
          </div>
          <Inspector />
          <DigToast />
          <EventCenter />
        </div>
        <Sidebar canvasRef={canvasRef} />
      </div>
      {state.needsEnvironmentPick && !pendingShare && <EnvironmentPicker />}
      {pendingShare && (
        <div className="confirm-backdrop">
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">Open shared base?</div>
            <p className="confirm-text">
              Someone sent you “{pendingShare.baseName}” ({pendingShare.placements.length} rooms).
              Opening it replaces your current base — use 📁 Base → Save file first if you want to keep
              yours.
            </p>
            <div className="confirm-actions">
              <button className="btn" onClick={() => setPendingShare(null)}>
                Keep mine
              </button>
              <button
                className="btn active"
                onClick={() => {
                  openSharedBase(pendingShare);
                  setPendingShare(null);
                }}
              >
                Open it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
