import { beforeEach, describe, expect, it } from 'vitest';
import { deserialize, serialize } from '../persistence/save';
import { collectTreasures, confirmEnvironmentPick, loadBase, openSharedBase, placeModule } from './actions';
import { ENVIRONMENTS } from './catalog';
import { checkCondition } from './challenges';
import { GROUND_ROW, HATCH_COL, inBuildableRegion } from './grid';
import { getState, resetState } from './store';
import { burialNear, burials, dugHoles, LAYERS, stillBuried, TREASURES, unearthedBy } from './treasures';
import type { Placement } from './types';
import { resetUndo, undo } from './undo';

beforeEach(() => {
  resetState();
  resetUndo();
});

describe('burials', () => {
  it('buries every treasure once, in its layer, clear of the elevator and each other', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const all = burials(seed);
      expect(all.map((b) => b.id)).toEqual(TREASURES.map((t) => t.id));
      all.forEach((b, i) => {
        const [top, bottom] = LAYERS[TREASURES[i].layer].rows;
        expect(b.y).toBeGreaterThanOrEqual(top);
        expect(b.y).toBeLessThanOrEqual(bottom);
        expect(inBuildableRegion({ ...b, w: 1, h: 1 })).toBe(true);
        expect(Math.abs(b.x - HATCH_COL)).toBeGreaterThanOrEqual(2);
        for (const o of all.slice(0, i)) expect(Math.max(Math.abs(o.x - b.x), Math.abs(o.y - b.y))).toBeGreaterThan(1);
      });
    }
  });

  it('is the same every time for a seed, and different between seeds', () => {
    const a = JSON.stringify(burials(7));
    expect(JSON.stringify(burials(8))).not.toBe(a);
    expect(JSON.stringify(burials(7))).toBe(a);
  });

  it('only offers treasures that belong to the environment', () => {
    for (const env of ENVIRONMENTS) {
      const here = stillBuried(3, env.id, []).map((b) => b.id);
      const local = TREASURES.filter((t) => t.environment);
      expect(local.filter((t) => here.includes(t.id)).map((t) => t.environment)).toEqual([env.id]);
    }
  });

  it('finds leave a hole and stop being buried', () => {
    expect(stillBuried(3, 'suburban', ['old-coin']).some((b) => b.id === 'old-coin')).toBe(false);
    expect(dugHoles(3, 'suburban', ['old-coin', 'golden-scarab']).map((b) => b.id)).toEqual(['old-coin']);
  });
});

describe('digging', () => {
  const buried = [{ id: 'old-coin', x: 30, y: GROUND_ROW }, { id: 'geode', x: 34, y: GROUND_ROW + 6 }];

  it('building on top unearths it; decor does not', () => {
    const room = (defId: string, x: number, y: number): Placement => ({ id: defId, defId, theme: 'cozy', x, y });
    expect(unearthedBy([room('bedroom_2x1', 29, GROUND_ROW)], buried)).toEqual(['old-coin']);
    expect(unearthedBy([room('bedroom_2x1', 28, GROUND_ROW)], buried)).toEqual([]);
    expect(unearthedBy([room('trophy_1x1', 30, GROUND_ROW)], buried)).toEqual([]);
  });

  it('a tap finds the nearest one in reach', () => {
    expect(burialNear(buried, 30.9, GROUND_ROW + 0.5, 0.8)?.id).toBe('old-coin');
    expect(burialNear(buried, 32, GROUND_ROW + 0.5, 0.8)).toBeNull();
  });
});

describe('the collection', () => {
  it('collects once, ignores nonsense, and survives undo', () => {
    placeModule('bedroom_2x1', 'cozy', HATCH_COL + 1, GROUND_ROW);
    expect(collectTreasures(['geode', 'geode', 'sock'])).toEqual(['geode']);
    expect(collectTreasures(['geode'])).toEqual([]);
    undo();
    expect(getState().placements).toHaveLength(0);
    expect(getState().treasures).toEqual(['geode']);
  });

  it('new bases get a dig seed', () => {
    confirmEnvironmentPick('beach');
    expect(getState().digSeed).toBeGreaterThan(0);
  });

  it('saves round-trip finds; older ones get a stable seed', () => {
    confirmEnvironmentPick('beach');
    collectTreasures(['geode', 'old-coin']);
    const { save } = deserialize(JSON.stringify(serialize(getState())));
    expect(save).toMatchObject({ version: 8, treasures: ['geode', 'old-coin'], digSeed: getState().digSeed });

    const v2 = JSON.stringify({
      version: 2, baseName: 'Old', environmentId: 'cabin', completedChallenges: ['spy-starter'],
      placements: [{ id: 'p1', defId: 'bedroom_2x1', theme: 'cozy', x: 26, y: 6 }],
    });
    const a = deserialize(v2).save;
    expect(a).toMatchObject({ version: 8, treasures: [], completedChallenges: ['spy-starter'] });
    expect(a.digSeed).toBeGreaterThan(0);
    expect(deserialize(v2).save.digSeed).toBe(a.digSeed);
  });

  it('drops unknown treasure ids and bad seeds', () => {
    const { save } = deserialize(JSON.stringify({
      version: 3, baseName: 'X', environmentId: 'cabin', placements: [], completedChallenges: [],
      treasures: ['geode', 'geode', 'sock', 4], digSeed: 'lots',
    }));
    expect(save.treasures).toEqual(['geode']);
    expect(save.digSeed).toBeGreaterThan(0);
  });

  it("opening a friend's base keeps your own finds and badges", () => {
    loadBase({ baseName: 'Mine', environmentId: 'cabin', placements: [], completedChallenges: ['spy-starter'], treasures: ['geode'], digSeed: 42, dogs: ['biscuit'] });
    openSharedBase({
      version: 8, mode: 'creative', baseName: 'Theirs', environmentId: 'beach', placements: [], completedChallenges: [], treasures: [], digSeed: 9, dogs: [], gifts: ['goldduck'], earned: 0, piles: {}, lumps: [], tools: [], friends: [], wishing: null,
    });
    expect(getState()).toMatchObject({ baseName: 'Theirs', treasures: ['geode'], completedChallenges: ['spy-starter'], digSeed: 42, dogs: ['biscuit'], gifts: [] });
  });

  it('counts for challenges', () => {
    expect(checkCondition({ type: 'treasures', count: 2 }, [], ['a'])).toBe(false);
    expect(checkCondition({ type: 'treasures', count: 2 }, [], ['a', 'b'])).toBe(true);
  });
});
