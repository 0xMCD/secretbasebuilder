import { beforeEach, describe, expect, it } from 'vitest';
import { confirmEnvironmentPick, moveIn, placeModule, removeModule, startNew, wishFor } from './actions';
import { isAvailable } from './adventure';
import { getDef } from './catalog';
import { gems, priceOf } from './economy';
import { fitAround } from './mines';
import { GROUND_ROW } from './grid';
import { chosen, crewSize, getNewcomer, granted, NEWCOMERS, waiting } from './newcomers';
import { getState, resetState, setState } from './store';
import { undo } from './undo';
import { deserialize, serialize } from '../persistence/save';

const Y = GROUND_ROW;
const put = (defId: string, x: number, y = Y) => {
  const p = placeModule(defId, 'cozy', x, y);
  expect(p, defId).not.toBeNull();
  return p!;
};

beforeEach(() => {
  resetState();
  startNew('adventure');
  confirmEnvironmentPick('suburban');
  setState({ earned: 500 });
});

describe('who is waiting', () => {
  it('nobody until the first room is built, then two', () => {
    expect(waiting(getState())).toEqual([]);
    put('hallway_1x1', 24); // free, so it doesn't count
    expect(waiting(getState())).toEqual([]);
    put('bathroom_1x1', 23);
    expect(waiting(getState()).map((n) => n.id)).toEqual(['nana', 'pip']);
    expect(waiting({ ...getState(), mode: 'creative' })).toEqual([]);
  });

  it('whatever order you pick, there are always two to choose from, nobody wanders off, and everyone gets in', () => {
    const placements = [...getState().placements, { id: 'k', defId: 'kitchen_1x1', theme: 'cozy', x: 24, y: Y }];
    let ends = 0;
    const walk = (friends: string[]) => {
      const here = waiting({ mode: 'adventure', friends, placements }).map((n) => n.id);
      expect(here.length).toBe(Math.min(2, NEWCOMERS.length - friends.length));
      if (here.length === 0) ends++;
      for (const id of here) {
        const next = waiting({ mode: 'adventure', friends: [...friends, id], placements }).map((n) => n.id);
        for (const other of here) if (other !== id) expect(next).toContain(other);
        walk([...friends, id]);
      }
    };
    walk([]);
    expect(ends).toBeGreaterThan(1);
  });
});

describe('tapping a spot', () => {
  it('slides a wide room over to fit, but always covers the cell you tapped', () => {
    const living = getDef('living_2x1')!;
    expect(fitAround(getState(), living, 20, Y + 2)).toEqual([20, Y + 2]);
    expect(fitAround(getState(), living, 24, Y)).toEqual([23, Y]); // column 25 is the elevator
    expect(fitAround(getState(), living, 25, Y)).toEqual([25, Y]); // nowhere fits: stays put, and is refused
  });
});

describe('wishes', () => {
  it('pick one, swap freely, and only the one you picked moves in', () => {
    put('kitchen_1x1', 24);
    expect(chosen(getState())).toBeNull();
    expect(moveIn()).toBeNull();
    expect(wishFor('rosie')).toBe(false); // not here yet
    expect(wishFor('pip')).toBe(true);
    put('living_2x1', 22);
    put('plantpot_1x1', 24);
    expect(granted(getNewcomer('nana')!, getState())).toEqual([true, true, true]);
    expect(moveIn()).toBeNull(); // still helping Pip
    expect(wishFor('nana')).toBe(true);
    expect(moveIn()).toBe('nana');
    expect(getState()).toMatchObject({ friends: ['nana'], wishing: null });
  });

  it('someone who moves in brings rooms, and stays whatever you undo or remove', () => {
    const kitchen = put('kitchen_1x1', 24);
    put('living_2x1', 22);
    expect(placeModule('dining_2x1', 'cozy', 26, Y + 1)).toBeNull();
    wishFor('nana');
    put('plantpot_1x1', 24);
    const before = gems(getState());
    expect(moveIn()).toBe('nana');
    expect(gems(getState())).toBe(before); // a present, not a purchase
    expect(crewSize(getState().friends)).toBe(2);
    expect(isAvailable('dining', getState())).toBe(true);
    undo();
    removeModule(kitchen.id);
    expect(getState().friends).toEqual(['nana']);
    put('dining_2x1', 26, Y + 1);
  });

  it('everything newcomers bring has a price in every size', () => {
    for (const kind of NEWCOMERS.flatMap((n) => n.brings)) {
      expect(isAvailable(kind, { mode: 'adventure', gifts: [], friends: [] }), kind).toBe(false);
      for (const size of ['1x1', '2x1', '3x1', '2x2']) if (getDef(`${kind}_${size}`)) expect(priceOf(`${kind}_${size}`)).toBeGreaterThan(0);
    }
  });
});

describe('saving', () => {
  it('keeps who lives here and whose wishes you picked; older and broken saves get nobody', () => {
    put('kitchen_1x1', 24);
    setState({ friends: ['pip'] });
    wishFor('finn');
    const save = serialize(getState());
    expect(deserialize(JSON.stringify(save)).save).toMatchObject({ version: 8, friends: ['pip'], wishing: 'finn' });
    const odd = deserialize(JSON.stringify({ ...save, version: 7, friends: ['pip', 'pip', 'nobody', 3], wishing: 'nobody' })).save;
    expect(odd).toMatchObject({ friends: ['pip'], wishing: null });
    const { friends: _f, wishing: _w, ...old } = save;
    expect(deserialize(JSON.stringify({ ...old, version: 7 })).save).toMatchObject({ friends: [], wishing: null });
  });
});
