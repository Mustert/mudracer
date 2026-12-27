import { describe, expect, it } from 'vitest';
import { CUPS, cupTrackIdx } from '../src/cups.js';
import { PREFS } from '../src/g.js';
import '../src/state.js';
import { SIGN } from '../src/suessmap.js';
import { TRACKS, centreLine } from '../src/tracks.js';

describe('tracks', () => {
  it('nothing is built when the game loads (ANALYSE.md T3)', () => {
    expect(TRACKS.length).toBeGreaterThan(10);
    expect(TRACKS.every(t => !t.built && !t.base && !t.ter)).toBe(true);
  });
  it('names are unique', () => {
    expect(new Set(TRACKS.map(t => t.name)).size).toBe(TRACKS.length);
  });
  it('every centre line is closed and sampled every 2 px', () => {
    for (const t of TRACKS) {
      const { path, N } = centreLine(t.def);
      expect(N).toBeGreaterThan(300);
      for (let i = 0; i < N; i++) {
        const p = path[i], q = path[(i + 1) % N], d = Math.hypot(q.x - p.x, q.y - p.y);
        expect(d, t.name + ' point ' + i).toBeLessThan(i === N - 1 ? 3 : 2.05); // the seam where the loop closes may be a little longer
      }
    }
  });
  it('every track event can be switched off (PREFS.events)', () => {
    for (const t of TRACKS) for (const e of t.def.events || []) expect(PREFS.events[e], t.name + ': ' + e).toBe(true);
  });
  // SUESS (1S13-10, 1S13-14): a signpost once stood in the middle of the road, a fence ran through three houses
  const segD = (x, y, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
  it('SUESS: signs, lamps, cakes, donuts and houses stand beside the road and the side ways', () => {
    const def = TRACKS.find(t => t.name === 'SUESS').def, { path } = centreLine(def), ways = [def.spur, def.stonePath, def.factory.way, def.bay, def.lane];
    const free = (x, y, r, what) => {
      expect(Math.min(...path.map(p => Math.hypot(p.x - x, p.y - y))), what + ' road').toBeGreaterThan(30 + r);
      for (const w of ways) for (let q = 1; q < w.pts.length; q++) expect(segD(x, y, w.pts[q - 1], w.pts[q]), what + ' side way').toBeGreaterThan(w.half + r);
    };
    for (const [x, y, k] of def.signs) { const [w, h] = SIGN[k]; for (let a = 0; a <= w; a += 2) for (let b = 0; b <= h + 10; b += 2) if (b <= h || Math.abs(a - w / 2) < 2) free(x + a, y + b, 1, 'sign ' + k); }
    for (const [x, y] of def.lamps) free(x, y, 3, 'lamp');
    for (const [x, y] of def.donuts) free(x, y, 12, 'donuts');
    for (const [x, y, r] of def.cakes) free(x, y, r, 'cake');
    for (const [x, y, w, h] of def.houses) for (let a = -4; a <= w + 4; a += 4) for (let b = -3; b <= h; b += 4) free(x + a, y + b, 0, 'house');
  });
  it('SUESS: no fence runs through a house', () => {
    const def = TRACKS.find(t => t.name === 'SUESS').def;
    for (const line of def.fence) for (let q = 1; q < line.length; q++) for (let s = 0; s <= 200; s++) {
      const x = line[q - 1][0] + (line[q][0] - line[q - 1][0]) * s / 200, y = line[q - 1][1] + (line[q][1] - line[q - 1][1]) * s / 200;
      for (const [hx, hy, w, h] of def.houses) expect(x > hx - 7 && x < hx + w + 7 && y > hy - 6 && y < hy + h + 3, 'fence at ' + x + ',' + y).toBe(false);
    }
  });
  it('every cup only names tracks that exist', () => {
    for (const cup of CUPS) if (!cup.custom) expect(cupTrackIdx(cup).every(i => i >= 0)).toBe(true);
  });
});
