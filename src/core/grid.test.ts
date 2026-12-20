import { describe, expect, it } from 'vitest';
import {
  COLS,
  GROUND_ROW,
  HATCH_COL,
  entranceTarget,
  ROWS,
  allSeams,
  canPlace,
  elevatorShafts,
  inBuildableRegion,
  placementAt,
  rectsOverlap,
  seamPassable,
  sharedSeam,
} from './grid';
import { MODULE_DEFS, getDef } from './catalog';
import type { Placement } from './types';

const bedroom2 = getDef('bedroom_2x1')!;
const garage = getDef('garage_4x2')!;

function place(defId: string, x: number, y: number, id = `${defId}@${x},${y}`): Placement {
  return { id, defId, theme: 'tech', x, y };
}

describe('catalog expansion', () => {
  it('expands kinds×sizes with stable ids', () => {
    expect(bedroom2).toMatchObject({ kind: 'bedroom', w: 2, h: 1 });
    expect(MODULE_DEFS.length).toBeGreaterThanOrEqual(25);
    const ids = new Set(MODULE_DEFS.map((d) => d.id));
    expect(ids.size).toBe(MODULE_DEFS.length);
  });
});

describe('rectsOverlap', () => {
  it('detects overlap and touching-is-not-overlap', () => {
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 1 }, { x: 1, y: 0, w: 2, h: 1 })).toBe(true);
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 1 }, { x: 2, y: 0, w: 2, h: 1 })).toBe(false);
    expect(rectsOverlap({ x: 0, y: 0, w: 2, h: 1 }, { x: 0, y: 1, w: 2, h: 1 })).toBe(false);
  });
});

describe('inBuildableRegion', () => {
  it('rejects surface rows and out-of-bounds', () => {
    expect(inBuildableRegion({ x: 0, y: GROUND_ROW, w: 2, h: 1 })).toBe(true);
    expect(inBuildableRegion({ x: 0, y: GROUND_ROW - 1, w: 2, h: 1 })).toBe(false);
    expect(inBuildableRegion({ x: COLS - 1, y: GROUND_ROW, w: 2, h: 1 })).toBe(false);
    expect(inBuildableRegion({ x: 0, y: ROWS - 1, w: 1, h: 2 })).toBe(false);
  });
});

describe('canPlace', () => {
  it('rejects overlap, allows adjacency, honors ignoreId for moves', () => {
    const existing = [place('bedroom_2x1', 10, 8, 'a')];
    expect(canPlace(existing, bedroom2, 11, 8)).toBe(false);
    expect(canPlace(existing, bedroom2, 12, 8)).toBe(true);
    // Moving 'a' one cell right overlaps itself unless ignored.
    expect(canPlace(existing, bedroom2, 11, 8, 'a')).toBe(true);
  });

  it('handles multi-tall modules', () => {
    expect(canPlace([], garage, 0, ROWS - 2)).toBe(true);
    expect(canPlace([], garage, 0, ROWS - 1)).toBe(false);
  });
});

describe('seams (visual connection / walkability)', () => {
  it('finds a vertical seam between side-by-side rooms', () => {
    const seam = sharedSeam({ x: 10, y: 8, w: 2, h: 1 }, { x: 12, y: 8, w: 3, h: 1 });
    expect(seam).toEqual({ orientation: 'vertical', x: 12, y: 8, len: 1 });
  });

  it('finds a horizontal seam with partial overlap', () => {
    const seam = sharedSeam({ x: 10, y: 8, w: 4, h: 1 }, { x: 12, y: 9, w: 4, h: 1 });
    expect(seam).toEqual({ orientation: 'horizontal', x: 12, y: 9, len: 2 });
  });

  it('returns null for diagonal touch and for gaps', () => {
    expect(sharedSeam({ x: 0, y: 8, w: 2, h: 1 }, { x: 2, y: 9, w: 2, h: 1 })).toBeNull();
    expect(sharedSeam({ x: 0, y: 8, w: 2, h: 1 }, { x: 3, y: 8, w: 2, h: 1 })).toBeNull();
  });

  it('collects all seams pairwise', () => {
    const seams = allSeams([
      place('bedroom_2x1', 10, 8),
      place('bedroom_2x1', 12, 8),
      place('bedroom_2x1', 10, 9),
    ]);
    expect(seams).toHaveLength(2);
  });
});

describe('seamPassable (one rule for doors, residents, challenges)', () => {
  const passable = (ps: Placement[]) => allSeams(ps).map((s) => seamPassable(s, ps));

  it('side-by-side rooms on the same floor get a doorway', () => {
    expect(passable([place('bedroom_2x1', 10, 8), place('kitchen_2x1', 12, 8)])).toEqual([true]);
  });

  it('a short room beside the UPPER half of a tall room is a solid wall', () => {
    // garage 4x2 spans rows 8-9 (floor on row 9); bedroom at row 8 floors on row 8
    expect(passable([place('garage_4x2', 10, 8), place('bedroom_2x1', 14, 8)])).toEqual([false]);
  });

  it('a short room beside the LOWER half of a tall room shares its floor', () => {
    expect(passable([place('garage_4x2', 10, 8), place('bedroom_2x1', 14, 9)])).toEqual([true]);
  });

  it('a tall ladder can be stepped into from any floor it spans', () => {
    // ladder 1x2 spans rows 8-9; a bedroom on row 8 meets its upper floor
    expect(passable([place('ladder_1x2', 12, 8), place('bedroom_2x1', 10, 8)])).toEqual([true]);
    // ...but a room hanging BELOW the ladder's bottom can't reach it
    expect(passable([place('ladder_1x2', 12, 7), place('garage_4x2', 8, 8)])).toEqual([false]);
  });

  it('stacked rooms have a solid floor unless a vertical connector is involved', () => {
    expect(passable([place('bedroom_2x1', 10, 8), place('kitchen_2x1', 10, 9)])).toEqual([false]);
    expect(passable([place('ladder_1x1', 10, 8), place('kitchen_2x1', 10, 9)])).toEqual([true]);
  });
});

describe('entranceTarget (surface hatch shaft)', () => {
  it('is null until something is built in the hatch column', () => {
    expect(entranceTarget([place('bedroom_2x1', HATCH_COL + 3, 8)])).toBeNull();
  });

  it('picks the highest regular room covering the hatch column, ignoring decor', () => {
    const deep = place('kitchen_2x1', HATCH_COL - 1, 11, 'deep');
    const high = place('bedroom_3x1', HATCH_COL - 2, 8, 'high');
    const prop = place('plantpot_1x1', HATCH_COL, 8, 'prop');
    expect(entranceTarget([deep, high, prop])?.id).toBe('high');
  });
});

describe('placementAt', () => {
  it('returns the topmost placement containing a cell', () => {
    const placements = [place('garage_4x2', 10, 8, 'g')];
    expect(placementAt(placements, 13, 9)?.id).toBe('g');
    expect(placementAt(placements, 14, 9)).toBeNull();
  });
});

describe('decor layer placement', () => {
  const plantpot = getDef('plantpot_1x1')!;
  const bedroom4 = getDef('bedroom_4x1')!;

  it('decor must sit inside a room', () => {
    const room = [place('bedroom_4x1', 10, 8, 'room')];
    expect(canPlace(room, plantpot, 11, 8)).toBe(true); // inside
    expect(canPlace(room, plantpot, 14, 8)).toBe(false); // outside, bare dirt
    expect(canPlace([], plantpot, 11, 8)).toBe(false); // no rooms at all
  });

  it('decor collides with decor but not with rooms', () => {
    const placements = [
      place('bedroom_4x1', 10, 8, 'room'),
      { id: 'pot', defId: 'plantpot_1x1', theme: 'tech', x: 11, y: 8 },
    ];
    expect(canPlace(placements, plantpot, 11, 8)).toBe(false); // decor overlap
    expect(canPlace(placements, plantpot, 12, 8)).toBe(true);
    // moving the room ignores decor entirely
    expect(canPlace(placements, bedroom4, 10, 9, 'room')).toBe(true);
  });

  it('placementAt prefers decor over the room under it', () => {
    const placements = [
      place('bedroom_4x1', 10, 8, 'room'),
      { id: 'pot', defId: 'plantpot_1x1', theme: 'tech', x: 11, y: 8 },
    ];
    expect(placementAt(placements, 11, 8)?.id).toBe('pot');
    expect(placementAt(placements, 10, 8)?.id).toBe('room');
  });
});

describe('elevatorShafts', () => {
  it('merges stacked elevator segments into one shaft', () => {
    const ps = [
      place('elevator_1x2', 10, 8, 'a'),
      place('elevator_1x3', 10, 10, 'b'),
      place('elevator_1x2', 10, 14, 'c'), // gap at row 13 → new shaft
      place('elevator_1x2', 12, 8, 'd'),
      place('ladder_1x2', 10, 16, 'l'), // not an elevator
    ];
    expect(elevatorShafts(ps)).toEqual([
      { col: 10, top: 8, bottom: 13, ids: ['a', 'b'] },
      { col: 10, top: 14, bottom: 16, ids: ['c'] },
      { col: 12, top: 8, bottom: 10, ids: ['d'] },
    ]);
  });
});
