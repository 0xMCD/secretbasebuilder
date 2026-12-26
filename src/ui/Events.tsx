import { useEffect, useState } from 'react';
import { getDef, KINDS, THEMES } from '../core/catalog';
import type { Report } from '../core/visitors';
import { arm, getArmed, onArmedChange } from '../input/armed';
import { onEventCard } from '../render/events';
import { getThumbnailURL } from '../render/sprites';
import { Card, dismiss, RANK, say } from './messages';

const CARD_MS = 9000;

/**
 * Visitors & events: messages for new gifts and rescued dogs, and the
 * inspector's report card. (What's going on outside right now is shown by the
 * message slot itself.)
 */
export function EventCenter() {
  const [report, setReport] = useState<Report | null>(null);

  useEffect(() => {
    const ok = (
      <button className="btn" onClick={() => dismiss('event')}>
        OK
      </button>
    );
    const offCard = onEventCard((c) => {
      if (c.type === 'report') setReport(c.report);
      else if (c.type === 'dog') {
        say({
          id: 'event',
          rank: RANK.find,
          ms: CARD_MS,
          body: (
            <Card gold picture="🐶" title={`${c.name} is home!`} text={`${c.note} Visit any time at the pet store.`}>
              {ok}
            </Card>
          ),
        });
      } else {
        const theme = THEMES[Math.floor(Math.random() * THEMES.length)].id;
        const defId = `${c.kind}_1x1`;
        arm({ defId, theme }); // ready to put somewhere
        say({
          id: 'event',
          rank: RANK.gift,
          ms: CARD_MS,
          whilePlacing: true,
          body: (
            <Card
              gold
              picture={<img src={getThumbnailURL(getDef(defId)!, theme)} alt="" />}
              title={`You got: ${KINDS.find((k) => k.id === c.kind)?.name}!`}
              text={c.fresh ? 'It lives in your Decor tab now, too.' : undefined}
            />
          ),
        });
        // placed it (or changed their mind): the message has done its job
        const off = onArmedChange(() => {
          if (getArmed()) return;
          off();
          dismiss('event');
        });
      }
    });
    return offCard;
  }, []);

  return report && <ReportCard report={report} onClose={() => setReport(null)} />;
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
