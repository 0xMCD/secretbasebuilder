import { describe, expect, it } from 'vitest';
import { activityTime, chooseDestination, hopsFrom, KIND_ACTIVITY, nextHop, type Candidate } from './activities';
import { KINDS } from './catalog';

const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};

describe('resident activities', () => {
  it('every listed kind exists in the catalog', () => {
    const ids = new Set(KINDS.map((k) => k.id));
    for (const kind of Object.keys(KIND_ACTIVITY)) expect(ids.has(kind)).toBe(true);
  });

  it('every room kind (not connectors/decor) says what residents do there', () => {
    const NOT_FOR_RESIDENTS = new Set(['lava']); // the floor is lava!
    const missing = KINDS.filter(
      (k) => k.layer !== 'decor' && !k.tags.includes('connector') && !NOT_FOR_RESIDENTS.has(k.id) && !KIND_ACTIVITY[k.id],
    ).map((k) => k.id);
    expect(missing).toEqual([]);
  });

  it('at bedtime only free beds count', () => {
    const cands: Candidate[] = [
      { id: 'pool', kind: 'pool', hops: 1, free: 2 },
      { id: 'bed1', kind: 'bedroom', hops: 3, free: 0 },
      { id: 'bed2', kind: 'bedroom', hops: 5, free: 1 },
    ];
    for (const r of [0, 0.5, 0.99]) expect(chooseDestination(cands, true, () => r)).toEqual({ id: 'bed2', act: 'sleep' });
    expect(chooseDestination(cands.slice(0, 2), true, () => 0.5)).toBeNull();
  });

  it('by day, beds are skipped and fun rooms are picked by weight', () => {
    const cands: Candidate[] = [
      { id: 'bed', kind: 'bedroom', hops: 1, free: 1 },
      { id: 'hall', kind: 'hallway', hops: 1, free: Infinity },
      { id: 'pool', kind: 'pool', hops: 2, free: 1 },
      { id: 'lab', kind: 'lab', hops: 2, free: Infinity },
    ];
    const picks = new Set<string>();
    for (let i = 0; i < 50; i++) picks.add(chooseDestination(cands, false, () => i / 50)!.id);
    expect([...picks].sort()).toEqual(['lab', 'pool']);
    expect(chooseDestination(cands, false, seq(0))).toEqual({ id: 'pool', act: 'swim' });
  });

  it('activity time stays in the kind range', () => {
    const [lo, hi] = KIND_ACTIVITY.theater.time;
    expect(activityTime('theater', () => 0)).toBe(lo);
    expect(activityTime('theater', () => 0.999)).toBeLessThan(hi);
    expect(activityTime('nope', () => 0)).toBe(3);
  });
});

describe('room-graph routing', () => {
  // a — b — c — d, plus a shortcut a — x — d
  const links = new Map<string, string[]>([
    ['a', ['b', 'x']],
    ['b', ['a', 'c']],
    ['c', ['b', 'd']],
    ['d', ['c', 'x']],
    ['x', ['a', 'd']],
    ['lonely', []],
  ]);

  it('counts hops', () => {
    const h = hopsFrom(links, 'a');
    expect(h.get('d')).toBe(2);
    expect(h.get('c')).toBe(2);
    expect(h.has('lonely')).toBe(false);
  });

  it('takes the first step of a shortest path', () => {
    expect(nextHop(links, 'a', 'd')).toBe('x');
    expect(nextHop(links, 'b', 'c')).toBe('c');
    expect(nextHop(links, 'a', 'a')).toBeNull();
    expect(nextHop(links, 'a', 'lonely')).toBeNull();
  });
});
