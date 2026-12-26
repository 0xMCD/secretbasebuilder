import { canAfford, isCopy, isLastVault, paysPerVisit, priceOf } from '../core/economy';
import { KINDS, THEMES, getDef } from '../core/catalog';
import { canPlace } from '../core/grid';
import { removeModule, resizePlacement, select, setPlacementTheme } from '../core/actions';
import { useGameState } from './hooks';
import { accessIssues } from '../core/routes';
import { digsPerMinute, isMine, sizeAllowed } from '../core/mines';
import { digTo } from '../input/autoConnect';
import { useState } from 'react';
import { TREASURES } from '../core/treasures';
import { museumSlots } from '../render/treasures';
import { openBook } from './Book';
import { sizeLabel } from './format';

/**
 * Selected-module panel: shows what it is, and lets you restyle it, swap its
 * size (same kind, same spot), or delete it. Moving is direct: drag the module.
 */
export function Inspector() {
  const state = useGameState();
  const { selectedId, placements, treasures, mode } = state;
  const [noRoute, setNoRoute] = useState<string | null>(null);
  const placement = placements.find((p) => p.id === selectedId);
  if (!placement) return null;
  const stranded = accessIssues(placements).get(placement.id);
  const def = getDef(placement.defId);
  const kind = KINDS.find((k) => k.id === def?.kind);
  if (!def || !kind) return null;

  const price = mode === 'adventure' ? priceOf(def.id) : 0;
  const pays = mode === 'adventure' ? paysPerVisit(placements, placement) : 0;
  const sizes = kind.sizes.filter((s) => sizeAllowed(`${kind.id}_${s.w}x${s.h}`, mode));
  const keep = isLastVault(state, placement.id);

  return (
    <div className="inspector">
      <div className="inspector-head">
        <div>
          <div className="inspector-name">{kind.name}</div>
          <div className="inspector-blurb">{kind.blurb}</div>
        </div>
        <button className="btn icon" onClick={() => select(null)} title="Close" aria-label="Close">
          ✕
        </button>
      </div>
      <div className="inspector-row">
        <span className="inspector-label">Style</span>
        <div className="dot-row">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className={t.id === placement.theme ? 'theme-dot active' : 'theme-dot'}
              style={{ ['--swatch' as string]: t.palette.accent }}
              onClick={() => setPlacementTheme(placement.id, t.id)}
              title={t.name}
              aria-label={`Style: ${t.name}`}
            />
          ))}
        </div>
      </div>
      {sizes.length > 1 && (
        <div className="inspector-row">
          <span className="inspector-label">Size</span>
          <div className="size-row">
            {sizes.map((s, i) => {
              const id = `${kind.id}_${s.w}x${s.h}`;
              const target = getDef(id)!;
              const fits =
                id === placement.defId ||
                canPlace(placements, target, placement.x, placement.y, placement.id);
              const extra = mode === 'adventure' ? priceOf(id) - price : 0;
              const enough = canAfford(state, id, placement.defId);
              return (
                <button
                  key={id}
                  className={id === placement.defId ? 'size-chip active' : 'size-chip'}
                  disabled={!fits || !enough}
                  title={!enough ? `Save up ${extra} gems first` : fits ? `Make it ${s.w}×${s.h} cells` : "Doesn't fit here"}
                  onClick={() => resizePlacement(placement.id, id)}
                >
                  {sizeLabel(i)}
                  {extra > 0 && fits && <small>💎{extra}</small>}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {pays > 0 && (
        <div className="inspector-row inspector-pays">
          💎 Every visit leaves {pays === 0.5 ? 'half a gem' : pays === 1 ? '1 gem' : `${pays % 1 ? `${Math.floor(pays) || ''}½` : pays} gems`}
          {isCopy(placements, placement) && ' (a second one earns half)'}
        </div>
      )}
      {mode === 'adventure' && isMine(def.kind) && (
        <div className="inspector-row inspector-pays">⛏️ Digs up {digsPerMinute(placement)} gems a minute, all by itself</div>
      )}
      {def.kind === 'museum' && (
        <div className="inspector-row inspector-museum">
          <span>
            {treasures.length === 0
              ? '⛏️ Nothing to show yet. Look for glints in the dirt!'
              : treasures.length > museumSlots(placements)
                ? '🏺 The cases are full. Time for a bigger museum!'
                : `🏺 ${treasures.length} of ${TREASURES.length} treasures found`}
          </span>
          <button className="btn" onClick={() => openBook()}>
            📖 Book
          </button>
        </div>
      )}
      {stranded && (
        <div className="inspector-row inspector-stranded">
          <span>
            {noRoute === placement.id
              ? '🚧 No room to dig a tunnel — move it closer?'
              : stranded === 'out'
                ? '🚧 You can slide in, but there’s no way back up'
                : '🚧 Nobody can get in here yet'}
          </span>
          <button
            className="btn"
            onClick={() => {
              if (!digTo(placement.id)) setNoRoute(placement.id);
            }}
          >
            🚇 Connect
          </button>
        </div>
      )}
      <div className="inspector-actions">
        <span className="inspector-tip">{keep ? 'Your gems live here, so it stays!' : 'Drag the room to move it'}</span>
        <button className="btn danger" disabled={keep} onClick={() => removeModule(placement.id)}>
          🗑 Remove{price > 0 && !keep && ` +💎${price}`}
        </button>
      </div>
    </div>
  );
}
