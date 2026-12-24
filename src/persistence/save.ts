/**
 * Save format v8 + file export. (Autosave and the two slots: slots.ts.)
 * Contract: docs/ARCHITECTURE.md → "Save format". Fields a save doesn't have
 * (or has wrong) get defaults; older versions aren't otherwise migrated. An
 * unreadable save is rejected, never a crash.
 */
import type { GameState, Placement, SaveFile } from '../core/types';
import { getDef, getEnvironment, getTheme, DEFAULT_ENVIRONMENT } from '../core/catalog';
import { CHALLENGES } from '../core/challenges';
import { TOOLS } from '../core/economy';
import { getNewcomer } from '../core/newcomers';
import { getState } from '../core/store';
import { getTreasure, seedFrom } from '../core/treasures';
import { getDog, isGift } from '../core/visitors';

export function serialize(state: GameState): SaveFile {
  return {
    version: 8,
    mode: state.mode,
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
    dogs: state.dogs,
    gifts: state.gifts,
    earned: state.earned + state.carrying, // gems in someone's hands are safe
    piles: state.piles,
    lumps: state.lumps,
    tools: state.tools,
    friends: state.friends,
    wishing: state.wishing,
  };
}

/** A whole number, 0 or more. */
const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

export interface DeserializeResult {
  save: SaveFile;
  /** Placements dropped because their defId/theme no longer exists or data was malformed. */
  skipped: number;
}

/** Parses and sanitizes a save file (any version). Throws on unusable input. */
export function deserialize(json: string): DeserializeResult {
  const raw: unknown = JSON.parse(json);
  if (typeof raw !== 'object' || raw === null) throw new Error('Save file is not an object');
  const file = raw as Omit<Partial<SaveFile>, 'version'> & { version?: number };
  if (!Number.isInteger(file.version) || file.version! < 1 || file.version! > 8) {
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

  /** A list of known ids, once each (unknown ones are dropped). */
  const ids = (list: unknown, known: (id: string) => boolean): string[] =>
    Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === 'string' && known(id)))] : [];

  return {
    save: {
      version: 8,
      mode: file.mode === 'adventure' ? 'adventure' : 'creative',
      baseName: typeof file.baseName === 'string' && file.baseName ? file.baseName : 'My Secret Base',
      environmentId,
      placements,
      completedChallenges: ids(file.completedChallenges, (id) => CHALLENGES.some((ch) => ch.id === id)),
      treasures: ids(file.treasures, (id) => !!getTreasure(id)),
      // without one: a seed that's stable across reloads
      digSeed:
        Number.isInteger(file.digSeed) && file.digSeed! > 0
          ? file.digSeed!
          : seedFrom(placements[0]?.id ?? String(file.baseName)),
      dogs: ids(file.dogs, (id) => !!getDog(id)),
      gifts: ids(file.gifts, isGift),
      earned: isCount(file.earned) ? file.earned : 0,
      piles: Object.fromEntries(
        Object.entries(typeof file.piles === 'object' && file.piles ? file.piles : {}).filter(([id, n]) => seenIds.has(id) && isCount(n)),
      ),
      lumps: Array.isArray(file.lumps) ? [...new Set(file.lumps.filter(isCount))] : [],
      tools: ids(file.tools, (id) => id in TOOLS),
      friends: ids(file.friends, (id) => !!getNewcomer(id)),
      wishing: typeof file.wishing === 'string' && getNewcomer(file.wishing) ? file.wishing : null,
    },
    skipped,
  };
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
