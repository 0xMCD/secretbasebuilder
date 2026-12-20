import { describe, expect, it } from 'vitest';
import { getDef } from './catalog';
import { coreShaft, isCoreId, withCore } from './coreShaft';
import { canPlace, elevatorShafts, GROUND_ROW, HATCH_COL } from './grid';
import { planConnection, reachableIds, strandedIds } from './routes';
import type { Placement } from './types';

const G = GROUND_ROW;
const place = (defId: string, x: number, y: number, id = defId, theme = 'cozy'): Placement => ({ id, defId, theme, x, y });
const rows = (ps: Placement[]) => ps.map((p) => getDef(p.defId)!.h);

describe('core shaft', () => {
  it('shows a short stub on an empty base, in the tech theme', () => {
    const core = coreShaft([]);
    expect(core.map((p) => [p.defId, p.x, p.y, p.theme])).toEqual([['elevator_1x2', HATCH_COL, G, 'tech']]);
  });

  it('reaches the floor of the deepest room, in 3s and 2s, one shaft', () => {
    for (const depth of [2, 3, 4, 5, 7, 10, 13]) {
      const deep = place('bedroom_2x1', HATCH_COL + 4, G + depth - 1, 'deep');
      const core = coreShaft([place('kitchen_2x1', HATCH_COL + 1, G, 'first', 'glam'), deep]);
      expect(rows(core).reduce((a, b) => a + b, 0)).toBe(depth);
      expect(rows(core).every((h) => h === 2 || h === 3)).toBe(true);
      expect(core.every((p) => p.theme === 'glam')).toBe(true); // the first room's theme
      expect(elevatorShafts(core)).toHaveLength(1);
    }
  });

  it('stops on top of an old room built in the hatch column (or vanishes)', () => {
    const old = place('living_3x1', HATCH_COL - 1, G + 4, 'old');
    const deep = place('bedroom_2x1', HATCH_COL + 3, G + 9, 'deep');
    expect(rows(coreShaft([old, deep])).reduce((a, b) => a + b, 0)).toBe(4);
    expect(coreShaft([place('living_3x1', HATCH_COL - 1, G + 1, 'old')])).toEqual([]);
  });

  it('withCore prepends the segments with reserved ids and is cached', () => {
    const ps = [place('kitchen_2x1', HATCH_COL + 1, G + 2, 'k')];
    const all = withCore(ps);
    expect(all.filter((p) => isCoreId(p.id))).toHaveLength(1);
    expect(all.at(-1)!.id).toBe('k');
    expect(withCore(ps)).toBe(all);
  });

  it('owns its column: rooms can never be placed over HATCH_COL', () => {
    const def = getDef('bedroom_3x1')!;
    expect(canPlace([], def, HATCH_COL - 2, G + 12)).toBe(false);
    expect(canPlace([], def, HATCH_COL, G + 12)).toBe(false);
    expect(canPlace([], def, HATCH_COL + 1, G + 12)).toBe(true);
    expect(canPlace([], def, HATCH_COL - 3, G + 12)).toBe(true);
  });
});

describe('routes through the core shaft', () => {
  it('a room beside the shaft on any landing is reachable at once', () => {
    const ps = [place('bedroom_2x1', HATCH_COL + 1, G + 5, 'a'), place('kitchen_2x1', HATCH_COL - 2, G + 2, 'b')];
    expect(strandedIds(ps)).toEqual([]);
    expect([...reachableIds(ps)].some(isCoreId)).toBe(true);
  });

  it('a deep room off to the side only needs a hallway to the shaft', () => {
    const ps = [place('kitchen_2x1', HATCH_COL + 1, G, 'k'), place('bedroom_2x1', HATCH_COL + 5, G + 6, 'deep')];
    expect(strandedIds(ps)).toEqual(['deep']);
    const plan = planConnection(ps, 'deep')!;
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.every((pc) => pc.defId.startsWith('hallway_'))).toBe(true);
    expect(plan.every((pc) => pc.y === G + 6 && pc.x > HATCH_COL)).toBe(true);
  });

  it('never routes through the hatch column below the shaft', () => {
    const old = place('living_3x1', HATCH_COL - 1, G + 3, 'old'); // old save: shaft stops at row G+3
    const ps = [old, place('bedroom_2x1', HATCH_COL - 4, G + 8, 'deep')];
    const plan = planConnection(ps, 'deep');
    expect(plan).not.toBeNull();
    for (const pc of plan!) {
      const def = getDef(pc.defId)!;
      expect(pc.x <= HATCH_COL && HATCH_COL < pc.x + def.w).toBe(false);
    }
  });
});
