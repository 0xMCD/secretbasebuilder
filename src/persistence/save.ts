/**
 * Save format v3 (v1, v2 migrate) + localStorage autosave + export/import.
 * Contract: docs/ARCHITECTURE.md → "Save format". Versioned. Old saves need not keep
 * working (CLAUDE.md); an unreadable one is rejected, never a crash.
 * v1 → v2: added completedChallenges (badge stamps); v1 loads with [].
 * v2 → v3: added treasures (finds) + digSeed (where the rest are buried);
 *          older saves start with none found and a seed derived from the save.
 */
import type { GameState, Placement, SaveFileV3 } from '../core/types';
import { getDef, getEnvironment, getTheme, DEFAULT_ENVIRONMENT } from '../core/catalog';
import { CHALLENGES } from '../core/challenges';
import { getState, subscribe } from '../core/store';
import { loadBase } from '../core/actions';
import { getTreasure, seedFrom } from '../core/treasures';

export const STORAGE_KEY = 'secret-base-builder:save:v1';

export function serialize(state: GameState): SaveFileV3 {
  return {
    version: 3,
    baseName: state.baseName,
    environmentId: state.environmentId,
    placements: state.placements.map(({ id, defId, theme, x, y }) => ({
      id,
      defId,
      theme,
      x,
      y,
    })),
    completedChallenges: state.completedChallenges,
    treasures: state.treasures,
    digSeed: state.digSeed,
  };
}

export interface DeserializeResult {
  save: SaveFileV3;
  /** Placements dropped because their defId/theme no longer exists or data was malformed. */
  skipped: number;
}

/** Parses and sanitizes a save file (any version). Throws on unusable input. */
export function deserialize(json: string): DeserializeResult {
  const raw: unknown = JSON.parse(json);
  if (typeof raw !== 'object' || raw === null) throw new Error('Save file is not an object');
  const file = raw as Omit<Partial<SaveFileV3>, 'version'> & { version?: number };
  if (file.version !== 1 && file.version !== 2 && file.version !== 3) {
    throw new Error(`Unsupported save version: ${String(file.version)}`);
  }

  const environmentId = getEnvironment(String(file.environmentId))
    ? String(file.environmentId)
    : DEFAULT_ENVIRONMENT;

  let skipped = 0;
  const placements: Placement[] = [];
  const seenIds = new Set<string>();
  for (const p of Array.isArray(file.placements) ? file.placements : []) {
    const ok =
      p &&
      typeof p.id === 'string' &&
      !seenIds.has(p.id) &&
      typeof p.defId === 'string' &&
      getDef(p.defId) !== undefined &&
      typeof p.theme === 'string' &&
      getTheme(p.theme) !== undefined &&
      Number.isInteger(p.x) &&
      Number.isInteger(p.y);
    if (ok) {
      seenIds.add(p.id);
      placements.push({ id: p.id, defId: p.defId, theme: p.theme, x: p.x, y: p.y });
    } else {
      skipped++;
    }
  }

  // v1 → v2 migration: badge stamps default to none. Unknown ids are dropped
  // (a future version may have more cards; ours only shows what it knows).
  const knownIds = new Set(CHALLENGES.map((ch) => ch.id));
  const completedChallenges =
    file.version !== 1 && Array.isArray(file.completedChallenges)
      ? file.completedChallenges.filter((id): id is string => typeof id === 'string' && knownIds.has(id))
      : [];

  // v2 → v3 migration: nothing found yet; a seed that's stable across reloads.
  const treasures =
    file.version === 3 && Array.isArray(file.treasures)
      ? [...new Set(file.treasures.filter((id): id is string => typeof id === 'string' && !!getTreasure(id)))]
      : [];
  const digSeed =
    file.version === 3 && Number.isInteger(file.digSeed) && file.digSeed! > 0
      ? file.digSeed!
      : seedFrom(placements[0]?.id ?? String(file.baseName));

  return {
    save: {
      version: 3,
      baseName: typeof file.baseName === 'string' && file.baseName ? file.baseName : 'My Secret Base',
      environmentId,
      placements,
      completedChallenges,
      treasures,
      digSeed,
    },
    skipped,
  };
}

// --- localStorage autosave ---

const AUTOSAVE_DEBOUNCE_MS = 400;
let autosaveTimer: ReturnType<typeof setTimeout> | undefined;

/** Starts debounced autosave; returns an unsubscribe/cleanup function. */
export function startAutosave(storage: Pick<Storage, 'setItem'> = localStorage): () => void {
  const unsubscribe = subscribe(() => {
    clearTimeout(autosaveTimer);
    // Nothing to save while the start screen is up — otherwise starting over
    // would immediately re-write the autosave it just cleared.
    if (getState().needsEnvironmentPick) return;
    autosaveTimer = setTimeout(() => {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(serialize(getState())));
      } catch {
        // Storage full/unavailable — autosave is best-effort.
      }
    }, AUTOSAVE_DEBOUNCE_MS);
  });
  return () => {
    unsubscribe();
    clearTimeout(autosaveTimer);
  };
}

/** Deletes the autosave (start-over flow). */
export function clearAutosave(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable — nothing to clear.
  }
}

/** Loads the autosave into the store. Returns true if one existed and loaded. */
export function loadAutosave(storage: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    const json = storage.getItem(STORAGE_KEY);
    if (!json) return false;
    const { save } = deserialize(json);
    loadBase(save.baseName, save.environmentId, save.placements, save.completedChallenges, save.treasures, save.digSeed);
    return true;
  } catch {
    return false;
  }
}

// --- export / import (browser only) ---

export function exportBase(): void {
  const save = serialize(getState());
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${save.baseName.replace(/[^a-z0-9-_ ]/gi, '').trim() || 'secret-base'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Imports a save file's text. Returns skipped-placement count. Throws if unusable. */
export function importBase(json: string): number {
  const { save, skipped } = deserialize(json);
  loadBase(save.baseName, save.environmentId, save.placements, save.completedChallenges, save.treasures, save.digSeed);
  return skipped;
}
