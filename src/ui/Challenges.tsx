import { useEffect } from 'react';
import { CHALLENGES, checkCondition, describeCondition } from '../core/challenges';
import { stampChallenges } from '../core/actions';
import { useGameState } from './hooks';
import { sfx } from '../audio/sound';
import { openBook } from './Book';
import { Card, dismiss, RANK, say } from './messages';

/**
 * Blueprint challenges (Creative): the auto-stamper, and a page in the book.
 * They're prompts, not gates — conditions show live ✓/○ against the current
 * base; completing one stamps a badge that stays forever (persisted).
 */
export function ChallengeStamper() {
  const state = useGameState();
  useEffect(() => {
    if (state.needsEnvironmentPick) return;
    const fresh = CHALLENGES.filter(
      (ch) =>
        !state.completedChallenges.includes(ch.id) &&
        ch.conditions.every((c) => checkCondition(c, state.placements, state.treasures)),
    );
    if (fresh.length > 0) {
      // Deferred a tick: child effects run before App's, so stamping
      // synchronously on mount would land before autosave subscribes and
      // the badge write would be skipped until the next edit.
      const t = setTimeout(() => {
        stampChallenges(fresh.map((ch) => ch.id));
        sfx.fanfare();
        say({
          id: 'challenge',
          rank: RANK.challenge,
          ms: 5000,
          body: (
            <Card gold onTap={() => dismiss('challenge')} picture={fresh[0].emoji} title="Challenge complete!" text={fresh[0].name}>
              <button
                className="btn"
                onClick={() => {
                  dismiss('challenge');
                  openBook('challenges');
                }}
              >
                📖 Book
              </button>
            </Card>
          ),
        });
      }, 0);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.placements, state.treasures]);
  return null;
}

/** The book's Challenges page. */
export function ChallengesPage() {
  const state = useGameState();
  return (
    <>
        <p className="confirm-text">
          Ideas for your next build. Finish one and its badge is yours forever — no rush, no rules.
        </p>
        <div className="challenge-grid">
          {CHALLENGES.map((ch) => {
            const stamped = state.completedChallenges.includes(ch.id);
            return (
              <div key={ch.id} className={stamped ? 'challenge-card stamped' : 'challenge-card'}>
                <div className="challenge-name">
                  {ch.emoji} {ch.name}
                  {stamped && <span className="challenge-badge">★ DONE</span>}
                </div>
                <div className="challenge-blurb">{ch.blurb}</div>
                <ul className="challenge-list">
                  {ch.conditions.map((c, i) => {
                    const ok = checkCondition(c, state.placements, state.treasures);
                    return (
                      <li key={i} className={ok ? 'ok' : ''}>
                        {ok ? '✓' : '○'} {describeCondition(c)}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
    </>
  );
}
