import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmEnvironmentPick, placeModule, setBaseName, startNew } from '../core/actions';
import { GROUND_ROW } from '../core/grid';
import { getState, resetState } from '../core/store';
import { canUndo } from '../core/undo';
import { serialize } from './save';
import { deleteBase, loadLastBase, openBase, readSlot, saveNow, startAutosave, switchMode, wouldReplace } from './slots';

const CREATIVE = 'secret-base-builder:save:v1';
let disk: Map<string, string>;
let full = false;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  disk = new Map();
  full = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceeded');
      disk.set(k, v);
    },
    removeItem: (k: string) => disk.delete(k),
  });
  resetState();
  stop = startAutosave();
});
afterEach(() => {
  stop();
  full = false;
  for (const mode of ['creative', 'adventure'] as const) {
    startNew(mode);
    deleteBase(); // forget anything kept in memory
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const begin = (mode: 'creative' | 'adventure', name: string) => {
  switchMode(mode);
  confirmEnvironmentPick('suburban');
  setBaseName(name);
};
const reload = () => {
  saveNow();
  resetState();
  return loadLastBase();
};

describe('two bases, one per mode', () => {
  it('switching back and forth loses nothing, even right after an edit', () => {
    begin('creative', 'C');
    placeModule('arcade_3x1', 'tech', 10, GROUND_ROW);
    begin('adventure', 'A'); // before the autosave delay is up
    placeModule('bedroom_2x1', 'cozy', 28, GROUND_ROW);
    const adventure = serialize(getState());
    switchMode('creative');
    expect(getState()).toMatchObject({ mode: 'creative', baseName: 'C' });
    expect(getState().placements.map((p) => p.defId)).toEqual(['arcade_3x1']);
    expect(canUndo()).toBe(false); // undo never reaches into the other base
    switchMode('adventure');
    expect(serialize(getState())).toEqual(adventure);
  });

  it('autosaves only the open one', () => {
    begin('creative', 'C');
    vi.runAllTimers();
    const before = disk.get(CREATIVE);
    begin('adventure', 'A');
    vi.runAllTimers();
    expect(disk.get(CREATIVE)).toBe(before);
    expect(readSlot('adventure')).toMatchObject({ mode: 'adventure', baseName: 'A' });
  });

  it('opens the one played last', () => {
    begin('creative', 'C');
    begin('adventure', 'A');
    expect(reload()).toBe(true);
    expect(getState().baseName).toBe('A');
    switchMode('creative');
    expect(reload()).toBe(true);
    expect(getState().baseName).toBe('C');
  });

  it("an old save (before modes) is the Creative base", () => {
    disk.set(CREATIVE, JSON.stringify({ version: 4, baseName: 'Old', environmentId: 'suburban', placements: [] }));
    expect(loadLastBase()).toBe(true);
    expect(getState()).toMatchObject({ mode: 'creative', baseName: 'Old', needsEnvironmentPick: false });
  });

  it('starting over deletes one base and leaves the other', () => {
    begin('creative', 'C');
    begin('adventure', 'A');
    deleteBase();
    vi.runAllTimers();
    expect(getState()).toMatchObject({ needsEnvironmentPick: true, needsModePick: true });
    expect(readSlot('adventure')).toBeNull();
    expect(readSlot('creative')?.baseName).toBe('C');
  });

  it('leaving before picking a place saves nothing', () => {
    begin('creative', 'C');
    switchMode('adventure');
    switchMode('creative');
    expect(getState().baseName).toBe('C');
    expect(readSlot('adventure')).toBeNull();
  });

  it('an unreadable slot goes to the start screen', () => {
    disk.set(CREATIVE, 'garbage{');
    expect(loadLastBase()).toBe(false);
    expect(getState().needsEnvironmentPick).toBe(true);
  });

  it('still works when the browser will not store anything', () => {
    full = true;
    begin('creative', 'C');
    begin('adventure', 'A');
    switchMode('creative');
    expect(getState().baseName).toBe('C');
    switchMode('adventure');
    expect(getState().baseName).toBe('A');
  });
});

describe('opening a base from a link or file', () => {
  const theirs = () => ({ ...serialize(getState()), baseName: 'Theirs', treasures: ['geode'], placements: [{ id: 'x', defId: 'pool_4x2', theme: 'glam', x: 10, y: GROUND_ROW }] });

  it('a shared link opens in Creative, keeps your progress and leaves Adventure alone', () => {
    begin('creative', 'C');
    const seed = getState().digSeed;
    placeModule('arcade_3x1', 'tech', 10, GROUND_ROW);
    begin('adventure', 'A');
    expect(wouldReplace('creative')?.baseName).toBe('C');
    openBase({ ...theirs(), mode: 'adventure' }, true);
    expect(getState()).toMatchObject({ mode: 'creative', baseName: 'Theirs', treasures: [], digSeed: seed });
    expect(readSlot('adventure')?.baseName).toBe('A');
  });

  it('a file opens in its own mode', () => {
    begin('creative', 'C');
    expect(wouldReplace('adventure')).toBeNull();
    openBase({ ...theirs(), mode: 'adventure' }, false);
    expect(getState()).toMatchObject({ mode: 'adventure', baseName: 'Theirs', treasures: ['geode'], needsEnvironmentPick: false });
    expect(readSlot('creative')?.baseName).toBe('C');
  });
});
