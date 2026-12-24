import { useEffect, useRef } from 'react';
import { removeModule } from '../core/actions';
import { startingRooms } from '../core/adventure';
import { canAfford, looseLumps, LUMP_GEMS, priceOf, worth } from '../core/economy';
import { getState } from '../core/store';
import type { GameState } from '../core/types';
import { redo, undo } from '../core/undo';
import { attachPointerController } from '../input/pointerController';
import { fitWholeBase, initRenderer, showSeam, zoomBy } from '../render/renderer';
import { arm } from '../input/armed';
import { startDigWatch } from '../input/digging';
import { startLumpWatch } from '../input/gems';
import { getDef } from '../core/catalog';
import { deserialize } from '../persistence/save';
import { loadLastBase, startAutosave } from '../persistence/slots';
import { decodeShare, shareCodeFromHash } from '../persistence/share';
import { useArmed, useGameState, useNotice } from './hooks';
import { isMine, openSeams } from '../core/mines';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { StartScreen } from './StartScreen';
import { OpenBaseDialog, useOpenBase } from './OpenBase';
import { Inspector } from './Inspector';
import { DigToast } from './DigToast';
import { EventCenter } from './Events';
import { Newcomers } from './Newcomers';
import { AutoDigToggle, ZoomModeButton } from './CanvasToggles';

// Restore before first render so returning players skip the start screen.
loadLastBase();

/** One thing to try next, while a base is brand new. */
function hintFor(s: GameState): string | null {
  if (s.needsEnvironmentPick) return null;
  if (s.mode === 'creative') {
    return s.placements.length === 0 ? 'Tap a room card, then tap the glowing spot — or drag it in!' : null;
  }
  const start = startingRooms();
  if (s.placements.length <= start.length) {
    return s.lumps.length < 3 && looseLumps(s).length > 0
      ? '💎 Tap the shiny gems in the dirt!'
      : 'Tap a glowing room card, then tap the dirt next to the elevator!';
  }
  const fromLumps = s.lumps.length * LUMP_GEMS;
  const collected = s.earned > worth(start) + fromLumps;
  if (!collected && Object.keys(s.piles).length > 0) return '💎 Someone left gems! Tap the room to grab them.';
  const rooms = s.placements.filter((p) => priceOf(p.defId) > 0);
  const mine = rooms.some((p) => isMine(getDef(p.defId)!.kind));
  return rooms.length >= 4 && rooms.length <= 6 && !mine && openSeams(s).length > 0 && canAfford(s, 'gemmine_2x1')
    ? '⛏️ Pick the Gem Mine card to dig on a sparkly seam!'
    : null;
}

export function App() {
  const state = useGameState();
  const armed = useArmed();
  const armedDef = armed ? getDef(armed.defId) : undefined;
  const notice = useNotice();
  // Picked a mine: make sure there's a seam on screen to put it on.
  const digging = state.mode === 'adventure' && !!armedDef && isMine(armedDef.kind);
  useEffect(() => {
    if (digging) showSeam();
  }, [digging]);
  const hint = notice ?? hintFor(state);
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
    const stopLumpWatch = startLumpWatch();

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
      stopLumpWatch();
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
                {state.mode === 'adventure' && isMine(armedDef.kind) ? 'Tap a sparkly seam' : 'Tap a spot'} to place <b>{armedDef.name}</b>
              </span>
              <button className="armed-cancel" onClick={() => arm(null)} aria-label="Stop placing">
                ✕
              </button>
            </div>
          ) : (
            hint && <div className="hint">{hint}</div>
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
          {state.mode === 'adventure' && <Newcomers key={state.digSeed} />}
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
