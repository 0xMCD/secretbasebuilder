import { beforeEach, describe, expect, it } from 'vitest';
import { isAvailable, startingRooms } from './adventure';
import { collectLumps, confirmEnvironmentPick, placeModule, startNew } from './actions';
import { KINDS } from './catalog';
import { canPlace, GROUND_ROW } from './grid';
import { getDef } from './catalog';
import { strandedIds } from './routes';
import { getState, resetState } from './store';
import { canUndo } from './undo';
import { writeReport } from './visitors';

const creative = { mode: 'creative' as const, gifts: [], friends: [] };
const adventure = { mode: 'adventure' as const, gifts: [], friends: [] };

beforeEach(() => resetState());

describe('what you can build', () => {
  it('Creative has everything except gifts the drone has not brought', () => {
    const missing = KINDS.filter((k) => !isAvailable(k.id, creative));
    expect(missing.length).toBeGreaterThan(0);
    expect(missing.every((k) => k.gift)).toBe(true);
    expect(isAvailable('goldduck', { ...creative, gifts: ['goldduck'] })).toBe(true);
  });

  it('Adventure starts with a few rooms, every way of getting around, and decorations', () => {
    for (const id of ['bedroom', 'vault', 'hallway', 'ladder', 'elevator', 'plantpot']) expect(isAvailable(id, adventure)).toBe(true);
    for (const id of ['arcade', 'pool', 'silo', 'goldduck', 'nope']) expect(isAvailable(id, adventure)).toBe(false);
  });

  it('placing follows the same rule', () => {
    startNew('adventure');
    confirmEnvironmentPick('suburban');
    expect(placeModule('arcade_3x1', 'tech', 10, GROUND_ROW)).toBeNull();
    expect(placeModule('bedroom_2x1', 'tech', 10, GROUND_ROW)).toBeNull(); // no gems yet
    expect(collectLumps([0, 1, 2, 3])).toBe(8);
    expect(placeModule('bedroom_2x1', 'tech', 10, GROUND_ROW)).not.toBeNull();
  });

  it('the inspector only wishes for rooms you can build', () => {
    startNew('adventure');
    confirmEnvironmentPick('suburban');
    for (let r = 0; r < 1; r += 0.1) {
      const wish = writeReport(getState().placements, [], () => r, (k) => isAvailable(k, adventure)).wish;
      if (wish) expect(isAvailable(wish.kind, adventure)).toBe(true);
    }
  });
});

describe('a new Adventure base', () => {
  it('begins with its starting rooms, reachable, and nothing to undo', () => {
    startNew('adventure');
    expect(getState()).toMatchObject({ mode: 'adventure', needsEnvironmentPick: true, needsModePick: false, placements: [] });
    confirmEnvironmentPick('cabin');
    const { placements, digSeed } = getState();
    expect(placements).toEqual(startingRooms());
    expect(placements.length).toBeGreaterThan(0);
    expect(strandedIds(placements)).toEqual([]);
    placements.forEach((p, i) => expect(canPlace(placements.slice(0, i), getDef(p.defId)!, p.x, p.y)).toBe(true));
    expect(digSeed).toBeGreaterThan(0);
    expect(canUndo()).toBe(false);
  });

  it('a new Creative base is still empty', () => {
    startNew('creative');
    confirmEnvironmentPick('cabin');
    expect(getState()).toMatchObject({ mode: 'creative', placements: [], needsEnvironmentPick: false });
  });
});
