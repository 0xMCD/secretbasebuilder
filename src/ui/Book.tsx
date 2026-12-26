import { useEffect, useState } from 'react';
import { getEnvironment } from '../core/catalog';
import { TREASURES, getTreasure, livesIn, type TreasureDef, type TreasureLayer } from '../core/treasures';
import { onFind } from '../input/digging';
import { treasureURL } from '../render/procedural/treasures';
import { useGameState } from './hooks';
import { CHALLENGES } from '../core/challenges';
import { ChallengesPage } from './Challenges';
import { Card, dismiss, RANK, say } from './messages';
import { FriendsPage } from './Newcomers';

const LAYER_INFO: Record<TreasureLayer, [title: string, hint: string]> = {
  shallow: ['🌱 Just under the grass', 'close to the surface'],
  middle: ['🪨 Down in the rock', 'halfway down'],
  deep: ['🌋 The deep dark', 'way down at the bottom'],
};
const FIND_MS = 8000;

type Page = 'treasures' | 'friends' | 'challenges';

let openFromOutside: ((page: Page) => void) | null = null;
/** Opens the Base-o-pedia from anywhere (museum inspector, messages). */
export function openBook(page: Page = 'treasures'): void {
  openFromOutside?.(page);
}

/**
 * Base-o-pedia: the 📖 button, the collection book (silhouettes and a
 * where-to-look hint until you find something, then a true fact), and the
 * "You dug up…" message. Friends (Adventure) and challenges (Creative) have
 * their own pages in it.
 */
export function BookButton() {
  const [page, setPage] = useState<Page | null>(null);
  useEffect(() => {
    openFromOutside = setPage;
    const off = onFind((ids) => {
      const first = getTreasure(ids[0]);
      if (!first) return;
      say({
        id: 'find',
        rank: RANK.find,
        ms: FIND_MS,
        body: (
          <Card
            gold
            onTap={() => dismiss('find')}
            picture={<img src={treasureURL(first.id)} alt="" />}
            title={ids.length === 1 ? `You dug up: ${first.name}!` : `You dug up ${ids.length} treasures!`}
            text={ids.length === 1 ? first.fact : ids.map((id) => getTreasure(id)?.name).join(', ')}
          >
            <button
              className="btn"
              onClick={() => {
                dismiss('find');
                openBook();
              }}
            >
              📖 Book
            </button>
            <button className="btn msg-ok">
              OK
            </button>
          </Card>
        ),
      });
    });
    return () => {
      openFromOutside = null;
      off();
    };
  }, []);

  return (
    <>
      <button className="hud-btn" onClick={() => setPage('treasures')} title="Base-o-pedia: everything you've found" aria-label="Book">
        📖
      </button>
      {page && <Book page={page} setPage={setPage} onClose={() => setPage(null)} />}
    </>
  );
}

function Book({ page, setPage, onClose }: { page: Page; setPage: (p: Page) => void; onClose: () => void }) {
  const { treasures, environmentId, mode, friends, completedChallenges } = useGameState();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const where = (t: TreasureDef): string =>
    livesIn(t.id, environmentId)
      ? `Buried ${LAYER_INFO[t.layer][1]}.`
      : `Only found at the ${getEnvironment(t.environment!)!.name}.`;

  const tab = (id: Page, name: string) => (
    <button className={page === id ? 'btn active' : 'btn'} role="tab" aria-selected={page === id} onClick={() => setPage(id)}>
      {name}
    </button>
  );

  return (
    <div className="confirm-backdrop" onClick={onClose}>
      <div className="challenge-panel" role="dialog" aria-label="Base-o-pedia" onClick={(e) => e.stopPropagation()}>
        <div className="challenge-head">
          <div className="confirm-title">
            📖 Base-o-pedia
          </div>
          <button className="btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="book-tabs" role="tablist">
          {tab('treasures', `🏺 Treasures · ${treasures.length}/${TREASURES.length}`)}
          {mode === 'adventure'
            ? tab('friends', `👋 Friends${friends.length > 0 ? ` · ${friends.length}` : ''}`)
            : tab('challenges', `🎯 Challenges · ${completedChallenges.length}/${CHALLENGES.length}`)}
        </div>
        {page === 'friends' && friends.length === 0 && (
          <p className="confirm-text">Nobody has moved in yet. Build what someone at the hatch wishes for!</p>
        )}
        {page === 'friends' && friends.length > 0 && <p className="confirm-text">Everyone who lives here. Tap a friend to find them!</p>}
        {page === 'friends' && <FriendsPage onClose={onClose} />}
        {page === 'challenges' && <ChallengesPage />}
        {page === 'treasures' && (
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
