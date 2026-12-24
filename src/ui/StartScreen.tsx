import { ENVIRONMENTS, getDef } from '../core/catalog';
import { backToModes, confirmEnvironmentPick } from '../core/actions';
import type { EnvironmentId, Mode } from '../core/types';
import { readSlot, switchMode } from '../persistence/slots';
import { getEnvironmentPreviewURL } from '../render/environment';
import { fitWholeBase } from '../render/renderer';
import { getThumbnailURL } from '../render/sprites';
import { useGameState } from './hooks';
import { MODES } from './modes';

const WEATHER_ICON: Record<string, string> = {
  sunny: '☀️',
  rain: '🌧️',
  snow: '❄️',
  night: '🌙',
};

/** Start screen: pick a mode, then a place (house + weather + dirt). */
export function StartScreen() {
  const { needsModePick, mode } = useGameState();
  return (
    <div className="env-modal-backdrop">
      <div className="env-modal">
        <h1>🕵️ Secret Base Builder</h1>
        {needsModePick ? <ModeStep /> : <PlaceStep mode={mode} />}
      </div>
    </div>
  );
}

function ModeStep() {
  return (
    <>
      <p>How do you want to play?</p>
      <div className="mode-grid">
        {(['creative', 'adventure'] as const).map((mode) => {
          const { icon, name, blurb, note, picture } = MODES[mode];
          const own = readSlot(mode);
          return (
            <button key={mode} className={`env-card mode-card mode-${mode}`} onClick={() => switchMode(mode)}>
              <img className="mode-picture" src={getThumbnailURL(getDef(picture)!, 'fantasy')} alt="" draggable={false} />
              <div className="mode-name">
                {icon} {name}
              </div>
              <div className="env-blurb">{blurb}</div>
              {note && <div className="mode-note">{note}</div>}
              {own && <div className="mode-continue">▶ Continue “{own.baseName}”</div>}
            </button>
          );
        })}
      </div>
      <p className="env-hint">Each one is its own base, and you can switch any time.</p>
    </>
  );
}

function PlaceStep({ mode }: { mode: Mode }) {
  const pick = (id: EnvironmentId) => {
    confirmEnvironmentPick(id);
    if (mode === 'adventure') fitWholeBase(); // it starts with a vault to look at
  };
  return (
    <>
      <p>Every secret base starts with a disguise. Pick where yours hides:</p>
      <div className="env-grid">
        {ENVIRONMENTS.map((env) => (
          <button key={env.id} className="env-card" onClick={() => pick(env.id)}>
            <img className="env-preview" src={getEnvironmentPreviewURL(env)} alt="" draggable={false} />
            <div className="env-name">
              {WEATHER_ICON[env.weather]} {env.name}
            </div>
            <div className="env-blurb">{env.blurb}</div>
          </button>
        ))}
      </div>
      <p className="env-hint">
        {mode === 'creative'
          ? 'You can change this any time from the top bar — your rooms stay put.'
          : 'Choose your favorite: an Adventure base stays where it starts.'}
      </p>
      <button className="btn mode-back" onClick={backToModes}>
        ← Back
      </button>
    </>
  );
}
