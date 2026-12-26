import { useState } from 'react';
import type { SaveFile } from '../core/types';
import { canRedo, canUndo, redo, undo } from '../core/undo';
import { BookButton } from './Book';
import { ChallengeStamper } from './Challenges';
import { MenuButton } from './Menu';
import { Newcomers } from './Newcomers';
import { Purse } from './Purse';
import { useGameState } from './hooks';

/**
 * The only things that float over the top of the base. Left: what you have and
 * what you're after (gems, wishes). Right: undo, the book, and one menu with
 * everything else in it.
 */
export function Hud({ onOpen }: { onOpen: (save: SaveFile) => void }) {
  const state = useGameState();
  // Undone something? Then, and only then, there's a way to put it back.
  const [undone, setUndone] = useState(false);
  return (
    <div className="hud">
      <div className="hud-left">
        {state.mode === 'adventure' ? (
          <>
            <Purse />
            <Newcomers key={state.digSeed} />
          </>
        ) : (
          <ChallengeStamper />
        )}
      </div>
      <div className="hud-right">
        <button
          className="hud-btn"
          onClick={() => {
            undo();
            setUndone(true);
          }}
          disabled={!canUndo()}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          ↩
        </button>
        {undone && canRedo() && (
          <button className="hud-btn" onClick={redo} title="Redo (Ctrl+Y)" aria-label="Redo">
            ↪
          </button>
        )}
        <BookButton />
        <MenuButton onOpen={onOpen} />
      </div>
    </div>
  );
}
