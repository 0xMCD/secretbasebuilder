import { useSyncExternalStore } from 'react';
import { isMuted, onMuteChange } from '../audio/sound';
import { getState, subscribe } from '../core/store';
import type { GameState } from '../core/types';
import { getNotice, onNotice } from '../input/gems';
import { getArmed, getRecent, onArmedChange, onRecentChange, type Armed } from '../input/armed';

/** Re-renders the component on any game-state change. */
export function useGameState(): GameState {
  return useSyncExternalStore(subscribe, getState);
}

/** The procedural-audio mute toggle as React state. */
export function useMuted(): boolean {
  return useSyncExternalStore(onMuteChange, isMuted);
}

/** The card armed for tap-tap placement (or null). */
export function useArmed(): Armed | null {
  return useSyncExternalStore(onArmedChange, getArmed);
}

/** A short message about something just tapped (or null). */
export function useNotice(): string | null {
  return useSyncExternalStore(onNotice, getNotice);
}

/** Recently placed catalog cards, newest first. */
export function useRecent(): Armed[] {
  return useSyncExternalStore(onRecentChange, getRecent);
}
