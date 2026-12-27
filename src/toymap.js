import { HALF, TAU, hash, hex, mk, vnoise } from './core.js';
import { nearestIdx, paintTools, startLine } from './bau.js';
import { stampWay } from './kit.js';
import { polyPts } from './volcanomap.js';

// ---------- Spielzimmer Rev 3 (plaene/SPIELZIMMER_REV2.md, "Nacharbeit"): the kids' room as a room, everything happens on the floor ----------
// Lap (clockwise): the printed road of the play mat (the start, north), the parquet corner, the wooden train on the parquet, then straight UNDER THE BED
// (nobody drives on it): dark, a taped way winds between the boxes, a trail through the thick dust cuts one of its bends short; out again at the south
// side of the bed into the big floor in front of it: along the xylophone, back along the toy garage (or down through the lane full of plasticine), past
// the glass jar of marbles into the building-block town on its baseplate (an open field), past the toy car wash in its bay and onto the start straight.
// Terrain codes: 0 the pile of the rug, 1 road (the printed road, the wash bay), 2 plasticine, 30 parquet (half as slippery as sheet ice), 120 dust under the
// bed (slow, grey), 121 the baseplate of the town (bumpy, full grip), 122 the swept way under the bed.
export const DUST = 120, PLATE = 121, FLOORU = 122, PARQUET = 30;
// what a pixel is (kind)
export const KD = { FLOOR: 1, RUG: 2, BED: 3, CITY: 4 };
// the side ways (wayM): the wash bay, the trail through the dust under the bed, the lane full of plasticine
export const WAY = { BAY: 1, DUST: 2, KNETE: 3 };

// (an object literal: its fields stay fast to read in the loops over every pixel)
const K = {
  pq0: hex('#c99460'), pq1: hex('#bf8a56'), pq2: hex('#d39e6a'), pq3: hex('#b98250'), pqS: hex('#7a4e2c'), pqG: hex('#ad7a48'), tape: hex('#efe6c8'), tapeD: hex('#cfc29c'),
  wall: hex('#e8dcc0'), wallP: hex('#dccfae'), wallD: hex('#c4b48e'), skirt: hex('#f4efe4'), skirtD: hex('#a89e88'),
  rug: hex('#6fb85e'), rug1: hex('#64ac54'), rug2: hex('#7cc46a'), rugE: hex('#3f7a36'), rugE2: hex('#548f48'), fringe: hex('#efe2c0'),
  street: hex('#a5c29c'), streetL: hex('#c8dcc2'), pond: hex('#8fc4dc'), pondD: hex('#6aa6c4'), ptree: hex('#4f9a46'), ptreeL: hex('#6cb85e'), phouse: hex('#e0b890'), proof: hex('#c8705e'),
  road: hex('#686e78'), road1: hex('#61666f'), road2: hex('#727882'), roadE: hex('#f4f4ee'), zebra: hex('#f0f0ea'),
  frame: hex('#8a5a32'), frameL: hex('#b07a48'), frameD: hex('#4e3018'), post: hex('#9a6638'),
  duv: hex('#3f6fc0'), duv1: hex('#3765b2'), duv2: hex('#4a7ccc'), duvL: hex('#6c9ce0'), duvD: hex('#2a4c8e'), duvS: hex('#2f5aa4'), star: hex('#ffe58a'), starD: hex('#e8c45a'), moon: hex('#fff4c8'),
  sheet: hex('#f6f4ee'), sheetD: hex('#dcd8ce'), pil: hex('#fbfbf8'), pil1: hex('#eceae2'), pilS: hex('#c8c4b8'), pilD: hex('#a8a498'), pilL: hex('#ffffff'), pilP: hex('#f3c6cf'),
  face: hex('#2f5aa4'), faceD: hex('#1e3c74'), faceL: hex('#4a7ccc'),
  dust: hex('#9a948c'), dust1: hex('#b8b2a8'), dustD: hex('#7a746c'),
  box: hex('#c8a070'), boxL: hex('#e0bc88'), tapeB: hex('#d8c8a0'),
  wood1: hex('#d8b482'), wood2: hex('#ead09e'), woodG: hex('#c49a64'), woodF: hex('#a87a48'), woodFD: hex('#6a4628'),
  paper: hex('#fbfaf4'), paperE: hex('#d8d4c6'),
  pages: hex('#f6eedc'), pagesD: hex('#d8ccb0'),
  rail: hex('#e8c890'), railL: hex('#f4dcae'), railD: hex('#b8945e'), groove: hex('#8a6a40'),
  hull: hex('#ececf0'), hullD: hex('#9a9aa6'), dark: hex('#2a2a32'), ink: hex('#1b120c'),
  plate: hex('#4aa85a'), plateL: hex('#66c474'), plateD: hex('#327c40'), arrow: hex('#f4f4ee'),
  bay: hex('#a8d4f0'), bay1: hex('#b8dcf4'), bayS: hex('#5a9ac8'), haz: hex('#ffd23f'), hazD: hex('#1b1408'),
};
// plasticine and watercolour: main, dark, light
const COLS = [['#e04848', '#a02a2a', '#ff8a7a'], ['#3c6ee0', '#24449a', '#8ab0ff'], ['#f2cc30', '#b8920e', '#fff08a'], ['#40b850', '#24803a', '#9ae49a']].map(a => a.map(hex));
const BOOKS = [['#d84a4a', '#a83434'], ['#4a7ad8', '#3458a8'], ['#4ab86a', '#348a4e'], ['#e8b83a', '#b88a20'], ['#9a5ad0', '#6e3aa0']].map(a => a.map(hex));
const BLOCKS = ['#e84a4a', '#3c78e0', '#f2c230', '#40b050', '#f08a2a', '#d8b48a'].map(hex);

const inR = (r, x, y) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];
// a rectangle with rounded corners
const inRR = (r, x, y, q) => {
  if (!inR(r, x, y)) return false;
  const dx = Math.max(r[0] + q - x, 0, x - (r[2] - q)), dy = Math.max(r[1] + q - y, 0, y - (r[3] - q));
  return dx * dx + dy * dy <= q * q;
};
const shade = (c, k) => [Math.min(255, c[0] * k) | 0, Math.min(255, c[1] * k) | 0, Math.min(255, c[2] * k) | 0];
const mixC = (a, b, f) => [a[0] + (b[0] - a[0]) * f | 0, a[1] + (b[1] - a[1]) * f | 0, a[2] + (b[2] - a[2]) * f | 0];
// the train loop: a point on the ellipse and the length of its tangent (for steps of equal length)
export const loopAt = (L, th) => ({ x: L[0] + Math.cos(th) * L[2], y: L[1] + Math.sin(th) * L[3] });
export const loopSpeed = (L, th) => Math.hypot(L[2] * Math.sin(th), L[3] * Math.cos(th)) || 1;

// a side way: its points (every 2 px), and for each the index of the centre line it counts as (from where it leaves to where it comes back)
function wayOf(P, path, N, id) {
  const pts = polyPts(P), i0 = nearestIdx(path, P[0][0], P[0][1]), i1 = nearestIdx(path, P[P.length - 1][0], P[P.length - 1][1]), span = (i1 - i0 + N) % N;
  return { id, P: pts.map((p, k) => ({ x: p.x, y: p.y, i: (i0 + Math.round(span * k / Math.max(1, pts.length - 1))) % N })), i0, i1 };
}

// terrain, before the ground is painted. S: { MW, MH, def, ter, dist, path, N }
export function* toyTerrain(S) {
  const { MW, MH, def, ter, dist, path, N } = S, A = MW * MH;
  const kind = new Uint8Array(A), alt = new Uint8Array(A), wayM = new Uint8Array(A), wayD = new Uint8Array(A);
  const bed = def.bed, U = def.under, city = def.city.box;
  yield;
  const kindRows = (ya, yb) => { for (let y = ya; y < yb; y++) for (let x = 0; x < MW; x++) {
    const j = y * MW + x, road = dist[j] < HALF;
    let k = KD.FLOOR, t = PARQUET;
    if (inRR(def.rug, x, y, 18)) { k = KD.RUG; t = road ? 1 : 0; }
    if (inR(city, x, y)) { k = KD.CITY; t = PLATE; alt[j] = 1; }
    if (inR(bed, x, y)) { k = KD.BED; t = road ? FLOORU : DUST; }
    kind[j] = k; ter[j] = t;
  } };
  for (let y = 0; y < MH; y += 40) { kindRows(y, Math.min(MH, y + 40)); yield; }
  // plasticine: blobs that grow in from the edge of the way, never across the whole of it; dust lying in the inside of the bends under the bed
  const blob = (px, py, pr, code, ok, sd) => { for (let y = Math.floor(py - pr * 1.4); y <= py + pr * 1.4; y++) for (let x = Math.floor(px - pr * 1.4); x <= px + pr * 1.4; x++) {
    if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
    const j = y * MW + x; if (ok(j) && Math.hypot(x + .5 - px, (y + .5 - py) * 1.15) < pr * (.8 + .45 * vnoise(x * .18, y * .18, sd))) ter[j] = code;
  } };
  for (const [px, py, pr] of def.knete) blob(px, py, pr, 2, j => kind[j] !== KD.BED, 161);
  for (const [px, py, pr] of U.dust) blob(px, py, pr, DUST, j => kind[j] === KD.BED, 163);
  yield;
  // the side ways: the wash bay beside the last bend, the trail through the dust, the lane full of plasticine (all of its middle part)
  const ways = [wayOf(def.bay.pts, path, N, WAY.BAY), wayOf(U.trail.pts, path, N, WAY.DUST), wayOf(def.kneteWay.pts, path, N, WAY.KNETE)];
  const [ky0, ky1] = def.kneteWay.full;
  stampWay(def.bay.pts, def.bay.half, (j, d) => { wayD[j] = Math.round(def.bay.half - d); wayM[j] = WAY.BAY; alt[j] = 1; ter[j] = 1; }, MW, MH);
  stampWay(U.trail.pts, U.trail.half, (j, d) => { if (dist[j] < HALF) return; wayD[j] = Math.round(U.trail.half - d); wayM[j] = WAY.DUST; alt[j] = 1; }, MW, MH);
  stampWay(def.kneteWay.pts, def.kneteWay.half, (j, d) => {
    if (dist[j] < HALF) return;
    const x = j % MW, y = j / MW | 0; wayD[j] = Math.round(def.kneteWay.half - d); wayM[j] = WAY.KNETE; alt[j] = 1;
    if (y > ky0 + 6 * vnoise(x * .2, 1.5, 167) && y < ky1 + 6 * vnoise(x * .2, 7.5, 167)) ter[j] = 2;
  }, MW, MH);
  return { kind, alt, wayM, wayD, ways };
}

// painting, after the ground. S: { MW, MH, def, d, set, setT, band, path, tan, nrm, N, ter, dist, near, walls, wallMask, washMask, sd, RT }
export function* paintToys(S) {
  const { MW, MH, def, set, setT, path, tan, nrm, N, ter, dist, near, walls, wallMask, washMask, sd, RT } = S, kind = RT.kind;
  const { px, dk, off } = paintTools(S);
  const block = (x, y, rr) => { for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const X = Math.round(x + dx), Y = Math.round(y + dy); if (X >= 0 && Y >= 0 && X < MW && Y < MH) wallMask[Y * MW + X] = 1; } };
  const edgeOf = (j, t) => ter[j - 1] !== t || ter[j + 1] !== t || ter[j - MW] !== t || ter[j + MW] !== t;
  // a box on the ground with a shadow to the bottom right (solid things cast one, flat decoration does not); the light comes from the window (top left)
  const shadowRect = (x0, y0, w, h, ox, oy, k = .66) => { for (let y = y0 + oy; y < y0 + h + oy; y++) for (let x = x0 + ox; x < x0 + w + ox; x++) if (!(x >= x0 && x < x0 + w && y >= y0 && y < y0 + h)) dk(x, y, k); };
  const shadowDisc = (cx, cy, rr, ox, oy, k = .66) => { for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr && (dx - ox) ** 2 + (dy - oy) ** 2 > rr * rr) dk(cx + dx, cy + dy, k); };
  const wallsRect = (x0, y0, w, h, r, o = {}) => { for (let y = y0 + r; y <= y0 + h - r + .1; y += r * 1.4) for (let x = x0 + r; x <= x0 + w - r + .1; x += r * 1.4) walls.push({ x, y, r, ...o }); block(x0 + w / 2, y0 + h / 2, Math.max(w, h) / 2 + 4); };
  const disc = (cx, cy, rr, f, put = px) => { for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const dd = Math.hypot(dx, dy); if (dd <= rr) { const c = f(dd, dx, dy); if (c) put(cx + dx, cy + dy, c); } } };
  const [bx0, by0, bx1, by1] = def.bed, U = def.under, city = def.city.box, inY = U.in, outX = U.out;
  const BFACE = 18, zi = nearestIdx(path, def.zebra[0], def.zebra[1]);
  const plateAt = (x, y) => { const u = (x - city[0]) % 10, v = (y - city[1]) % 10, du = u - 4.5, dv = v - 4.5, dd = du * du + dv * dv; return x - city[0] < 3 || city[2] - 1 - x < 3 || y - city[1] < 3 || city[3] - 1 - y < 3 ? K.plateD : dd < 6 ? (du + dv < -1 ? K.plateL : du + dv > 1.5 ? K.plateD : K.plate) : dd < 9 && du + dv > 0 ? K.plateD : K.plate; };
  // a smooth wobble for the grain of the wood, made once (a noise call per pixel would be slow)
  const GT = new Float32Array(4096); for (let k = 0; k < 4096; k++) GT[k] = vnoise(k / 9, 3.3, sd + 45);
  const kneteUnder = new Map(), PQ = [K.pq0, K.pq1, K.pq2, K.pq3]; // (what lies under the plasticine: the robot sucks it up, toys.js)
  const plank = (x, y) => { const row = (y - 24) / 40 | 0, sh = (row * 131) % 300, u = (x + sh) % 300, id = hash((x + sh) / 300 | 0, row, sd + 44); return { row, u, v: (y - 24) % 40, id }; };
  // the way on the floor (parquet and under the bed): two strips of masking tape and dashes in the middle; null = no mark here
  const taped = (x, y, j) => {
    const dd = dist[j], o = Math.abs(off(j));
    if (dd > HALF - 5 && dd < HALF - 1) return (x + y) % 5 ? K.tape : K.tapeD;
    return dd < HALF && o < 1.4 && near[j] % 18 < 9 ? K.tape : null;
  };
  // parquet: wide oak planks, staggered, with grain; before the bed white arrows of tape and the shade that the bed throws on its way in and out
  const parquet = (x, y, j) => {
    const p = plank(x, y), [ux0, uy0, ux1, uy1] = def.rug;
    let c = PQ[(p.id * 4) | 0];
    if ((p.v + GT[((p.u >> 2) + (p.id * 1000 | 0)) & 4095] * 14) % 8 < .7) c = K.pqG;
    if (p.v === 0 || p.u === 0) c = K.pqS;
    c = taped(x, y, j) || c;
    if (x > bx0 - 96 && x < bx0 - 16 && Math.abs(y - inY) < 15) { const u = (x - bx0 + 96 + Math.abs(y - inY) + 26) % 26; if (u < 7) c = K.pilL; }
    // the fringe at both short ends of the rug
    if (y > uy0 + 4 && y < uy1 - 4 && ((x >= ux0 - 7 && x < ux0) || (x >= ux1 && x < ux1 + 7)) && y % 3 === 0) c = K.fringe;
    if (x > bx0 - 30 && x < bx0 && y < by1 + BFACE) c = shade(c, 1 - .6 * (x - bx0 + 30) / 30);
    return c;
  };

  yield;
  // ----- the ground: parquet, the play mat with its printed town and road, the floor under the bed, the baseplate of the town, the walls of the room -----
  const groundRows = (ya, yb) => { for (let y = ya; y < yb; y++) for (let x = 0; x < MW; x++) {
    const j = y * MW + x, t = ter[j], kd = kind[j], road = dist[j] < HALF, i = near[j];
    let c;
    if (t === 2) {
      // plasticine: squashed flat, a darker rim, fingerprints shine
      // (the lane full of it: thick rolls in four colours side by side, a seam between them)
      const lane = RT.wayM[j] === WAY.KNETE, roll = (y - def.kneteWay.full[0] + 60 + GT[x & 4095] * 3) / 17, P = COLS[lane ? (roll | 0) % 4 : def.knete[nearestKnete(def.knete, x, y)][3]], h = hash(x, y, sd + 46), v = roll - (roll | 0);
      c = edgeOf(j, 2) ? P[1] : lane && v < .1 ? P[1] : lane && v > .3 && v < .42 ? P[2] : h < .06 ? P[2] : ((x >> 2) + (y >> 2)) % 5 === 0 ? shade(P[0], .92) : P[0];
      if (!lane) kneteUnder.set(j, kd === KD.CITY ? [plateAt(x, y), PLATE] : kd === KD.FLOOR ? [parquet(x, y, j), PARQUET] : null);
    } else if (kd === KD.BED) {
      // under the bed: grey dust in fluffy lumps, the swept way with its tape clearly lighter, the trail through the dust with the lines of wheels
      // (the bed itself is a picture of its own, toys.js)
      const p = plank(x, y), h = hash(x, y, sd + 48), way = dist[j] < HALF, trail = RT.wayM[j] === WAY.DUST;
      c = p.v === 0 || p.u === 0 ? K.pqS : PQ[(p.id * 4) | 0];
      if (t === DUST) {
        const lump = vnoise(x / 11, y / 11, sd + 53), v = (lump * 7 + h) % 1;
        c = lump > .58 ? (v > .5 ? K.dust1 : K.dust) : v > .62 ? K.dust : v < .3 ? K.dustD : mixC(c, K.dust, .6);
        if (h < .05) c = K.dust1;
        if (trail) c = Math.abs(RT.wayD[j] - U.trail.half + 8) < 2 ? K.dustD : mixC(c, K.dust1, .55);
      } else c = taped(x, y, j) || c;
      c = shade(c, way ? 1.04 : trail ? .95 : .48);
    } else if (kd === KD.CITY) {
      // the baseplate: green with studs in a grid, painted white arrows along the way (see below)
      c = plateAt(x, y);
    } else if (RT.wayM[j] === WAY.BAY && dist[j] >= HALF - 5) {
      // the wash bay: wet blue tiles with white joints, a blue kerb (over the road itself the parquet goes on)
      c = RT.wayD[j] < 2 ? K.bayS : x % 9 === 0 || y % 9 === 0 ? K.pilL : (x + y * 2) % 23 < 3 ? K.bay1 : K.bay;
    } else if (kd === KD.RUG) {
      // the play mat: green felt with a printed town (pale side streets, houses, trees, a pond) and the printed road of the race
      const [ux0, uy0, ux1, uy1] = def.rug, h = hash(x, y, sd + 43), e = Math.min(x - ux0, ux1 - 1 - x, y - uy0, uy1 - 1 - y);
      c = h < .3 ? K.rug1 : h > .82 ? K.rug2 : K.rug;
      for (const [sx0, sy0_, sx1, sy1_] of def.streets) if (x >= sx0 && x <= sx1 && y >= sy0_ && y <= sy1_) c = (sx1 - sx0 > sy1_ - sy0_ ? Math.abs(y - (sy0_ + sy1_) / 2) < 1 && x % 14 < 7 : Math.abs(x - (sx0 + sx1) / 2) < 1 && y % 14 < 7) ? K.streetL : K.street;
      for (const [qx, qy, w, hh] of def.prints) if (x >= qx && x < qx + w && y >= qy && y < qy + hh) c = y < qy + hh * .55 ? K.proof : (x - qx) % 8 < 3 && (y - qy) % 8 < 3 ? K.pond : K.phouse;
      for (const [qx, qy, qr] of def.ptrees) { if (Math.abs(x - qx) >= qr || Math.abs(y - qy) >= qr) continue; const dd = Math.hypot(x - qx, y - qy); if (dd < qr) c = dd < qr * .55 && x + y < qx + qy ? K.ptreeL : K.ptree; }
      { const [qx, qy, qa, qb] = def.ppond; if (Math.abs(x - qx) < qa && Math.abs(y - qy) < qb) { const e2 = ((x - qx) / qa) ** 2 + ((y - qy) / qb) ** 2; if (e2 < 1) c = e2 > .75 ? K.pondD : K.pond; } }
      if (e < 6) c = e < 2 ? K.rugE : K.rugE2;
      if (road && t === 1) {
        const v = hash(x >> 1, y >> 1, sd + 45);
        c = v < .3 ? K.road1 : v > .8 ? K.road2 : K.road;
        if (dist[j] > HALF - 3.5 && dist[j] < HALF - 1.5) c = K.roadE; else if (dist[j] >= HALF - 1.5) c = K.rugE;
        else if (Math.abs(off(j)) < 1.3 && i % 14 < 7) c = K.roadE;
        const z = (i - zi + N) % N; if (z < 12 && dist[j] < HALF - 4 && Math.floor(off(j) + 40) % 8 < 4) c = K.zebra;
      }
    } else {
      c = parquet(x, y, j);
    }
    // the walls of the room: wallpaper along the top (we look at it a little from the front), a skirting board all round
    const e = Math.min(x, y, MW - 1 - x, MH - 1 - y);
    if (y < 18) c = y > 14 ? K.wallD : ((x >> 3) + (y >> 2)) % 7 === 0 ? K.wallP : (x % 24 < 2 ? K.wallP : K.wall);
    else if (e < 24) c = e > 21 ? K.skirtD : e < 2 ? K.skirtD : K.skirt;
    set(j, c);
  } };
  for (let y = 0; y < MH; y += 24) { groundRows(y, Math.min(MH, y + 24)); yield; }
  yield;
  // the baseplate: white arrows painted along the way through the town (which way the lap goes)
  for (let i = 0; i < N; i += 2) {
    const p = path[i]; if (!inR(city, p.x, p.y) || (i / 2) % 45 !== 0) continue;
    const tg = tan[i], nm = nrm[i];
    for (let a = -10; a <= 10; a += .5) for (let b = -9; b <= 9; b += .5) {
      const head = a > 2 && Math.abs(b) < (10 - a) * 1.1, shaft = a <= 2 && a >= -10 && Math.abs(b) < 2.5;
      if ((head || shaft) && ter[Math.round(p.y + tg.y * a + nm.y * b) * MW + Math.round(p.x + tg.x * a + nm.x * b)] !== 2) px(p.x + tg.x * a + nm.x * b, p.y + tg.y * a + nm.y * b, K.arrow);
    }
  }
  // the start line (chequered)
  startLine(S);

  yield;
  // ----- the bed casts its shadow on the floor south of it (the light comes from the window) -----
  for (let y = by1 + BFACE; y < by1 + BFACE + 18; y++) for (let x = bx0 + 8; x < bx1 + 28; x++) dk(x, y, .6 + .3 * (y - by1 - BFACE) / 18);

  yield;
  // ----- the wooden train: a loop of beech track with two grooves, joints every 40 px, a little station at the top -----
  const L = def.train, cross = [];
  for (let th = 0, s = 0; th < TAU; th += .6 / loopSpeed(L, th), s += .6) {
    const p = loopAt(L, th), nx = Math.cos(th) / L[2], ny = Math.sin(th) / L[3], nl = Math.hypot(nx, ny), joint = s % 40 < 1.2;
    for (let o = -6.5; o <= 6.5; o += .5) {
      const ao = Math.abs(o);
      px(p.x + nx / nl * o, p.y + ny / nl * o, joint && ao < 5.5 ? K.railD : ao > 5.6 ? K.railD : Math.abs(ao - 3) < .7 ? K.groove : ao < 1 ? K.railL : K.rail);
    }
    const j = Math.round(p.y) * MW + Math.round(p.x);
    if (dist[j] < 3 && !cross.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 40)) cross.push({ th, x: p.x, y: p.y, i: near[j] });
  }
  for (let th = 0; th < TAU; th += .02) { const p = loopAt(L, th); dk(p.x + 4, p.y + 5, .9); }
  { const [qx, qy] = def.station; shadowRect(qx - 22, qy - 10, 45, 21, 3, 4);
    for (let y = qy - 10; y <= qy + 10; y++) for (let x = qx - 22; x <= qx + 22; x++) { const e = Math.min(x - qx + 22, qx + 22 - x, y - qy + 10, qy + 10 - y); setT(x, y, e < 1 ? K.woodFD : y < qy - 2 ? (((x + 40) >> 2) & 1 ? COLS[0][0] : COLS[0][2]) : e < 3 ? K.woodF : K.wood2); }
    wallsRect(qx - 22, qy - 10, 45, 21, 5); }

  yield;
  // ----- under the bed (the floor painted above is in the shade): cardboard boxes with a light rim along the way, lost toys, a sock, the monster plush -----
  for (const [qx, qy, w, h] of U.boxes) {
    for (let y = qy; y < qy + h; y++) for (let x = qx; x < qx + w; x++) {
      const e = Math.min(x - qx, qx + w - 1 - x, y - qy, qy + h - 1 - y);
      px(x, y, e < 1 ? K.ink : e < 3 ? K.boxL : Math.abs(x - qx - w / 2) < 4 ? K.tapeB : shade(K.box, .92));
    }
    for (let x = qx; x < qx + w; x += 6) walls.push({ x: x + 3, y: qy + 3, r: 5 }, { x: x + 3, y: qy + h - 3, r: 5 });
    for (let y = qy; y < qy + h; y += 6) walls.push({ x: qx + 3, y: y + 3, r: 5 }, { x: qx + w - 3, y: y + 3, r: 5 });
  }
  for (const [qx, qy, what, ci] of U.toys) {
    const P = COLS[ci % 4];
    if (what === 'marble') disc(qx, qy, 6, dd => dd > 5 ? K.ink : dd < 2 ? K.hull : shade(P[0], .7));
    else if (what === 'die') { for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) px(qx + x, qy + y, Math.max(Math.abs(x), Math.abs(y)) > 5 ? K.ink : (x * x + y * y < 3 || ((Math.abs(x) - 3) ** 2 + (Math.abs(y) - 3) ** 2 < 2)) ? K.ink : shade(K.hull, .62)); }
    else if (what === 'stub') { for (let k = 0; k < 16; k++) for (let o = -2; o <= 2; o++) px(qx + k, qy + o + k * .2, k > 12 ? shade(K.wood2, .6) : shade(Math.abs(o) === 2 ? P[1] : P[0], .62)); }
    else if (what === 'sock') { for (let k = 0; k < 22; k++) for (let o = -4; o <= 4; o++) px(qx + k + (k > 15 ? (k - 15) * .5 : 0), qy + o + (k > 15 ? (k - 15) * .9 : 0), shade(Math.abs(o) === 4 ? P[1] : k % 6 < 3 ? P[0] : K.hull, .58)); continue; }
    walls.push({ x: qx + (what === 'stub' ? 8 : 0), y: qy, r: what === 'stub' ? 4 : 6 });
  }
  { const [mx, my] = U.monster; // a fuzzy dark-purple plush monster with horns, it lies there and stares
    disc(mx, my, 22, (dd, dx, dy) => dd > 21 ? K.ink : hash(mx + dx, my + dy, 164) < .25 ? hex('#3a2448') : dx + dy < -10 ? hex('#5a3a70') : hex('#4a2e5e'));
    for (const s of [-1, 1]) { for (let k = 0; k < 8; k++) for (let o = -2; o <= 2; o++) px(mx + s * (10 + k * .6) + o * .3, my - 18 - k, o === 0 ? hex('#e8e0c8') : hex('#b8b098')); }
    disc(mx, my + 8, 6, dd => dd > 5 ? K.ink : hex('#2a1830'));
    walls.push({ x: mx, y: my, r: 21 }); }

  yield;
  // ----- the bed is a picture of its own (toys.js draws it over the cars, it fades away when you come under it): the wooden frame with four posts, the
  // headboard at the wall, the blue duvet with stars and quilting and its folds, the white sheet and the two pillows at the head, the teddy; its
  // sides hang down to the floor in the west and the south, with a gate where the way goes in and one where it comes out (dark, a rim of yellow
  // and black tape: this is the way) -----
  const BX = bx0 - 18, BY = by0, BW2 = bx1 + 30 - BX, BH2 = by1 + BFACE + 2 - BY, bimg = new ImageData(BW2, BH2), bd = bimg.data;
  const bset = (x, y, c) => { x = Math.round(x) - BX; y = Math.round(y) - BY; if (x < 0 || y < 0 || x >= BW2 || y >= BH2) return; const q = (y * BW2 + x) * 4; bd[q] = c[0]; bd[q + 1] = c[1]; bd[q + 2] = c[2]; bd[q + 3] = 255; };
  const bdk = (x, y, k) => { x = Math.round(x) - BX; y = Math.round(y) - BY; if (x < 0 || y < 0 || x >= BW2 || y >= BH2) return; const q = (y * BW2 + x) * 4; if (!bd[q + 3]) return; bd[q] *= k; bd[q + 1] *= k; bd[q + 2] *= k; };
  const sheetX = def.sheet, hazard = (x, y) => ((x + y) % 10 + 10) % 10 < 5 ? K.haz : K.hazD;
  // (a plain function per band of rows: it gets fast after the first calls, a loop inside the generator would stay slow on the first build)
  const bedRows = (ya, yb) => { for (let y = ya; y < yb; y++) for (let x = bx0; x < bx1; x++) {
    const e = Math.min(x - bx0, bx1 - 1 - x, y - by0, by1 - 1 - y);
    let c;
    if (e < 7) c = e < 1 ? K.frameD : e < 3 ? K.frameL : e < 6 ? K.frame : K.frameD; // the wooden frame round the mattress
    else if (x >= sheetX) {
      // the white sheet at the head
      c = vnoise(x / 9, y / 5, sd + 51) > .66 ? K.sheetD : K.sheet;
    } else {
      // the duvet: deep blue, quilted in diamonds, little yellow stars and moons; soft folds run across it; it is folded back at the head
      const u = (x - bx0 + y - by0) % 64, v = (x - bx0 - y + by0 + 6400) % 64, quilt = u === 0 || v === 0, fold = Math.sin((x - bx0) / 23 + Math.sin(y / 61) * 1.6) * .5 + .5;
      c = quilt ? K.duvS : fold > .82 ? K.duv2 : fold < .2 ? K.duv1 : K.duv;
      const cu = Math.floor((x - bx0 + y - by0) / 64), cv = Math.floor((x - bx0 - y + by0 + 6400) / 64), mcx = (cu * 64 + 32 + (cv * 64 + 32) - 6400) / 2 + bx0, mcy = (cu * 64 + 32 - (cv * 64 + 32) + 6400) / 2 + by0;
      const sdx = x - mcx, sdy = y - mcy, sr = Math.abs(sdx) + Math.abs(sdy) * 1.0;
      if (hash(cu, cv, sd + 52) < .5) { if (sr < 5 || (Math.abs(sdx) < 1 && Math.abs(sdy) < 8) || (Math.abs(sdy) < 1 && Math.abs(sdx) < 8)) c = sr < 3 ? K.star : K.starD; }
      else if (Math.hypot(sdx, sdy) < 6 && Math.hypot(sdx - 3, sdy - 2) > 4.5) c = K.moon;
      if (sheetX - x < 18) c = sheetX - x < 4 ? K.duvD : (sheetX - x) % 6 < 1 ? K.duvS : K.duvL; // the folded-back top of the duvet
      if (e < 15) c = shade(c, .78 + .22 * (e - 7) / 8); // the duvet rolls over the edge of the mattress
    }
    // the pillows: big, white, puffy (a seam round them, a dent in the middle, a pink border)
    for (const p of def.pillows) if (inR(p, x, y)) {
      const pe = Math.min(x - p[0], p[2] - 1 - x, y - p[1], p[3] - 1 - y), uu = (x - p[0]) / (p[2] - p[0]) - .5, vv = (y - p[1]) / (p[3] - p[1]) - .5, puff = uu * uu + vv * vv;
      // puffy: bright in the middle, rounder and darker towards its seams, a light top left, a dent in the middle
      const pk = .8 + .2 * Math.min(1, (pe - 5) / 24);
      c = pe < 1 ? K.pilD : pe < 3 ? K.pilS : pe < 6 ? K.pilP : uu + vv < -.66 && pe > 9 ? K.pilL : shade(puff < .015 ? K.pil1 : K.pil, pk);
    }
    bset(x, y, c);
  } };
  for (let y = by0; y < by1; y += 40) { bedRows(y, Math.min(by1, y + 40)); yield; }
  // the sides of the bed hang down to the floor in the south and the west (the duvet over them, in folds)
  for (let y = by1; y < by1 + BFACE; y++) for (let x = bx0; x < bx1; x++) bset(x, y, y - by1 > BFACE - 3 ? K.faceD : x >= sheetX ? (y - by1 < 3 ? K.frameD : K.frame) : Math.sin((x + (y - by1) * .4) / 7) > .55 ? K.faceL : y - by1 < 2 ? K.duvD : K.face);
  for (let y = by0; y < by1 + BFACE; y++) for (let x = bx0 - 14; x < bx0; x++) bset(x, y, x < bx0 - 11 ? K.faceD : Math.sin((y + (bx0 - x) * .4) / 7) > .55 ? K.faceL : bx0 - x < 3 ? K.duvD : K.face);
  // the two gates: black inside, a rim of yellow and black tape
  const gate = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) bset(x, y, [10, 8, 14]); };
  const GW = HALF + 3;
  gate(bx0 - 14, inY - GW, bx0 + 7, inY + GW); gate(outX - GW, by1 - 7, outX + GW, by1 + BFACE);
  for (let q = -GW - 6; q < GW + 6; q++) for (let k = 0; k < 6; k++) {
    if (Math.abs(q + .5) > GW) { for (let a = -14; a < 13; a++) bset(bx0 + a, inY + q, hazard(bx0 + a, inY + q)); for (let a = -13; a < BFACE; a++) bset(outX + q, by1 + a, hazard(outX + q, by1 + a)); }
    bset(bx0 + 7 + k, inY + q, hazard(k, inY + q)); bset(outX + q, by1 - 8 - k, hazard(outX + q, k));
  }
  for (const p of def.pillows) for (let y = p[1] + 3; y < p[3] + 5; y++) for (let x = p[0] + 4; x < p[2] + 5; x++) if (!inR(p, x, y)) bdk(x, y, .78);
  // the headboard at the wall: a tall wooden board with round posts at its ends; posts at the foot too
  for (let y = by0 - 2; y < by1 + BFACE; y++) for (let x = bx1; x < bx1 + 26; x++) {
    const e = Math.min(x - bx1, bx1 + 25 - x, y - by0 + 2, by1 + BFACE - 1 - y);
    bset(x, y, e < 1 ? K.frameD : e < 3 ? K.frameL : (y - by0) % 52 < 4 ? K.frame : (x - bx1) % 8 < 2 ? K.frame : K.post);
  }
  const knob = (cx, cy, rr) => { for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const dd = Math.hypot(dx, dy); if (dd <= rr) bset(cx + dx, cy + dy, dd > rr - 1.2 ? K.frameD : dx + dy < -rr * .5 ? K.frameL : K.post); } };
  for (const [kx, ky, kr] of [[bx1 + 13, by0 + 10, 12], [bx1 + 13, by1 + 2, 12], [bx0 + 4, by0 + 6, 8], [bx0 + 4, by1 + 2, 8]]) knob(kx, ky, kr);
  // the teddy
  const [tdx, tdy] = def.teddy, TB_ = hex('#a8743c'), TBL = hex('#c8945a'), TBD = hex('#7a4e22'), TBM = hex('#e8c89a');
  for (let dy = -26; dy <= 34; dy++) for (let dx = -30; dx <= 34; dx++) if (Math.hypot(dx - 8, (dy - 10) * 1.2) < 28) bdk(tdx + dx, tdy + dy, .8);
  const blob = (cx, cy, rr, c0, c1, c2) => { for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const dd = Math.hypot(dx, dy); if (dd > rr) continue; bset(cx + dx, cy + dy, dd > rr - 1.3 ? c2 : dx + dy < -rr * .4 ? c1 : c0); } };
  blob(tdx - 17, tdy + 22, 8, TB_, TBL, TBD); blob(tdx + 17, tdy + 22, 8, TB_, TBL, TBD);
  blob(tdx, tdy + 12, 19, TB_, TBL, TBD); blob(tdx, tdy + 14, 10, TBM, TBM, TB_);
  blob(tdx - 21, tdy + 5, 7, TB_, TBL, TBD); blob(tdx + 21, tdy + 5, 7, TB_, TBL, TBD);
  blob(tdx - 12, tdy - 21, 7, TB_, TBL, TBD); blob(tdx + 12, tdy - 21, 7, TB_, TBL, TBD);
  blob(tdx, tdy - 10, 15, TB_, TBL, TBD); blob(tdx, tdy - 6, 6, TBM, TBM, TB_);
  for (const s of [-1, 1]) { bset(tdx + s * 6, tdy - 13, [26, 18, 12]); bset(tdx + s * 6, tdy - 14, [26, 18, 12]); bset(tdx + s * 6 - 1, tdy - 14, [255, 255, 255]); }
  bset(tdx, tdy - 8, [40, 26, 16]); bset(tdx + 1, tdy - 8, [40, 26, 16]); bset(tdx - 12, tdy - 21, TBM); bset(tdx + 12, tdy - 21, TBM);
  for (let k = -4; k <= 4; k++) { bset(tdx + k, tdy + 1, k % 2 ? COLS[0][0] : COLS[0][2]); bset(tdx + k, tdy + 2, COLS[0][1]); }
  const bedImg = mk(BW2, BH2); bedImg.getContext('2d').putImageData(bimg, 0, 0);

  yield;
  // ----- the floor: the walls of building blocks across the room (nobody cuts through the middle), the big toys in front of the bed, the town of blocks on its baseplate (houses,
  // towers, the castle), the doll's house and the toy box on the rug, the bookshelf, the window, the door, the drawings, the night light, the
  // dock of the robot vacuum, the sign at the fork -----
  const brick = (x0, y0, w, h, c, studs, top) => {
    const put = top ? setT : px;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const ex = x - x0, ey = y - y0, e = Math.min(ex, w - 1 - ex, ey, h - 1 - ey); put(x, y, e < 1 ? shade(c, .45) : ex < 2 || ey < 2 ? shade(c, 1.22) : ex > w - 3 || ey > h - 3 ? shade(c, .78) : c); }
    if (studs) for (let qy = y0 + 5; qy < y0 + h - 3; qy += 10) for (let qx = x0 + 5; qx < x0 + w - 3; qx += 10) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dy * dy <= 8) put(qx + dx, qy + dy, dx + dy < -1 ? shade(c, 1.3) : dx + dy > 1 ? shade(c, .72) : c);
  };
  def.blockWalls.forEach(([wx0, wy0, wx1, wy1], n) => {
    const across = wx1 - wx0 > wy1 - wy0, len = across ? wx1 - wx0 : wy1 - wy0;
    for (let q = 0, k = n * 60; q < len; q += 20, k++) {
      const c = BLOCKS[(hash(k, 7, sd) * BLOCKS.length) | 0], studs = hash(k, 8, sd) < .5, w = Math.min(20, len - q), x = across ? wx0 + q : wx0 - 9, y = across ? wy0 - 9 : wy0 + q, bw = across ? w : 18, bh = across ? 18 : w;
      shadowRect(x, y, bw, bh, 4, 6, .66); brick(x, y, bw, bh, c, studs, false);
      if (hash(k, 9, sd) < .35) { const c2 = BLOCKS[(hash(k, 10, sd) * BLOCKS.length) | 0]; brick(x + 1, y - 12, Math.min(18, bw - 1), 16, c2, !studs, true); }
      for (let a = 0; a < w; a += 8) walls.push(across ? { x: x + a + 4, y: wy0, r: 10 } : { x: wx0, y: y + a + 4, r: 10 });
    }
  });
  bigToys({ px, dk, setT, shadowRect, shadowDisc, disc, wallsRect, walls, block, brick }, def);
  // the houses of the town: walls of bricks with studs on top, windows on the front (south) face, a flat roof of plates; each one solid
  for (const [qx, qy, w, h, ci] of def.city.houses) {
    const col = BLOCKS[ci % BLOCKS.length];
    shadowRect(qx, qy, w, h + 10, 6, 8, .62);
    brick(qx, qy, w, h, col, true, true);
    for (let y = qy + h; y < qy + h + 10; y++) for (let x = qx; x < qx + w; x++) { const fy = y - qy - h; setT(x, y, fy > 8 ? shade(col, .4) : (x - qx) % 14 > 4 && (x - qx) % 14 < 10 && fy > 2 && fy < 7 ? hex('#bfe8ff') : shade(col, .7)); }
    for (let y = qy + 6; y < qy + h + 6; y += 9) for (let x = qx + 6; x < qx + w - 5; x += 9) walls.push({ x, y, r: 7 });
    block(qx + w / 2, qy + h / 2, Math.max(w, h) / 2 + 6);
  }
  { const [cx0, cy0, cx1, cy1] = def.city.castle;
    shadowRect(cx0, cy0, cx1 - cx0, cy1 - cy0, 6, 8, .62);
    for (let x = cx0; x < cx1; x += 14) for (const y of [cy0, cy1 - 14]) brick(x, y, Math.min(14, cx1 - x), 14, BLOCKS[((x / 14 | 0) + (y > cy0 ? 2 : 0)) % 5], true, true);
    for (let y = cy0 + 14; y < cy1 - 14; y += 14) for (const x of [cx0, cx1 - 14]) brick(x, y, 14, 14, BLOCKS[((y / 14 | 0) + 1) % 5], false, true);
    for (let y = cy0 + 14; y < cy1 - 14; y++) for (let x = cx0 + 14; x < cx1 - 14; x++) setT(x, y, hash(x, y, sd + 50) < .5 ? K.pq1 : K.pq2);
    for (const [qx, qy] of [[cx0 - 5, cy0 - 5], [cx1 - 19, cy0 - 5], [cx0 - 5, cy1 - 19], [cx1 - 19, cy1 - 19]]) { brick(qx, qy - 8, 24, 24, BLOCKS[0], true, true); for (let k = 0; k < 24; k += 7) brick(qx + k, qy - 15, 5, 7, BLOCKS[3], false, true); }
    for (let y = cy0; y <= cy1; y += 8) for (let x = cx0; x <= cx1; x += 8) walls.push({ x, y, r: 7 });
    block((cx0 + cx1) / 2, (cy0 + cy1) / 2, (cx1 - cx0) / 2 + 8); }
  { const [hx, hy, hw, hh] = def.dollhouse;
    shadowRect(hx, hy, hw, hh + 12, 7, 9, .62);
    for (let y = hy; y < hy + hh; y++) for (let x = hx; x < hx + hw; x++) {
      const ey = y - hy, ex = x - hx, top = ey < hh / 2, ridge = Math.abs(ey - hh / 2) < 1.5, e = Math.min(ex, hw - 1 - ex, ey, hh - 1 - ey);
      setT(x, y, e < 1 ? hex('#5a2418') : ridge ? hex('#7a3020') : (ey % 7 === 0 || (ex + (Math.floor(ey / 7) % 2) * 6) % 12 === 0) ? hex('#a8443a') : top ? hex('#e8705a') : hex('#c85a4a'));
    }
    for (let y = hy + hh; y < hy + hh + 12; y++) for (let x = hx; x < hx + hw; x++) { const fy = y - hy - hh; setT(x, y, fy > 10 ? hex('#8a6a50') : (x - hx) % 22 > 6 && (x - hx) % 22 < 15 && fy > 2 && fy < 9 ? hex('#bfe8ff') : hex('#f4e4c8')); }
    for (let y = hy + 6; y < hy + 20; y++) for (let x = hx + hw - 24; x < hx + hw - 12; x++) setT(x, y, y < hy + 9 ? hex('#3a2a2a') : hex('#d8c8b0'));
    wallsRect(hx, hy, hw, hh + 10, 9); }
  { const [qx, qy, bw, bh] = def.toybox; shadowRect(qx, qy, bw, bh + 10, 6, 8, .64);
    for (let y = qy; y < qy + bh; y++) for (let x = qx; x < qx + bw; x++) { const e = Math.min(x - qx, qx + bw - 1 - x, y - qy, qy + bh - 1 - y); setT(x, y, e < 1 ? K.woodFD : e < 5 ? K.woodF : (x - qx) % 14 === 0 ? K.woodG : K.wood1); }
    for (let y = qy + bh; y < qy + bh + 10; y++) for (let x = qx; x < qx + bw; x++) setT(x, y, y - qy - bh > 8 ? K.woodFD : K.woodF);
    for (const [ax, ay, ar, ci] of [[qx + 16, qy + 16, 9, 0], [qx + 38, qy + 26, 7, 2], [qx + 56, qy + 14, 8, 1]]) disc(ax, ay, ar, (dd, dx, dy) => dd > ar - 1.2 ? COLS[ci][1] : dx + dy < -2 ? COLS[ci][2] : COLS[ci][0], setT);
    wallsRect(qx, qy, bw, bh + 8, 8); }
  { const [s0, s1] = def.shelf; // the bookshelf against the wall: books standing in a row, the board in front
    shadowRect(s0, 18, s1 - s0, 40, 4, 8, .7);
    for (let x = s0; x < s1; x++) for (let y = 18; y < 58; y++) setT(x, y, y > 54 ? K.woodFD : y > 50 ? K.woodF : K.woodFD);
    for (let x = s0 + 3, k = 0; x < s1 - 8; k++) { const w = 6 + (hash(k, 11, sd) * 6 | 0), hh = 18 + (hash(k, 12, sd) * 12 | 0), B = BOOKS[k % BOOKS.length]; for (let y = 50 - hh; y < 50; y++) for (let q = 0; q < w; q++) setT(x + q, y, q === 0 || y === 50 - hh ? B[1] : Math.abs(y - 50 + hh * .6) < 1 ? K.pages : B[0]); x += w + 1; }
    for (let x = s0 + 6; x < s1; x += 10) walls.push({ x, y: 38, r: 12 }); }
  { const [w0, w1] = def.window; // the window in the wall: the sky, the cross bars, curtains at both sides (they sway, see toys.js)
    for (let x = w0; x < w1; x++) for (let y = 0; y < 15; y++) px(x, y, y < 2 || y > 12 || (x - w0) % 60 < 3 || x > w1 - 3 ? hex('#f4f4f4') : y < 7 ? hex('#cfe8ff') : hex('#9ccaf0')); }
  { const [d0, d1] = def.door; // the door in the bottom wall: a white door, a gap of light under it (in the dark, see toys.js)
    for (let x = d0; x < d1; x++) for (let y = MH - 24; y < MH; y++) px(x, y, y < MH - 20 ? hex('#8a7a60') : x - d0 < 3 || d1 - x < 4 ? hex('#c8c0b0') : (x - d0) % 40 < 2 ? hex('#d8d0c0') : hex('#f4f0e8'));
    disc(d1 - 16, MH - 10, 3, dd => dd > 2 ? hex('#8a6a20') : hex('#f0c040')); }
  for (const [dx0, w, h, ci] of def.drawings) { // the kids' drawings on the wall (a house, a car, a sun)
    for (let y = 1; y < 1 + h; y++) for (let x = dx0; x < dx0 + w; x++) px(x, y, x === dx0 || x === dx0 + w - 1 || y === h ? K.paperE : K.paper);
    disc(dx0 + 6, 5, 2, () => COLS[2][0]); for (let k = 0; k < w - 10; k++) px(dx0 + 5 + k, h - 3 + Math.sin(k / 2) * .8, COLS[(ci + 3) % 4][0]);
    for (let k = 0; k < 8; k++) { px(dx0 + w / 2 - 4 + k, h - 6, COLS[ci][0]); px(dx0 + w / 2 - 3 + k * .7, h - 9 + Math.abs(k - 4) * .5, COLS[ci][1]); }
    px(dx0 + w / 2, 1, hex('#e84a4a')); }
  { const [nlx, nly] = def.nightlight; disc(nlx, nly, 7, (dd, dx, dy) => dd > 6 ? hex('#b89a40') : Math.hypot(dx - 3, dy - 2) > 4.5 ? hex('#ffe9a0') : null); }
  { const [qx, qy] = def.robot.dock; // the dock of the robot vacuum at the wall
    for (let y = qy - 24; y <= qy + 24; y++) for (let x = qx - 12; x <= qx + 12; x++) { const e = Math.min(x - qx + 12, qx + 12 - x, y - qy + 24, qy + 24 - y); px(x, y, e < 1 ? K.dark : e < 3 ? K.hullD : x > qx + 7 && Math.abs(y - qy) < 7 ? hex('#c8a83a') : K.hull); }
    shadowRect(qx - 12, qy - 24, 25, 49, 3, 4, .76);
    walls.push({ x: qx - 4, y: qy - 14, r: 9 }, { x: qx - 4, y: qy, r: 9 }, { x: qx - 4, y: qy + 14, r: 9 }); }
  { const [qx, qy] = def.sign; // the sign before the bed: a post, a board with a bed, a car under it and an arrow
    shadowRect(qx - 2, qy, 5, 20, 3, 3, .7);
    for (let y = qy - 4; y < qy + 20; y++) { setT(qx, y, K.woodFD); setT(qx + 1, y, K.woodF); }
    const at = (x, y, w, h, c) => { for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) setT(qx - 30 + x + a, qy - 34 + y + b, c); }, W = K.pilL, B = hex('#2a5aa8');
    at(0, 0, 62, 34, K.ink); at(1, 1, 60, 32, W); at(3, 3, 56, 28, B);
    at(7, 6, 3, 21, W); at(34, 10, 3, 17, W); at(10, 12, 24, 3, W); at(11, 8, 7, 4, W); at(18, 9, 16, 3, hex('#8fc0ff')); // the bed from the side
    at(14, 21, 13, 4, K.haz); at(17, 18, 7, 3, K.haz); at(15, 25, 3, 2, K.ink); at(23, 25, 3, 2, K.ink); // the car under it
    at(41, 17, 9, 3, W); for (let k = 0; k < 6; k++) at(50 + k, 18 - (5 - k), 1, 2 * (5 - k) + 1, W);
    walls.push({ x: qx, y: qy + 16, r: 4 }); }

  yield;
  // ----- little things on the floor: the tubs of plasticine at their patches (solid), a ball, the rubber duck, socks, puzzle pieces -----
  for (const [qx, qy, , ci] of def.knete) {
    const a = Math.atan2(qy - path[nearestIdx(path, qx, qy)].y, qx - path[nearestIdx(path, qx, qy)].x), ox = qx + Math.cos(a) * 26, oy = qy + Math.sin(a) * 26, P = COLS[ci];
    if (kind[Math.round(oy) * MW + Math.round(ox)] === KD.BED) continue;
    shadowDisc(ox, oy, 9, 3, 4);
    disc(ox, oy, 9, (dd, dx, dy) => dd > 8 ? K.dark : dd > 6.5 ? K.hull : vnoise(dx / 2 + ox, dy / 2, 52) > .6 ? P[2] : P[0]);
    walls.push({ x: ox, y: oy, r: 9 });
  }
  { const [qx, qy, qr] = def.ball; shadowDisc(qx, qy, qr, 5, 6);
    disc(qx, qy, qr, (dd, dx, dy) => { const a = Math.atan2(dy, dx); return dd > qr - 1.2 ? K.dark : dd < qr * .3 && dx + dy < 0 ? [255, 255, 255] : COLS[(((a + Math.PI) / (Math.PI / 2)) | 0) % 4][dx + dy < 0 ? 0 : 1]; }, setT);
    walls.push({ x: qx, y: qy, r: qr - 1 }); }
  { const [qx, qy] = def.duck, Y = COLS[2];
    for (let dy = -7; dy <= 7; dy++) for (let dx = -9; dx <= 9; dx++) if ((dx / 9) ** 2 + (dy / 7) ** 2 <= 1) setT(qx + dx, qy + dy, (dx / 9) ** 2 + (dy / 7) ** 2 > .8 ? Y[1] : Y[0]);
    disc(qx + 7, qy - 7, 5, dd => dd > 4 ? Y[1] : Y[2], setT);
    setT(qx + 12, qy - 7, hex('#f08a2a')); setT(qx + 13, qy - 7, hex('#f08a2a')); setT(qx + 8, qy - 8, K.dark);
    walls.push({ x: qx, y: qy, r: 8 }); }
  for (const [qx, qy, ci] of def.socks) for (let k = 0; k < 22; k++) for (let o = -4; o <= 4; o++) px(qx + k + (k > 15 ? (k - 15) * .5 : 0), qy + o + (k > 15 ? (k - 15) * .9 : 0), Math.abs(o) === 4 ? shade(COLS[ci][0], .7) : k % 6 < 3 ? COLS[ci][0] : K.hull);
  for (const [qx, qy, ci] of def.puzzle) for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
    const inBox = Math.abs(dx) <= 6 && Math.abs(dy) <= 6, knb = Math.hypot(dx - 7, dy) <= 3 || Math.hypot(dx, dy + 7) <= 3; if (!inBox && !knb) continue;
    px(qx + dx, qy + dy, mixC(Math.abs(dx) === 6 || Math.abs(dy) === 6 ? COLS[ci][1] : COLS[ci][0], [200, 160, 110], .35)); // (flat and pale: you drive over them)
  }

  yield;
  // ----- the toy car wash in its bay: foam lies along both sides, blue posts, a blue and white portal (the brushes turn, see toys.js), its big sign -----
  const W = def.bay, wpts = RT.ways[0].P, wm = wpts[wpts.length >> 1], wq = wpts[Math.min(wpts.length - 1, (wpts.length >> 1) + 2)], wtg = { x: wq.x - wm.x, y: wq.y - wm.y }, wl = Math.hypot(wtg.x, wtg.y) || 1;
  wtg.x /= wl; wtg.y /= wl; const wnm = { x: -wtg.y, y: wtg.x };
  for (let y = Math.floor(wm.y - 40); y <= wm.y + 40; y++) for (let x = Math.floor(wm.x - 40); x <= wm.x + 40; x++) {
    const a = (x + .5 - wm.x) * wtg.x + (y + .5 - wm.y) * wtg.y, c = (x + .5 - wm.x) * wnm.x + (y + .5 - wm.y) * wnm.y, j = y * MW + x;
    if (RT.wayM[j] === WAY.BAY && Math.abs(a) < 26) { washMask[j] = 1; const foam = Math.abs(c) - W.half + 4 + 6 * vnoise(x * .16, y * .16, 165); if (foam > 0) set(j, foam < 1.2 ? hex('#a8cfe8') : vnoise(x * .5, y * .5, 166) > .6 ? hex('#dff0fb') : [255, 255, 255]); }
    if (Math.abs(a) < 3 && Math.abs(c) <= W.half + 9) setT(x, y, Math.abs(a) > 2 ? hex('#1b4a9a') : ((Math.floor(c + 100) >> 2) & 1) ? hex('#ffffff') : hex('#3c9ae8'));
    if (Math.abs(c) > W.half + 2 && Math.abs(c) <= W.half + 9 && Math.abs(a) < 6) setT(x, y, Math.abs(c) > W.half + 7 || Math.abs(a) > 4.5 ? hex('#1b4a9a') : hex('#5ab4f4'));
  }
  washBoard(setT, dk, def.washBoard);
  for (const s of [-1, 1]) for (let q = -4; q <= 4; q += 4) walls.push({ x: wm.x + wnm.x * s * (W.half + 6) + wtg.x * q, y: wm.y + wnm.y * s * (W.half + 6) + wtg.y * q, r: 4 });

  yield;
  // ----- the bed: its frame is solid except where the way goes in and out; the walls of the room are solid -----
  for (let x = bx0; x <= bx1; x += 8) if (Math.abs(x - outX) > HALF + 14) walls.push({ x, y: by1 + BFACE - 6, r: 6 });
  for (let y = by0; y <= by1 + BFACE; y += 8) if (Math.abs(y - inY) > HALF + 14) walls.push({ x: bx0 - 4, y, r: 6 });
  for (let y = by0; y <= by1 + BFACE; y += 8) walls.push({ x: bx1 + 6, y, r: 6 });
  for (let x = 24; x <= MW - 24; x += 8) walls.push({ x, y: 14, r: 6 }, { x, y: MH - 14, r: 6 });
  for (let y = 24; y <= MH - 24; y += 8) walls.push({ x: 14, y, r: 6 }, { x: MW - 14, y, r: 6 });

  const ix = (x, y) => nearestIdx(path, x, y);
  return { alt: RT.alt, kind, wayM: RT.wayM, ways: RT.ways, inI: ix(bx0, inY), outI: ix(outX, by1), bed: def.bed, bedImg, bedAt: [BX, BY], gates: [[bx0, inY], [outX, by1]], underLights: U.lights, monster: U.monster, slats: U.slats,
    cross, train: def.train, station: def.station, robot: def.robot, domino: def.domino, marble: def.marble, wind: def.wind,
    projector: def.projector, nightlight: def.nightlight, window: def.window, door: def.door, knete: def.knete, kneteUnder,
    wash: { x: wm.x, y: wm.y, tg: wtg, nm: wnm, half: W.half } };
}

// the big toys on the floor in front of the bed (all solid, all with a shadow): the xylophone, the toy chest, the laundry basket, the toy garage, the glass jar
// of marbles, drums, spinning tops, stacking rings, piles of books, single bricks, the night table with the star projector
function bigToys(tools, def) {
  const { px, dk, setT, shadowRect, shadowDisc, disc, wallsRect, walls, block, brick } = tools;
  const rect = (x0, y0, w, h, f) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y, Math.min(x, w - 1 - x, y, h - 1 - y)); if (c) setT(x0 + x, y0 + y, c); } };
  const round = (x, y, rr) => { walls.push({ x, y, r: rr }); block(x, y, rr + 3); };
  { // the xylophone: two wooden rails, bars in the colours of the rainbow that get shorter, two mallets on it
    const [x0, y0, w, h] = def.xylo, RB = ['#e84a4a', '#f08a2a', '#f2c230', '#8ac83a', '#40b050', '#3ab0a0', '#3c78e0', '#5a5ad8', '#9a5ad0', '#e85aa0'].map(hex), n = 14, bw = w / n;
    for (let q = 0; q < n; q++) {
      const bh = h * (1 - .42 * q / (n - 1)), by = y0 + (h - bh) / 2, bx = x0 + q * bw + 2;
      shadowRect(Math.round(bx), Math.round(by), Math.round(bw - 4), Math.round(bh), 5, 7, .62);
    }
    for (const s of [-1, 1]) for (let x = 0; x < w; x++) { const y = y0 + h / 2 + s * h * (.3 - .13 * x / w); for (let k = -3; k <= 3; k++) setT(x0 + x, y + k, Math.abs(k) === 3 ? K.woodFD : k < 0 ? K.wood2 : K.woodF); }
    for (let q = 0; q < n; q++) {
      const bh = Math.round(h * (1 - .42 * q / (n - 1))), by = Math.round(y0 + (h - bh) / 2), bx = Math.round(x0 + q * bw + 2), c = RB[q % RB.length], W2 = Math.round(bw - 4);
      rect(bx, by, W2, bh, (x, y, e) => e < 1 ? shade(c, .4) : x < 4 ? shade(c, 1.3) : x > W2 - 4 || y > bh - 4 ? shade(c, .75) : Math.hypot(x - W2 / 2, y - bh * .2) < 2 || Math.hypot(x - W2 / 2, y - bh * .8) < 2 ? K.hull : c);
      wallsRect(bx, by, W2, bh, 6);
    }
    for (const [mx, my, a, ci] of [[x0 + w * .3, y0 + h * .62, -.35, 0], [x0 + w * .62, y0 + h * .3, .3, 1]]) {
      for (let k = 0; k < 74; k++) for (let o = -1; o <= 1; o++) { setT(mx + Math.cos(a) * k - Math.sin(a) * o, my + Math.sin(a) * k + Math.cos(a) * o, o > 0 ? K.woodF : K.wood2); }
      disc(Math.round(mx), Math.round(my), 7, (dd, dx, dy) => dd > 6 ? K.ink : dx + dy < -3 ? COLS[ci][2] : COLS[ci][0], setT);
    }
  }
  { // the toy chest: a wooden box with its lid open, toys look out
    const [x0, y0, w, h] = def.chest; shadowRect(x0, y0, w, h, 6, 8, .62);
    rect(x0, y0, w, h, (x, y, e) => e < 1 ? K.ink : y > h - 14 ? (y > h - 3 ? K.woodFD : x % 26 < 2 ? K.woodFD : K.woodF) : e < 6 ? (e < 2 ? K.wood2 : K.woodF) : hex('#4a2e18'));
    for (const [ax, ay, ar, ci] of [[.2, .4, 13, 0], [.42, .28, 11, 1], [.62, .46, 14, 2], [.84, .3, 10, 3]]) disc(Math.round(x0 + w * ax), Math.round(y0 + h * ay), ar, (dd, dx, dy) => dd > ar - 1.4 ? COLS[ci][1] : Math.abs(dx - dy) < 2 ? K.hull : dx + dy < -4 ? COLS[ci][2] : COLS[ci][0], setT);
    wallsRect(x0, y0, w, h, 8);
  }
  { // the laundry basket: woven, shirts and socks in it
    const [x, y, rr] = def.basket; shadowDisc(x, y, rr, 6, 8);
    disc(x, y, rr, (dd, dx, dy) => { const a = Math.atan2(dy, dx); return dd > rr - 1.4 ? K.ink : dd > rr - 9 ? (((a * 14 + 100) | 0) + (dd / 3 | 0)) % 2 ? K.wood1 : K.woodF : (Math.sin(dx / 7 + 1) + Math.sin((dx + dy) / 9) > .5) ? hex('#f4f4f0') : Math.sin(dy / 6) > .1 ? hex('#7ab0e8') : hex('#e88aa8'); }, setT);
    round(x, y, rr);
  }
  { // the toy garage: a grey parking deck with bays and little cars, a landing pad, the ramp at its side, the front with gates
    const [x0, y0, w, h] = def.garage, G0 = hex('#8a909c'), G1 = hex('#7c828e'), LN = hex('#f4f4ee'); shadowRect(x0, y0, w, h, 7, 9, .6);
    rect(x0, y0, w, h, (x, y, e) => {
      if (y > h - 18) return y > h - 2 || y === h - 18 ? K.ink : (x % 34) > 6 && (x % 34) < 28 && y > h - 14 ? (y % 3 ? hex('#3a4252') : hex('#5a6478')) : hex('#e84a4a');
      if (e < 1) return K.ink; if (e < 4) return hex('#e84a4a');
      if (Math.hypot(x - w + 32, y - 28) < 20) { const d = Math.hypot(x - w + 32, y - 28), ax = Math.abs(x - w + 32), ay = Math.abs(y - 28); return d > 17 || (ax > 5 && ax < 9 && ay < 10) || (ay < 2 && ax < 9) ? K.haz : hex('#3a72c8'); }
      if (x < w - 58 && (y < 22 || y > 40) && x % 18 === 6) return LN;
      if (x < w - 58 && Math.abs(y - 31) < 1 && x % 12 < 6) return LN;
      return (x + y) % 7 ? G0 : G1;
    });
    for (const [cx, cy, ci] of [[9, 6, 1], [45, 6, 2], [63, 6, 0], [27, 43, 3], [63, 43, 1]]) rect(x0 + cx + 1, y0 + cy, 11, 16, (x, y, e) => e < 1 ? K.ink : y > 3 && y < 7 ? hex('#bfe8ff') : COLS[ci][0]);
    wallsRect(x0, y0, w, h, 8);
  }
  { // the glass jar lying on its side, full of marbles, its mouth points at the way (they roll out of it, see toys.js)
    const [x0, y0, w, h] = def.jar; shadowRect(x0 + 4, y0, w - 4, h, 4, 6, .74);
    rect(x0, y0, w, h, (x, y, e) => {
      const neck = x < 9; if (neck && (y < 4 || y > h - 5)) return null;
      const m = hash((x / 7) | 0, (y / 7) | 0, 168), dx = x % 7 - 3, dy = y % 7 - 3;
      return e < 1 || (neck && (y < 5 || y > h - 6)) ? hex('#3a5a70') : x < 3 ? hex('#5a8aa8') : neck ? hex('#9cc8dc') : y < 5 ? hex('#ffffff') : dx * dx + dy * dy < 9 ? (dx + dy < -2 ? COLS[(m * 4) | 0][2] : COLS[(m * 4) | 0][0]) : hex('#a8d4e4');
    });
    wallsRect(x0 + 8, y0, w - 8, h, 7);
  }
  for (const [x, y, rr, ci] of def.drums) { // drums: a white skin, a coloured rim with a zigzag, two sticks
    shadowDisc(x, y, rr, 5, 7);
    disc(x, y, rr, (dd, dx, dy) => { const a = Math.atan2(dy, dx) * 8 / Math.PI + 16; return dd > rr - 1.3 ? K.ink : dd > rr - 6 ? (Math.abs(a - Math.round(a)) * 9 < dd - rr + 6 ? K.haz : COLS[ci][0]) : dd > rr - 7 ? COLS[ci][1] : dx + dy < -rr * .6 ? K.pilL : K.sheet; }, setT);
    for (const s of [-1, 1]) for (let k = -10; k < 10; k++) { setT(x + k, y + s * (3 + k * .25), K.woodF); setT(x + k, y + s * (3 + k * .25) + 1, K.woodFD); }
    round(x, y, rr);
  }
  for (const [x, y, rr] of def.tops) { // spinning tops: coloured rings, a knob in the middle
    shadowDisc(x, y, rr, 4, 6);
    disc(x, y, rr, (dd, dx, dy) => dd > rr - 1.2 ? K.ink : dd < 3 ? K.wood2 : dd < 4.5 ? K.woodFD : dx + dy < -rr * .7 ? COLS[((dd / 4) | 0) % 4][2] : COLS[((dd / 4) | 0) % 4][0], setT);
    round(x, y, rr);
  }
  for (const [x, y, rr] of def.rings) { // stacking rings seen from above: thick rings, each one smaller and higher
    shadowDisc(x, y, rr, 6, 8);
    disc(x, y, rr, (dd, dx, dy) => { const st = rr / 4.4, q = Math.min(3, ((rr - dd) / st) | 0), v = ((rr - dd) / st) % 1, P = COLS[(q + 1) % 4]; return dd < 5 ? (dd > 4 ? K.ink : K.wood2) : v < .14 ? K.ink : v < .5 ? (dx + dy < 0 ? P[2] : P[0]) : dx + dy < 0 ? P[0] : P[1]; }, setT);
    round(x, y, rr);
  }
  for (const [x0, y0, w, h, ci] of def.books) { // piles of picture books
    shadowRect(x0, y0, w, h, 5, 7, .66);
    rect(x0, y0, w, h, (x, y, e) => { const B = BOOKS[ci % 5]; return e < 1 ? K.ink : y > h - 9 ? (y % 3 ? K.pages : K.pagesD) : x < 7 ? B[1] : Math.hypot(x - w / 2, (y - h / 2 + 4) * 1.3) < h * .26 ? COLS[(ci + 2) % 4][2] : e < 3 ? shade(B[0], 1.2) : B[0]; });
    wallsRect(x0, y0, w, h, 7);
  }
  for (const [x, y, w, h, ci] of def.bricks) { shadowRect(x, y, w, h, 4, 6, .66); brick(x, y, w, h, BLOCKS[ci], true, true); wallsRect(x, y, w, h, 6); }
  for (const [x, y, ci] of def.slippers) for (const s of [-1, 1]) { // a pair of slippers (flat and soft: you drive over them)
    for (let dy = -9; dy <= 9; dy++) for (let dx = -22; dx <= 22; dx++) { const e = (dx / 22) ** 2 + (dy / (dx > 4 ? 9 : 7.5)) ** 2; if (e > 1) continue; px(x + dx, y + s * 12 + dy, mixC(e > .8 ? COLS[ci][1] : dx > 2 ? COLS[ci][0] : K.sheetD, [200, 160, 110], .3)); }
    for (let dx = -20; dx <= 22; dx++) dk(x + dx + 2, y + s * 12 + 10, .85);
  }
  { // the night table beside the head of the bed, on it the star projector (its light: toys.js)
    const [x0, y0, w, h] = def.nightTable, [qx, qy] = def.projector; shadowRect(x0, y0, w, h + 10, 5, 7, .62);
    rect(x0, y0, w, h + 10, (x, y, e) => e < 1 ? K.ink : y >= h ? (Math.hypot(x - w / 2, y - h - 5) < 2.5 ? K.haz : K.woodF) : e < 3 ? K.wood2 : y % 12 === 0 ? K.woodG : K.wood1);
    shadowDisc(qx, qy, 13, 2, 3, .78);
    disc(qx, qy, 13, (dd, dx, dy) => dd > 12 ? K.dark : hash(dx + 20, dy + 20, 51) < .1 ? hex('#ffe9a0') : dx + dy < -8 ? hex('#3a4aa0') : hex('#24306e'), setT);
    wallsRect(x0, y0, w, h + 10, 8);
  }
}

// the big sign of the car wash, leaning at the wall behind the bay: a car under a shower head, drops, foam below it (no text)
function washBoard(put, dk, [x0, y0, w, h]) {
  const W = [255, 255, 255], B = hex('#2f86dc'), D = hex('#1b4a9a'), L = hex('#bfe4ff'), R = hex('#e84a4a'), I = K.ink;
  for (let y = y0 + 3; y < y0 + h + 3; y++) for (let x = x0 + 4; x < x0 + w + 4; x++) dk(x, y, .7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, w - 1 - x, y, h - 1 - y); put(x0 + x, y0 + y, e < 1 ? I : e < 3 ? W : e < 4 ? D : B); }
  const box = (x, y, bw, bh, c) => { for (let q = 0; q < bh; q++) for (let p = 0; p < bw; p++) put(x0 + x + p, y0 + y + q, c); };
  const m = w >> 1;
  box(m - 1, 4, 3, 4, L); box(m - 13, 7, 27, 3, I); box(m - 12, 7, 25, 2, W); // the shower head on its pipe
  box(m - 17, 21, 35, 8, I); box(m - 16, 22, 33, 6, R); box(m - 9, 16, 19, 6, I); box(m - 8, 17, 8, 5, L); box(m + 1, 17, 8, 5, L); // the car from the side
  for (const s of [-10, 10]) { box(m + s - 3, 26, 7, 6, I); box(m + s - 1, 28, 3, 2, W); }
  const drop = (x, y) => { box(x, y, 1, 1, W); box(x - 1, y + 1, 3, 2, W); box(x - 2, y + 3, 5, 3, W); box(x - 1, y + 6, 3, 1, W); box(x - 1, y + 4, 1, 1, L); };
  for (const [x, y] of [[10, 7], [22, 14], [11, 20], [w - 11, 7], [w - 23, 14], [w - 12, 20]]) drop(x, y);
  for (const x of [m - 11, m - 4, m + 4, m + 11]) box(x, 11, 1, 3, W);
  for (let x = 5; x < w - 5; x++) { const t = 3 + Math.round(Math.abs(Math.sin(x * .42)) * 3); box(x, h - 4 - t, 1, t, W); } // foam along the bottom
}

// which of the patches of plasticine ([x, y, ...]) is nearest
function nearestKnete(L, x, y) { let b = 0, bd = 1e12; for (let k = 0; k < L.length; k++) { const dd = (L[k][0] - x) ** 2 + (L[k][1] - y) ** 2; if (dd < bd) { bd = dd; b = k; } } return b; }
