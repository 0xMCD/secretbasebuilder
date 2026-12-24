import { useEffect, useRef } from 'react';
import { removeModule } from '../core/actions';
import { startingRooms } from '../core/adventure';
import { getState } from '../core/store';
import { redo, undo } from '../core/undo';
import { attachPointerController } from '../input/pointerController';
import { fitWholeBase, initRenderer, zoomBy } from '../render/renderer';
import { arm } from '../input/armed';
import { startDigWatch } from '../input/digging';
import { getDef } from '../core/catalog';
import { deserialize } from '../persistence/save';
import { loadLastBase, startAutosave } from '../persistence/slots';
import { decodeShare, shareCodeFromHash } from '../persistence/share';
import { useArmed, useGameState } from './hooks';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { StartScreen } from './StartScreen';
import { OpenBaseDialog, useOpenBase } from './OpenBase';
import { Inspector } from './Inspector';
import { DigToast } from './DigToast';
import { EventCenter } from './Events';
import { AutoDigToggle, ZoomModeButton } from './CanvasToggles';

// Restore before first render so returning players skip the start screen.
loadLastBase();

export function App() {
  const state = useGameState();
  const armed = useArmed();
  const armedDef = armed ? getDef(armed.defId) : undefined;
  const startingCount = state.mode === 'adventure' ? startingRooms().length : 0;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // A base arriving by link or file; may wait for the player's OK.
  const opening = useOpenBase(() => getState().mode);

  useEffect(() => {
    const code = shareCodeFromHash(location.hash);
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.search);
    void decodeShare(code)
      .then((json) => {
        opening.request({ save: deserialize(json).save, shared: true });
      })
      .catch(() => {
        // Mangled link — ignore and start normally.
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      <TopBar onOpen={(save) => opening.request({ save, shared: false })} />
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
            state.placements.length <= startingCount &&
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
          <DigToast key={`dig-${state.mode}`} />
          <EventCenter key={state.mode} />
        </div>
        <Sidebar key={state.mode} canvasRef={canvasRef} />
      </div>
      {state.needsEnvironmentPick && !opening.ask && <StartScreen />}
      {opening.ask && (
        <OpenBaseDialog ask={opening.ask} onOpen={() => opening.open(opening.ask!)} onCancel={opening.cancel} />
      )}
    </div>
  );
}
