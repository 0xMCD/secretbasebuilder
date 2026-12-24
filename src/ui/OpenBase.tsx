import { useState } from 'react';
import type { Mode, SaveFile } from '../core/types';
import { arm } from '../input/armed';
import { openBase, wouldReplace } from '../persistence/slots';
import { fitWholeBase } from '../render/renderer';
import { MODES } from './modes';

export interface Opening {
  save: SaveFile;
  /** From a friend's link (opens in Creative), not a file. */
  shared: boolean;
}

/** Opens a base from a link or file; asks first when it would replace one the
 * player may not be expecting to lose. `ask` renders as OpenBaseDialog. */
export function useOpenBase(currentMode: () => Mode) {
  const [ask, setAsk] = useState<Opening | null>(null);
  const open = (o: Opening) => {
    arm(null);
    openBase(o.save, o.shared);
    fitWholeBase();
    setAsk(null);
  };
  const request = (o: Opening) => {
    const mode = o.shared ? 'creative' : o.save.mode;
    // loading a file over the base on screen is what "Load file" says it does
    const expected = !o.shared && mode === currentMode();
    if (!expected && wouldReplace(mode)) setAsk(o);
    else open(o);
  };
  return { ask, request, open, cancel: () => setAsk(null) };
}

export function OpenBaseDialog({ ask, onOpen, onCancel }: { ask: Opening; onOpen: () => void; onCancel: () => void }) {
  const mode = ask.shared ? 'creative' : ask.save.mode;
  const mine = wouldReplace(mode);
  const count = ask.save.placements.length;
  return (
    <div className="confirm-backdrop">
      <div className="confirm-dialog">
        <div className="confirm-title">{ask.shared ? 'Open shared base?' : `Open this ${MODES[mode].name} base?`}</div>
        <p className="confirm-text">
          {ask.shared ? 'Someone sent you' : 'This file is'} “{ask.save.baseName}” ({count === 1 ? '1 room' : `${count} rooms`}). Opening
          it replaces your {MODES[mode].name} base{mine ? ` “${mine.baseName}”` : ''}. To keep yours, use 📁 Base → Save file
          first.
        </p>
        <div className="confirm-actions">
          <button className="btn" onClick={onCancel}>
            Keep mine
          </button>
          <button className="btn active" onClick={onOpen}>
            Open it
          </button>
        </div>
      </div>
    </div>
  );
}
