import { HALF, clamp, hash, hex, mk, smooth, vnoise } from './core.js';
import { nearestIdx, paintTools, startLine } from './bau.js';
import { edgeCircles, smin, stampWay } from './kit.js';

// ---------- Weltall Rev 2 and 3 (plaene/WELTALL_REV2.md, "Nacharbeit"): the orbit ----------
// Out of the hangar of a space station (the start straight, gravity), through the glass tube onto the platforms in zero gravity (two forks: a narrower
// grating bridge, short, or a wide platform round a gentle bow), in a wide curve round the ringed planet (its ring is a sickle of ice inside the road:
// a shorter and faster way, arrows of light show it, the swing-by throws you out at its end), through the asteroid field (an open platform grid,
// three lanes between big asteroids) or into the wormhole gate above its mouth (out again on the moon), over the moon with the long jump over the big
// crater (little gravity; too slow: down into its dust) and back into the hangar; the decontamination hall stands on the moon, on a loop of its own
// outside the last bend. The black hole opens at the top edge of the asteroid field and tears a piece out of it (space.js).
// Terrain: 0 nothing (space: a car that gets there drifts off, see space.js), 1 floor with gravity (station deck, glass tube, the roads over the moon),
// 17 metal platform in zero gravity (little grip), 100 ring ice (the field of the planet's ring), 2 moon dust (like mud, it makes the car silver: in
// the big crater, and wherever a meteorite of the event "asteroiden" has struck), 13 the ground of the moon (slow like grass, it stays clean), 4 boost pad.
export const RING = 100;
// what a pixel is for the painting (kind)
export const KD = { deck: 1, tube: 2, moon: 3, ring: 4, belt: 5, pad: 6, wide: 7, bay: 8, rock: 9, chunk: 10, way: 11, lane: 12 };

const K = Object.fromEntries(Object.entries({
  sp0: '#05061a', sp1: '#090a24', sp2: '#100e32', nebB: '#122a5a', nebB2: '#1a3a74', nebP: '#2a1450', nebP2: '#3c1c66',
  pl: '#4a5468', pl1: '#434c5f', pl2: '#535e73', plD: '#1a202c', seam: '#2a3242', rivet: '#8a96ac', glow: '#5fe8ff', glowM: '#2fb4d4', glowD: '#1a5a72',
  gr: '#3a4254', gr1: '#2c3342', grL: '#5a667c',
  hz: '#ffd23f', hzD: '#26262c',
  deck: '#5a6273', deck1: '#525a6a', deck2: '#646d7e', deckS: '#454c5a', lane: '#3e4552', lane1: '#383f4b', mark: '#e8eef4',
  tube: '#56607a', tube1: '#4e5870', tube2: '#606a84', groove: '#3e465a',
  moon: '#72747c', moon1: '#676970', moon2: '#7e8088', moonD: '#4c4e56', moonL: '#9c9ea6', moonE: '#3a3c43',
  road: '#aeb0b6', road1: '#a4a6ac', road2: '#b8bac0', roadE: '#55575f', rut: '#989aa1',
  dust: '#d2d5dc', dust1: '#c4c7cf', dust2: '#e2e4ea', dustE: '#a4a7b0', pdust: '#9599a3', pdust1: '#868a94',
  ring: '#d8e4ec', ring1: '#b8c8d8', ring2: '#eef6fa', ringD: '#7a8aa0', ringF: '#9aa6b8',
  pa: '#c88a4a', pb: '#e0b070', pc: '#a8683a', pd: '#f0d0a0',
  ocean: '#1f5fb8', ocean1: '#2a74d0', land: '#3a9a4a', land1: '#8a7a3a', cloud: '#f2f6fa', atmo: '#7ab8f0',
  rock: '#7a7268', rock1: '#625a52', rock2: '#958c80', rockD: '#3e3832', rockL: '#b0a698',
  ice: '#d8eef8', ice1: '#a8cce4', iceD: '#5a7a98',
  hull: '#c8ced8', hull1: '#a8b0bc', hullD: '#6a7280', win: '#7fd8ff', win1: '#ffe9a8', solar: '#24407a', solar1: '#3a62b0', solarL: '#8ab0ff',
  bay: '#3f86b8', bay1: '#b4d8ea', bayS: '#2c5c80', bayN: '#ffffff', wash: '#1f7ad0', washL: '#8fe0ff',
}).map(([k, v]) => [k, hex(v)]));

// the circular range a..b of the centre line (in driving order)
const inRng = (i, a, b) => a <= b ? i >= a && i <= b : i >= a || i <= b;

const ease = f => smooth(clamp(f, 0, 1));
// the inner edge of the ring field at the angle a (degrees, 0 = east): a sickle that swings in from the road and out to it again, no straight cut
export const ringInner = (P, a) => P.ring[0] + (P.ring[1] + 8 - P.ring[0]) * ease((Math.abs(a) - 45) / 55);
// the field of the planet's ring: between that edge and the road
function ringTest(P, rroad) {
  return (x, y) => {
    const dx = x + .5 - P.x, dy = y + .5 - P.y, r = Math.hypot(dx, dy); if (r > 360 || r < P.ring[0]) return false;
    const a = Math.atan2(dy, dx) * 180 / Math.PI; if (Math.abs(a) > 100) return false;
    return r > ringInner(P, a) && r < rroad[Math.round(a) + 135];
  };
}

// terrain, before the ground is painted. S: { MW, MH, def, ter, dist, near, path, tan, nrm, N }
export function* spaceTerrain(S) {
  const { MW, MH, def, ter, dist, near, path, nrm, N } = S, A = MW * MH, sd = def.seed * 131 + 17;
  const alt = new Uint8Array(A), kind = new Uint8Array(A), narrowM = new Uint8Array(A);
  const off = j => { const i = near[j], p = path[i]; return (j % MW + .5 - p.x) * nrm[i].x + ((j / MW | 0) + .5 - p.y) * nrm[i].y; };
  const [sx0, sy0, sx1, sy1] = def.station, [mx, my, mr] = def.moon;
  const onMoon = (x, y) => { const d2 = (x + .5 - mx) ** 2 + (y + .5 - my) ** 2; if (d2 > (mr + 8) ** 2) return false; if (d2 < (mr - 8) ** 2) return true; return Math.sqrt(d2) < mr + (vnoise(x * .05, y * .05, 121) - .5) * 14; };
  const t0 = nearestIdx(path, def.tube[0][0], def.tube[0][1]), t1 = nearestIdx(path, def.tube[1][0], def.tube[1][1]);
  yield;
  // ----- the station deck, the glass tube, the moon, the platforms -----
  for (let j = 0; j < A; j++) {
    if (j % 60000 === 59999) yield;
    const x = j % MW, y = j / MW | 0, t = ter[j], road = dist[j] < HALF;
    if (x >= sx0 && x <= sx1 && y >= sy0 && y <= sy1) { kind[j] = KD.deck; if (t === 0 || t === 2) ter[j] = 1; continue; }
    if (onMoon(x, y)) { kind[j] = KD.moon; if (t === 0) ter[j] = 13; continue; }
    if (!road) continue;
    if (inRng(near[j], t0, t1)) { kind[j] = KD.tube; if (t === 2) ter[j] = 1; continue; }
    if (t === 1) ter[j] = 17;
  }
  yield;
  // ----- the forks on the platforms: the road is a narrow grating bridge there (the sides are open space); the wide platform round the bow is a way of its own -----
  const forks = [];
  for (const F of def.forks) {
    const a = nearestIdx(path, F.from[0], F.from[1]), b = nearestIdx(path, F.to[0], F.to[1]);
    let x0 = MW, y0 = MH, x1 = 0, y1 = 0;
    for (let i = a; inRng(i, a, b); i = (i + 1) % N) { const p = path[i]; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); if (i === b) break; }
    const fl = (b - a + N) % N; // (the road narrows and widens again softly over 44 px at both ends)
    for (let y = Math.max(0, Math.floor(y0 - HALF - 2)); y <= Math.min(MH - 1, y1 + HALF + 2); y++) for (let x = Math.max(0, Math.floor(x0 - HALF - 2)); x <= Math.min(MW - 1, x1 + HALF + 2); x++) {
      const j = y * MW + x; if (dist[j] >= HALF || ter[j] !== 17 || !inRng(near[j], a, b)) continue;
      const k = (near[j] - a + N) % N, w = F.half + (HALF - F.half) * (1 - ease(Math.min(k, fl - k) / 22)); if (Math.abs(off(j)) > w) ter[j] = 0; else narrowM[j] = 1;
    }
    const pts = stampWay(F.pts, F.wide, j => { if (ter[j] === 0 && !kind[j]) { ter[j] = 17; kind[j] = KD.wide; alt[j] = 1; narrowM[j] = 0; } }, MW, MH);
    forks.push({ a, b, pts, i: nearestIdx(path, F.pts[0][0], F.pts[0][1]) });
  }
  yield;
  // ----- the planet's ring: an open field of ice dust (code 100) between the planet and the road -----
  const P = def.planet, rroad = new Float32Array(271).fill(1e9);
  for (const p of path) {
    const dx = p.x - P.x, dy = p.y - P.y, r = Math.hypot(dx, dy); if (r > 420) continue;
    const b = Math.round(Math.atan2(dy, dx) * 180 / Math.PI) + 135; if (b < 0 || b > 270) continue;
    for (let q = Math.max(0, b - 1); q <= Math.min(270, b + 1); q++) rroad[q] = Math.min(rroad[q], r - HALF + 4);
  }
  const inRing = ringTest(P, rroad), RR = 362;
  for (let y = Math.max(0, P.y - RR); y <= Math.min(MH - 1, P.y + RR); y++) for (let x = Math.max(0, P.x - RR); x <= Math.min(MW - 1, P.x + RR); x++) {
    const j = y * MW + x; if (ter[j] !== 0 || kind[j]) continue;
    if (inRing(x, y)) { ter[j] = RING; kind[j] = KD.ring; alt[j] = 1; }
  }
  // ice chunks (solid): a few in one row, they part the ring lane from the road
  const chunks = P.chunks.map(([a, r, cr]) => ({ x: P.x + Math.cos(a * Math.PI / 180) * r, y: P.y + Math.sin(a * Math.PI / 180) * r, r: cr }));
  for (const { x, y, r: cr } of chunks) for (let yy = Math.floor(y - cr); yy <= y + cr; yy++) for (let xx = Math.floor(x - cr); xx <= x + cr; xx++) { const j = yy * MW + xx; if (Math.hypot(xx + .5 - x, yy + .5 - y) < cr - .5 && ter[j] === RING) { ter[j] = 0; kind[j] = KD.chunk; } }
  yield;
  // ----- the asteroid field: an open platform grid round the road, wider in the middle, with big asteroids (solid) that part it into three lanes -----
  const B = def.belt, b0 = nearestIdx(path, B.from[0], B.from[1]), b1 = nearestIdx(path, B.to[0], B.to[1]), bl = (b1 - b0 + N) % N;
  // (only the box round it: how far a pixel is inside the platform, < 0 = on it)
  let bx0 = MW, by0 = MH, bx1 = 0, by1 = 0;
  for (let k = 0; k <= bl; k += 8) { const p = path[(b0 + k) % N]; bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
  bx0 = Math.max(0, Math.floor(bx0 - B.half - 20)); by0 = Math.max(0, Math.floor(by0 - B.half - 20)); bx1 = Math.min(MW, Math.ceil(bx1 + B.half + 20)); by1 = Math.min(MH, Math.ceil(by1 + B.half + 20));
  const BW = bx1 - bx0, bw = new Float32Array(BW * (by1 - by0)).fill(1e9);
  for (let k = 0; k <= bl; k += 2) {
    const i = (b0 + k) % N, p = path[i], w = HALF + (B.half - HALF) * clamp(Math.min(k, bl - k) / 32, 0, 1), R = Math.ceil(w + 1);
    for (let y = Math.max(by0, Math.floor(p.y - R)); y <= Math.min(by1 - 1, p.y + R); y++) for (let x = Math.max(bx0, Math.floor(p.x - R)); x <= Math.min(bx1 - 1, p.x + R); x++) {
      const q = (y - by0) * BW + x - bx0, dx = x + .5 - p.x, dy = y + .5 - p.y, m = bw[q] + w;
      if (m > 0 && dx * dx + dy * dy < m * m) bw[q] = Math.sqrt(dx * dx + dy * dy) - w;
    }
  }
  for (let y = by0; y < by1; y++) for (let x = bx0; x < bx1; x++) {
    let v = bw[(y - by0) * BW + x - bx0]; if (v >= 6) continue;
    if (v > -6) v += (vnoise(x * .06, y * .06, sd + 141) - .5) * 10; // (a ragged edge: the noise only near it)
    const j = y * MW + x; if (v >= 0 || kind[j]) continue;
    if (ter[j] === 0) { ter[j] = 17; kind[j] = KD.belt; alt[j] = 1; } else if (ter[j] === 17) kind[j] = KD.belt;
  }
  yield;
  // the asteroids: two lumps melted into one shape, a ragged outline; solid circles follow the outline
  const rockWalls = [];
  for (const [x, y, r] of B.rocks) {
    const ox = (hash(x, 1, sd) - .5) * r * .9, oy = (hash(y, 2, sd) - .5) * r * .9, R2 = r * .62, X0 = Math.floor(x - r * 1.6), X1 = Math.ceil(x + r * 1.6), Y0 = Math.floor(y - r * 1.6), Y1 = Math.ceil(y + r * 1.6);
    const f = (X, Y) => smin(Math.hypot(X + .5 - x, Y + .5 - y) - r, Math.hypot(X + .5 - x - ox, Y + .5 - y - oy) - R2, 10) + (vnoise(X * .18, Y * .18, sd + 142) - .5) * 5;
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { if (X < 0 || Y < 0 || X >= MW || Y >= MH) continue; const j = Y * MW + X; if (f(X, Y) < 0 && kind[j] !== KD.deck) { ter[j] = 0; kind[j] = KD.rock; alt[j] = 0; } }
    rockWalls.push(...edgeCircles((X, Y) => X < 0 || Y < 0 || X >= MW || Y >= MH || kind[Y * MW + X] !== KD.rock, X0, Y0, X1, Y1, 4, 4, 5));
  }
  yield;
  // ----- the wormhole: its gate stands on a platform of its own that sticks out of the field -----
  const [qx, qy, qr] = def.portals.a;
  for (let y = qy - qr - 1; y <= qy + qr + 1; y++) for (let x = qx - qr - 1; x <= qx + qr + 1; x++) { const j = y * MW + x; if (Math.hypot(x + .5 - qx, y + .5 - qy) < qr && ter[j] === 0 && kind[j] !== KD.rock) { ter[j] = 17; kind[j] = KD.pad; alt[j] = 1; } }
  // ----- the moon: the big crater full of dust (the road jumps over it) -----
  const C = def.crater;
  for (let y = Math.floor(C.y - C.r - 4); y <= C.y + C.r + 4; y++) for (let x = Math.floor(C.x - C.r - 4); x <= C.x + C.r + 4; x++) {
    const j = y * MW + x; if (Math.hypot(x + .5 - C.x, y + .5 - C.y) < C.r + (vnoise(x * .12, y * .12, sd + 144) - .5) * 5) ter[j] = 2;
  }
  // ----- the way through the decontamination hall: off the road behind the crater, a loop outside the last bend, into the hangar; only the hall washes -----
  const Q = def.bay, [hx0, , hx1] = Q.hall;
  const bay = stampWay(Q.pts, Q.half, j => {
    if (dist[j] < HALF) return;
    const x = j % MW, y = j / MW | 0; alt[j] = 1;
    if (kind[j] === KD.deck) { kind[j] = KD.lane; return; }
    ter[j] = 1; kind[j] = x >= hx0 && x <= hx1 && y > Q.hall[1] ? KD.bay : KD.way;
  }, MW, MH);
  yield;
  return { alt, kind, narrowM, t0, t1, forks, chunks, rockWalls, b0, b1, bay, inRing };
}

// how far (1..3) a pixel is from the void, 4 = further: stamped from the rim of the void (most of the map is void, or far from it)
function voidDist(ter, kind, MW, MH) {
  const vd = new Uint8Array(MW * MH).fill(4), V = j => ter[j] === 0 && !kind[j];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const j = y * MW + x; if (!V(j)) continue;
    if (!((x > 0 && !V(j - 1)) || (x < MW - 1 && !V(j + 1)) || (y > 0 && !V(j - MW)) || (y < MH - 1 && !V(j + MW)) || (x > 0 && y > 0 && !V(j - MW - 1)) || (x < MW - 1 && y > 0 && !V(j - MW + 1)) || (x > 0 && y < MH - 1 && !V(j + MW - 1)) || (x < MW - 1 && y < MH - 1 && !V(j + MW + 1)))) continue;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= MW || Y >= MH) continue;
      const m = Math.max(Math.abs(dx), Math.abs(dy)), q = Y * MW + X; if (m < vd[q]) vd[q] = m;
    }
  }
  return vd;
}

// painting, after the ground. S: { MW, MH, def, d, set, setT, band, path, tan, nrm, N, ter, dist, near, walls, wallMask, washMask, sd, r, starPix, RT }
export function* paintSpace(S) {
  const { MW, MH, def, set, setT, path, tan, nrm, N, ter, dist, near, walls, wallMask, washMask, sd, starPix, RT } = S, A = MW * MH, kind = RT.kind;
  const { px, dk, solid, off } = paintTools(S);
  const vd = voidDist(ter, kind, MW, MH), toVoid = (x, y) => vd[y * MW + x];
  const P = def.planet, [ex, ey, er] = def.earth, [mx, my, mr] = def.moon, [sx0, sy0, sx1, sy1] = def.station;
  starPix.length = 0;
  const glowPix = [], edgePix = [], ringPix = [];
  // the nebula: a coarse grid (8 px) of values, looked up per pixel (no noise per pixel over the empty space)
  const NG = 8, GW = Math.ceil(MW / NG) + 1, GH = Math.ceil(MH / NG) + 1, neb = new Float32Array(GW * GH), hue = new Float32Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { const x = gx * NG, y = gy * NG; neb[gy * GW + gx] = vnoise(x / 90, y / 90, sd + 64) * .65 + vnoise(x / 28, y / 28, sd + 65) * .35; hue[gy * GW + gx] = vnoise(x / 70 + 40, y / 70, sd + 66); }

  yield;
  // ----- the ground (in bands of rows: a plain function is compiled much sooner than the body of a generator) -----
  const rows = (y0, y1) => { for (let y = y0; y < y1; y++) for (let x = 0; x < MW; x++) {
    const j = y * MW + x, t = ter[j], kd = kind[j], h = hash(x, y, sd + 60);
    if (t === 4 || kd === KD.rock || kd === KD.chunk) continue; // (the boost pads are painted already; asteroids and ice chunks below)
    let c;
    if (t === 0 && !kd) {
      const dpx = x + .5 - P.x, dpy = y + .5 - P.y, dp2 = dpx * dpx + dpy * dpy, ex2 = (x + .5 - ex) ** 2 + (y + .5 - ey) ** 2, dp = dp2 < 230 * 230 ? Math.sqrt(dp2) : 999, de = ex2 < (er + 6) ** 2 ? Math.sqrt(ex2) : 9999;
      if (dp < P.r) {
        // the ringed planet: warm bands, lit from the top left; its atmosphere glows at the rim
        const band = Math.floor((y - P.y + (vnoise(x / 26, y / 7, sd + 61) - .5) * 9 + 200) / 9) % 4, sh = (dpx + dpy) / P.r;
        c = [K.pa, K.pb, K.pc, K.pd][band].map(v => Math.min(255, v * (1.12 - .45 * Math.max(0, sh + .2))) | 0);
        if (dp > P.r - 2) c = [255, 190, 120];
      } else if (de < er) {
        // the Earth at the corner of the map: oceans, land, clouds, the night side darker
        const v = vnoise(x / 22, y / 22, sd + 62), cl = vnoise(x / 14 + 9, y / 9, sd + 63), sh = ((x - ex) + (y - ey)) / er;
        c = cl > .64 ? K.cloud : v > .58 ? (v > .7 ? K.land1 : K.land) : v > .5 ? K.ocean1 : K.ocean;
        c = c.map(q => Math.min(255, q * (1.1 - .5 * Math.max(0, sh + .3))) | 0);
      } else if (de < er + 4) c = K.atmo.map(q => q * (1 - (de - er) / 5) | 0);
      else {
        // deep space: dark blue, clouds of a nebula in blue and purple, stars
        const gx = x / NG, gy = y / NG, ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, g = iy * GW + ix,
        w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        const v = neb[g] * w00 + neb[g + 1] * w10 + neb[g + GW] * w01 + neb[g + GW + 1] * w11 + (h - .5) * .04, p = hue[g] * w00 + hue[g + 1] * w10 + hue[g + GW] * w01 + hue[g + GW + 1] * w11;
        c = v > .7 ? (p > .5 ? K.nebP2 : K.nebB2) : v > .6 ? (p > .5 ? K.nebP : K.nebB) : v > .48 ? K.sp2 : v > .36 ? K.sp1 : K.sp0;
        if (h < .0016) { c = [255, 255, 255]; starPix.push(j); } else if (h < .0036) c = [255, 233, 168]; else if (h < .0056) c = [159, 214, 255]; else if (h < .009) c = [70, 74, 110];
        // the rest of the planet's ring beyond the field: thin, pale bands you cannot drive on
        if (dp > P.ring[0] && dp < P.ring[1] + 6) { const b = Math.floor(dp / 4) % 3; if (b !== 1) c = c.map((q, k) => (q * .7 + K.ringF[k] * .3) | 0); }
      }
    } else if (kd === KD.deck || kd === KD.lane) {
      // the station deck: tiles, hazard stripes at the edge; the road over it is a dark lane with a dashed line; the way out of the decontamination hall: a lighter lane
      const e = Math.min(x - sx0, sx1 - x, y - sy0, sy1 - y);
      if (dist[j] < HALF) {
        c = (x + y) % 3 ? K.lane : K.lane1;
        if (dist[j] > HALF - 2) c = K.mark; else if (Math.abs(off(j)) < 1 && near[j] % 10 < 5) c = K.hz;
      } else if (kd === KD.lane) c = (x + y) % 3 ? K.deck2 : K.deck1;
      else if (e < 4) c = ((x + y) >> 2) & 1 ? K.hz : K.hzD;
      else { c = (x % 12 === 0 || y % 12 === 0) ? K.deckS : vnoise(x / 9, y / 9, sd + 67) > .55 ? K.deck2 : h < .5 ? K.deck : K.deck1; if (x % 12 === 2 && y % 12 === 2) c = K.rivet; }
    } else if (kd === KD.bay) {
      // the floor of the decontamination hall: a wet grating in blue and white bands, nozzles in it
      washMask[j] = 1;
      c = (x % 5 === 0 || y % 5 === 0) ? K.bayS : ((x - def.bay.hall[0]) / 11 | 0) % 2 ? K.bay : K.bay1; if (x % 10 === 7 && y % 10 === 7) c = K.bayN;
    } else if (kd === KD.moon || kd === KD.way) {
      // the moon: grey dust and stone; the roads over it are pressed flat and lighter, dust lies in the craters
      const v = vnoise(x / 7, y / 7, sd + 68) * .6 + h * .4, dm = Math.hypot(x + .5 - mx, y + .5 - my);
      if (t === 2) { c = v < .4 ? K.dust1 : v > .7 ? K.dust2 : K.dust; if (ter[j - 1] !== 2 || ter[j + 1] !== 2 || ter[j - MW] !== 2 || ter[j + MW] !== 2) c = K.dustE; }
      else if (t === 1) {
        c = v < .35 ? K.road1 : v > .7 ? K.road2 : K.road;
        const ed = kd === KD.way ? ter[j - 2] !== 1 || ter[j + 2] !== 1 || ter[j - 2 * MW] !== 1 || ter[j + 2 * MW] !== 1 : dist[j] > HALF - 2.5;
        if (ed) c = K.roadE; else if (kd !== KD.way && Math.abs(Math.abs(off(j)) - 11) < 1.6 && h < .75) c = K.rut; else if (h < .01) c = K.moonD;
      }
      else { c = v < .35 ? K.moon1 : v > .7 ? K.moon2 : K.moon; if (h < .012) c = K.moonD; else if (h > .992) c = K.moonL; if (dm > mr - 4) c = K.moonE; }
    } else if (kd === KD.ring) {
      // the ring field: icy dust in thin bands, it glitters; its edge to the void glows
      const dp = Math.hypot(x + .5 - P.x, y + .5 - P.y), b = Math.floor((dp + (vnoise(x / 30, y / 30, sd + 73) - .5) * 6) / 3) % 3, e = toVoid(x, y);
      c = [K.ring, K.ring1, K.ring2][b]; if (h < .03) c = [255, 255, 255];
      if (h < .015) ringPix.push(j);
      if (e === 1) c = K.plD; else if (e === 2) c = K.glow; else if (e === 3) c = K.glowM;
    } else if (kd === KD.tube) {
      // the floor of the glass tube: grooves along the way
      const o = Math.abs(off(j)); c = Math.round(o) % 6 === 0 ? K.groove : vnoise(x / 8, y / 8, sd + 70) > .6 ? K.tube2 : h < .5 ? K.tube : K.tube1;
      if (dist[j] > HALF - 2) c = K.hullD;
    } else if (t === 17) {
      // metal plates with seams and rivets; the asteroid field and the narrow bridges are a grating; a glowing strip along every edge to space
      const i = near[j], o = off(j), e = toVoid(x, y), onRoad = dist[j] < HALF;
      c = vnoise(x / 10, y / 10, sd + 71) > .62 ? K.pl2 : h < .5 ? K.pl : K.pl1;
      if (RT.narrowM[j]) c = ((x + y) % 4 === 0 || (x - y + 1000) % 4 === 0) ? K.seam : K.grL;
      else if (kd === KD.belt && !onRoad) c = (x % 8 === 0 || y % 8 === 0) ? K.gr1 : h < .5 ? K.gr : K.pl1;
      else if (kd === KD.wide || kd === KD.pad) { if ((x + y) % 9 === 0) c = K.seam; }
      else if (i % 14 === 0 || Math.abs(Math.abs(o) - 12) < .6) c = K.seam; else if ((i % 14 === 4 || i % 14 === 10) && Math.abs(Math.abs(o) - 7) < .8) c = K.rivet;
      // the edges: yellow and black at the narrow bridges, on the wide way and round the wormhole (a choice, take care); cyan elsewhere
      const warn = RT.narrowM[j] || kd === KD.wide || kd === KD.pad;
      if (e === 1) c = K.plD; else if (warn && e <= 3) c = ((x + y) >> 2) & 1 ? K.hz : K.hzD; else if (e === 2) { c = K.glow; if (hash(i, 1, sd) < .5) glowPix.push(j); } else if (e === 3) c = K.glowM;
      if (e <= 3 && hash(x >> 2, y >> 2, sd + 72) < .08) edgePix.push(j);
    } else continue;
    set(j, c);
  } };
  for (let y = 0; y < MH; y += 25) { rows(y, Math.min(MH, y + 25)); yield; }

  yield;
  // small craters on the moon (only a picture): a rim lit from the top left, a darker bowl; the big crater with its ramp
  for (const [cx, cy, cr] of def.craters) for (let y = Math.floor(cy - cr - 3); y <= cy + cr + 3; y++) for (let x = Math.floor(cx - cr - 3); x <= cx + cr + 3; x++) {
    if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
    const j = y * MW + x; if (kind[j] !== KD.moon || dist[j] < HALF) continue;
    const dd = Math.hypot(x + .5 - cx, y + .5 - cy) / cr, sh = ((x - cx) + (y - cy)) / cr;
    if (dd > 1.12) continue;
    // (the light comes from the top left: the rim catches it there on its outside, the wall under it lies in shadow, the wall across is bright)
    if (dd > .92) set(j, sh < 0 ? K.moonL : K.moon1); else set(j, dd > .6 ? (sh < -.2 ? K.moonE : sh > .5 ? K.moonL : K.moonD) : sh < -.1 ? K.moonE : K.moonD);
  }
  // the big crater: a deep bowl. A raised rim (bright on its outside where it faces the light), the wall under it in the top left in deep shadow that
  // also falls across the floor; the wall in the bottom right is lit; terraces run round it, dust lies on its dark floor, rays of thrown-out dust outside
  const C = def.crater, SC = (c, f) => c.map(v => Math.min(255, v * f) | 0);
  for (let y = Math.floor(C.y - C.r * 1.7); y <= C.y + C.r * 1.7; y++) for (let x = Math.floor(C.x - C.r * 1.7); x <= C.x + C.r * 1.7; x++) {
    if (y < 0 || y >= MH) continue;
    const j = y * MW + x, dx = x + .5 - C.x, dy = y + .5 - C.y, rn = (vnoise(x * .12, y * .12, sd + 144) - .5) * 5, dd = Math.hypot(dx, dy) / (C.r + rn), u = (dx + dy) / (C.r * 1.414), h = hash(x, y, sd + 76), g = vnoise(x / 5, y / 5, sd + 77);
    if (kind[j] !== KD.moon) continue;
    if (dd > 1.14) { const ray = vnoise(Math.atan2(dy, dx) * 5 + 40, 3, sd + 78); if (ray > .58 && h < (1.7 - dd) * .9) dk(x, y, 1.16); continue; }
    if (dd > 1) { set(j, SC(u < -.1 ? K.dust : u < .35 ? K.moonL : K.moonD, .96 + g * .1)); continue; }
    if (dd > .62) {
      // the wall: from pitch dark (top left) to bright (bottom right), two terraces
      const step = (dd > .8 && dd < .83) || (dd > .7 && dd < .72), f = .34 + .95 * ease((u + .55) / 1.2) - (step ? .16 : 0);
      set(j, SC(K.moonL, f * (.94 + g * .12))); if (dd > .97) set(j, u < 0 ? K.moonE : K.dust2);
    } else {
      const inShade = Math.hypot(dx - C.r * .34, dy - C.r * .34) > C.r * .74;
      set(j, SC(h < .5 ? K.pdust : K.pdust1, (inShade ? .5 : .86) * (.9 + g * .2))); if (!inShade && h > .985) set(j, K.dust);
    }
  }
  // the ramp at the east rim of the crater: a steel lip with hazard stripes (the cars fly off it to the west)
  for (let y = C.y - HALF + 2; y <= C.y + HALF - 2; y++) for (let x = C.lip; x <= C.lip + 24; x++) {
    const k = x - C.lip; set(y * MW + x, k < 3 ? K.plD : k < 7 ? (((y >> 2) & 1) ? K.hz : K.hzD) : (y + k) % 5 === 0 ? K.hullD : k > 18 ? K.road1 : K.hull1);
  }
  for (const s of [-1, 1]) for (let x = C.lip; x <= C.lip + 24; x++) setT(x, C.y + s * HALF, K.hullD);
  for (let k = 0, tries = 0; k < 50 && tries < 900; tries++) {
    const x = S.r() * MW | 0, y = S.r() * MH | 0, j = y * MW + x, cr = 2 + (S.r() * 4 | 0);
    if (ter[j] !== 13 || dist[j] < HALF + cr + 3 || kind[j] !== KD.moon) continue;
    for (let dy = -cr - 1; dy <= cr + 1; dy++) for (let dx = -cr - 1; dx <= cr + 1; dx++) { const dd = Math.hypot(dx, dy); if (dd > cr + 1) continue; const q = (y + dy) * MW + x + dx; if (ter[q] !== 13) continue; set(q, dd > cr - .5 ? (dx + dy < 0 ? K.moonD : K.moonL) : K.moon1); }
    k++;
  }
  // the start line (chequered)
  startLine(S);

  yield;
  // ----- the asteroids of the field (solid): shaded from the top left, craters, a dark rim, a shadow on the grid; small rocks drift in space -----
  for (const [x, y, r] of def.belt.rocks) {
    const R = Math.ceil(r * 1.7), cr = [[hash(x, 3, sd) * r - r / 2, hash(x, 4, sd) * r - r / 2, r * .28], [hash(y, 5, sd) * r - r / 2, hash(y, 6, sd) * r - r / 2, r * .2], [hash(x, 7, sd) * r - r / 2, hash(y, 8, sd) * r - r / 2, r * .14]];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const X = x + dx, Y = y + dy; if (X < 1 || Y < 1 || X >= MW - 1 || Y >= MH - 1) continue;
      const j = Y * MW + X;
      if (kind[j] !== KD.rock) { if (kind[j - 6 * MW - 5] === KD.rock && ter[j] !== 0) dk(X, Y, .62); continue; }
      const sh = (dx + dy) / r; let c = sh < -.5 ? K.rock2 : sh > .45 ? K.rock1 : K.rock;
      if (hash(X, Y, sd + 74) < .06) c = sh < 0 ? K.rockL : K.rockD;
      for (const q of cr) { const qd = Math.hypot(dx - q[0], dy - q[1]); if (qd < q[2]) c = (dx - q[0]) + (dy - q[1]) < 0 ? K.rockD : K.rock1; else if (qd < q[2] + 1.2 && (dx - q[0]) + (dy - q[1]) > 0) c = K.rockL; }
      if (kind[j - 1] !== KD.rock || kind[j + 1] !== KD.rock || kind[j - MW] !== KD.rock || kind[j + MW] !== KD.rock) c = K.rockD;
      set(j, c);
    }
  }
  walls.push(...RT.rockWalls);
  for (const w of RT.rockWalls) solid(w.x, w.y, 3);
  // the ice chunks of the ring: bluish white, a dark rim, a shadow on the dust
  for (const ch of RT.chunks) {
    const R = Math.ceil(ch.r + 4);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const X = Math.round(ch.x + dx), Y = Math.round(ch.y + dy), j = Y * MW + X;
      if (kind[j] === KD.chunk) { const sh = (dx + dy) / ch.r; set(j, Math.hypot(dx, dy) > ch.r - 1.8 ? K.iceD : sh < -.3 ? K.ice : K.ice1); }
      else if (ter[j] === RING && kind[j - 4 * MW - 3] === KD.chunk) dk(X, Y, .7);
    }
    walls.push({ x: ch.x, y: ch.y, r: ch.r });
  }
  // the end of the ring lane: golden chevrons on the ice and across the road (the swing-by throws you out here)
  for (const a of P.exit) for (let c = -15; c <= 15; c += .5) for (let k = 0; k < 6; k += .5) {
    const q = a * Math.PI / 180, r = P.lane + (246 - P.lane) * ease((a - 50) / 45), ux = -Math.sin(q), uy = Math.cos(q), f = 9 - Math.abs(c) * .8 - k, X = Math.round(P.x + Math.cos(q) * (r + c) + ux * f), Y = Math.round(P.y + Math.sin(q) * (r + c) + uy * f);
    if (ter[Y * MW + X] === RING || ter[Y * MW + X] === 17) px(X, Y, k > 4.5 ? K.hzD : K.hz);
  }
  // the wormhole gate: a dark plate, cables and a generator beside it, violet arrows on the floor towards it; on the moon a plate round its exit
  const gate = (gx0, gy0, R, col) => {
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy); if (d > R) continue; const a = Math.atan2(dy, dx);
      px(gx0 + dx, gy0 + dy, d > R - 1.5 ? K.plD : d > R - 4 ? (Math.floor(a * 6) & 1 ? col : K.hzD) : d > R - 5 ? K.plD : (Math.round(d) % 5 === 0 || Math.abs(Math.sin(a * 4)) < .08) ? K.seam : K.grL);
    }
  };
  const Wh = def.portals; gate(Wh.a[0], Wh.a[1], 25, [170, 80, 230]); gate(Wh.b[0], Wh.b[1], 25, [40, 190, 180]);
  for (const [x, y] of Wh.arrows) {
    const l = Math.hypot(Wh.a[0] - x, Wh.a[1] - y), ux = (Wh.a[0] - x) / l, uy = (Wh.a[1] - y) / l;
    for (let c = -7; c <= 7; c += .5) for (let k = 0; k < 4; k += .5) { const f = 5 - Math.abs(c) - k; px(x + ux * f - uy * c, y + uy * f + ux * c, k > 3 ? K.plD : [190, 110, 250]); }
  }
  // little rocks drifting in the empty space (only a picture)
  const lump = (X, Y, rr, sd2) => {
    for (let dy = -rr - 1; dy <= rr + 1; dy++) for (let dx = -rr - 1; dx <= rr + 1; dx++) {
      const dd = Math.hypot(dx, dy) + (vnoise((X + dx) * 3 / rr, (Y + dy) * 3 / rr, sd2) - .5) * Math.min(rr * .5, 3); if (dd > rr) continue;
      const sh = (dx + dy) / rr; px(X + dx, Y + dy, dd > rr - 1 ? K.rockD : sh < -.45 ? K.rock2 : sh > .4 ? K.rock1 : K.rock);
    }
  };
  for (let k = 0, tries = 0; k < 40 && tries < 3000; tries++) {
    const x = 8 + (S.r() * (MW - 16) | 0), y = 8 + (S.r() * (MH - 16) | 0), j = y * MW + x, rr = 2 + (S.r() * 4 | 0);
    if (ter[j] !== 0 || kind[j] || dist[j] < HALF + 14 + rr || Math.hypot(x - P.x, y - P.y) < P.ring[1] + 14 || Math.hypot(x - ex, y - ey) < er + 10) continue;
    let ok = true; for (let q = -8; q <= 8 && ok; q += 4) for (let s = -8; s <= 8 && ok; s += 4) { const X = x + q, Y = y + s; if (X >= 0 && Y >= 0 && X < MW && Y < MH && (ter[Y * MW + X] !== 0 || kind[Y * MW + X])) ok = false; }
    if (!ok) continue;
    lump(x, y, rr, sd + 75 + k); k++;
  }

  yield;
  // ----- the station: modules on the deck (solid), a railing round the deck, the control tower, the hangar with a robot arm and a docked shuttle -----
  const box = (x, y, w, h, roof, roof2) => {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const e = Math.min(xx, yy, w - 1 - xx, h - 1 - yy);
      setT(x + xx, y + yy, e === 0 ? K.hullD : e === 1 ? (xx < w / 2 && yy < h / 2 ? K.hull : K.hull1) : (Math.floor(yy / 4) % 2 ? roof : roof2));
    }
    for (let q = 3; q < w - 3; q += 5) setT(x + q, y + 2, K.win);
    for (let yy = 0; yy <= h; yy += 6) for (const xx of [0, w]) walls.push({ x: x + xx, y: y + yy, r: 4 });
    for (let xx = 0; xx <= w; xx += 6) for (const yy of [0, h]) walls.push({ x: x + xx, y: y + yy, r: 4 });
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) { const X = x + dx + 3, Y = y + dy + 4; if (X < MW && Y < MH) dk(X, Y, .78); }
    solid(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 4);
  };
  for (const [x, y, w, h] of def.modules) box(x, y, w, h, K.hull1, K.hull);
  const ctl = def.tower; box(ctl[0], ctl[1], ctl[2], ctl[3], K.hullD, K.hull1);
  for (let yy = 4; yy < 14; yy++) for (let xx = 4; xx < ctl[2] - 4; xx++) setT(ctl[0] + xx, ctl[1] + yy, yy < 6 ? K.win1 : K.win);
  // the robot arm over the west modules (it holds a container), the docked shuttle on the east side (only pictures)
  for (let k = 0; k < 30; k++) { setT(70 + k * .9, 200 - k * .5, K.hz); setT(71 + k * .9, 200 - k * .5, K.hzD); }
  for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 12; xx++) setT(92 + xx, 180 + yy, yy === 0 || xx === 0 || yy === 7 || xx === 11 ? K.hullD : xx % 3 ? [200, 90, 60] : [160, 70, 46]);
  const sh = def.shuttle;
  for (let yy = -7; yy <= 7; yy++) for (let xx = -16; xx <= 16; xx++) {
    const e = (xx / 16) ** 2 + (yy / (7 - Math.max(0, xx) * .25)) ** 2; if (e > 1) continue;
    setT(sh[0] + xx, sh[1] + yy, e > .8 ? K.hullD : xx > 10 && Math.abs(yy) < 2 ? K.win : yy < 0 ? K.hull : K.hull1);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) setT(sh[0] - 8 - k, sh[1] + s * (7 + k * .5), K.hullD);
  walls.push({ x: sh[0], y: sh[1], r: 9 }, { x: sh[0] - 10, y: sh[1], r: 8 });
  // the railing round the deck: solid wherever no road goes through
  for (let x = sx0; x <= sx1; x += 5) for (const y of [sy0, sy1]) if (dist[y * MW + x] > HALF + 3 && !RT.alt[y * MW + x]) { walls.push({ x, y, r: 3 }); setT(x, y, K.hz); setT(x + 1, y, K.hzD); }
  for (let y = sy0; y <= sy1; y += 5) for (const x of [sx0, sx1]) if (dist[y * MW + x] > HALF + 3) { walls.push({ x, y, r: 3 }); setT(x, y, K.hz); setT(x, y + 1, K.hzD); }
  // the pylons of the hangar beside the start line (lamps; nothing spans the road, the line stays visible)
  for (const s of [-1, 1]) { const x = Math.round(path[0].x + nrm[0].x * s * (HALF + 7)), y = Math.round(path[0].y + nrm[0].y * s * (HALF + 7)); for (let dy = -4; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) setT(x + dx, y + dy, Math.abs(dx) === 3 || Math.abs(dy) === 4 ? K.hullD : K.hull1); walls.push({ x, y, r: 4 }); }
  // the decontamination hall: two long blocks with blue bands on both sides of the way (solid), nozzles in its floor, big arrows on the way in, a tall
  // sign (a shower over a car) where the way leaves the road; its arches are drawn over the cars (space.js)
  const [hx0, hy0, hx1, hy1] = def.bay.hall, nozzles = [];
  for (const [y0, y1] of [[hy0 - 12, hy0], [hy1, Math.min(MH - 1, hy1 + 12)]]) {
    for (let y = y0; y <= y1; y++) for (let x = hx0 - 4; x <= hx1 + 4; x++) {
      const e = Math.min(x - hx0 + 4, hx1 + 4 - x, y - y0, y1 - y);
      dk(x + 3, y + 4, .8); setT(x, y, e === 0 ? K.plD : e === 1 ? K.hull : (x >> 3) % 2 ? K.wash : K.hull);
    }
    for (let x = hx0 - 2; x <= hx1 + 2; x += 6) { walls.push({ x, y: y0 + 6, r: 6 }); solid(x, y0 + 6, 6); }
  }
  for (let x = hx0 + 10; x < hx1; x += 14) for (const o of [-9, 9]) nozzles.push({ x, y: (hy0 + hy1) / 2 + o });
  for (const q of def.bay.arrows) {
    const k0 = Math.round(q * (RT.bay.length - 3)), p = RT.bay[k0], p2 = RT.bay[k0 + 2], l = Math.hypot(p2.x - p.x, p2.y - p.y) || 1, ux = (p2.x - p.x) / l, uy = (p2.y - p.y) / l;
    for (let c = -9; c <= 9; c += .5) for (let k = 0; k < 5; k += .5) { const a = 6 - Math.abs(c) - k; px(p.x + ux * a - uy * c, p.y + uy * a + ux * c, k > 3.5 ? K.bayS : K.washL); }
  }
  const [gx, gy] = def.bay.sign, SIGN = ['....######....', '...########...', '..............', '..#..#..#..#..', '...#..#..#....', '..#..#..#..#..', '..............', '....######....', '...########...', '..##########..', '..##########..', '...##....##...'];
  for (let yy = -3; yy < 19; yy++) for (let xx = -3; xx < 21; xx++) { const e = Math.min(xx + 3, yy + 3, 20 - xx, 18 - yy); setT(gx + xx, gy + yy, e === 0 ? K.plD : e === 1 ? K.hull : K.wash); }
  SIGN.forEach((l, yy) => [...l].forEach((ch, xx) => { if (ch === '#') setT(gx + 2 + xx, gy + 2 + yy, yy > 2 && yy < 6 ? K.washL : K.hull); }));
  for (const xx of [1, 15]) for (let yy = 19; yy < 25; yy++) { setT(gx + xx, gy + yy, K.hullD); setT(gx + xx + 1, gy + yy, K.hull1); }
  walls.push({ x: gx + 2, y: gy + 21, r: 3 }, { x: gx + 16, y: gy + 21, r: 3 });
  // a gangway from the deck to the turning ring of the station (the ring itself turns while you race)
  const [wx, wy, wr] = def.wheel;
  for (let x = sx1 + 1; x < wx - wr + 2; x++) for (let dy = -3; dy <= 3; dy++) px(x, wy + dy, Math.abs(dy) === 3 ? K.hullD : dy < 0 ? K.hull : K.hull1);

  yield;
  // ----- the glass tube: glass walls along both sides (solid); its roof is a picture drawn over the cars (see-through) -----
  const inTube = i => inRng(i, RT.t0, RT.t1);
  let tube;
  {
    for (let i = RT.t0; inTube(i); i = (i + 3) % N) for (const s of [-1, 1]) walls.push({ x: path[i].x + nrm[i].x * s * (HALF + 3), y: path[i].y + nrm[i].y * s * (HALF + 3), r: 3 });
    let x0 = MW, y0 = MH, x1 = 0, y1 = 0;
    for (let j = 0; j < A; j++) if (dist[j] < HALF + 4 && inTube(near[j])) { const x = j % MW, y = j / MW | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const W = x1 - x0 + 1, H = y1 - y0 + 1, cv = mk(W, H), g = cv.getContext('2d'), img = g.createImageData(W, H), q = img.data;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const j = y * MW + x; if (!(dist[j] < HALF + 4 && inTube(near[j]))) continue;
      const i = near[j], o = off(j), ao = Math.abs(o);
      let c, a;
      if (ao > HALF + 1) { c = K.hullD; a = 255; } else if (ao > HALF - 1) { c = K.hull; a = 255; }
      else if (i % 8 === 0) { c = K.hull1; a = 210; } else if (Math.abs(o + 12) < 2.5) { c = [230, 248, 255]; a = 120; } else { c = [150, 215, 255]; a = 46; }
      const k = ((y - y0) * W + x - x0) * 4; q[k] = c[0]; q[k + 1] = c[1]; q[k + 2] = c[2]; q[k + 3] = a;
      if (ao > HALF - 1) wallMask[j] = 1;
    }
    g.putImageData(img, 0, 0);
    tube = { c: cv, x: x0, y: y0, W, H };
  }

  yield;
  // ----- force fields on the outside of the sharp bends: a glowing barrier between little posts; it bounces the cars back softly -----
  const fieldPix = [];
  for (const [fx, fy, L] of def.fields) {
    const i0 = nearestIdx(path, fx, fy), ta = tan[(i0 - 8 + N) % N], tb = tan[(i0 + 8) % N];
    const s = Math.sign((ta.x - tb.x) * nrm[i0].x + (ta.y - tb.y) * nrm[i0].y) || 1;
    for (let k = -L; k <= L; k++) {
      const q = (i0 + k + N) % N, p = path[q], n = nrm[q];
      const X = Math.round(p.x + n.x * s * (HALF + 3)), Y = Math.round(p.y + n.y * s * (HALF + 3));
      if (X < 0 || Y < 0 || X >= MW || Y >= MH || ter[Y * MW + X] !== 0 || kind[Y * MW + X]) continue;
      for (let o = HALF + 2; o <= HALF + 4; o += .5) { const x = Math.round(p.x + n.x * s * o), y = Math.round(p.y + n.y * s * o); if (x < 0 || y < 0 || x >= MW || y >= MH || ter[y * MW + x] !== 0) continue; px(x, y, o === HALF + 3 ? [190, 250, 255] : [70, 170, 220]); fieldPix.push(y * MW + x); }
      if (k % 3 === 0) walls.push({ x: p.x + n.x * s * (HALF + 4), y: p.y + n.y * s * (HALF + 4), r: 3, bob: true });
      if (k % 9 === 0) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setT(X + dx, Y + dy, Math.abs(dx) === 2 || Math.abs(dy) === 2 ? K.hullD : dx === 0 && dy === 0 ? K.glow : K.hull1);
    }
  }

  yield;
  // ----- the satellite in the hairpin loop of the platforms: a body, solar wings, a dish (only a picture: it floats in space) -----
  const [stx, sty] = def.sat;
  for (let yy = -9; yy <= 9; yy++) for (let xx = -14; xx <= 14; xx++) setT(stx + xx, sty + yy, Math.abs(yy) === 9 || Math.abs(xx) === 14 ? K.hullD : (yy < -5 ? K.hull : K.hull1));
  for (const s of [-1, 1]) {
    for (let xx = 15; xx < 22; xx++) setT(stx + s * xx, sty, K.hullD);
    for (let yy = -10; yy <= 10; yy++) for (let xx = 22; xx <= 60; xx++) setT(stx + s * xx, sty + yy, Math.abs(yy) === 10 || xx === 22 || xx === 60 ? K.hullD : (xx % 12 === 0 || yy === 0) ? K.solarL : (xx + yy) % 7 === 0 ? K.solar1 : K.solar);
  }
  for (let yy = 10; yy < 24; yy++) for (let xx = -6; xx <= 6; xx++) { const e = (xx / 6) ** 2 + ((yy - 17) / 7) ** 2; if (e <= 1) setT(stx + xx, sty + yy, e > .7 ? K.hullD : K.hull); }

  yield;
  // ----- on the moon: the racing flag, a landing craft and a moon buggy (solid), little lamps along the road -----
  const disc = (cx, cy, rr, c) => { for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr) setT(cx + dx, cy + dy, c); };
  const [fx0, fy0] = def.flag;
  for (let k = 0; k < 16; k++) setT(fx0, fy0 - k, K.hull1);
  for (let yy = 0; yy < 8; yy++) for (let xx = 1; xx < 13; xx++) setT(fx0 + xx, fy0 - 15 + yy, ((xx >> 1) + (yy >> 1)) & 1 ? [245, 245, 240] : [34, 30, 28]);
  walls.push({ x: fx0, y: fy0, r: 2 });
  const [lx, ly] = def.lander;
  for (const [dx, dy] of [[-12, 10], [12, 10], [-12, -6], [12, -6]]) { for (let k = 0; k < 8; k++) setT(lx + dx * k / 8, ly + dy * k / 8 + 4, K.hullD); disc(lx + dx, ly + dy + 4, 2, K.hull1); }
  for (let yy = -8; yy <= 8; yy++) for (let xx = -9; xx <= 9; xx++) { const e = (xx / 9) ** 2 + (yy / 8) ** 2; if (e <= 1) setT(lx + xx, ly + yy, e > .75 ? K.hullD : xx + yy < -3 ? [230, 200, 90] : [200, 168, 60]); }
  walls.push({ x: lx, y: ly, r: 12 }); solid(lx, ly, 14);
  const [bx, by] = def.buggy;
  for (let yy = -5; yy <= 5; yy++) for (let xx = -9; xx <= 9; xx++) setT(bx + xx, by + yy, Math.abs(yy) === 5 || Math.abs(xx) === 9 ? K.hullD : yy < -1 ? [210, 210, 214] : [170, 172, 180]);
  for (const [dx, dy] of [[-7, -6], [7, -6], [-7, 6], [7, 6]]) disc(bx + dx, by + dy, 2, [40, 40, 46]);
  setT(bx + 3, by - 9, K.hullD); setT(bx + 3, by - 8, K.hullD); setT(bx + 3, by - 10, [255, 80, 60]);
  walls.push({ x: bx, y: by, r: 10 });
  // the tracks of the buggy in the moon ground
  for (let k = 0; k < 120; k++) for (const s of [-6, 6]) { const x = Math.round(bx - 12 - k), y = Math.round(by + s + Math.sin(k / 18) * 6); const j = y * MW + x; if (x > 0 && ter[j] === 13 && dist[j] > HALF + 2) dk(x, y, .88); }
  const lamps = [];
  for (let i = 0; i < N; i += 18) for (const s of [-1, 1]) {
    const x = Math.round(path[i].x + nrm[i].x * s * (HALF + 3)), y = Math.round(path[i].y + nrm[i].y * s * (HALF + 3)); if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
    const j = y * MW + x;
    if (kind[j] === KD.moon && ter[j] === 13) { px(x, y, K.hullD); px(x, y - 1, K.hull1); lamps.push({ x, y: y - 1, k: i / 18 | 0 }); }
  }

  yield;
  // ----- the buoys along the edge of the asteroid field (red on one side, green on the other: the lanes), the platforms near the black hole -----
  const buoys = [];
  for (let k = 0, bl = (RT.b1 - RT.b0 + N) % N; k <= bl; k += 18) {
    const i = (RT.b0 + k) % N, p = path[i], n = nrm[i];
    for (const s of [-1, 1]) for (let o = 122; o > HALF; o -= 2) {
      const x = Math.round(p.x + n.x * s * o), y = Math.round(p.y + n.y * s * o); if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      const j = y * MW + x; if (kind[j] !== KD.belt || ter[j] !== 17) continue;
      if (toVoid(x, y) > 3) { buoys.push({ x, y, s, k: k / 18 | 0 }); break; }
    }
  }
  const [hx, hy] = def.hole, redPix = edgePix.filter(j => Math.hypot(j % MW - hx, (j / MW | 0) - hy) < def.holeR[1] + 20);
  const W = def.portals, ia = nearestIdx(path, W.a[0], W.a[1]), ib = nearestIdx(path, W.b[0], W.b[1]);
  // the ways of the computer cars: where each leaves the road (index) and its points
  const lip = nearestIdx(path, C.lip, C.y);
  const jumps = [{ x: C.lip, y: C.y, tx: -1, ty: 0, lo: -HALF + 2, hi: HALF - 2, vz: C.vz, g: C.g, soft: true, sfx: 'moonJump' }];
  return { jumps, pushes: [], alt: RT.alt, kind, narrowM: RT.narrowM, tube, t0: RT.t0, t1: RT.t1,
    glowPix, ringPix, redPix, fieldPix, lamps, nozzles, buoys, chunks: RT.chunks, b0: RT.b0, b1: RT.b1,
    forks: RT.forks, bayPts: RT.bay, iBay: nearestIdx(path, def.bay.pts[0][0], def.bay.pts[0][1]),
    lip, crater: C, hall: def.bay.hall, impacts: def.impacts, gateArrows: def.portals.arrows, rocks: def.belt.rocks,
    iRing: nearestIdx(path, P.x + Math.cos(-95 * Math.PI / 180) * 246, P.y + Math.sin(-95 * Math.PI / 180) * 246), padOff: (W.a[0] - path[ia].x) * nrm[ia].x + (W.a[1] - path[ia].y) * nrm[ia].y,
    portals: { ia, ib, a: { x: W.a[0], y: W.a[1] }, b: { x: path[ib].x, y: path[ib].y } },
    planet: P, inRing: RT.inRing, hole: def.hole, holeR: def.holeR, wheel: def.wheel, sat: def.sat, earth: def.earth, shuttle: def.shuttle };
}
