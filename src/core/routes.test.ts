import { describe, expect, it } from 'vitest';
import { canPlace, GROUND_ROW, HATCH_COL } from './grid';
import { getDef } from './catalog';
import { planConnection, reachableIds, strandedIds } from './routes';
import type { Placement } from './types';

function place(defId: string, x: number, y: number, id = `${defId}@${x},${y}`): Placement {
  return { id, defId, theme: 'cozy', x, y };
}

/** Applies a plan and asserts every piece is legal. */
function apply(ps: Placement[], targetId: string, maxCells?: number): Placement[] {
  const plan = planConnection(ps, targetId, maxCells);
  expect(plan).not.toBeNull();
  let out = ps;
  plan!.forEach((pc, i) => {
    expect(canPlace(out, getDef(pc.defId)!, pc.x, pc.y)).toBe(true);
    out = [...out, { id: `n${i}`, defId: pc.defId, theme: 'cozy', x: pc.x, y: pc.y }];
  });
  return out;
}

const G = GROUND_ROW;
const anchor = () => place('living_3x1', HATCH_COL - 1, G, 'anchor');

describe('reachability', () => {
  it('anchors on the room under the hatch; side doors need matching floors', () => {
    const ps = [anchor(), place('kitchen_2x1', HATCH_COL + 2, G, 'k'), place('bedroom_2x1', HATCH_COL - 1, G + 1, 'below')];
    expect([...reachableIds(ps)].sort()).toEqual(['anchor', 'k']);
    expect(strandedIds(ps)).toEqual(['below']); // stacked rooms: solid floor
  });
});

describe('planConnection', () => {
  it('returns [] when already reachable', () => {
    const ps = [anchor(), place('kitchen_2x1', HATCH_COL + 2, G, 'k')];
    expect(planConnection(ps, 'k')).toEqual([]);
  });

  it('bridges a same-floor gap with hallway pieces', () => {
    const ps = [anchor(), place('kitchen_2x1', HATCH_COL + 6, G, 'k')];
    const plan = planConnection(ps, 'k')!;
    expect(plan.every((pc) => pc.defId.startsWith('hallway_'))).toBe(true);
    expect(plan.reduce((n, pc) => n + getDef(pc.defId)!.w, 0)).toBe(4);
    expect(reachableIds(apply(ps, 'k')).has('k')).toBe(true);
  });

  it('reaches a deeper room with a shaft (elevators when 3+ rows)', () => {
    const ps = [anchor(), place('bedroom_2x1', HATCH_COL + 6, G + 5, 'deep')];
    const out = apply(ps, 'deep');
    expect(reachableIds(out).has('deep')).toBe(true);
    const kinds = out.slice(2).map((p) => getDef(p.defId)!.kind);
    expect(kinds).toContain('elevator');
  });

  it('a room right under another one gets a short ladder beside them', () => {
    const ps = [anchor(), place('bedroom_3x1', HATCH_COL - 1, G + 1, 'under')];
    const out = apply(ps, 'under');
    expect(reachableIds(out).has('under')).toBe(true);
    expect(out.length - ps.length).toBeLessThanOrEqual(2);
  });

  it('respects maxCells and walls of other rooms', () => {
    const ps = [anchor(), place('bedroom_2x1', 2, G + 15, 'far')];
    expect(planConnection(ps, 'far', 5)).toBeNull();
    expect(reachableIds(apply(ps, 'far')).has('far')).toBe(true);
  });
});
