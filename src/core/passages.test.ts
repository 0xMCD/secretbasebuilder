import { describe, expect, it } from 'vitest';
import { hopsFrom, nextHop } from './activities';
import { GROUND_ROW, HATCH_COL } from './grid';
import { nodesOf, passageLinks, poleNode } from './passages';
import { accessIssues, planConnection, strandedIds } from './routes';
import type { Placement } from './types';

const G = GROUND_ROW;
const C = HATCH_COL + 1; // beside the core shaft
const place = (defId: string, x: number, y: number, id: string): Placement => ({ id, defId, theme: 'cozy', x, y });
const add = (ps: Placement[], target: string) => [
  ...ps,
  ...planConnection(ps, target)!.map((pc, i) => place(pc.defId, pc.x, pc.y, `n${i}`)),
];

// top room on the shaft → pole down its far side → a deep room
const top = place('kitchen_2x1', C, G, 'top');
const pole = place('firepole_1x3', C + 2, G, 'pole');
const deep = place('bedroom_2x1', C + 3, G + 2, 'deep');

describe('fireman pole: one way, down', () => {
  it('has a landing per row, linked downward only', () => {
    expect(nodesOf(pole)).toEqual([poleNode('pole', G), poleNode('pole', G + 1), poleNode('pole', G + 2)]);
    const { out } = passageLinks([top, pole, deep]);
    expect(out.get('top')).toEqual([poleNode('pole', G)]);
    expect(nextHop(out, 'top', 'deep')).toBe(poleNode('pole', G));
    expect(nextHop(out, 'deep', 'top')).toBeNull();
  });

  it('through floors too: into the pole from above, out of its foot below', () => {
    const under = place('bedroom_2x1', C + 1, G + 3, 'under');
    const p = place('firepole_1x2', C + 1, G + 1, 'p');
    const { out } = passageLinks([top, p, under]);
    expect(out.get('top')).toEqual([poleNode('p', G + 1)]);
    expect(out.get(poleNode('p', G + 2))).toEqual(['under']);
    expect(out.get('under')).toEqual([]);
  });

  it('is a shortcut, never the only connection: a pole-only room has no way out', () => {
    const ps = [top, pole, deep];
    expect(accessIssues(ps)).toEqual(new Map([['pole', 'out'], ['deep', 'out']]));
    const fixed = add(ps, 'deep');
    expect(fixed.length).toBeGreaterThan(ps.length);
    expect(strandedIds(fixed)).toEqual([]);
  });

  it('a pole to nowhere can be fixed from the pole itself', () => {
    const ps = [top, pole];
    expect(accessIssues(ps).get('pole')).toBe('out');
    expect(strandedIds(add(ps, 'pole'))).toEqual([]);
  });

  it('a room above a pole is not reached by the pole', () => {
    const low = place('kitchen_2x1', C, G + 2, 'low');
    const up = place('bedroom_2x1', C + 3, G, 'up');
    expect(accessIssues([low, pole, up]).get('up')).toBe('in');
  });
});

describe('bookcase door', () => {
  it('connects like a hallway', () => {
    const ps = [top, place('secretdoor_1x1', C + 2, G, 's'), place('lab_2x2', C + 3, G, 'lab'), place('vault_2x1', C + 3, G + 2, 'v')];
    // the lab's floor is a row lower than the door: solid wall
    expect(accessIssues(ps).get('lab')).toBe('in');
    const flat = [top, place('secretdoor_1x1', C + 2, G, 's'), place('vault_2x1', C + 3, G, 'v')];
    expect(strandedIds(flat)).toEqual([]);
  });
});

describe('weighted routing', () => {
  it('prefers a quick pole over a slow elevator, but walks round to go up', () => {
    const links = new Map([
      ['a', ['lift', 'p1']],
      ['lift', ['a', 'b']],
      ['p1', ['a', 'p2']],
      ['p2', ['b']],
      ['b', ['lift', 'p2']],
    ]);
    const enter = (id: string) => (id === 'lift' ? 1.6 : id.startsWith('p') ? 0.2 : 1);
    expect(nextHop(links, 'a', 'b')).toBe('lift');
    expect(nextHop(links, 'a', 'b', enter)).toBe('p1');
    expect(nextHop(links, 'b', 'a', enter)).toBe('lift');
    expect(hopsFrom(links, 'a', enter).get('b')).toBeCloseTo(1.4);
  });
});
