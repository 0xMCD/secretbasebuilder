import { useEffect, useRef, useState } from 'react';
import { ENVIRONMENTS } from '../core/catalog';
import { setBaseName, setEnvironment, setOverlay } from '../core/actions';
import { getState } from '../core/store';
import { canRedo, canUndo, redo, undo } from '../core/undo';
import type { SaveFile } from '../core/types';
import { arm } from '../input/armed';
import { deserialize, exportBase, serialize } from '../persistence/save';
import { deleteBase, switchMode } from '../persistence/slots';
import { encodeShare, shareUrl } from '../persistence/share';
import { fitWholeBase } from '../render/renderer';
import { downloadSnapshot } from '../render/snapshot';
import { ChallengesButton } from './Challenges';
import { BookButton } from './Book';
import { Purse } from './Purse';
import { useGameState, useMuted } from './hooks';
import { MODES } from './modes';
import { setMuted, unlockAudio } from '../audio/sound';

export function TopBar({ onOpen }: { onOpen: (save: SaveFile) => void }) {
  const state = useGameState();
  const muted = useMuted();
  const fileRef = useRef<HTMLInputElement>(null);
  // In-app confirm dialog: window.confirm() is silently blocked in sandboxed
  // iframes (e.g. the hosted artifact build), so never rely on it.
  const [confirmingClear, setConfirmingClear] = useState(false);
  // Share: 'copied' flashes on the button; 'show' opens a manual-copy dialog
  // (clipboard access can be blocked in sandboxed iframes).
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'show'>('idle');
  const [shareLink, setShareLink] = useState('');
  // File/share actions live in one "Base" menu so the bar never wraps.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);
  const empty = state.placements.length === 0;
  const other = state.mode === 'creative' ? 'adventure' : 'creative';
  const onSwitch = () => {
    arm(null);
    switchMode(other);
    if (!getState().needsEnvironmentPick) fitWholeBase();
  };
  const menuItem = (run: () => void) => () => {
    setMenuOpen(false);
    run();
  };

  const onShare = async () => {
    // Progress is earned, not shared — strip it from the code. Links always open in Creative.
    const url = shareUrl(await encodeShare({ ...serialize(getState()), mode: 'creative', completedChallenges: [], treasures: [], dogs: [], gifts: [], earned: 0, piles: {}, lumps: [], tools: [], friends: [], wishing: null }));
    setShareLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setShareState('copied');
      setTimeout(() => setShareState('idle'), 2000);
    } catch {
      setShareState('show');
    }
  };

  const onImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { save, skipped } = deserialize(await file.text());
      onOpen(save);
      if (skipped > 0) alert(`Base loaded! (${skipped} unknown module(s) were skipped.)`);
    } catch {
      alert("That file doesn't look like a Secret Base save.");
    }
  };

  return (
    <div className="topbar">
      <span className="topbar-logo">🕵️</span>
      <span className="wordmark">
        SECRET BASE<br />BUILDER
      </span>
      <input
        className="basename"
        value={state.baseName}
        onChange={(e) => setBaseName(e.target.value)}
        maxLength={40}
        aria-label="Base name"
      />
      {state.mode === 'adventure' ? (
        <Purse />
      ) : (
        <select
          className="env-select"
          value={state.environmentId}
          onChange={(e) => setEnvironment(e.target.value)}
          aria-label="Environment"
        >
          {ENVIRONMENTS.map((env) => (
            <option key={env.id} value={env.id}>
              {env.name}
            </option>
          ))}
        </select>
      )}
      <div className="topbar-spacer" />
      <button
        className={state.overlayOn ? 'btn active' : 'btn'}
        onClick={() => setOverlay(!state.overlayOn)}
        title="Show room names"
      >
        🏷<span className="btn-label"> Labels</span>
      </button>
      <button className="btn" onClick={undo} disabled={!canUndo()} title="Undo (Ctrl+Z)">
        ↩
      </button>
      <button className="btn" onClick={redo} disabled={!canRedo()} title="Redo (Ctrl+Y)">
        ↪
      </button>
      {state.mode === 'creative' && <ChallengesButton />}
      <BookButton />
      <button
        className="btn"
        onClick={() => {
          unlockAudio();
          setMuted(!muted);
        }}
        title={muted ? 'Sound is off' : 'Sound is on'}
        aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
      >
        {muted ? '🔇' : '🔊'}
      </button>
      <div className="menu-wrap" ref={menuRef}>
        <button
          className={menuOpen ? 'btn active' : 'btn'}
          onClick={() => setMenuOpen(!menuOpen)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="Share, photo, save and load"
        >
          {shareState === 'copied' ? '✓ Link copied!' : '📁 Base ▾'}
        </button>
        {menuOpen && (
          <div className="menu" role="menu">
            <button className="menu-item" role="menuitem" onClick={menuItem(onSwitch)}>
              {MODES[other].icon} Play {MODES[other].name} <small>this base stays saved here</small>
            </button>
            <div className="menu-sep" />
            <button className="menu-item" role="menuitem" disabled={empty} onClick={menuItem(() => void onShare())}>
              🔗 Share link <small>opens this exact base</small>
            </button>
            <button className="menu-item" role="menuitem" disabled={empty} onClick={menuItem(downloadSnapshot)}>
              📸 Photo <small>a picture to save or print</small>
            </button>
            <button className="menu-item" role="menuitem" onClick={menuItem(exportBase)}>
              ⬇ Save file <small>download your base</small>
            </button>
            <button className="menu-item" role="menuitem" onClick={menuItem(() => fileRef.current?.click())}>
              ⬆ Load file <small>open a saved base</small>
            </button>
            <div className="menu-sep" />
            <button className="menu-item danger" role="menuitem" onClick={menuItem(() => setConfirmingClear(true))}>
              🗑 Start over
            </button>
          </div>
        )}
      </div>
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
      {shareState === 'show' && (
        <div className="confirm-backdrop" onClick={() => setShareState('idle')}>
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
              <button className="btn" onClick={() => setShareState('idle')}>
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
