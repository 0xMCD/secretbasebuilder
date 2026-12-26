import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Placement } from '../core/types';
import { getState, subscribe } from '../core/store';
import { undo } from '../core/undo';
import { onDig } from '../input/autoConnect';
import { getNews, newsRect, onNews, openReport, type News } from '../render/events';
import { frameRect } from '../render/renderer';
import { useArmed, useGameState, useNotice } from './hooks';

/**
 * Everything the game has to say, one thing at a time, always in the same
 * spot: just above the build bar. Anything can say() something; the slot shows
 * the most important one and the rest wait their turn.
 */
export interface Message {
  /** Saying something with the same id again replaces it. */
  id: string;
  /** Higher goes first, and interrupts. */
  rank: number;
  /** How long it stays up. */
  ms: number;
  /** Not worth saying any more if it couldn't be shown within this long. */
  stale?: number;
  /** Shown even while a room is being placed (otherwise it waits). */
  whilePlacing?: boolean;
  body: ReactNode;
  /** Closed, timed out or dropped. */
  onGone?: () => void;
}

/** Someone moving in is the biggest news; a gift is already in your hand. */
export const RANK = { moveIn: 5, gift: 4, reply: 3, find: 2, challenge: 1, dig: 0 };

type Waiting = Message & { at: number };
let queue: readonly Waiting[] = [];
const listeners = new Set<() => void>();
const set = (next: readonly Waiting[]) => {
  queue = next;
  for (const l of listeners) l();
};

export function say(m: Message): void {
  const rest = queue.filter((q) => q.id !== m.id);
  // most important first; same rank: first come, first served
  set([...rest, { ...m, at: performance.now() }].sort((a, b) => b.rank - a.rank || a.at - b.at));
}

export function dismiss(id: string): void {
  const now = performance.now();
  const gone = queue.filter((q) => q.id === id || (q.stale !== undefined && now - q.at > q.stale));
  if (gone.length === 0) return;
  set(queue.filter((q) => !gone.includes(q)));
  for (const q of gone) q.onGone?.();
}

/** A different base: old news is no news. */
function clearMessages(): void {
  const gone = queue;
  if (gone.length === 0) return;
  set([]);
  for (const q of gone) q.onGone?.();
}

const useQueue = (): readonly Waiting[] =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => queue,
  );

/**
 * The usual look: a picture, a line or two, and maybe a button. With `onTap`,
 * tapping anywhere on it puts it away, and a phone shows only the title: the
 * slot is over the dirt, and there may be gems to dig right there.
 */
export function Card({ picture, title, text, children, gold, onTap }: { picture?: ReactNode; title: ReactNode; text?: ReactNode; children?: ReactNode; gold?: boolean; onTap?: () => void }) {
  return (
    <div className={`msg${gold ? ' gold' : ''}${onTap ? ' brief' : ''}`} onClick={onTap}>
      {picture && <span className="msg-pic">{picture}</span>}
      <div className="msg-body">
        <div className="msg-title">{title}</div>
        {text && <div className="msg-text">{text}</div>}
      </div>
      {children && <div className="msg-actions">{children}</div>}
    </div>
  );
}

/** A quick answer to something you just did in a menu. */
export function reply(title: string): void {
  say({ id: 'reply', rank: RANK.reply, ms: 3000, body: <Card title={title} /> });
}

/** Several things going on outside take turns. */
const TURN_MS = 6000;

function useNews(): News | null {
  const [news, setNews] = useState<News[]>(getNews);
  const [turn, setTurn] = useState(0);
  useEffect(() => onNews(() => setNews(getNews())), []);
  useEffect(() => {
    if (news.length < 2) return;
    const timer = setInterval(() => setTurn((t) => t + 1), TURN_MS);
    return () => clearInterval(timer);
  }, [news.length]);
  return news[turn % Math.max(1, news.length)] ?? null;
}

function look(id: News['id']): void {
  if (id === 'report') return openReport();
  const r = newsRect(id);
  if (r) frameRect(r.x, r.y, r.w, r.h, 1.1, 0.8);
}

/** The one place messages appear. `hint` is what to say when nothing else is. */
export function MessageSlot({ hint }: { hint: string | null }) {
  const { mode, needsEnvironmentPick, selectedId } = useGameState();
  const top = useQueue()[0];
  const notice = useNotice();
  const placing = !!useArmed();
  // on a phone a room's panel covers the slot (hud.css hides it): wait
  const covered = !!selectedId && matchMedia('(max-width: 760px)').matches;
  const news = useNews();
  useEffect(() => clearMessages, [mode, needsEnvironmentPick]);
  useDigMessages();

  const current = top && !covered && (!placing || top.whilePlacing) ? top : undefined;
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => dismiss(current.id), current.ms);
    return () => clearTimeout(timer);
  }, [current]);

  let shown: ReactNode = null;
  if (notice && !placing) shown = <div className="msg hint">{notice}</div>; // answers a tap: straight away
  else if (current) shown = <div key={current.at}>{current.body}</div>;
  else if (placing) shown = null; // the build bar is saying what to do
  else if (news) {
    shown = (
      <button key={news.id} className={`msg news news-${news.id}`} onClick={() => look(news.id)}>
        {news.text}
      </button>
    );
  } else if (hint) shown = <div className="msg hint">{hint}</div>;

  return (
    <div className="msg-slot" role="status">
      {shown}
    </div>
  );
}

/** "Dug a tunnel to your X · Undo": only while undo would still undo that. */
function useDigMessages(): void {
  useEffect(
    () =>
      onDig((e) => {
        if (!e) return;
        const dug: readonly Placement[] = getState().placements;
        const off = subscribe(() => {
          if (getState().placements !== dug) dismiss('dig');
        });
        say({
          id: 'dig',
          rank: RANK.dig,
          ms: 5000,
          stale: 3000,
          onGone: off,
          body: (
            <Card title={<>🚇 Dug a tunnel to your {e.roomName}!</>}>
              <button className="btn" onClick={undo}>
                Undo
              </button>
            </Card>
          ),
        });
      }),
    [],
  );
}
