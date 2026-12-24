import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearBase, collectLumps, collectPile, confirmEnvironmentPick, leaveGems, loadBase, moveModule, placeModule, removeModule,
  resizePlacement, setPlacementTheme, startNew,
} from './actions';
import { canAfford, gems, isLastVault, looseLumps, lumps, lumpsUnder, LUMP_GEMS, paysPerVisit, priceOf, worth } from './economy';
import { GROUND_ROW } from './grid';
import { getState, resetState, setState } from './store';
import { burials } from './treasures';
import { redo, undo } from './undo';
import { deserialize, serialize } from '../persistence/save';

const purse = () => gems(getState());
const newBase = (bonus = 0) => {
  resetState();
  startNew('adventure');
  confirmEnvironmentPick('suburban');
  setState({ earned: getState().earned + bonus });
};
beforeEach(() => newBase());

describe('the purse', () => {
  it('starts empty: the first rooms are a gift, loose gems are the first income', () => {
    expect(purse()).toBe(0);
    expect(placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)).toBeNull();
    const first = looseLumps(getState()).slice(0, 3).map((l) => l.id);
    expect(collectLumps(first)).toBe(3 * LUMP_GEMS);
    expect(collectLumps(first)).toBe(0); // only once
    expect(purse()).toBe(3 * LUMP_GEMS);
    expect(placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)).not.toBeNull();
    expect(purse()).toBe(3 * LUMP_GEMS - priceOf('kitchen_1x1'));
  });

  it('gives back the full price for removing, shrinking and undoing', () => {
    newBase(50);
    const kitchen = placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)!;
    expect(resizePlacement(kitchen.id, 'kitchen_3x1')).toBe(true);
    expect(purse()).toBe(50 - priceOf('kitchen_3x1'));
    moveModule(kitchen.id, 12, GROUND_ROW + 2);
    setPlacementTheme(kitchen.id, 'cozy');
    expect(purse()).toBe(50 - priceOf('kitchen_3x1'));
    expect(resizePlacement(kitchen.id, 'kitchen_1x1')).toBe(true);
    removeModule(kitchen.id);
    expect(purse()).toBe(50);
    undo();
    expect(purse()).toBe(50 - priceOf('kitchen_1x1'));
    for (let i = 0; i < 9; i++) undo();
    expect(purse()).toBe(50);
  });

  it('will not grow a room you cannot pay for', () => {
    newBase(priceOf('kitchen_1x1') + 1);
    const { id } = placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)!;
    expect(resizePlacement(id, 'kitchen_2x1')).toBe(false);
  });

  it('hallways, elevators and decorations are free; Creative has no prices', () => {
    for (const id of ['hallway_1x1', 'elevator_1x2', 'plantpot_1x1']) expect(priceOf(id)).toBe(0);
    expect(placeModule('hallway_1x1', 'tech', 10, GROUND_ROW)).not.toBeNull();
    expect(canAfford({ mode: 'creative', placements: [], earned: 0 }, 'silo_2x4')).toBe(true);
  });

  it('adds up after any mix of building, collecting, undoing and redoing', () => {
    newBase(60);
    let r = 7;
    const roll = (n: number) => Math.floor(((r = (r * 48271) % 2147483647) / 2147483647) * n);
    let everGot = 60;
    const defs = ['bedroom_1x1', 'bedroom_2x1', 'kitchen_2x1', 'storage_1x1', 'gameroom_2x1', 'hallway_2x1', 'vault_2x1'];
    for (let i = 0; i < 3000; i++) {
      const { placements } = getState();
      const some = placements[roll(placements.length)];
      const pick = roll(8);
      if (pick < 2) placeModule(defs[roll(defs.length)], 'tech', roll(44), GROUND_ROW + roll(16));
      else if (pick === 2) removeModule(some.id);
      else if (pick === 3) undo();
      else if (pick === 4) redo();
      else if (pick === 5) collectPile(some.id);
      else if (pick === 6) everGot += leaveGems(some.id);
      else resizePlacement(some.id, defs[roll(defs.length)]);
      const s = getState();
      const waiting = Object.values(s.piles).reduce((a, b) => a + b, 0);
      expect(purse()).toBeGreaterThanOrEqual(0);
      expect(purse() + waiting + worth(s.placements) - priceOf('vault_2x1')).toBe(everGot);
    }
    expect(everGot).toBeGreaterThan(200); // it really did earn along the way
  });
});

describe('rooms that earn', () => {
  it('pays by size, half for copies, nothing for vaults, halls and Creative', () => {
    newBase(500);
    const a = placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)!;
    const b = placeModule('kitchen_3x1', 'tech', 14, GROUND_ROW)!;
    const { placements } = getState();
    expect(paysPerVisit(placements, a)).toBe(1);
    expect(paysPerVisit(placements, b)).toBe(1.5);
    expect(leaveGems(b.id) + leaveGems(b.id)).toBe(3);
    expect(leaveGems('start0')).toBe(0);
    removeModule(a.id); // now b is the only kitchen
    expect(paysPerVisit(getState().placements, getState().placements.find((p) => p.id === b.id)!)).toBe(3);
    setState({ mode: 'creative' });
    expect(leaveGems(b.id)).toBe(0);
  });

  it('piles stop growing when full, never shrink, and collect once', () => {
    newBase(50);
    const { id } = placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)!;
    for (let i = 0; i < 40; i++) leaveGems(id);
    expect(getState().piles[id]).toBe(10);
    const before = purse();
    expect(collectPile(id)).toBe(10);
    expect(collectPile(id)).toBe(0);
    expect(purse()).toBe(before + 10);
  });

  it('a removed room hands its pile over', () => {
    newBase(50);
    const { id } = placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)!;
    leaveGems(id);
    removeModule(id);
    expect(getState().piles).toEqual({});
    expect(purse()).toBe(51);
  });

  it('the last vault stays, a spare can go', () => {
    newBase(50);
    removeModule('start0');
    expect(getState().placements).toHaveLength(1);
    placeModule('vault_2x1', 'tech', 10, GROUND_ROW);
    expect(isLastVault(getState(), 'start0')).toBe(false);
    removeModule('start0');
    expect(getState().placements).toHaveLength(1);
    clearBase();
    expect(purse()).toBeGreaterThanOrEqual(0);
  });
});

describe('loose gems', () => {
  it('are always all there, clear of the first rooms, the shaft and treasure', () => {
    newBase();
    const taken = getState().placements;
    for (let seed = 1; seed < 300; seed++) {
      const all = lumps(seed);
      expect(all).toHaveLength(10);
      expect(new Set(all.map((l) => `${l.x},${l.y}`)).size).toBe(10);
      expect(lumpsUnder(taken, all)).toEqual([]);
      expect(all.some((l) => l.x === 25 || burials(seed).some((b) => b.x === l.x && b.y === l.y))).toBe(false);
    }
  });
});

describe('saving', () => {
  it('keeps the purse, the piles and the lumps', () => {
    newBase(50);
    const { id } = placeModule('kitchen_1x1', 'tech', 10, GROUND_ROW)!;
    leaveGems(id);
    collectLumps([2]);
    const { save } = deserialize(JSON.stringify(serialize(getState())));
    const before = purse();
    resetState();
    loadBase(save);
    expect(purse()).toBe(before);
    expect(getState()).toMatchObject({ piles: { [id]: 1 }, lumps: [2] });
  });

  it('nonsense in a file is dropped, and no base opens in debt', () => {
    const file = { ...serialize(getState()), earned: -5, piles: { start0: 'lots', ghost: 9 }, lumps: ['x', 1, 1] };
    const { save } = deserialize(JSON.stringify(file));
    expect(save).toMatchObject({ earned: 0, piles: {}, lumps: [1] });
    loadBase(save);
    expect(purse()).toBe(0);
  });
});
