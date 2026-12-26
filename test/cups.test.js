import { beforeEach, describe, expect, it } from 'vitest';

// a little localStorage for node; full: every write fails like in a browser whose storage is full
class Store {
  constructor() { this.m = new Map(); this.full = false; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); this.m.set(k, String(v)); }
}
const fresh = () => { const s = new Store(); /** @type {any} */ (globalThis).localStorage = s; return s; };
fresh();
const { G, PREFS } = await import('../src/g.js');
await import('../src/state.js');
const { CAR_DEFS } = await import('../src/cars.js');
const { CUPS, awardCup, loadBestPlace } = await import('../src/cups.js');

const me = CAR_DEFS[0];
const cupOver = (cup, mine, other, diff = 1) => { G.gp = { cup, diff, tracks: [0], race: 0, entries: [{ def: me, pts: mine, me: true }, { def: CAR_DEFS[1], pts: other, me: false }] }; };

describe('the end of a cup', () => {
  beforeEach(() => { fresh(); PREFS.cupsWon = []; PREFS.kids = false; });
  it('saves trophy and cup win right away, and the ceremony does not count them twice', () => {
    cupOver(CUPS[0], 30, 20);
    const a = awardCup();
    expect(a).toMatchObject({ won: true, place: 1, trophy: 1, saved: true });
    expect(a.newCar).toBe(CAR_DEFS.find(d => d.cup === 1) || null);
    expect(loadBestPlace(CUPS[0], me, 1)).toBe(1);
    expect(JSON.parse(localStorage.getItem('mudracer-cups'))).toEqual([1]);
    expect(awardCup()).toBe(a);
  });
  it('a lost cup keeps the place but wins nothing, a worse place later changes nothing', () => {
    cupOver(CUPS[0], 10, 20);
    expect(awardCup()).toMatchObject({ won: false, place: 2, trophy: 1, newCar: null });
    expect(PREFS.cupsWon).toEqual([]);
    cupOver(CUPS[0], 30, 20); awardCup();
    cupOver(CUPS[0], 10, 20);
    expect(awardCup().trophy).toBe(-1);
    expect(loadBestPlace(CUPS[0], me, 1)).toBe(1);
  });
  it('the kids mode and the custom cup unlock nothing', () => {
    PREFS.kids = true; cupOver(CUPS[0], 30, 20, 0);
    expect(awardCup().newCar).toBe(null);
    PREFS.kids = false; cupOver(CUPS.find(c => c.custom), 30, 20);
    expect(awardCup()).toMatchObject({ won: true, trophy: -1, newCar: null });
    expect(PREFS.cupsWon).toEqual([]);
  });
  it('says so when the storage is full', () => {
    fresh().full = true; cupOver(CUPS[0], 10, 20);
    expect(awardCup().saved).toBe(false);
  });
});
