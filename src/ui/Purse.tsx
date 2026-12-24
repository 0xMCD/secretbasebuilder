import { useEffect, useRef, useState } from 'react';
import { gems } from '../core/economy';
import { useGameState } from './hooks';

/** How many gems there are to spend; hops when it grows. */
export function Purse() {
  const have = gems(useGameState());
  const last = useRef(have);
  const [hop, setHop] = useState(0);
  useEffect(() => {
    if (have > last.current) setHop((h) => h + 1);
    last.current = have;
  }, [have]);
  return (
    <span className="purse" title="Gems to spend" aria-label={`${have} gems to spend`}>
      <span key={hop} className={hop > 0 ? 'purse-in hop' : 'purse-in'}>
        💎 <b>{have}</b>
      </span>
    </span>
  );
}
