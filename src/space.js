import { G } from './g.js';
import { SFX } from './audio.js';
import { HALF, LAPS, SS, TAU, VH, VW, angDiff, clamp, ctx, hash, rotIndex, smooth, vnoise } from './core.js';
import { R1, disc, ell, swirl } from './gfx.js';
import { warnAt } from './kit.js';
import { addP } from './particles.js';
import { cam } from './state.js';
import { RING, KD, ringInner } from './spacemap.js';
import { fallCar, inView, near } from './trackfx.js';
import { bctx, snap } from './undo.js';

// ---------- Weltall Rev 3 while racing (plaene/WELTALL_REV2.md, "Nacharbeit") ----------
// Always: the platforms and the ring are weightless (little grip, the cars steer with small thruster puffs), next to them is nothing: a car that gets
// there drifts off and turns, after a moment the tractor beam of the station brings it back. The planet pulls every car near it and swings the cars on
// its ring along (RINGUP): the ring is the shorter and the faster way, arrows of light run along it, and whoever leaves it at its end gets the swing-by
// (a boost, the bigger the further in he was; a glittering trail, no text). The wormhole: a gate on a platform of its own beside the asteroid field; it
// opens and closes in a steady rhythm (GATE, lamps count down), whoever drives into it open is sucked in, flies through the tunnel for half a second and
// comes out of the turquoise mouth on the moon, as fast and in the same direction. The jump over the big crater flies long and slow (little gravity,
// trackfx.js `g`). The decontamination hall blows the dust off.
// Event "asteroiden", the story of the race: a shower of meteorites. At fixed places (def.impacts, two or three per lap, the second lap one and the black hole) one strikes right in front of the player:
// 1.9 s before, a red ring with a growing shadow on the ground, a warning triangle, a whistle; then the fireball falls, a flash, and moon dust spreads
// from the new crater over the road and stays for the rest of the race (terrain 2): through the dust (short, slow, the car gets silver) or round it.
// In between single asteroids fly across the platforms and the moon, most of them close in front of the player (a dashed line on the ground, a red arrow
// at the edge of the screen, a radar beep); in the last lap swarms of three. A big one breaks in two when it hits.
// Event "schwarzesloch": in lap 2, when the player comes to the asteroid field, the stars above it bend, a warning triangle points there, the song
// rolls; 2.5 s later the black hole opens at the top edge of the field, tears a piece out of the upper lane (terrain 0) and swallows it. It pulls only
// within its reach (300 px, in the last lap 360 and the platforms at that edge flash red), swallows asteroids and drinks the dust of the field in long
// threads; a car that drifts off near it spirals in before the beam gets it.

const PULL = { g: 55, ref: 170, reach: 300, max: 220 }, HOLE = { pre: 2.5, open: 1.6, r: 20, max: 130, k: 7500, bite: 50, from: 150 }, WARP = { r: 15, cool: 1.2, fly: .55 };
const RINGUP = 60, GATE = { per: 8, open: 5.2, warn: 1.4 }, IMP = { warn: 1.9, from: 205, r: 36, grow: 1.1 };
const AST = { warn: 1.9, speed: 150, small: 8, big: 13, gap: [[7, 3], [5, 3], [5, 3]] }, SWING = { in: 205, span: 45 }, VOID_T = .12;
// the stars far away: how many, how much they move with the map, colour
const STARS = [[46, .25, '#5a6090'], [30, .45, '#a8b0e0'], [16, .65, '#ffffff']];
const leadLap = () => G.cars.reduce((m, c) => Math.max(m, c.lap || 1), 1);
const lastLead = () => leadLap() >= LAPS;

function initSpace(T) {
  const ev = T.ev, S = T.space, N = T.N;
  ev.spAsts = []; ev.spAstOn = false; ev.spAstN = 0; ev.spAstNext = 5; ev.spHoleOn = false; ev.spHole = null; ev.spHolePre = null; ev.spHumT = 0; ev.spImpOn = false; ev.spImps = []; ev.spImpT = 0; ev.obst = [];
  // asteroids only fly over the open platforms, the edge of the asteroid field and the moon (not into the station, the tube, the wormhole or the hole)
  if (!S.astIdx) {
    S.astIdx = [];
    const [hx, hy] = S.hole, R = S.holeR[1] + 50;
    for (let i = 0; i < N; i += 2) {
      const p = T.path[i], kd = S.kind[(p.y | 0) * T.W + (p.x | 0)];
      if (kd === KD.deck || kd === KD.tube || Math.hypot(p.x - hx, p.y - hy) < R) continue;
      const w = Math.abs(i - S.portals.ia); if (Math.min(w, N - w) < 30) continue;
      S.astIdx.push(i);
    }
    S.rockObst = T.space.chunks.map(c => ({ x: c.x, y: c.y, r: c.r + 2 }));
    for (const [x, y, r] of S.rocks) S.rockObst.push({ x, y, r: r + 4 });
    S.ringLines = {};
  }
}

function initAsteroids(T) { T.ev.spAstOn = true; T.ev.spImpOn = true; T.ev.spImps = T.space.impacts.map((I, k) => ({ ...I, k, i: nearestOf(T, I.x, I.y), t: -1, done: false })); }
function nearestOf(T, x, y) { let b = 0, bd = 1e9; for (let i = 0; i < T.N; i++) { const d = (T.path[i].x - x) ** 2 + (T.path[i].y - y) ** 2; if (d < bd) { bd = d; b = i; } } return b; }
function initHole(T) { T.ev.spHoleOn = true; }

// the reach of the black hole now (0 = closed)
function holeReach(T) { const h = T.ev.spHole; return h ? T.space.holeR[lastLead() ? 1 : 0] * Math.min(1, h.t / HOLE.open) : 0; }

// ======================================================= always: gravity, the wormhole

function spaceUpdate(T, dt) {
  const ev = T.ev, S = T.space, P = S.portals, ia = P.ia, PL = S.planet, reach = holeReach(T), [hx, hy] = S.hole;
  for (const c of G.cars) {
    if (c.fall > 0 || c.spWarp) continue;
    c.warpT = Math.max(0, (c.warpT || 0) - dt);
    // the planet: the closer, the harder it pulls (inside the ring about as hard as a fast car needs to fly round it); the atmosphere glows
    const dx = PL.x - c.x, dy = PL.y - c.y, d = Math.hypot(dx, dy);
    if (d < PULL.reach && d > 20) {
      const g = Math.min(PULL.max, PULL.g * (PULL.ref / d) ** 2); c.vx += dx / d * g * dt; c.vy += dy / d * g * dt;
      if (d < PL.r + 22 && Math.random() < dt * 30 && near(c.x, c.y) < 300) addP({ t: 'glit', x: c.x + (Math.random() - .5) * 14, y: c.y + (Math.random() - .5) * 14, life: .5, ml: .5, col: '#ffb070' });
    }
    // the ring swings the cars along with it, the further in the more
    if (c.surf === RING && c.z <= 0) { const k = clamp((SWING.in + 12 - d) / 50, 0, 1) * RINGUP; c.vx += dy / d * k * dt; c.vy -= dx / d * k * dt; }
    // the black hole: only within its reach, harder near it
    if (reach > 0) {
      const ex = hx - c.x, ey = hy - c.y, hd = Math.hypot(ex, ey) || 1;
      if (hd < reach) { const g = Math.min(HOLE.max, HOLE.k / hd) * (1 - (hd / reach) ** 4); c.vx += ex / hd * g * dt; c.vy += ey / hd * g * dt; }
    }
    // into the wormhole while its gate is open: a flight through the tunnel (warpFly), out of the other mouth as fast and in the same direction
    if (c.z <= 0 && c.warpT <= 0 && gateOpen(ev.t) && Math.hypot(c.x - P.a.x, c.y - P.a.y) < WARP.r) {
      const tg = T.tan[ia]; if (c.vx * tg.x + c.vy * tg.y < 20) continue;
      for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; addP({ t: 'warp', x: P.a.x + Math.cos(a) * 26, y: P.a.y + Math.sin(a) * 26, vx: -Math.cos(a) * 60, vy: -Math.sin(a) * 60, life: .4, ml: .4, col: k % 2 ? '#c46bff' : '#ffffff' }); }
      c.spWarp = { t: 0, x: c.x, y: c.y }; c.z = 1; c.vz = 0; c.stun = 0; c.spWay = null; c.warpTry = false;
      if (!c.ai || near(c.x, c.y) < 300) SFX.warp(c.ai ? .4 : 1);
    }
  }
  // the decontamination bay breathes white mist from its nozzles (you see it coming)
  if (Math.random() < dt * 12) { const z = S.nozzles[(Math.random() * S.nozzles.length) | 0]; if (z && inView(z.x, z.y, 60)) addP({ t: 'mist', x: z.x + (Math.random() - .5) * 8, y: z.y + (Math.random() - .5) * 8, vx: (Math.random() - .5) * 16, vy: -6 - Math.random() * 10, life: 1, ml: 1 }); }
  if (ev.spImpOn) updateImpacts(T, dt);
  if (ev.spAstOn) updateAsteroids(T, dt);
  if (ev.spHoleOn) updateHole(T, dt);
  // the computer cars steer round asteroids that are about to cross the road in front of them, round the ice chunks and the rocks of the field near them
  const ais = G.cars.filter(c => c.ai && !c.fall);
  ev.obst = ev.spAsts.filter(a => !a.dead && a.t > AST.warn - 1 && a.t < AST.warn + .4);
  for (const I of ev.spImps) if (I.t >= 0 && I.t < IMP.warn + .3) ev.obst.push({ x: I.x, y: I.y, r: 26 });
  for (const o of S.rockObst) if (ais.some(c => Math.abs(c.x - o.x) < 110 && Math.abs(c.y - o.y) < 110)) ev.obst.push(o);
}

// the gate of the wormhole: open for GATE.open of every GATE.per seconds (the last GATE.warn of them its lamps count down)
const gateOpen = t => (t % GATE.per) < GATE.open;

// in the wormhole: no physics, the car (invisible) glides to the other mouth
function warpFly(c, dt) {
  const T = G.T, P = T.space.portals, W = c.spWarp;
  if (!W) return false;
  W.t += dt; const f = smooth(clamp(W.t / WARP.fly, 0, 1));
  c.x = W.x + (P.b.x - W.x) * f; c.y = W.y + (P.b.y - W.y) * f; c.ghost = Math.max(c.ghost, .4);
  if (W.t < WARP.fly) return true;
  c.spWarp = null; c.z = 0; c.vz = 0; c.x = P.b.x; c.y = P.b.y; c.idx = P.ib; c.safe = P.ib; c.warpT = WARP.cool; c.okX = c.x; c.okY = c.y; c.surf = 1;
  const tg = T.tan[P.ib], v = Math.max(90, Math.hypot(c.vx, c.vy)); c.ang = Math.atan2(tg.y, tg.x); c.vx = tg.x * v; c.vy = tg.y * v;
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; addP({ t: 'warp', x: c.x, y: c.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: .6, ml: .6, col: k % 2 ? '#4ff0e0' : '#ffffff' }); }
  return true;
}

// the ground under a car (from update.js): over nothing it drifts off; leaving the ring the swing-by; thruster puffs; glowing tracks; moon dust; the bay
function spaceGround(c, j, sp, dt) {
  const T = G.T, S = T.space, PL = S.planet;
  if (c.surf === 0) { c.voidT = (c.voidT || 0) + dt; if (c.voidT > VOID_T) { c.voidT = 0; c.spRing = 0; fallCar(c, 'space'); return; } } else c.voidT = 0;
  // the swing-by: how far in the car was on the ring; leaving it towards its end gives a boost, the bigger the further in
  if (c.surf === RING) { const d = Math.hypot(c.x - PL.x, c.y - PL.y); c.spRing = c.spRing ? Math.min(c.spRing, d) : d; }
  else if (c.spRing) {
    const a = Math.atan2(c.y - PL.y, c.x - PL.x) * 180 / Math.PI, k = clamp((SWING.in - c.spRing) / SWING.span, 0, 1);
    c.spRing = 0;
    if (a > 35 && k > .1) {
      c.boost = Math.max(c.boost || 0, .5 + 1.1 * k);
      for (let q = 0; q < 10 + k * 14; q++) addP({ t: 'glit', x: c.x + (Math.random() - .5) * 16, y: c.y + (Math.random() - .5) * 16, vx: -c.vx * .2, vy: -c.vy * .2, life: .8, ml: .8, col: q % 3 ? '#e8f6ff' : '#ffe9a8' });
      if (!c.ai || near(c.x, c.y) < 300) SFX.swingby(c.ai ? .3 : .5 + k * .5);
    }
  }
  // the trail of a swing-by glitters behind the car
  if (c.boost > 0 && (c.surf === 17 || c.surf === RING) && Math.random() < dt * 30 && near(c.x, c.y) < 300) addP({ t: 'glit', x: c.x - Math.cos(c.ang) * 12, y: c.y - Math.sin(c.ang) * 12, life: .6, ml: .6, col: '#e8f6ff' });
  // in zero gravity the car steers with little thruster puffs
  const turn = c.lastAng === undefined ? 0 : angDiff(c.ang, c.lastAng) / dt; c.lastAng = c.ang;
  if ((c.surf === 17 || c.surf === RING) && Math.abs(turn) > 1.1 && sp > 20 && Math.random() < dt * 24 && near(c.x, c.y) < 300) {
    const s = turn > 0 ? -1 : 1, fx = Math.cos(c.ang), fy = Math.sin(c.ang), x = c.x + fx * 8 - fy * s * 8, y = c.y + fy * 8 + fx * s * 8;
    addP({ t: 'puff', x, y, vx: -fy * s * 40, vy: fx * s * 40, life: .35, ml: .35 });
    if (!c.ai && Math.random() < .3) SFX.thruster();
  }
  // the tracks of the tyres glow for a moment on the metal; the ice dust of the ring sprays up
  if (c.surf === 17 && sp > 30 && Math.random() < dt * 26 && near(c.x, c.y) < 320) {
    const fx = Math.cos(c.ang), fy = Math.sin(c.ang), s = Math.random() < .5 ? -8 : 8;
    addP({ t: 'glow', x: c.x - fx * 11 - fy * s, y: c.y - fy * 11 + fx * s, life: .6, ml: .6 });
  }
  if (c.surf === RING && sp > 40 && Math.random() < dt * 24 && near(c.x, c.y) < 300) addP({ t: 'd', x: c.x - Math.cos(c.ang) * 12, y: c.y - Math.sin(c.ang) * 12, z: 1, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, vz: 20 + Math.random() * 20, g: 30, col: ['#eef6fa', '#b8c8d8', '#ffffff'][(Math.random() * 3) | 0], s: 1, life: 1.2, ml: 1.2 });
  // moon dust jumps up in little clouds and falls slowly (little gravity)
  if (c.surf === 2 && sp > 25 && Math.random() < dt * 30) addP({ t: 'd', x: c.x - Math.cos(c.ang) * 12, y: c.y - Math.sin(c.ang) * 12, z: 1, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, vz: 30 + Math.random() * 30, g: 45, col: T.th.mudP[(Math.random() * 4) | 0], s: 2, life: 1.6, ml: 1.6 });
  // the decontamination bay: nozzles blow the dust off with a hiss
  if (c.washing && !c.lockIn) { c.lockIn = true; if (!c.ai || near(c.x, c.y) < 260) SFX.airlock(c.ai ? .3 : 1); }
  if (!c.washing) c.lockIn = false;
  if (c.washing && Math.random() < dt * 40) addP({ t: 'mist', x: c.x + (Math.random() - .5) * 30, y: c.y + (Math.random() - .5) * 20, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, life: .7, ml: .7 });
}

// back from space: the tractor beam sets the car down on the road
function spaceRespawn(c) {
  c.spWay = null; c.spRing = 0;
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; addP({ t: 'warp', x: c.x + Math.cos(a) * 14, y: c.y + Math.sin(a) * 14, vx: -Math.cos(a) * 26, vy: -Math.sin(a) * 26, life: .5, ml: .5, col: '#8fd8ff' }); }
  if (!c.ai || near(c.x, c.y) < 260) SFX.tractor(c.ai ? .3 : 1);
}

// ======================================================= event "asteroiden"

function spawn(T, n, big, side) {
  // two of three cross the road where the player will be then (if asteroids may fly there), so that you meet them
  const L = T.space.astIdx, pl = G.player, me = pl ? (pl.idx + Math.round(Math.hypot(pl.vx, pl.vy) * AST.warn / 2 * (.9 + .35 * hash(n, 10, 131)))) % T.N : -1, q = me >= 0 && hash(n, 11, 131) < .67 ? L.find(k => Math.abs(k - me) < 4) : undefined;
  const i = q !== undefined ? q : L[Math.floor(hash(n, 1, 131) * L.length)], p = T.path[i], nm = T.nrm[i], tg = T.tan[i];
  const a = Math.atan2(nm.y, nm.x) + (hash(n, 2, 131) - .5) * 1.1 + (hash(n, 3, 131) < .5 ? Math.PI : 0), dx = Math.cos(a), dy = Math.sin(a);
  const sp = AST.speed * (.85 + hash(n, 4, 131) * .35), o = (hash(n, 5, 131) - .5) * 24;
  const tx = p.x + nm.x * o + tg.x * side, ty = p.y + nm.y * o + tg.y * side;
  return { x: tx - dx * sp * AST.warn, y: ty - dy * sp * AST.warn, vx: dx * sp, vy: dy * sp, tx, ty, t: 0, r: big ? AST.big : AST.small, big, rot: hash(n, 6, 131) * TAU, spin: (hash(n, 7, 131) - .5) * 4, beep: false, dead: false };
}

function updateAsteroids(T, dt) {
  const ev = T.ev, lap = Math.min(LAPS, leadLap()), [g0, g1] = AST.gap[lap - 1] || AST.gap[2], swarm = lap >= LAPS;
  // one at a time in lap 1, more often in lap 2 (the big ones break), swarms of three side by side in the last lap
  while (ev.t >= ev.spAstNext) {
    if (ev.spImpT > 0) { ev.spAstNext = ev.t + 2; break; } // (never together with a meteorite)
    const n = ev.spAstN++;
    if (swarm) for (const side of [-26, 0, 26]) ev.spAsts.push(spawn(T, n, false, side));
    else ev.spAsts.push(spawn(T, n, lap >= 2 && hash(n, 8, 131) < .6, 0));
    ev.spAstNext += g0 + hash(n, 9, 131) * g1;
  }
  const S = T.space, h = ev.spHole, [hx, hy] = S.hole, reach = holeReach(T);
  for (const a of ev.spAsts) {
    a.t += dt; a.rot += a.spin * dt;
    // the black hole bends their way when they come into its reach, and swallows them
    if (h && h.t > .5) {
      const ex = hx - a.x, ey = hy - a.y, d = Math.hypot(ex, ey) || 1;
      if (d < reach) { const g = 12000 / d; a.vx += ex / d * g * dt; a.vy += ey / d * g * dt; }
      if (d < h.r + 6) { a.dead = true; for (let k = 0; k < 8; k++) addP({ t: 'warp', x: a.x, y: a.y, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, life: .4, ml: .4, col: '#c8a0ff' }); }
    }
    a.x += a.vx * dt; a.y += a.vy * dt;
    if (a.t > AST.warn + 4 || a.x < -120 || a.y < -120 || a.x > T.W + 120 || a.y > T.H + 120) a.dead = a.dead || a.t > 1;
  }
  ev.spAsts = ev.spAsts.filter(a => !a.dead);
}

// the meteorites: each at its place, in its lap, when the player comes near
function updateImpacts(T, dt) {
  const ev = T.ev, P = G.player, N = T.N; ev.spImpT = Math.max(0, ev.spImpT - dt);
  for (const I of ev.spImps) {
    if (I.t < 0) {
      const a = (I.i - P.idx + N) % N;
      if (P.lap !== I.lap || P.fall > 0 || P.spWarp || a > IMP.from || a < 70 || ev.spImpT > 0 || G.state !== 'race') continue;
      I.t = 0; ev.spImpT = IMP.warn + 1.5; SFX.meteor();
    }
    if (I.done) continue;
    I.t += dt;
    if (I.t >= IMP.warn && !I.J) strike(T, I);
    if (I.J) spreadDust(T, I);
  }
}

// it strikes: a flash, everything near is thrown away and gets dusty, a small crater in the ground; the pixels its dust will cover, sorted by distance
function strike(T, I) {
  const { W, H, ter, near: nr, path, nrm, N, space: S } = T, R = 84, x0 = Math.max(0, Math.round(I.x) - R), y0 = Math.max(0, Math.round(I.y) - R), w = Math.min(W, x0 + 2 * R) - x0, h = Math.min(H, y0 + 2 * R) - y0;
  snap(T, x0, y0, w, h);
  const p0 = path[I.i], n0 = nrm[I.i], sd = I.side ? Math.sign((I.x - p0.x) * n0.x + (I.y - p0.y) * n0.y) || 1 : 0, J = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const j = y * W + x, t = ter[j]; if ((t !== 1 && t !== 17 && t !== 13) || S.kind[j] === KD.wide) continue; // (the wide way of a fork stays clean)
    // along the road (steps of the centre line) and across it; with a side only that half of the road (the other one stays clean)
    let i = nr[j]; if (T.dist[j] > HALF + 20) { i = I.i; }
    const p = path[i], c = (x + .5 - p.x) * nrm[i].x + (y + .5 - p.y) * nrm[i].y; let a = (i - I.i + N) % N; if (a > N / 2) a -= N;
    const al = T.dist[j] > HALF + 20 ? (x + .5 - p0.x) * T.tan[I.i].x + (y + .5 - p0.y) * T.tan[I.i].y : a * 2, cc = sd ? c * sd - 24 : c, ry = sd ? 26 : 46;
    const q = (al / I.L) ** 2 + (cc / ry) ** 2, e = .74 + .52 * vnoise(x * .11, y * .11, 151 + I.k); if (q > e) continue;
    J.push({ j, d: Math.hypot(x + .5 - I.x, y + .5 - I.y), e: q / e, t });
  }
  J.sort((a, b) => a.d - b.d); I.J = J; I.n = 0; I.box = [x0, y0, w, h];
  crater(T, I);
  G.jumpShake = Math.max(G.jumpShake, near(I.x, I.y) < 320 ? .6 : .2); const v = clamp(1.2 - near(I.x, I.y) / 500, .15, 1); SFX.impact(v);
  for (let k = 0; k < 60; k++) { const a = Math.random() * TAU, v2 = 20 + Math.random() * 90; addP({ t: 'd', x: I.x + Math.cos(a) * 6, y: I.y + Math.sin(a) * 6, z: 2, vx: Math.cos(a) * v2, vy: Math.sin(a) * v2, vz: 30 + Math.random() * 60, g: 45, col: T.th.mudP[k % 4], s: k % 3 ? 2 : 3, life: 2.4, ml: 2.4 }); }
  for (let k = 0; k < 26; k++) { const a = Math.random() * TAU, v2 = 14 + Math.random() * 34; addP({ t: 'cloud', x: I.x + Math.cos(a) * 12, y: I.y + Math.sin(a) * 12, vx: Math.cos(a) * v2, vy: Math.sin(a) * v2, life: 1.4 + Math.random() * .9, ml: 2.3 }); }
  for (const c of G.cars) {
    if (c.fall > 0 || c.z > 0 || c.ghost > 0) continue;
    const dx = c.x - I.x, dy = c.y - I.y, d = Math.hypot(dx, dy) || 1; if (d > IMP.r) continue;
    c.vx = dx / d * 110; c.vy = dy / d * 110; c.spin = 12; c.stun = .8; c.boost = 0; c.dirt = Math.max(c.dirt, .6); c.cem = false;
    if (!c.ai) SFX.crash();
  }
}

// a small crater where it struck: a dark hole, its wall bright in the bottom right, thrown-up stones round it
function crater(T, I) {
  const g = bctx(T), x = Math.round(I.x), y = Math.round(I.y);
  const dot = (X, Y, w, c) => { if (T.ter[Y * T.W + X] !== 0) { g.fillStyle = c; g.fillRect(X, Y, w, w); } };
  for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) { const d = Math.hypot(dx, dy) + (hash(dx, dy, 152 + I.k) - .5) * 1.6; if (d < 13) dot(x + dx, y + dy, 1, d > 10 ? (dx + dy < 0 ? '#eceef3' : '#7a7d86') : d > 6 ? (dx + dy < -2 ? '#26282e' : dx + dy > 5 ? '#c4c7cf' : '#5a5d66') : dx + dy < 3 ? '#1a1c22' : '#4c4e56'); }
  for (let k = 0; k < 16; k++) { const a = hash(k, 1, 153 + I.k) * TAU, d = 16 + hash(k, 2, 153 + I.k) * 26; dot(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1 + (k % 3 === 0 ? 1 : 0), k % 2 ? '#3e4048' : '#6a6d76'); }
}

// the dust spreads from the crater over the ground: the pixels up to its front turn into moon dust (terrain and picture)
function spreadDust(T, I) {
  const f = (I.t - IMP.warn) / IMP.grow, [x0, y0, w, h] = I.box, front = f * 80;
  if (I.n < I.J.length && I.J[I.n].d < front) {
    const g = bctx(T), im = g.getImageData(x0, y0, w, h), D = im.data;
    for (; I.n < I.J.length && I.J[I.n].d < front; I.n++) {
      const { j, d, e, t } = I.J[I.n], x = j % T.W, y = (j / T.W) | 0, r = hash(x, y, 154); if (e > .86 && r < (e - .86) * 5) continue;
      if (T.ter[j] === t) T.ter[j] = 2; // (not where the black hole has torn the platform away in the meantime)
      if (d < 13 || T.ter[j] !== 2) continue;
      const v = vnoise(x * .16, y * .16, 155 + I.k) * .6 + r * .4, ray = vnoise(Math.atan2(y - I.y, x - I.x) * 4 + 30, 2, 156 + I.k) > .55, c = e > .82 ? 150 : v < .34 ? 172 : ray ? 226 : v > .7 ? 214 : 194, k = ((y - y0) * w + x - x0) * 4;
      D[k] = c; D[k + 1] = c + 2; D[k + 2] = c + 9; D[k + 3] = 255;
    }
    g.putImageData(im, x0, y0);
  }
  if (I.n >= I.J.length || f > 1.4) I.done = true;
}

// asteroids hit the cars: thrown round like by a cow; a big one breaks into two small ones, a small one into dust
function spaceCollisions() {
  const ev = G.T.ev; if (!ev || !ev.spAsts) return;
  const add = [];
  for (const a of ev.spAsts) for (const c of G.cars) {
    if (a.dead || c.fall > 0 || c.z > 0 || c.ghost > 0) continue;
    const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d > a.r + 9) continue;
    const v = Math.hypot(a.vx, a.vy) || 1;
    c.vx = a.vx / v * 120 + dx / (d || 1) * 40; c.vy = a.vy / v * 120 + dy / (d || 1) * 40; c.spin = 12; c.stun = a.big ? 1 : .7; c.boost = 0;
    if (!c.ai) SFX.crash(); else if (near(c.x, c.y) < 260) SFX.bump();
    a.dead = true;
    for (let k = 0; k < 12; k++) addP({ t: 'd', x: a.x, y: a.y, z: 3, vx: (Math.random() - .5) * 90, vy: (Math.random() - .5) * 90, vz: 30, g: 45, col: ['#7a7268', '#958c80', '#3e3832'][k % 3], s: 2, life: 1, ml: 1 });
    if (a.big) for (const s of [-.6, .6]) {
      const ca = Math.cos(s), sa = Math.sin(s);
      add.push({ ...a, dead: false, big: false, r: AST.small, x: a.x + (a.vx * ca - a.vy * sa) / v * 14, y: a.y + (a.vx * sa + a.vy * ca) / v * 14, vx: (a.vx * ca - a.vy * sa) * .9, vy: (a.vx * sa + a.vy * ca) * .9, t: AST.warn + .5 });
    }
    if (near(a.x, a.y) < 300) SFX.rockBreak();
  }
  if (add.length) ev.spAsts.push(...add);
}

// ======================================================= event "schwarzesloch"

function updateHole(T, dt) {
  const ev = T.ev, [hx, hy] = T.space.hole;
  if (!ev.spHole) {
    // the announcement: in lap 2, when the player comes to the asteroid field (or the leader is in the last lap); it opens 2.5 s later
    if (!ev.spHolePre) {
      const P = G.player, a = (T.space.b0 - P.idx + T.N) % T.N;
      if (!(P.lap >= 2 && (a < HOLE.from || a > T.N - (T.space.b1 - T.space.b0))) && !lastLead()) return;
      ev.spHolePre = { t: 0 }; if (near(hx, hy) < 700) SFX.holeWarn();
    }
    ev.spHolePre.t += dt;
    if (ev.spHolePre.t < HOLE.pre) return;
    ev.spHole = { t: 0, r: 0 }; if (near(hx, hy) < 700) SFX.holeOpen(); G.jumpShake = Math.max(G.jumpShake, .5); bite(T);
  }
  const h = ev.spHole; h.t += dt;
  h.r = HOLE.r * Math.min(1, h.t / HOLE.open) * (lastLead() ? 1.35 : 1);
  ev.spHumT -= dt;
  if (ev.spHumT <= 0) { ev.spHumT = 3; const d = near(hx, hy); if (d < 460) SFX.holeHum(clamp(1 - d / 460, .15, 1)); }
}

// it tears a piece out of the asteroid field (the upper lane): nothing there from now on, a torn, glowing edge, the plates fly into the hole
function bite(T) {
  const [hx, hy] = T.space.hole, R = HOLE.bite + 8, x0 = hx - R, y0 = hy - R, g = (snap(T, x0, y0, 2 * R, 2 * R), bctx(T)), im = g.getImageData(x0, y0, 2 * R, 2 * R), D = im.data;
  for (let y = y0; y < y0 + 2 * R; y++) for (let x = x0; x < x0 + 2 * R; x++) {
    const j = y * T.W + x, d = Math.hypot(x + .5 - hx, y + .5 - hy) + (vnoise(x * .16, y * .16, 157) - .5) * 14; if (d > HOLE.bite + 3 || T.ter[j] === 0) continue;
    const k = ((y - y0) * 2 * R + x - x0) * 4, h = hash(x, y, 158);
    const c = d > HOLE.bite ? (h < .5 ? [255, 154, 74] : [255, 210, 122]) : d > HOLE.bite - 2 ? [26, 32, 44] : h < .004 ? [255, 255, 255] : [8, 8, 30];
    if (d <= HOLE.bite) T.ter[j] = 0;
    D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = 255;
  }
  g.putImageData(im, x0, y0);
  T.ev.spPlates = Array.from({ length: 16 }, (_, k) => ({ a: k / 16 * TAU + hash(k, 1, 159), d: 24 + hash(k, 2, 159) * 30, s: 5 + hash(k, 3, 159) * 7, r: hash(k, 4, 159) * TAU }));
}

// ======================================================= the computer cars

const diffOf = () => G.raceDiff || 0;
const coin = (c, k) => (c.seed * (3.1 + k * 1.7) + c.lap * (.37 + k * .11)) % 1;

// a line over the planet's ring at radius rl: off the road, round it, back onto the road (cached per radius)
function ringLine(S, rl) {
  if (S.ringLines[rl]) return S.ringLines[rl];
  const P = S.planet, pts = [], R0 = 246, sm = f => f * f * (3 - 2 * f);
  for (let a = -95; a <= 100; a += 2) {
    const f = a < -45 ? sm(clamp((a + 95) / 45, 0, 1)) : a > 50 ? 1 - sm(clamp((a - 50) / 45, 0, 1)) : 1, r = R0 + (rl - R0) * f, q = a * Math.PI / 180;
    pts.push({ x: P.x + Math.cos(q) * r, y: P.y + Math.sin(q) * r });
  }
  return (S.ringLines[rl] = pts);
}

// a way of its own: the wide platform of a fork, the line over the ring, the way through the decontamination hall; and the wormhole
function spaceTarget(c) {
  const T = G.T, S = T.space, N = T.N;
  if (c.finished || (G.state !== 'race' && G.state !== 'finish')) { c.spWay = null; return null; }
  const ahead = i => (i - c.idx + N) % N, diff = diffOf();
  // the wormhole: right at its mouth
  const wa = ahead(S.portals.ia);
  if (c.warpTry && wa > 0 && wa < 62 && c.warpT <= 0 && gateOpen(T.ev ? T.ev.t : 0)) return [S.portals.a.x, S.portals.a.y];
  if (!c.spWay) {
    const pick = (i, pts, yes, kind, from = 20) => { if (!c.spWay && ahead(i) >= 2 && ahead(i) < from && yes) c.spWay = { P: pts, k: 0, kind }; };
    // the forks: the wide platform for the careful ones (on EASY nearly all), the narrow bridge for the bold ones
    // (and for the light cars once a meteorite has covered the bridge with dust)
    const dusty = F => T.ev.spImps.some(I => I.J && (I.i - F.a + N) % N < (F.b - F.a + N) % N);
    S.forks.forEach((F, k) => pick(F.i, F.pts, coin(c, k) < (c.def.mud < 1.15 && dusty(F) ? .9 : [.85, .5, .2][diff]), 'wide'));
    // the ring lane: the faster way, the more often the higher the difficulty (EASY mostly keeps to the road)
    const q = coin(c, 3); pick(S.iRing, ringLine(S, diff === 2 && q < .6 ? S.planet.lane - 5 : S.planet.lane + 5), q < [.2, .6, .9][diff], 'ring');
    // the decontamination hall only when dirty
    pick(S.iBay, S.bayPts, c.dirt > [.4, .55, .7][diff], 'bay', 34); // (decided in the air over the crater)
    if (!c.spWay) return null;
  }
  const W = c.spWay, P = W.P; let k = W.k, bd = 1e9;
  for (let q = W.k; q < Math.min(P.length, W.k + 30); q++) { const dd = (P[q].x - c.x) ** 2 + (P[q].y - c.y) ** 2; if (dd < bd) { bd = dd; k = q; } }
  W.k = k;
  if (k >= P.length - (W.kind === 'wide' ? 22 : 5) || bd > 70 * 70) { c.spWay = null; return null; }
  const t = P[Math.min(P.length - 1, k + (W.kind === 'ring' ? 6 : 9))];
  return [t.x, t.y];
}

// on a narrow grating bridge or just before it (index i)
const onNarrow = (S, i, N) => S.forks.some(F => { const a = (F.a - i + N) % N, b = (i - F.a + N) % N; return a < 36 || b <= (F.b - F.a + N) % N; });

// the nearest way beside the dust on the next stretch (up to max px beside the middle), or lane if there is none
function cleanLane(T, c, i, lane, max) {
  const at = (k, l) => { const p = T.path[k], n = T.nrm[k], x = (p.x + n.x * l) | 0, y = (p.y + n.y * l) | 0; return x < 0 || y < 0 || x >= T.W || y >= T.H ? 0 : T.ter[y * T.W + x]; };
  const clean = l => { for (let q = 0; q <= 48; q += 8) { const k = (c.idx + 6 + q) % T.N; for (const o of [-9, 0, 9]) { const t = at(k, l + o); if (t === 2 || t === 0) return false; } } return true; };
  let dusty = false; for (let q = 0; q <= 48 && !dusty; q += 6) dusty = at((c.idx + 6 + q) % T.N, lane) === 2;
  if (!dusty) return lane;
  for (let d = 6; d < 2 * max; d += 6) for (const s of [d, -d]) if (Math.abs(lane + s) <= max && clean(lane + s)) return lane + s;
  return lane;
}

// the wormhole, a little outside on the bends, never at the edge of a platform, wider in the asteroid field
function spaceLane(c, i, lane) {
  const T = G.T, S = T.space, N = T.N, p = T.path[i], n = T.nrm[i];
  // the wormhole: some of them steer onto its little platform (the more on a higher difficulty; with the black hole open only when fast)
  const P = S.portals, ahead = (P.ia - c.idx + N) % N, sp = Math.hypot(c.vx, c.vy);
  // (and only if its gate will be open when they get there)
  if (ahead > 74 && ahead < 86) c.warpTry = coin(c, 5) < [.1, .35, .7][diffOf()] && !(T.ev.spHole && sp < 110) && gateOpen(T.ev.t + ahead * 2 / Math.max(70, sp)) && gateOpen(T.ev.t + ahead * 2 / Math.max(70, sp) + .5);
  // a narrow grating bridge: right in its middle, not too fast
  if (!c.spWay && onNarrow(S, c.idx, N)) { if (sp > 118) c.brake = true; return 0; }
  // a sharp bend ahead on the platforms: brake in time (there is little grip)
  const ta = T.tan[c.idx], tb = T.tan[(c.idx + 44) % N], bend = Math.abs(angDiff(Math.atan2(tb.y, tb.x), Math.atan2(ta.y, ta.x)));
  if (c.surf === 17 && bend > .8 && sp > 100 + 40 * (1.6 - bend)) c.brake = true;
  // and keep to the outside before it, so they do not cut through the void on the inside
  if (bend > .6) lane = clamp(lane - Math.sign(ta.x * tb.y - ta.y * tb.x) * 14 * Math.min(1, bend), -20, 20);
  // in the asteroid field they spread out
  const bi = (i - S.b0 + N) % N; if (bi < (S.b1 - S.b0 + N) % N) lane *= 2.2;
  // moon dust ahead: round it on the clean side (the light cars, the more of them the higher the difficulty); the off-roaders drive straight through
  if (c.def.mud < 1.15 && coin(c, 6) < [.45, .75, 1][diffOf()]) lane = cleanLane(T, c, i, lane, bi < (S.b1 - S.b0 + N) % N ? 90 : 22);
  // never next to the edge of a platform or a rock: back towards the middle
  const free = l => { for (const q of [l - 10, l, l + 10]) { const x = (p.x + n.x * q) | 0, y = (p.y + n.y * q) | 0; if (x < 0 || y < 0 || x >= T.W || y >= T.H || T.ter[y * T.W + x] === 0) return false; } return true; };
  if (!free(lane)) for (const l of [lane * .5, 0, 8, -8]) if (free(l)) return l;
  return lane;
}

// gas: full on the ring and before the crater jump, slow through the decontamination hall
function spaceThrottle(c, thr) {
  const S = G.T.space, N = G.T.N, W = c.spWay;
  if (W && W.kind === 'bay') return Math.min(thr, .6);
  if (W && W.kind === 'ring') return Math.max(thr, .95);
  const la = (S.lip - c.idx + N) % N; if (la < 80) return Math.max(thr, .95);
  if (!W && onNarrow(S, c.idx, N)) return Math.min(thr, .85);
  if (c.warpTry && (S.portals.ia - c.idx + N) % N < 62) return Math.min(thr, .8);
  return thr;
}

// ======================================================= drawing

// a car that drifted off: it turns and gets smaller (it floats away), then the tractor beam pulls it back; near the open black hole it spirals in
function drawSpaceFall(c, F, lv) {
  const T = G.T, t = c.fallT0 - c.fall, h = T.ev && T.ev.spHole, S = T.space;
  let x = c.fx0 + (c.dvx || 0) * .45 * t * (1 - t / 2.6), y = c.fy0 + (c.dvy || 0) * .45 * t * (1 - t / 2.6);
  if (h && h.r > 4) {
    const [hx, hy] = S.hole, d0 = Math.hypot(c.fx0 - hx, c.fy0 - hy);
    if (d0 < holeReach(T)) { const a = Math.atan2(c.fy0 - hy, c.fx0 - hx) + t * 3, d = d0 * (1 - t * .6); x = hx + Math.cos(a) * d; y = hy + Math.sin(a) * d; }
  }
  const s = Math.max(.35, 1 - t * .45), S2 = Math.round(SS * s), up = t > .8 ? (t - .8) / .4 : 0;
  ctx.globalAlpha = 1 - up * .8;
  ctx.drawImage(F.frames[lv][rotIndex(c.ang + t * 5)], Math.round(x - S2 / 2), Math.round(y - S2 / 2 - up * 10), S2, S2);
  ctx.globalAlpha = 1;
  // the tractor beam: a blue cone of light from a little drone of the station
  if (t > .45) {
    const k = Math.min(1, (t - .45) / .3), bx = Math.round(x), by = Math.round(y);
    ctx.globalAlpha = .28 * k; ctx.fillStyle = '#8fd8ff';
    ctx.beginPath(); ctx.moveTo(bx - 3, by - 54); ctx.lineTo(bx + 3, by - 54); ctx.lineTo(bx + 15, by + 4); ctx.lineTo(bx - 15, by + 4); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = .5 * k; for (let q = 0; q < 4; q++) R1(bx - 10 + ((G.time * 40 + q * 7) % 20 | 0), by - 50 + ((G.time * 70 + q * 13) % 54 | 0), 1, 3, '#ffffff');
    ctx.globalAlpha = 1; R1(bx - 6, by - 60, 12, 5, '#1b1e2a'); R1(bx - 5, by - 59, 10, 3, '#c8ced8'); R1(bx - 1, by - 56, 2, 2, '#5fe8ff');
  }
}

// on the ground (under the cars): stars far away that move slower than the map, glittering edges and ring, the buoys, the nozzles, the wormhole,
// where asteroids will fly, the black hole (and the bent stars before it opens), the lamps on the moon, glowing tyre tracks
function drawSpaceGround() {
  const T = G.T, S = T.space, ev = T.ev, PL = S.planet, [ex, ey, er] = S.earth;
  // the parallax stars: three layers, the far ones move least
  for (const L of STARS) {
    const [n, f, col] = /** @type {[number, number, string]} */ (L);
    for (let s = 0; s < n; s++) {
      const W2 = VW + 30, H2 = VH + 30, sx = ((hash(s, 1, n) * W2 - cam.x * f) % W2 + W2) % W2 - 15, sy = ((hash(s, 2, n) * H2 - cam.y * f) % H2 + H2) % H2 - 15;
      const x = Math.round(cam.x + sx), y = Math.round(cam.y + sy); if (x < 0 || y < 0 || x >= T.W || y >= T.H) continue;
      const j = y * T.W + x; if (T.ter[j] !== 0 || S.kind[j] || Math.hypot(x - PL.x, y - PL.y) < PL.ring[1] + 4 || Math.hypot(x - ex, y - ey) < er + 4) continue;
      R1(x, y, 1, 1, col);
    }
  }
  // the lane of the ring: arrows of light run along it to its end, faster than the cars (this is the way, and this is where it flings you)
  for (let q = 0; q < 17; q++) {
    const a = -72 + ((q * 10.12 + G.time * 48) % 172), an = a * Math.PI / 180, f = a < -45 ? smooth(clamp((a + 95) / 45, 0, 1)) : a > 50 ? 1 - smooth(clamp((a - 50) / 45, 0, 1)) : 1, r = 246 + (PL.lane - 246) * f, x = PL.x + Math.cos(an) * r, y = PL.y + Math.sin(an) * r;
    if (!inView(x, y, 10) || r < ringInner(PL, a) + 6) continue;
    const ux = -Math.sin(an), uy = Math.cos(an), hot = clamp((a + 20) / 90, 0, 1); ctx.globalAlpha = .55 + .4 * hot; ctx.fillStyle = hot > .55 ? '#ff8a00' : '#0a64c0';
    for (let s = -8; s <= 8; s++) { const b = 7 - Math.abs(s); ctx.fillRect(Math.round(x + ux * b + Math.cos(an) * s) - 1, Math.round(y + uy * b + Math.sin(an) * s) - 1, 3, 3); }
  }
  ctx.globalAlpha = 1;
  // the edges of the platforms and the ice dust of the ring glitter
  const k = Math.floor(G.time * 6);
  for (let q = 0; q < 40 && S.glowPix.length; q++) { const p = S.glowPix[(hash(q, k, 132) * S.glowPix.length) | 0]; R1(p % T.W, (p / T.W) | 0, 1, 1, '#e8ffff'); }
  for (let q = 0; q < 50 && S.ringPix.length; q++) { const p = S.ringPix[(hash(q, k, 136) * S.ringPix.length) | 0]; R1(p % T.W, (p / T.W) | 0, 1, 1, q % 4 ? '#ffffff' : '#bfe8ff'); }
  // the force fields shimmer
  for (let q = 0; q < 30 && S.fieldPix.length; q++) { const p = S.fieldPix[(hash(q, k, 135) * S.fieldPix.length) | 0]; R1(p % T.W, (p / T.W) | 0, 1, 1, q % 2 ? '#ffffff' : '#5fe8ff'); }
  // the platforms near the open black hole flash red in the last lap
  if (ev && ev.spHole && lastLead() && ((G.time * 4) | 0) % 2) for (let q = 0; q < 60 && S.redPix.length; q++) { const p = S.redPix[(hash(q, k, 133) * S.redPix.length) | 0]; R1(p % T.W, (p / T.W) | 0, 2, 2, '#ff3b4a'); }
  // the lamps along the road over the moon, the buoys of the asteroid field (red on one side, green on the other)
  for (const L of S.lamps) if (inView(L.x, L.y)) R1(L.x, L.y, 1, 1, ((G.time * 3 + L.k * .2) | 0) % 2 ? '#ffd23f' : '#7a5a10');
  for (const b of S.buoys) if (inView(b.x, b.y)) { const on = ((G.time * 2 + b.k * .3) | 0) % 2; R1(b.x - 2, b.y - 2, 4, 4, '#1b1e2a'); R1(b.x - 1, b.y - 1, 2, 2, b.s > 0 ? (on ? '#ff4a4a' : '#7a1a1a') : (on ? '#4aff7a' : '#1a6a2a')); if (on) { ctx.globalAlpha = .25; disc(b.x, b.y, 5, b.s > 0 ? '#ff4a4a' : '#4aff7a'); ctx.globalAlpha = 1; } }
  // the nozzles of the decontamination hall
  for (const z of S.nozzles) if (inView(z.x, z.y)) R1(Math.round(z.x) - 1, Math.round(z.y) - 1, 3, 3, ((G.time * 8) | 0) % 2 ? '#e8f4ff' : '#8a96ac');
  // before it opens the stars round the black hole bend into rings, the plates under it crack red; then a dark middle, a bright disc that turns, stars
  // pulled into streaks, threads of dust from the field, the torn-off plates circling in
  const h = ev && ev.spHole, pre = ev && !h && ev.spHolePre, [hx, hy] = S.hole;
  if (pre && inView(hx, hy, 160)) {
    const f = Math.min(1, pre.t / HOLE.pre), bl = ((G.time * 8) | 0) % 2;
    ctx.globalAlpha = .4 + .6 * f;
    for (let q = 0; q < 40; q++) { const a = q / 40 * TAU, d = HOLE.bite * (.96 + .08 * Math.sin(q * 5)); R1(Math.round(hx + Math.cos(a) * d) - 1, Math.round(hy + Math.sin(a) * d) - 1, 3, 3, bl ? '#ff3b4a' : '#ffd0d0'); }
    for (let q = 0; q < 8; q++) { let a = q / 8 * TAU, X = hx, Y = hy; for (let s = 0; s < f * 24; s++) { a += (hash(q, s, 160) - .5) * .7; X += Math.cos(a) * 2.2; Y += Math.sin(a) * 2.2; R1(Math.round(X), Math.round(Y), 2, 2, bl ? '#ff9a4a' : '#c02a3a'); } }
    for (let q = 0; q < 34; q++) { const a = hash(q, 1, 137) * TAU + G.time * (.5 + f * 3), d = 20 + hash(q, 2, 137) * 90 * (1 - f * .6); for (let s = 0; s < 2 + f * 8; s++) R1(Math.round(hx + Math.cos(a + s * .05) * d), Math.round(hy + Math.sin(a + s * .05) * d * .8), 1, 1, '#d8d8ff'); }
    ctx.globalAlpha = 1;
  }
  if (h && h.r > .5 && inView(hx, hy, 160)) {
    const r = h.r;
    for (let q = 0; q < 30; q++) { const a = hash(q, 1, 134) * TAU + G.time * .6, d = r + 10 + hash(q, 2, 134) * 70; ctx.globalAlpha = .5; for (let s = 0; s < 8; s++) R1(Math.round(hx + Math.cos(a + s * .03) * (d - s * 2)), Math.round(hy + Math.sin(a + s * .03) * (d - s * 2) * .8), 1, 1, '#c8c8ff'); }
    // (dust of the field, streaming into it)
    for (let q = 0; q < 26; q++) { const u = (G.time * .35 + hash(q, 3, 134)) % 1, a = .2 + hash(q, 4, 134) * 2.7 + u * u * 2.4, d = 150 * (1 - u) + r; ctx.globalAlpha = .15 + .6 * u; R1(Math.round(hx + Math.cos(a) * d), Math.round(hy + Math.sin(a) * d * .85), 2, 1, q % 3 ? '#d2d5dc' : '#ffffff'); }
    for (const p of ev.spPlates || []) { const u = Math.min(1, h.t / 2.6), d = p.d * (1 + u * .6) * (1 - u * u); if (u >= 1) break; const a = p.a + h.t * (1 + u * 3), s = Math.max(1, p.s * (1 - u * .7)); ctx.save(); ctx.globalAlpha = 1; ctx.translate(Math.round(hx + Math.cos(a) * d), Math.round(hy + Math.sin(a) * d)); ctx.rotate(p.r + h.t * 5); ctx.fillStyle = '#1a202c'; ctx.fillRect(-s / 2 - 1, -s / 2 - 1, s + 2, s * .7 + 2); ctx.fillStyle = '#5a667c'; ctx.fillRect(-s / 2, -s / 2, s, s * .7); ctx.restore(); }
    ctx.globalAlpha = .3; ell(hx, hy, Math.round(r * 2.4), Math.round(r * 1.4), '#5a2a9a'); ctx.globalAlpha = .6; ell(hx, hy, Math.round(r * 1.8), Math.round(r), '#ff9a4a'); ctx.globalAlpha = 1;
    for (let q = 0; q < 46; q++) { const a = q / 46 * TAU + G.time * 2.4; R1(Math.round(hx + Math.cos(a) * r * 1.6), Math.round(hy + Math.sin(a) * r * .9), 2, 1, q % 3 ? '#ffd27a' : '#ffffff'); }
    disc(hx, hy, Math.round(r) + 1, '#1a0a2a'); disc(hx, hy, Math.max(1, Math.round(r) - 1), '#000000');
  }
  // the wormhole: the gate on its platform; open: the violet whirl, lightning in the frame, arrows of light towards it; closed: an iris of steel, red lamps
  const P = S.portals, rot = G.time * 5, gt = (ev ? ev.t : G.time) % GATE.per, open = gt < GATE.open, left = GATE.open - gt;
  if (inView(P.b.x, P.b.y)) { swirl(P.b.x, P.b.y, 13, '#1fb8b0', '#9ffff0', -rot, '#0a0618'); ctx.globalAlpha = .25; disc(P.b.x, P.b.y, 17, '#4ff0e0'); ctx.globalAlpha = 1; }
  if (inView(P.a.x, P.a.y, 60)) {
    const r = open ? Math.round(16 * Math.min(1, gt / .4)) : 0;
    if (open) {
      ctx.globalAlpha = .3; disc(P.a.x, P.a.y, 20 + (((G.time * 6) | 0) % 2), '#8a3ad8'); ctx.globalAlpha = 1; swirl(P.a.x, P.a.y, Math.max(3, r), '#8a3ad8', '#e0a8ff', rot, '#0a0618');
      const k2 = (G.time * 14) | 0; for (let q = 0; q < 3; q++) { const a = hash(q, k2, 161) * TAU; let X = P.a.x + Math.cos(a) * 20, Y = P.a.y + Math.sin(a) * 20; for (let s = 0; s < 8; s++) { X += (P.a.x - X) * .14 + (hash(s, k2 + q, 162) - .5) * 5; Y += (P.a.y - Y) * .14 + (hash(s, k2 + q, 163) - .5) * 5; R1(Math.round(X), Math.round(Y), 1, 1, '#f4e0ff'); } }
      const u = (G.time * 1.6) % 1, [ax, ay] = S.gateArrows[0], px = ax + (P.a.x - ax) * u, py = ay + (P.a.y - ay) * u; ctx.globalAlpha = .8 * (1 - u); disc(Math.round(px), Math.round(py), 2, '#e0a8ff'); ctx.globalAlpha = 1;
    } else { disc(P.a.x, P.a.y, 17, '#1b1e2a'); disc(P.a.x, P.a.y, 16, '#6a7280'); for (let q = 0; q < 6; q++) { const a = q / 6 * TAU + .3; for (let s = 3; s < 16; s++) R1(Math.round(P.a.x + Math.cos(a + s * .05) * s), Math.round(P.a.y + Math.sin(a + s * .05) * s), 1, 1, '#1b1e2a'); } }
    // eight lamps round it: green while it is open, they go out one by one before it closes, red while it is shut (they fill up again until it opens)
    const n = open ? (left < GATE.warn ? Math.ceil(left / GATE.warn * 8) : 8) : Math.floor((gt - GATE.open) / (GATE.per - GATE.open) * 8);
    for (let q = 0; q < 8; q++) { const a = q / 8 * TAU - Math.PI / 2, x = Math.round(P.a.x + Math.cos(a) * 23), y = Math.round(P.a.y + Math.sin(a) * 23), on = q < n; R1(x - 2, y - 2, 5, 5, '#12141c'); R1(x - 1, y - 1, 3, 3, open ? (on ? '#6affa0' : '#24402e') : (on ? '#ff4a4a' : '#4a1a1a')); }
  }
  // where a meteorite will strike: a blinking ring that closes in, the shadow in it grows
  if (ev) for (const I of ev.spImps) if (I.t >= 0 && I.t < IMP.warn && inView(I.x, I.y, 60)) {
    const f = I.t / IMP.warn, bl = ((I.t * (4 + f * 8)) | 0) % 2;
    ctx.globalAlpha = .25 + .4 * f; ell(I.x, I.y, Math.round(8 + 22 * f), Math.round(6 + 17 * f), '#05060c'); ctx.globalAlpha = 1;
    for (const [rr, w] of [[IMP.r, 3], [IMP.r + 30 * (1 - f), 2]]) for (let q = 0; q < 44; q++) { if (q % 4 === 3) continue; const a = q / 44 * TAU + I.t * .8; R1(Math.round(I.x + Math.cos(a) * rr) - 1, Math.round(I.y + Math.sin(a) * rr) - 1, w, w, bl ? '#ff3b3b' : '#ffe0e0'); }
  }
  // where asteroids will fly: a dashed line along their way, until they are past
  if (ev && ev.spAsts) for (const a of ev.spAsts) {
    if (a.t > AST.warn + .2 || !inView(a.tx, a.ty, 120)) continue; // (3 px wide, the dangerous stretch)
    const v = Math.hypot(a.vx, a.vy) || 1, dx = a.vx / v, dy = a.vy / v, bl = ((G.time * 8) | 0) % 2;
    for (let s = -40; s < 260; s += 4) {
      if (((s + G.time * 60) % 16 + 16) % 16 > 8) continue;
      R1(Math.round(a.tx - dx * (s - 120)), Math.round(a.ty - dy * (s - 120)), 2, 2, bl ? '#ff4a4a' : '#ffd0d0');
    }
    for (let q = 0; q < 16; q++) { const an = q / 16 * TAU; R1(Math.round(a.tx + Math.cos(an) * (a.r + 8)), Math.round(a.ty + Math.sin(an) * (a.r + 8)), 2, 2, bl ? '#ff4a4a' : '#ffd0d0'); }
  }
  // glowing tyre tracks (particles)
  for (const p of G.parts) if (p.t === 'glow') { ctx.globalAlpha = p.life / p.ml * .8; R1(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2, '#6ad8ff'); }
  ctx.globalAlpha = 1;
}

// above the cars: the roof of the glass tube, the turning ring of the station with a shuttle docking, the asteroids, the astronaut and the UFO,
// thruster puffs, the mist of the bay, swirls of the wormhole, the glitter of a swing-by
function drawSpaceAbove() {
  const T = G.T, S = T.space, ev = T.ev, tb = S.tube;
  ctx.drawImage(tb.c, tb.x, tb.y);
  // the arches of the decontamination hall: steel over the cars, jets of white mist from both sides, a blue lamp that turns
  const [ax0, ay0, ax1, ay1] = S.hall;
  if (inView((ax0 + ax1) / 2, (ay0 + ay1) / 2, 110)) {
    for (let x = ax0 + 6, q = 0; x < ax1; x += 28, q++) {
      ctx.globalAlpha = .3; R1(x + 4, ay0, 5, ay1 - ay0, '#000'); ctx.globalAlpha = 1; R1(x, ay0 - 4, 6, ay1 - ay0 + 8, '#1a202c'); R1(x + 1, ay0 - 4, 4, ay1 - ay0 + 8, '#c8ced8'); R1(x + 2, ay0 - 4, 1, ay1 - ay0 + 8, '#ffffff');
      for (const s of [ay0 + 3, ay1 - 6]) R1(x + 1, s, 4, 3, ((G.time * 4 + q) | 0) % 2 ? '#8fe0ff' : '#1f7ad0');
      const w = (G.time * 1.7 + q * .37) % 1; if (w < .55) { ctx.globalAlpha = .5 * (1 - w / .55); for (const [y0, d] of [[ay0, 1], [ay1, -1]]) for (let s = 0; s < 5; s++) disc(x + 14 + Math.round(Math.sin(q * 9 + s) * s), Math.round(y0 + d * (3 + s * 3 * (.4 + w))), 2 + s, '#ffffff'); ctx.globalAlpha = 1; }
    }
  }
  // the turning ring of the station: spokes and modules on its rim
  const [wx, wy, wr] = S.wheel;
  if (inView(wx, wy, wr + 20)) {
    const a0 = G.time * .5;
    ctx.globalAlpha = .25; disc(wx + 5, wy + 6, wr, '#000'); ctx.globalAlpha = 1;
    for (let q = 0; q < 4; q++) { const a = a0 + q * TAU / 4; for (let s = 6; s < wr; s += 1) R1(Math.round(wx + Math.cos(a) * s), Math.round(wy + Math.sin(a) * s), 2, 2, '#8a92a0'); }
    for (let q = 0; q < 120; q++) { const a = q / 120 * TAU; R1(Math.round(wx + Math.cos(a) * wr) - 1, Math.round(wy + Math.sin(a) * wr) - 1, 3, 3, '#6a7280'); R1(Math.round(wx + Math.cos(a) * wr), Math.round(wy + Math.sin(a) * wr), 1, 1, '#c8ced8'); }
    for (let q = 0; q < 8; q++) { const a = a0 + q * TAU / 8 + .2, x = Math.round(wx + Math.cos(a) * wr), y = Math.round(wy + Math.sin(a) * wr); R1(x - 4, y - 4, 8, 8, '#1b1e2a'); R1(x - 3, y - 3, 6, 6, '#c8ced8'); R1(x - 1, y - 1, 2, 2, q % 2 ? '#7fd8ff' : '#ffe9a8'); }
    disc(wx, wy, 7, '#1b1e2a'); disc(wx, wy, 6, '#a8b0bc'); R1(wx - 1, wy - 1, 2, 2, '#5fe8ff');
  }
  // a shuttle comes in from the void and docks at the ring, waits, flies off again (every 24 s)
  const u = (G.time % 24) / 24, sxA = wx + 220, syA = wy - 160, sxB = wx + wr + 10, syB = wy;
  const f = u < .3 ? u / .3 : u < .6 ? 1 : 1 - (u - .6) / .4, e = f * f * (3 - 2 * f), shx = Math.round(sxA + (sxB - sxA) * e), shy = Math.round(syA + (syB - syA) * e);
  if (inView(shx, shy)) { ctx.globalAlpha = .2; ell(shx + 6, shy + 8, 8, 3, '#000'); ctx.globalAlpha = 1; ell(shx, shy, 9, 4, '#1b1e2a'); ell(shx, shy, 8, 3, '#c8ced8'); R1(shx - 3, shy - 1, 3, 2, '#7fd8ff'); if (f < 1 && ((G.time * 10) | 0) % 2) R1(shx + 8, shy, 3, 1, '#ffb04a'); }
  // the blinking light of the satellite
  const [sx, sy] = S.sat; if (inView(sx, sy) && ((G.time * 2) | 0) % 2) { R1(sx - 1, sy - 11, 3, 3, '#ff4a4a'); ctx.globalAlpha = .3; disc(sx, sy - 10, 5, '#ff4a4a'); ctx.globalAlpha = 1; }
  // flying asteroids: a lumpy rock that turns
  if (ev && ev.spAsts) for (const a of ev.spAsts) {
    if (!inView(a.x, a.y)) continue;
    const x = Math.round(a.x), y = Math.round(a.y), r = a.r;
    ctx.globalAlpha = .25; disc(x + 6, y + 8, r, '#000'); ctx.globalAlpha = 1;
    disc(x, y, r + 1, '#2a2622'); disc(x, y, r, '#7a7268'); disc(x - Math.round(r / 3), y - Math.round(r / 3), Math.round(r / 2), '#958c80');
    for (let q = 0; q < 3; q++) { const ca = a.rot + q * 2.1, cr = r * .55; R1(Math.round(x + Math.cos(ca) * cr) - 1, Math.round(y + Math.sin(ca) * cr) - 1, 2 + (a.big ? 1 : 0), 2, '#4e4842'); }
    const v = Math.hypot(a.vx, a.vy) || 1; for (let s = 1; s < 5; s++) { ctx.globalAlpha = .4 - s * .08; disc(Math.round(a.x - a.vx / v * (r + s * 4)), Math.round(a.y - a.vy / v * (r + s * 4)), Math.max(1, r - s * 2), '#ffb04a'); }
    ctx.globalAlpha = 1;
  }
  // the meteorite falls: a burning rock that grows, its tail; then a flash and a ring of pressure
  if (ev) for (const I of ev.spImps) {
    if (I.t < 0 || I.t > IMP.warn + .7 || !inView(I.x, I.y, 260)) continue;
    const left = IMP.warn - I.t;
    if (left > 0 && left < 1.1) {
      const k = 1 - left / 1.1, x = Math.round(I.x + 190 * (1 - k)), y = Math.round(I.y - 270 * (1 - k)), r = Math.round(5 + 11 * k);
      for (let s = 9; s > 0; s--) { ctx.globalAlpha = .55 - s * .05; disc(x + Math.round(s * 7 + Math.sin(G.time * 40 + s) * 2), y - Math.round(s * 10), Math.max(1, Math.round(r * (1 - s * .08))), s < 3 ? '#fff0b0' : s < 6 ? '#ffb04a' : '#e0502a'); }
      ctx.globalAlpha = 1; disc(x, y, r + 2, '#ffb04a'); disc(x, y, r, '#3a322c'); disc(x - Math.round(r * .3), y + Math.round(r * .3), Math.round(r * .55), '#ff7a2a');
    } else if (left <= 0) {
      const w = -left / .7; ctx.globalAlpha = Math.max(0, .9 - w * 3); disc(I.x, I.y, Math.round(20 + w * 60), '#fff6d8'); ctx.globalAlpha = .8 * (1 - w); const R = 14 + w * 96;
      for (let q = 0; q < 70; q++) { const a = q / 70 * TAU; R1(Math.round(I.x + Math.cos(a) * R) - 1, Math.round(I.y + Math.sin(a) * R) - 1, 3, 3, q % 2 ? '#ffffff' : '#d2d5dc'); } ctx.globalAlpha = 1;
    }
  }
  // the astronaut floats in the void beside the station and waves; now and then a UFO flies past
  const ax = Math.round(340 + Math.sin(G.time * .11) * 45), ay = Math.round(590 + Math.cos(G.time * .17) * 50);
  if (inView(ax, ay)) {
    const w = ((G.time * 3) | 0) % 2;
    R1(ax - 4, ay - 3, 9, 11, '#1b1e2a'); R1(ax - 3, ay - 2, 7, 9, '#f2f4f8'); R1(ax - 3, ay - 7, 7, 6, '#1b1e2a'); R1(ax - 2, ay - 6, 5, 4, '#f2f4f8'); R1(ax - 1, ay - 5, 3, 2, '#ffb04a');
    R1(ax + 4, ay - 3 - w * 2, 2, 4, '#f2f4f8'); R1(ax - 6, ay, 2, 4, '#f2f4f8'); R1(ax - 2, ay + 7, 2, 3, '#f2f4f8'); R1(ax + 1, ay + 7, 2, 3, '#f2f4f8'); R1(ax - 5, ay - 1, 2, 6, '#a8b0bc');
  }
  const uu = (G.time % 23) / 2.6;
  if (uu < 1) {
    const x = Math.round(cam.x - 30 + uu * (VW + 60)), y = Math.round(cam.y + 34 + Math.sin(uu * 9) * 8);
    ctx.globalAlpha = .2; ell(x + 14, y + 26, 10, 3, '#000'); ctx.globalAlpha = 1;
    ell(x, y, 12, 4, '#1b1e2a'); ell(x, y, 11, 3, '#a8b0bc'); ell(x, y - 3, 5, 3, '#7fd8ff'); R1(x - 2, y - 5, 2, 1, '#ffffff');
    for (let q = 0; q < 4; q++) R1(x - 8 + q * 5, y, 2, 1, ((G.time * 10 + q) | 0) % 2 ? '#ffd23f' : '#ff4a4a');
  }
  // puffs of the thrusters, the mist of the bay, swirls of the wormhole, glitter
  for (const p of G.parts) {
    if (p.t === 'cloud') { const ff = p.life / p.ml; ctx.globalAlpha = Math.min(.42, ff * .6); disc(Math.round(p.x), Math.round(p.y), Math.round(5 + (1 - ff) * 13), '#c4c7cf'); }
    else if (p.t === 'puff') { const ff = p.life / p.ml; ctx.globalAlpha = ff * .8; disc(Math.round(p.x), Math.round(p.y), Math.max(1, Math.round(3 - ff * 2)), '#f2f8ff'); }
    else if (p.t === 'mist') { const ff = p.life / p.ml; ctx.globalAlpha = ff * .5; disc(Math.round(p.x), Math.round(p.y), Math.round(2 + (1 - ff) * 5), '#ffffff'); }
    else if (p.t === 'warp' || p.t === 'glit') { ctx.globalAlpha = p.life / p.ml; R1(Math.round(p.x), Math.round(p.y), p.t === 'glit' ? 1 : 2, p.t === 'glit' ? 1 : 2, p.col); }
  }
  ctx.globalAlpha = 1;
}

// on the screen: red arrows at the edge where an asteroid comes from, the warning triangle towards the black hole before it opens, its violet shimmer
function drawSpaceSky() {
  const T = G.T, ev = T.ev, P = G.player; if (!ev) return;
  if (ev.spAsts) for (const a of ev.spAsts) {
    if (a.t > AST.warn || !P) continue;
    // only asteroids that will cross the road somewhere you can see (or close to you), as long as they are not on the screen yet
    if (!inView(a.tx, a.ty, 60) || inView(a.x, a.y, -4)) continue;
    if (!a.beep) { a.beep = true; SFX.radar(); }
    const cx = VW / 2, cy = VH / 2 + 8, dx = a.x - cam.x - cx, dy = a.y - cam.y - cy, k = Math.min((VW / 2 - 14) / Math.abs(dx || 1e-3), (VH / 2 - 22) / Math.abs(dy || 1e-3));
    const x = cx + dx * k, y = cy + dy * k, an = Math.atan2(dy, dx), bl = ((G.time * 8) | 0) % 2;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(an + Math.PI);
    ctx.fillStyle = '#1b120c'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = bl ? '#ff3b3b' : '#ffd0d0'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // the warning triangle over the place where a meteorite will strike
  for (const I of ev.spImps) if (I.t >= 0 && I.t < IMP.warn) { ctx.save(); ctx.translate(-cam.x, -cam.y); warnAt(I.x, I.y - 12, cam.x, cam.y); ctx.restore(); }
  // in the wormhole: streaks of light rush past, violet to turquoise, a white flash at the end
  if (P && P.spWarp) {
    const f = P.spWarp.t / WARP.fly, ox = P.x - cam.x, oy = P.y - cam.y; ctx.globalAlpha = Math.min(.85, f * 5); ctx.fillStyle = '#0a0420'; ctx.fillRect(0, 0, VW, VH);
    for (let q = 0; q < 90; q++) { const a = hash(q, 1, 164) * TAU + f * 2, d = 10 + ((hash(q, 2, 164) + f * 2.4) % 1) * 300, l = 6 + d * .22; ctx.globalAlpha = .9; ctx.strokeStyle = q % 5 === 0 ? '#ffffff' : f + hash(q, 3, 164) * .4 > .7 ? '#4ff0e0' : '#b05aff'; ctx.lineWidth = d > 120 ? 2 : 1; ctx.beginPath(); ctx.moveTo(ox + Math.cos(a) * d, oy + Math.sin(a) * d); ctx.lineTo(ox + Math.cos(a + .06) * (d + l), oy + Math.sin(a + .06) * (d + l)); ctx.stroke(); }
    if (f > .82) { ctx.globalAlpha = (f - .82) / .18 * .8; ctx.fillStyle = '#e8fffc'; ctx.fillRect(0, 0, VW, VH); } ctx.globalAlpha = 1;
  }
  const [hx, hy] = T.space.hole;
  if (ev.spHolePre && !ev.spHole) { ctx.save(); ctx.translate(-cam.x, -cam.y); warnAt(hx, hy, cam.x, cam.y); ctx.restore(); }
  if (ev.spHole && P) { const d = Math.hypot(P.x - hx, P.y - hy), R = holeReach(T) + 40; if (d < R) { ctx.fillStyle = 'rgba(70,20,120,' + (.16 * (1 - d / R)).toFixed(3) + ')'; ctx.fillRect(0, 0, VW, VH); } }
}

// ---------- hooks: how the core calls this track (hooks.js; what each hook does: _template.js) ----------
/** @type {import('./_template.js').TrackHooks} */
export const spaceHooks = {
  stuck: warpFly, drawCar: c => !!c.spWarp, // (inside the wormhole)
  init: initSpace, events: { asteroiden: initAsteroids, schwarzesloch: initHole }, update: spaceUpdate, collisions: spaceCollisions,
  // nothing beside the road: no grip, no gas (the car drifts off); the ice dust of the ring: a little faster than a platform, a little more grip than there
  surf: c => c.surf === 0 ? [1, .3, .15, 0] : c.surf === RING ? [1.06, 3.4 * c.def.turn * c.def.turn, .95, 1] : null,
  target: spaceTarget, lane: spaceLane, throttle: spaceThrottle, ground: spaceGround, noRespawn: t => t === 0, respawn: spaceRespawn,
  drawFall(c, F, lv) { if (c.fallKind !== 'space') return false; drawSpaceFall(c, F, lv); return true; }, // drifting off, then the tractor beam
  drawGround: drawSpaceGround, drawAbove: drawSpaceAbove, drawSky: drawSpaceSky,
};
