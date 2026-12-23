import { describe, expect, it } from 'vitest';
import { GROUND_ROW, HATCH_COL } from './grid';
import { KINDS } from './catalog';
import {
  chooseEvent, chooseGift, dogHome, DOGS, hiddenRooms, isGift, possibleEvents, publicRooms, tourStops, writeReport,
  type EventContext,
} from './visitors';
import type { Placement } from './types';

const X = HATCH_COL + 1;
const Y = GROUND_ROW;
const P = (id: string, defId: string, x: number, y: number): Placement => ({ id, defId, theme: 'tech', x, y });
const base = [P('k', 'kitchen_2x1', X, Y), P('b', 'bedroom_2x1', X + 2, Y), P('pet', 'petstore_2x1', X, Y + 1)];
/** A den that can only be entered through the bookcase. */
const secret = [...base, P('door', 'secretdoor_1x1', X + 4, Y), P('den', 'gamingden_2x1', X + 5, Y)];
const ctx = (over: Partial<EventContext> = {}): EventContext => ({
  placements: base, dogs: [], dusk: false, busy: [], last: null, ...over,
});
const half = () => 0.5;

describe('events', () => {
  it('needs a room before anything happens', () => {
    expect(chooseEvent(ctx({ placements: [] }), half)).toBeNull();
    expect(possibleEvents(ctx({ placements: [P('h', 'hallway_1x1', X, Y)] }))).toEqual([]);
    expect(possibleEvents(ctx({ placements: [base[0]] }))).toEqual(['drone']);
  });
  it('offers each event only when it makes sense', () => {
    expect(possibleEvents(ctx())).toEqual(['drone', 'inspector', 'dog']);
    expect(possibleEvents(ctx({ dusk: true }))).toContain('meteors');
    expect(possibleEvents(ctx({ busy: ['drone', 'dog'] }))).toEqual(['inspector']);
    expect(possibleEvents(ctx({ dogs: DOGS.map((d) => d.id) }))).not.toContain('dog');
  });
  it('does not repeat itself while there is a choice', () => {
    for (let i = 0; i < 20; i++) expect(chooseEvent(ctx({ last: 'drone' }), () => i / 20)).not.toBe('drone');
    expect(chooseEvent(ctx({ placements: [base[0]], last: 'drone' }), half)).toBe('drone');
  });
  it('only sends a dog to a pet store it can walk to', () => {
    expect(dogHome(base)).toBe('pet');
    expect(dogHome([P('pet', 'petstore_2x1', X + 6, Y + 5)])).toBeNull();
  });
  it('brings new gifts first, then any decor', () => {
    const got: string[] = [];
    while (got.length < KINDS.filter((k) => k.gift).length) {
      const g = chooseGift(got, half);
      expect(isGift(g) && !got.includes(g)).toBe(true);
      got.push(g);
    }
    expect(KINDS.find((k) => k.id === chooseGift(got, half))?.layer).toBe('decor');
  });
});

describe('inspector', () => {
  it('never finds rooms behind a bookcase door', () => {
    expect(publicRooms(secret).map((p) => p.id).sort()).toEqual(['b', 'k', 'pet']);
    expect(hiddenRooms(secret).map((p) => p.id)).toEqual(['den']);
    expect(tourStops(secret, half)).not.toContain('den');
  });
  it('does not count unconnected rooms as hidden', () => {
    expect(hiddenRooms([...base, P('far', 'lab_2x2', X + 9, Y + 8)])).toEqual([]);
  });
  it('tours different kinds of room first, top floor down', () => {
    const many = [P('b1', 'bedroom_1x1', X, Y), P('b2', 'bedroom_1x1', X + 1, Y), P('b3', 'bedroom_1x1', X + 2, Y), P('k', 'kitchen_1x1', X, Y + 1)];
    const stops = tourStops(many, half, 2);
    expect(stops).toHaveLength(2);
    expect(stops[1]).toBe('k');
  });
  it('writes about the rooms it saw, and scores hidden rooms as sneaky', () => {
    const plain = writeReport(base, ['k', 'b'], half);
    expect(plain.notes.map((n) => n.room)).toEqual(['Kitchen', 'Bedroom']);
    expect(plain.missed).toBe(0);
    const sly = writeReport(secret, ['k', 'b'], half);
    expect(sly.missed).toBe(1);
    const sneaky = (r: typeof sly) => r.scores.find((s) => s.id === 'sneaky')!.stars;
    expect(sneaky(sly)).toBeGreaterThan(sneaky(plain));
    for (const s of sly.scores) expect(s.stars).toBeGreaterThanOrEqual(1);
  });
  it('wishes for something the base does not have', () => {
    expect(writeReport(base, [], () => 0).wish?.kind).toBe('bathroom');
    expect(['kitchen', 'bedroom']).not.toContain(writeReport(base, [], half).wish?.kind);
  });
});
