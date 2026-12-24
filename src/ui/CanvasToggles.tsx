import { useEffect, useState } from 'react';
import { getAutoConnect, onDig, setAutoConnect } from '../input/autoConnect';
import { getZoomMode, onZoomModeChange, setZoomMode } from '../input/zoomMode';

/** Always-visible switch for auto-dig (auto-connect new rooms), on the build bar. */
export function AutoDigToggle() {
  const [on, setOn] = useState(getAutoConnect);
  useEffect(() => onDig((e) => e === null && setOn(getAutoConnect())), []);
  return (
    <button
      className={on ? 'auto-dig on' : 'auto-dig'}
      role="switch"
      aria-checked={on}
      aria-label="Auto-dig"
      onClick={() => setAutoConnect(!on)}
      title={on ? 'New rooms get a tunnel dug to them automatically' : 'New rooms are left for you to connect'}
    >
      <span className="toggle-track">
        <span className="toggle-knob" />
      </span>
      🚇 <span className="toggle-name">Auto-dig</span> <b>{on ? 'On' : 'Off'}</b>
    </button>
  );
}

/** 🔍 toggle in the camera stack: when on, the wheel zooms and double-tap
 * glides in to a room. Off (default): the wheel/swipe pans. */
export function ZoomModeButton() {
  const [on, setOn] = useState(getZoomMode);
  useEffect(() => onZoomModeChange(() => setOn(getZoomMode())), []);
  return (
    <button
      className={on ? 'cam-btn active' : 'cam-btn'}
      aria-pressed={on}
      onClick={() => setZoomMode(!on)}
      title={on ? 'Zoom mode ON: scroll zooms, double-tap a room to fly in' : 'Zoom mode OFF: scroll moves around'}
      aria-label="Zoom mode"
    >
      🔍
    </button>
  );
}
