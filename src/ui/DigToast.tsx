import { useEffect, useRef, useState } from 'react';
import { onDig, type DigEvent } from '../input/autoConnect';
import { undo } from '../core/undo';

/** "Dug a tunnel to your X · Undo" — shown when auto-connect (or the Connect
 * button) builds a route. Undo removes just the tunnel (its own undo step). */
export function DigToast() {
  const [ev, setEv] = useState<DigEvent | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(
    () =>
      onDig((e) => {
        if (!e) return;
        setEv(e);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setEv(null), 5000);
      }),
    [],
  );
  if (!ev) return null;
  return (
    <div className="challenge-toast dig-toast" role="status">
      <span>
        🚇 Dug a tunnel to your <b>{ev.roomName}</b>!
      </span>
      <button
        className="dig-undo"
        onClick={() => {
          undo();
          setEv(null);
        }}
      >
        Undo
      </button>
    </div>
  );
}
