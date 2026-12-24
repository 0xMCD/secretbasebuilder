import { useEffect, useState } from 'react';
import { wishFor } from '../core/actions';
import { getDef, KINDS } from '../core/catalog';
import type { Condition } from '../core/challenges';
import { canAfford, gems, priceOf } from '../core/economy';
import { sizeAllowed } from '../core/mines';
import { chosen, getNewcomer, granted, waiting, wishNeeds, wishProgress, type Newcomer } from '../core/newcomers';
import type { GameState, KindId } from '../core/types';
import { arm } from '../input/armed';
import { notify } from '../input/gems';
import { sfx } from '../audio/sound';
import { portraitURL, whereIs } from '../render/agents';
import { ART_CELL } from '../core/grid';
import { onMoveIn, onNewcomerTap } from '../render/newcomers';
import { frameRect } from '../render/renderer';
import { getThumbnailURL } from '../render/sprites';
import { useGameState } from './hooks';

const nameOf = (kind: KindId): string => KINDS.find((k) => k.id === kind)?.name ?? kind;

/** The smallest one of this kind there is to build. */
const smallest = (kind: KindId): string => {
  const sizes = KINDS.find((k) => k.id === kind)!.sizes.map((s) => `${kind}_${s.w}x${s.h}`);
  return sizes.find((id) => sizeAllowed(id, 'adventure')) ?? sizes[0];
};

function wishName(w: Condition): string {
  switch (w.type) {
    case 'hasKind':
      return (w.count ?? 1) > 1 ? `${w.count} × ${nameOf(w.kind)}` : nameOf(w.kind);
    case 'adjacentKinds':
      return `${nameOf(w.a)} next to ${nameOf(w.b)}`;
    case 'floors':
      return `Rooms on ${w.count} floors`;
    case 'treasures':
      return w.count === 1 ? 'Dig up a treasure' : `Dig up ${w.count} treasures`;
    case 'roomKinds':
      return `${w.count} different rooms`;
    case 'minRooms':
      return `${w.count} rooms in all`;
    default:
      return '';
  }
}

/** How to, for the wishes that aren't "build this room". */
const HOW: Partial<Record<Condition['type'], string>> = {
  floors: '🏢 Build a room on a lower floor!',
  treasures: '🏺 Tap a glint in the dirt three times!',
  roomKinds: '✨ Build a kind of room you don’t have yet!',
  minRooms: '🏗️ Any rooms you like. Keep building!',
};

/** Makes a wish easy to grant: hands over the room, or says what to do. */
function help(w: Condition, who: Newcomer, s: GameState): void {
  const kind = wishNeeds(w, s.placements);
  if (granted({ ...who, wishes: [w] }, s)[0]) return;
  if (!kind) {
    notify(HOW[w.type] ?? wishName(w));
    sfx.tap();
    return;
  }
  const defId = smallest(kind);
  if (!canAfford(s, defId)) {
    notify(`Save up ${priceOf(defId) - gems(s)} more 💎 for a ${nameOf(kind)}!`);
    sfx.invalid();
    return;
  }
  arm({ defId, theme: who.style });
  if (w.type === 'adjacentKinds' && kind === w.b) notify(`Put it right next to your ${nameOf(w.a)}! (You can drag rooms, too.)`);
  sfx.tap();
}

function WishPicture({ w, style }: { w: Condition; style: string }) {
  const thumb = (kind: KindId) => <img key={kind} className={getDef(smallest(kind))!.layer === 'decor' ? 'prop' : ''} src={getThumbnailURL(getDef(smallest(kind))!, style)} alt="" draggable={false} />;
  if (w.type === 'hasKind') return <span className="wish-pic">{thumb(w.kind)}</span>;
  if (w.type === 'adjacentKinds') return <span className="wish-pic pair">{[thumb(w.a), thumb(w.b)]}</span>;
  if (w.type === 'floors') {
    return (
      <span className="wish-pic wish-floors">
        {Array.from({ length: w.count }, (_, i) => (
          <i key={i} />
        ))}
      </span>
    );
  }
  return <span className="wish-pic wish-emoji">{w.type === 'treasures' ? '🏺' : w.type === 'roomKinds' ? '🎨' : '🏗️'}</span>;
}

/** One wish as a picture: fills up like a jar until you can afford it, then
 * glows; a tick once it's true. */
function Wish({ w, who, s, big }: { w: Condition; who: Newcomer; s: GameState; big?: boolean }) {
  const done = granted({ ...who, wishes: [w] }, s)[0];
  const kind = wishNeeds(w, s.placements);
  const price = kind ? priceOf(smallest(kind)) : 0;
  const { have, need } = wishProgress(w, s);
  const full = kind && price > 0 ? Math.max(0, Math.min(1, gems(s) / price)) : 1;
  const body = (
    <>
      <WishPicture w={w} style={who.style} />
      {done ? <span className="wish-tick">✓</span> : need > 1 && <span className="wish-count">{have}/{need}</span>}
      {big ? <span className="wish-name">{wishName(w)}</span> : !done && price > 0 && <span className="wish-price">💎{price}</span>}
    </>
  );
  const state = done ? 'done' : kind ? (full < 1 ? 'saving' : 'ready') : 'other';
  const style = { ['--full' as string]: `${Math.round(full * 100)}%` };
  return big ? (
    <span className={`wish big ${done ? 'done' : ''}`}>{body}</span>
  ) : (
    <button className={`wish ${state}`} style={style} title={wishName(w)} aria-label={`${wishName(w)}${done ? ', done' : ''}`} onClick={() => help(w, who, s)}>
      {body}
    </button>
  );
}

/** Who's at the hatch and what they'd love, along the bottom of the base. */
export function Newcomers() {
  const s = useGameState();
  const [choosing, setChoosing] = useState(false);
  const [arrived, setArrived] = useState<Newcomer | null>(null);
  const here = waiting(s);
  const who = chosen(s);

  useEffect(() => {
    const offMove = onMoveIn((n) => {
      setChoosing(false);
      setArrived(n);
    });
    const offTap = onNewcomerTap(() => setChoosing(true));
    return () => {
      offMove();
      offTap();
    };
  }, []);

  return (
    <>
      {here.length > 0 && !arrived && !s.needsEnvironmentPick && (
        <div className={who ? 'wish-bar' : 'wish-bar asking'}>
          {who ? (
            <>
              <button className="wish-who" onClick={() => setChoosing(true)} title={`${who.name}'s wishes`} aria-label={`${who.name}'s wishes`}>
                <img src={portraitURL(who.id)} alt="" draggable={false} />
              </button>
              {who.wishes.map((w, i) => (
                <Wish key={i} w={w} who={who} s={s} />
              ))}
            </>
          ) : (
            <button className="wish-ask" onClick={() => setChoosing(true)}>
              {here.map((n) => (
                <img key={n.id} src={portraitURL(n.id)} alt={n.name} draggable={false} />
              ))}
              <span>Who should move in?</span>
            </button>
          )}
        </div>
      )}
      {choosing && !arrived && here.length > 0 && <Chooser here={here} who={who} s={s} onClose={() => setChoosing(false)} />}
      {arrived && <MoveInCard who={arrived} onClose={() => {
        setChoosing(false); // a stray tap meanwhile doesn't pop the chooser up
        setArrived(null);
      }} />}
    </>
  );
}

function Chooser({ here, who, s, onClose }: { here: Newcomer[]; who: Newcomer | null; s: GameState; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="confirm-backdrop" onClick={onClose}>
      <div className="newcomer-panel" role="dialog" aria-label="Who should move in?" onClick={(e) => e.stopPropagation()}>
        <div className="challenge-head">
          <div className="confirm-title">👋 Who should move in?</div>
          <button className="btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="newcomer-pair">
          {here.map((n) => (
            <button
              key={n.id}
              className={who?.id === n.id ? 'newcomer picked' : 'newcomer'}
              onClick={() => {
                wishFor(n.id);
                sfx.tap();
                onClose();
              }}
            >
              <span className="newcomer-top">
                <img className="newcomer-face" src={portraitURL(n.id)} alt="" draggable={false} />
                <span>
                  <b>{n.name}</b>
                  <span className="newcomer-says">“{n.says}”</span>
                </span>
              </span>
              <span className="newcomer-label">Wishes for</span>
              <span className="newcomer-row">
                {n.wishes.map((w, i) => (
                  <Wish key={i} w={w} who={n} s={s} big />
                ))}
              </span>
              <span className="newcomer-label">🎁 Brings</span>
              <span className="newcomer-row">
                {n.brings.map((kind) => (
                  <Brings key={kind} kind={kind} style={n.style} />
                ))}
              </span>
              <span className="newcomer-go">{who?.id === n.id ? '⭐ Helping!' : `Help ${n.name}!`}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const Brings = ({ kind, style }: { kind: KindId; style: string }) => (
  <span className="brings">
    <img src={getThumbnailURL(getDef(smallest(kind))!, style)} alt="" draggable={false} />
    <span className="wish-name">{nameOf(kind)}</span>
  </span>
);

/** Shows someone who lives here, wherever they've got to. */
export function showFriend(id: string): void {
  const at = whereIs(id);
  if (at) frameRect(at.x - ART_CELL * 1.5, at.y - ART_CELL * 1.1, ART_CELL * 3, ART_CELL * 1.6, 1.1, 0.8);
}

const CARD_MS = 15000;

function MoveInCard({ who, onClose }: { who: Newcomer; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, CARD_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who]);
  const s = useGameState();
  return (
    <div className="movein-card" role="status">
      <button className="movein-face" onClick={() => showFriend(who.id)} title={`Find ${who.name}`} aria-label={`Find ${who.name}`}>
        <img src={portraitURL(who.id)} alt="" draggable={false} />
      </button>
      <div className="movein-body">
        <div className="find-title">🎉 {who.name} moved in!</div>
        <div className="book-fact">{who.brings.length > 1 ? 'New rooms' : 'A new room'} for you:</div>
        <div className="newcomer-row">
          {who.brings.map((kind) => (
            <button
              key={kind}
              className="movein-room"
              onClick={() => {
                const defId = smallest(kind);
                if (canAfford(s, defId)) arm({ defId, theme: who.style });
                else notify(`Save up ${priceOf(defId) - gems(s)} more 💎 for a ${nameOf(kind)}!`);
                onClose();
              }}
            >
              <Brings kind={kind} style={who.style} />
            </button>
          ))}
        </div>
      </div>
      <button className="btn" onClick={onClose}>
        Yay!
      </button>
    </div>
  );
}

/** The book's Friends page. */
export function FriendsPage({ onClose }: { onClose: () => void }) {
  const s = useGameState();
  const here = waiting(s).map((n) => n.id);
  return (
    <div className="book-grid">
      {[...s.friends.map((id) => getNewcomer(id)!), ...waiting(s)].map((n) => {
        const lives = !here.includes(n.id);
        return (
          <button
            key={n.id}
            className={lives ? 'book-card book-friend found' : 'book-card book-friend'}
            onClick={() => {
              onClose();
              if (lives) showFriend(n.id);
            }}
            disabled={!lives}
          >
            <img src={portraitURL(n.id)} alt="" draggable={false} />
            <span>
              <span className="book-name">{n.name}</span>
              <span className="book-fact">{lives ? n.note : 'Waiting at the hatch.'}</span>
              {lives && <span className="book-brought">🎁 {n.brings.map(nameOf).join(', ')}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
