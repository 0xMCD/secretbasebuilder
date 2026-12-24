import { useEffect, useRef, useState } from 'react';
import { getEnvironment } from '../core/catalog';
import { TREASURES, getTreasure, livesIn, type TreasureDef, type TreasureLayer } from '../core/treasures';
import { onFind } from '../input/digging';
import { treasureURL } from '../render/procedural/treasures';
import { useGameState } from './hooks';
import { FriendsPage } from './Newcomers';

const LAYER_INFO: Record<TreasureLayer, [title: string, hint: string]> = {
  shallow: ['🌱 Just under the grass', 'close to the surface'],
  middle: ['🪨 Down in the rock', 'halfway down'],
  deep: ['🌋 The deep dark', 'way down at the bottom'],
};
const FIND_MS = 8000;

let openFromOutside: (() => void) | null = null;
/** Opens the Base-o-pedia from anywhere (museum inspector, find card). */
export function openBook(): void {
  openFromOutside?.();
}

/**
 * Base-o-pedia: 📖 button with a found count, the collection book (silhouettes
 * and a where-to-look hint until you find something, then a true fact), and
 * the "You dug up…" card.
 */
export function BookButton() {
  const { treasures } = useGameState();
  const [open, setOpen] = useState(false);
  const [finds, setFinds] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    openFromOutside = () => setOpen(true);
    const off = onFind((ids) => {
      setFinds(ids);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setFinds([]), FIND_MS);
    });
    return () => {
      openFromOutside = null;
      off();
      clearTimeout(timer.current);
    };
  }, []);

  const first = finds.length > 0 ? getTreasure(finds[0]) : undefined;
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} title="Base-o-pedia: treasures you've dug up">
        📖<span className="btn-label"> Book</span>
        {treasures.length > 0 ? ` ${treasures.length}/${TREASURES.length}` : ''}
      </button>
      {first && !open && (
        <div className="find-card" role="status">
          <img src={treasureURL(first.id)} alt="" />
          <div className="find-body">
            <div className="find-title">
              {finds.length === 1
                ? `You dug up: ${first.name}!`
                : `You dug up ${finds.length} treasures!`}
            </div>
            <div className="book-fact">
              {finds.length === 1 ? first.fact : finds.map((id) => getTreasure(id)?.name).join(', ')}
            </div>
          </div>
          <div className="find-actions">
            <button
              className="btn"
              onClick={() => {
                setFinds([]);
                setOpen(true);
              }}
            >
              📖 Book
            </button>
            <button className="btn" onClick={() => setFinds([])}>
              OK
            </button>
          </div>
        </div>
      )}
      {open && <Book onClose={() => setOpen(false)} />}
    </>
  );
}

function Book({ onClose }: { onClose: () => void }) {
  const { treasures, environmentId, mode, friends } = useGameState();
  const [page, setPage] = useState<'treasures' | 'friends'>('treasures');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const where = (t: TreasureDef): string =>
    livesIn(t.id, environmentId)
      ? `Buried ${LAYER_INFO[t.layer][1]}.`
      : `Only found at the ${getEnvironment(t.environment!)!.name}.`;

  return (
    <div className="confirm-backdrop" onClick={onClose}>
      <div className="challenge-panel" role="dialog" aria-label="Base-o-pedia" onClick={(e) => e.stopPropagation()}>
        <div className="challenge-head">
          <div className="confirm-title">
            📖 Base-o-pedia{page === 'treasures' && ` · ${treasures.length} of ${TREASURES.length} found`}
          </div>
          <button className="btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {mode === 'adventure' && (
          <div className="book-tabs" role="tablist">
            <button className={page === 'treasures' ? 'btn active' : 'btn'} role="tab" aria-selected={page === 'treasures'} onClick={() => setPage('treasures')}>
              🏺 Treasures
            </button>
            <button className={page === 'friends' ? 'btn active' : 'btn'} role="tab" aria-selected={page === 'friends'} onClick={() => setPage('friends')}>
              👋 Friends{friends.length > 0 && ` · ${friends.length}`}
            </button>
          </div>
        )}
        {page === 'friends' && friends.length === 0 && (
          <p className="confirm-text">Nobody has moved in yet. Build what someone at the hatch wishes for!</p>
        )}
        {page === 'friends' && friends.length > 0 && <p className="confirm-text">Everyone who lives here. Tap a friend to find them!</p>}
        {page === 'friends' ? <FriendsPage onClose={onClose} /> : (
        <>
        <p className="confirm-text">
          Look for glints in the dirt. Tap one three times to dig it up, or build a room right on top.
          A Treasure Museum shows off what you find.
        </p>
        {(Object.keys(LAYER_INFO) as TreasureLayer[]).map((layer) => (
          <section key={layer}>
            <h3 className="book-layer">{LAYER_INFO[layer][0]}</h3>
            <div className="book-grid">
              {TREASURES.filter((t) => t.layer === layer).map((t) => {
                const found = treasures.includes(t.id);
                return (
                  <div key={t.id} className={found ? 'book-card found' : 'book-card missing'}>
                    <img src={treasureURL(t.id)} alt={found ? t.name : 'Not found yet'} />
                    <div>
                      <div className="book-name">{found ? t.name : '???'}</div>
                      <div className="book-fact">{found ? t.fact : where(t)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        </>
        )}
      </div>
    </div>
  );
}
