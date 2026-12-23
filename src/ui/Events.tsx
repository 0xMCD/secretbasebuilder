import { useEffect, useRef, useState } from 'react';
import { getDef, KINDS, THEMES } from '../core/catalog';
import type { Report } from '../core/visitors';
import { arm, getArmed, onArmedChange } from '../input/armed';
import { getNews, newsRect, onEventCard, onNews, openReport, type EventCard, type News } from '../render/events';
import { frameRect } from '../render/renderer';
import { getThumbnailURL } from '../render/sprites';

const CARD_MS = 9000;

/**
 * Visitors & events: a stack of chips saying what's going on (tap one and the
 * camera goes there), the inspector's report card, and a small card for new
 * gifts and rescued dogs.
 */
export function EventCenter() {
  const [news, setNews] = useState<News[]>(getNews);
  const [card, setCard] = useState<EventCard | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const offNews = onNews(() => setNews(getNews()));
    const offCard = onEventCard((c) => {
      if (c.type === 'report') {
        setReport(c.report);
        return;
      }
      setCard(c);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCard(null), CARD_MS);
      if (c.type === 'gift') {
        const theme = THEMES[Math.floor(Math.random() * THEMES.length)].id;
        arm({ defId: `${c.kind}_1x1`, theme }); // ready to put somewhere
      }
    });
    // placed it (or changed their mind): the gift card has done its job
    const offArmed = onArmedChange(() => {
      if (!getArmed()) setCard((c) => (c?.type === 'gift' ? null : c));
    });
    return () => {
      offArmed();
      offNews();
      offCard();
      clearTimeout(timer.current);
    };
  }, []);

  const look = (id: News['id']) => {
    if (id === 'report') {
      openReport();
      return;
    }
    const r = newsRect(id);
    if (r) frameRect(r.x, r.y, r.w, r.h, 1.1, 0.8);
  };

  return (
    <>
      {news.length > 0 && (
        <div className="news-chips" role="status">
          {news.map((n) => (
            <button key={n.id} className={`news-chip news-${n.id}`} onClick={() => look(n.id)}>
              {n.text}
            </button>
          ))}
        </div>
      )}
      {card && <SmallCard card={card} onClose={() => setCard(null)} />}
      {report && <ReportCard report={report} onClose={() => setReport(null)} />}
    </>
  );
}

function SmallCard({ card, onClose }: { card: EventCard; onClose: () => void }) {
  if (card.type === 'report') return null;
  const kind = card.type === 'gift' ? KINDS.find((k) => k.id === card.kind) : undefined;
  return (
    <div className="find-card" role="status">
      {card.type === 'gift' ? (
        <img src={getThumbnailURL(getDef(`${card.kind}_1x1`)!, THEMES[0].id)} alt="" />
      ) : (
        <span className="find-emoji">🐶</span>
      )}
      <div className="find-body">
        <div className="find-title">
          {card.type === 'gift' ? `You got: ${kind?.name}!` : `${card.name} is home!`}
        </div>
        <div className="book-fact">
          {card.type === 'gift'
            ? `Tap inside a room to put it there.${card.fresh ? ' It lives in your Decor list now, too.' : ''}`
            : `${card.note} Visit any time at the pet store.`}
        </div>
      </div>
      <div className="find-actions">
        <button className="btn" onClick={onClose}>
          OK
        </button>
      </div>
    </div>
  );
}

function ReportCard({ report, onClose }: { report: Report; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const { wish } = report;
  const wishKind = wish && KINDS.find((k) => k.id === wish.kind);
  return (
    <div className="confirm-backdrop" onClick={onClose}>
      <div className="report-card" role="dialog" aria-label="Report card" onClick={(e) => e.stopPropagation()}>
        <button className="report-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        <div className="report-head">
          <div>
            <div className="report-office">Office of Secret Base Inspections</div>
            <h2>Official Report Card</h2>
          </div>
          <div className="report-grade">{report.grade}</div>
        </div>
        <p className="report-title">“{report.title}.”</p>
        <ul className="report-scores">
          {report.scores.map((s) => (
            <li key={s.id}>
              <span className="report-label">
                {s.emoji} {s.label}
              </span>
              <span className="report-stars" aria-label={`${s.stars} out of 5`}>
                {'★'.repeat(s.stars)}
                <i>{'★'.repeat(5 - s.stars)}</i>
              </span>
              <span className="report-note">{s.note}</span>
            </li>
          ))}
        </ul>
        <h3>Notes from my visit</h3>
        <ul className="report-notes">
          {report.notes.map((n) => (
            <li key={n.room}>
              <b>{n.room}:</b> {n.text}
            </li>
          ))}
          {report.bookcase && (
            <li>
              <b>Bookcase:</b> Lovely bookcase. Nothing odd about it at all.
            </li>
          )}
        </ul>
        {report.missed > 0 && (
          <p className="report-secret">
            🤫 Psst! The inspector never found {report.missed === 1 ? 'your secret room' : `your ${report.missed} secret rooms`}.
          </p>
        )}
        {wish && wishKind && (
          <div className="report-wish">
            <span>{wish.text}</span>
            <button
              className="btn"
              onClick={() => {
                const size = wishKind.sizes[0];
                arm({ defId: `${wishKind.id}_${size.w}x${size.h}`, theme: THEMES[Math.floor(Math.random() * THEMES.length)].id });
                onClose();
              }}
            >
              Build it
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
