import { useEffect, useRef, useState } from 'react';
import { ENVIRONMENTS } from '../core/catalog';
import { setBaseName, setEnvironment, setOverlay } from '../core/actions';
import { getState } from '../core/store';
import type { SaveFile } from '../core/types';
import { arm } from '../input/armed';
import { getZoomMode, setZoomMode } from '../input/zoomMode';
import { deserialize, exportBase, serialize } from '../persistence/save';
import { deleteBase, switchMode } from '../persistence/slots';
import { encodeShare, shareUrl } from '../persistence/share';
import { fitWholeBase } from '../render/renderer';
import { downloadSnapshot } from '../render/snapshot';
import { setMuted, unlockAudio } from '../audio/sound';
import { useGameState, useMuted } from './hooks';
import { reply } from './messages';
import { MODES } from './modes';

/** ☰: the base's name and place, switches, sharing and files, the other mode. */
export function MenuButton({ onOpen }: { onOpen: (save: SaveFile) => void }) {
  const state = useGameState();
  const muted = useMuted();
  const [zoomMode, setZoom] = useState(getZoomMode);
  const fileRef = useRef<HTMLInputElement>(null);
  // In-app confirm dialog: window.confirm() is silently blocked in sandboxed
  // iframes (e.g. the hosted artifact build), so never rely on it.
  const [confirmingClear, setConfirmingClear] = useState(false);
  // Clipboard access can be blocked there too: then show the link to copy.
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const empty = state.placements.length === 0;
  const other = state.mode === 'creative' ? 'adventure' : 'creative';
  const onSwitch = () => {
    arm(null);
    switchMode(other);
    if (!getState().needsEnvironmentPick) fitWholeBase();
  };
  const item = (run: () => void) => () => {
    setOpen(false);
    run();
  };

  const onShare = async () => {
    // Progress is earned, not shared — strip it from the code. Links always open in Creative.
    const url = shareUrl(await encodeShare({ ...serialize(getState()), mode: 'creative', completedChallenges: [], treasures: [], dogs: [], gifts: [], earned: 0, piles: {}, lumps: [], tools: [], friends: [], wishing: null }));
    try {
      await navigator.clipboard.writeText(url);
      reply('✓ Link copied! Send it to someone.');
    } catch {
      setShareLink(url);
    }
  };

  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { save, skipped } = deserialize(await file.text());
      onOpen(save);
      if (skipped > 0) reply(`Opened! ${skipped} ${skipped === 1 ? 'room' : 'rooms'} couldn't come along.`);
    } catch {
      reply("That file isn't a secret base.");
    }
  };

  return (
    <div className="menu-wrap" ref={wrap}>
      <button className={open ? 'hud-btn active' : 'hud-btn'} onClick={() => setOpen(!open)} aria-haspopup="dialog" aria-expanded={open} title="Menu" aria-label="Menu">
        ☰
      </button>
      {open && (
        <div className="menu" role="dialog" aria-label="Menu">
          <label className="menu-field">
            <span>Name</span>
            <input
              className="basename"
              value={state.baseName}
              onChange={(e) => setBaseName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setOpen(false)}
              maxLength={40}
              aria-label="Base name"
            />
          </label>
          {state.mode === 'creative' && (
            <label className="menu-field">
              <span>Place</span>
              <select className="env-select" value={state.environmentId} onChange={(e) => setEnvironment(e.target.value)} aria-label="Place">
                {ENVIRONMENTS.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="menu-tiles">
            <Switch
              on={!muted}
              icon={muted ? '🔇' : '🔊'}
              name="Sound"
              onClick={() => {
                unlockAudio();
                setMuted(!muted);
              }}
            />
            <Switch on={state.overlayOn} icon="🏷️" name="Room names" onClick={() => setOverlay(!state.overlayOn)} />
            <Switch
              on={zoomMode}
              icon="🔍"
              name="Zoom mode"
              title="The mouse wheel zooms, and a double-tap flies in to a room"
              onClick={() => {
                setZoomMode(!zoomMode);
                setZoom(!zoomMode);
              }}
            />
          </div>
          <div className="menu-tiles four">
            <button className="menu-tile" disabled={empty} onClick={item(() => void onShare())} title="A link that opens this exact base">
              <span>🔗</span>Share
            </button>
            <button className="menu-tile" disabled={empty} onClick={item(downloadSnapshot)} title="A picture to save or print">
              <span>📸</span>Photo
            </button>
            <button className="menu-tile" onClick={item(exportBase)} title="Keep a copy of your base as a file">
              <span>💾</span>Save file
            </button>
            <button className="menu-tile" onClick={item(() => fileRef.current?.click())} title="Open a base you saved as a file">
              <span>📂</span>Open file
            </button>
          </div>
          <button className="menu-item" onClick={item(onSwitch)}>
            {MODES[other].icon} Play {MODES[other].name} <small>this base stays saved here</small>
          </button>
          <button className="menu-item danger" onClick={item(() => setConfirmingClear(true))}>
            🗑 Start over
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          void onImportFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {shareLink && (
        <div className="confirm-backdrop" onClick={() => setShareLink(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">Share this base</div>
            <p className="confirm-text">Copy this link — opening it loads your base anywhere:</p>
            <input
              className="share-url"
              readOnly
              value={shareLink}
              onFocus={(e) => e.target.select()}
              onClick={(e) => (e.target as HTMLInputElement).select()}
            />
            <div className="confirm-actions">
              <button className="btn" onClick={() => setShareLink(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmingClear && (
        <div className="confirm-backdrop" onClick={() => setConfirmingClear(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">Start over?</div>
            <p className="confirm-text">
              This clears your whole {MODES[state.mode].name} base and takes you back to the start screen. There's no
              undo for this one! Your {MODES[other].name} base isn't touched.
            </p>
            <div className="confirm-actions">
              <button className="btn" onClick={() => setConfirmingClear(false)}>
                Keep building
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  setConfirmingClear(false);
                  arm(null);
                  deleteBase();
                }}
              >
                🗑 Start over
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Switch({ on, icon, name, title, onClick }: { on: boolean; icon: string; name: string; title?: string; onClick: () => void }) {
  return (
    <button className={on ? 'menu-tile on' : 'menu-tile'} role="switch" aria-checked={on} aria-label={name} title={title} onClick={onClick}>
      <span>{icon}</span>
      {name}
      <b>{on ? 'On' : 'Off'}</b>
    </button>
  );
}
