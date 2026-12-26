import { describe, expect, it } from 'vitest';
import { G } from '../src/g.js';
import { placeOf, score } from '../src/rank.js';

describe('ranking', () => {
  it('orders by laps, then by the point of the lap, finished cars by their place', () => {
    G.T = { N: 1000 };
    const a = { lap: 2, idx: 10 }, b = { lap: 1, idx: 900 }, c = { lap: 3, idx: 5, finished: true, place: 2 }, d = { lap: 3, idx: 1, finished: true, place: 1 };
    G.cars = [a, b, c, d];
    expect(score(a)).toBeGreaterThan(score(b));
    expect(score(d)).toBeGreaterThan(score(c));
    expect(G.cars.map(placeOf)).toEqual([3, 4, 2, 1]);
  });
  it('a car pushed back over the start line does not gain a lap', () => {
    G.T = { N: 1000 };
    const c = { lap: 2, idx: 3, cp: 1 }, ahead = { lap: 2, idx: 60, cp: 1 }, before = { lap: 1, idx: 990, cp: 0 };
    G.cars = [c, ahead, before];
    expect(placeOf(c)).toBe(2);
    c.idx = 996; // back behind the line, the lap stays counted
    expect(placeOf(c)).toBe(2);
    expect(score(c)).toBe(996);
    c.idx = 740; c.cp = 3; // later in the lap nothing changes
    expect(placeOf(c)).toBe(1);
  });
});
