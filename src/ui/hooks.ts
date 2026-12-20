import { useSyncExternalStore } from 'react';
import { isMuted, onMuteChange } from '../audio/sound';
import { getState, subscribe } from '../core/store';
import type { GameState } from '../core/types';

/** Re-renders the component on any game-state change. */
export function useGameState(): GameState {
  return useSyncExternalStore(subscribe, getState);
}

/** The procedural-audio mute toggle as React state. */
export function useMuted(): boolean {
  return useSyncExternalStore(onMuteChange, isMuted);
}
