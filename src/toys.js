import { G } from './g.js';
import { SFX, noise, voice } from './audio.js';
import { HALF, LAPS, SS, TAU, VH, VW, angDiff, clamp, ctx, hash, mk, rotIndex } from './core.js';
import { R1, disc } from './gfx.js';
import { nearObstacles } from './grid.js';
import { darkRect, warnAt } from './kit.js';
import { addP } from './particles.js';
import { inView, near } from './trackfx.js';
import { tctx } from './tracks.js';
import { DUST, FLOORU, KD, PLATE, loopAt, loopSpeed } from './toymap.js';
import { bctx, snap } from './undo.js';

// ---------- Spielzimmer Rev 3 while racing (plaene/SPIELZIMMER_REV2.md, "Nacharbeit") ----------
// Everything happens on the floor; the way leads under the bed. The bed is a picture of its own that lies over the cars; when you come near one of its
// two gates it fades away and you see what is under it: dark (a light map), light falls in at the gates and along the open side, faint slats
// above you. Side ways: the trail through the dust (shorter, but slow and grey), the lane full of plasticine, the wash bay.
// Event "spielzeug": the wooden train goes round its loop and stops at its station (wooden barriers close; you can drive through them, they fold
// away; the train throws you round), a wind-up car drives straight across the rug, marbles roll out of a glass jar across the way into the
// town (a rattle first), the domino tower in the town falls across the way when you touch it (then you bump over the dominoes; 20 s later it
// stands up again).
// Event "saugroboter": in lap 2 the robot vacuum wakes up in its dock (a beep, blue blinking) and then cleans the ROUTE: it drives along the whole way on
// the floor (from the bed round the start straight, through the town to the other side of the bed and back), so everybody meets it. When a car comes
// near in front of it, its light turns red, it beeps and moves over to the side the car is on (a warning triangle when it is you). Whoever comes into
// its ring is pulled over and held back, whoever touches it is swallowed and spat out behind it, dusty grey. It leaves the start line free (it drives
// round it). It eats marbles, fallen dominoes, the patches of plasticine and the tyre marks. Never under the bed.
// Event "schlafenszeit": in the last lap the lamp flickers, a click, the light goes out: dark with headlights, the star projector on the
// night table throws turning beams of light full of stars over the floor round it, the night light at the wall keeps the start line and the grid in light, a gap of light under the
// door. Fields in T.ev start with toy (T22).

const TRAIN = { v: 62, n: 3, gap: 19, hit: 12, stop: 3, warn: 58 };
const WIND = { v: 58, run: 7, wind: 2.2, r: 9 };
const MARBLE = { every: 6.5, warn: 1.1, v: 96, r: 5, rest: 5 };
const DOMINO = { dt: .07, back: 20, rise: .6 };
const ROBOT = { v: 50, hunt: 62, side: 24, weave: 16, calm: 4, spared: 9, reach: 88, pull: 58, base: 12, drag: 1.5, eat: 21, r: 16, see: 130, wait: 2.4, swing: 54 };
const NIGHT = { flick: 1.1 };
// the computer cars, by difficulty: which off-road cars take the trail through the dust and the lane of plasticine (a few others by mistake), how dirty a car
// has to be for the wash bay, how far they keep from the robot
const AI = { dust: [.35, .5, .7], knete: [.4, .55, .7], slip: [.12, .06, 0], dirty: [.4, .55, .7], dodge: [3, 5, 8] };
const vol = (x, y, k = 1) => clamp(1 - near(x, y) / 380, 0, 1) * k;
const lastLap = () => !!G.player && G.player.lap >= LAPS && (G.state === 'race' || G.state === 'finish');
const inBed = (S, x, y) => x >= S.bed[0] && x < S.bed[2] && y >= S.bed[1] && y < S.bed[3];
const jOf = (T, x, y) => clamp(y | 0, 0, T.H - 1) * T.W + clamp(x | 0, 0, T.W - 1);

// ----- the sounds of the toy room (only here, so they live here) -----
const SND = {
  toot: v => { for (const [t, f] of [[0, 784], [.2, 622]]) { voice({ t, type: 'triangle', f, to: f * 1.01, a: .02, hold: .13, d: .08, vol: .09 * v, lp: 2600 }); noise({ t, type: 'bandpass', f: f * 2, q: 3, a: .02, hold: .1, d: .06, vol: .03 * v }); } },
  klack: v => { noise({ type: 'bandpass', f: 2300, q: 3, d: .03, vol: .22 * v }); voice({ type: 'square', f: 720, to: 420, d: .04, vol: .05 * v, lp: 2000 }); },
  domino: v => { noise({ type: 'bandpass', f: 2800 + Math.random() * 600, q: 4, d: .02, vol: .16 * v }); voice({ type: 'triangle', f: 1100, to: 800, d: .03, vol: .04 * v }); },
  ratchet: v => { for (let i = 0; i < 12; i++) noise({ t: i * .05, type: 'bandpass', f: 3200, q: 6, d: .014, vol: .12 * v }); },
  marbles: v => { for (let i = 0; i < 8; i++) voice({ t: i * .09 + Math.random() * .03, f: 2200 + Math.random() * 1800, a: .001, d: .05, vol: .06 * v }); },
  marbleHit: v => { voice({ f: 2600, to: 1800, a: .001, d: .08, vol: .1 * v }); noise({ type: 'highpass', f: 4000, d: .02, vol: .1 * v }); },
  slurp: v => { noise({ type: 'bandpass', f: 300, to: 3400, a: .05, hold: .25, d: .25, vol: .3 * v, q: 2 }); voice({ type: 'sawtooth', f: 240, to: 70, a: .02, hold: .2, d: .3, vol: .07 * v, lp: 900 }); },
  suck: v => { noise({ type: 'bandpass', f: 500 + 700 * v, to: 900 + 1400 * v, a: .12, hold: .22, d: .2, vol: .2 * v, q: 1.4 }); },
  chew: v => { for (let i = 0; i < 12; i++) noise({ t: i * .07, type: 'bandpass', f: 900 + (i % 3) * 600, q: 3, d: .035, vol: .13 * v }); },
  spit: v => { voice({ f: 520, to: 140, d: .16, vol: .25 * v }); noise({ type: 'lowpass', f: 1600, to: 300, d: .18, vol: .22 * v }); },
  beep: () => { for (const [t, f] of [[0, 1568], [.16, 2093], [.32, 1568]]) voice({ t, type: 'square', f, a: .003, hold: .07, d: .05, vol: .05, lp: 4000 }); },
  hum: v => { voice({ type: 'sawtooth', f: 96, to: 92, a: .3, hold: 1.4, d: .4, vol: .05 * v, lp: 500 }); noise({ type: 'bandpass', f: 900, q: .8, a: .3, hold: 1.4, d: .4, vol: .04 * v }); },
  brush: v => { for (let i = 0; i < 7; i++) noise({ t: i * .08, type: 'bandpass', f: 1300 + (i % 2) * 500, q: 1.2, a: .02, d: .06, vol: .14 * v }); },
  click: () => { noise({ type: 'highpass', f: 3000, d: .02, vol: .3 }); voice({ type: 'square', f: 1400, d: .015, vol: .08, lp: 4000 }); },
  flicker: () => { for (let i = 0; i < 6; i++) noise({ t: i * .16 + Math.random() * .05, type: 'bandpass', f: 120, q: 4, d: .05, vol: .12 }); },
  plink: () => { for (const [t, f] of [[0, 1568], [.08, 2093], [.16, 2637]]) voice({ t, f, a: .002, d: .25, vol: .05 }); },
  dust: v => { noise({ type: 'bandpass', f: 900, to: 500, q: .8, a: .04, d: .2, vol: .1 * v }); },
  growl: v => { voice({ type: 'sawtooth', f: 70, to: 55, a: .1, hold: .4, d: .4, vol: .07 * v, lp: 400 }); noise({ type: 'lowpass', f: 300, a: .1, hold: .3, d: .3, vol: .06 * v }); },
};

function initToys(T) {
  const ev = T.ev, S = T.toys;
  ev.toyOn = false; ev.toyRobotOn = false; ev.toyNightOn = false;
  ev.toyGate = S.cross.map(() => 0); ev.toyKnock = S.cross.map(() => [0, 0]); ev.toyClosed = S.cross.map(() => false);
  S.under = false; S.open = 0;
  // the train waits at its station at the top of the loop (that is where it stays when the event is off)
  ev.toyTrain = { th: -Math.PI / 2, wait: 2, prev: -Math.PI / 2 };
  ev.toyWind = null; ev.toyMarbles = []; ev.toyMarbleN = 0; ev.toyMarbleNext = 5; ev.toyMarbleWarn = 0; ev.toyDomino = null; ev.toyRobot = null;
  ev.toyDark = 0; ev.toyDarkOn = false; ev.toyFlick = 0; ev.toyKnete = S.knete.map(() => true); ev.toyFade = 0; ev.toyGrowl = 3; ev.obst = [];
}

function initToyEvents(T) {
  const ev = T.ev, S = T.toys; ev.toyOn = true;
  ev.toyWind = { x: S.wind.start[0], y: S.wind.start[1], a: .4, run: WIND.run, wind: 0, key: 0, n: 0 };
  ev.toyDomino = { st: 'up', t: 0, gone: [] };
}

function initRobot(T) {
  const S = T.toys, [x, y] = S.robot.dock, N = T.N, iA = (S.outI + 34) % N, iB = (S.inI - 34 + N) % N;
  // its way: the points of the centre line on the floor, from where the way comes out of the bed (iA) over the start line to where it goes in (len
  // points); p = where it is, o = how far beside the middle; it starts on the start straight beside its dock, against the traffic
  let q0 = 0, bd = 1e9; const len = (iB - iA + N) % N;
  for (let q = 0; q < len; q++) { const p = T.path[(iA + q) % N], d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; q0 = q; } }
  T.ev.toyRobotOn = true; T.ev.toyRobot = { x: x + 26, y, a: 0, out: false, wait: ROBOT.wait, dock: true, iA, len, p: q0, dir: -1, o: 0, chew: 0, calm: 0, humT: 0, suckT: 0, eaten: 0, prey: null, pull: null, blink: 0 };
}

function initNight(T) { T.ev.toyNightOn = true; }

// ======================================================= every step (before the physics)

function toyUpdate(T, dt) {
  const ev = T.ev, S = T.toys, P = G.player;
  // where you are: under the bed (the music is muffled, no sunbeams); near its gates the bed fades away so that you see the way under it in time
  S.under = !!(P && P.fall <= 0 && inBed(S, P.x, P.y));
  const gate = P && S.gates.some(([gx, gy], k) => Math.hypot(P.x - gx, P.y - gy) < (k ? 60 : 130));
  S.open = clamp(S.open + (S.under || gate ? 3 : -3) * dt, 0, 1);
  updateTrain(T, dt);
  if (ev.toyOn) { updateWind(T, dt); updateMarbles(T, dt); updateDomino(T, dt); }
  if (ev.toyRobotOn) updateRobot(T, dt);
  // bedtime: in the last lap the lamp flickers, a click, the light goes out
  if (ev.toyNightOn && lastLap() && !ev.toyDarkOn) {
    if (ev.toyFlick <= 0) { ev.toyFlick = NIGHT.flick; SND.flicker(); }
    ev.toyFlick -= dt;
    if (ev.toyFlick <= 0) { ev.toyDarkOn = true; ev.toyFlick = 0; SND.click(); }
  }
  ev.toyDark = clamp(ev.toyDark + (ev.toyDarkOn ? dt / .5 : -dt), 0, 1);
  // the computer cars steer round the robot, the wind-up car and rolling marbles
  const ob = ev.obst; ob.length = 0;
  const R = ev.toyRobot; if (R && R.out) for (const q of [0, 40]) ob.push({ x: R.x + Math.cos(R.a) * q, y: R.y + Math.sin(R.a) * q, r: ROBOT.r + AI.dodge[G.raceDiff || 0] }); // (it comes towards them: they see it early)
  if (ev.toyWind) ob.push({ x: ev.toyWind.x, y: ev.toyWind.y, r: WIND.r });
  for (const m of ev.toyMarbles) if (Math.hypot(m.vx, m.vy) > 20) ob.push({ x: m.x, y: m.y, r: MARBLE.r });
  // the car wash: soap bubbles
  const W = S.wash;
  if (inView(W.x, W.y) && Math.random() < dt * 26) addP({ t: 'bub', x: W.x + (Math.random() - .5) * 56, y: W.y + (Math.random() - .5) * 34, vx: (Math.random() - .5) * 10, vy: -10 - Math.random() * 10, life: .9, ml: .9 });
  // the monster under the bed growls now and then while you are near it
  if (S.under && (ev.toyGrowl -= dt) <= 0) { ev.toyGrowl = 5 + Math.random() * 4; const v = vol(S.monster[0], S.monster[1], .8); if (v > .1) SND.growl(v); }
  // tyre marks and plasticine splashes fade away slowly (they do not stain the room for good, 1S14-4)
  if ((ev.toyFade += dt) > .5) { ev.toyFade = 0; tctx.globalCompositeOperation = 'destination-out'; tctx.globalAlpha = .035; tctx.fillStyle = '#000'; tctx.fillRect(0, 0, T.W, T.H); tctx.globalAlpha = 1; tctx.globalCompositeOperation = 'source-over'; }
}

// ----- the wooden train: round the loop, a stop at the station at the top, the barriers close while it is near a crossing -----
function updateTrain(T, dt) {
  const ev = T.ev, S = T.toys, L = S.train, tr = ev.toyTrain;
  if (ev.toyOn) {
    if (tr.wait > 0) tr.wait -= dt;
    else {
      tr.prev = tr.th; tr.th += TRAIN.v / loopSpeed(L, tr.th) * dt;
      // once a round it stops at the station (the top of the loop, away from the road)
      const st = -Math.PI / 2 + TAU * Math.ceil((tr.prev + Math.PI / 2) / TAU - 1e-6);
      if (tr.prev < st && tr.th >= st) { tr.th = st; tr.wait = TRAIN.stop; const p = loopAt(L, st), v = vol(p.x, p.y); if (v > .05) SND.toot(v); }
    }
  }
  const P = trainPieces(S, tr);
  S.cross.forEach((cr, k) => {
    // closed while the engine comes close or a piece of the train is still on the crossing
    const head = P[0], dh = Math.hypot(head.x - cr.x, head.y - cr.y), app = ((cr.th - tr.th) % TAU + TAU) % TAU < 1.4;
    const shut = ev.toyOn && tr.wait <= 0 && ((dh < TRAIN.warn && app) || P.some(p => Math.hypot(p.x - cr.x, p.y - cr.y) < 26));
    if (shut && !ev.toyClosed[k]) { const v = vol(cr.x, cr.y); if (v > .05) SND.toot(v * .8); }
    ev.toyClosed[k] = shut;
    ev.toyGate[k] = clamp(ev.toyGate[k] + (shut ? dt * 3 : -dt * 2), 0, 1);
    ev.toyKnock[k] = ev.toyKnock[k].map(q => Math.max(0, q - dt / 1.2));
  });
}

// the engine and its wagons: positions along the loop (each one a fixed distance behind the one in front)
function trainPieces(S, tr) {
  const L = S.train, out = [];
  let th = tr.th;
  for (let k = 0; k < TRAIN.n; k++) {
    const p = loopAt(L, th), q = loopAt(L, th + .05);
    out.push({ x: p.x, y: p.y, a: Math.atan2(q.y - p.y, q.x - p.x), k });
    th -= TRAIN.gap / loopSpeed(L, th);
  }
  return out;
}

// ----- the wind-up car -----
function updateWind(T, dt) {
  const w = T.ev.toyWind, [x0, y0, x1, y1] = T.toys.wind.box;
  if (w.run > 0) {
    w.run -= dt;
    const v = WIND.v * Math.min(1, w.run / 1.2), nx = w.x + Math.cos(w.a) * v * dt, ny = w.y + Math.sin(w.a) * v * dt;
    let hit = nx < x0 || nx > x1 || ny < y0 || ny > y1;
    if (nx < x0 || nx > x1) w.a = Math.PI - w.a;
    if (ny < y0 || ny > y1) w.a = -w.a;
    if (!hit) for (const o of nearObstacles(T.grid, nx, ny)) {
      const dx = nx - o.x, dy = ny - o.y, d = Math.hypot(dx, dy);
      if (d < o.r + WIND.r && d > 0) { const n = Math.atan2(dy, dx); w.a = 2 * n - w.a + Math.PI + (hash(w.n++, 1, 151) - .5) * .6; hit = true; break; }
    }
    if (hit) { if (inView(w.x, w.y)) SND.klack(vol(w.x, w.y, .6)); }
    else { w.x = nx; w.y = ny; }
    w.key += dt * 3 * Math.min(1, w.run);
    if (w.run <= 0) { w.wind = WIND.wind; if (inView(w.x, w.y, 80)) SND.ratchet(vol(w.x, w.y)); }
  } else {
    // wound up again by an invisible hand: the key turns fast, then off it goes in a new direction
    w.wind -= dt; w.key += dt * 14;
    if (w.wind <= 0) { w.run = WIND.run; w.a += 1.2 + hash(w.n++, 2, 151) * 3; }
  }
}

// ----- marbles out of the glass jar, across the way into the town (more from lap 2 of the leader) -----
function updateMarbles(T, dt) {
  const ev = T.ev, M = T.toys.marble, lead = G.cars.reduce((m, c) => Math.max(m, c.lap || 1), 1);
  if (ev.t >= ev.toyMarbleNext - MARBLE.warn && ev.toyMarbleWarn <= 0) { ev.toyMarbleWarn = MARBLE.warn; const v = vol(M.out[0], M.out[1]); if (v > .05) SND.marbles(v); }
  if (ev.toyMarbleWarn > 0) {
    ev.toyMarbleWarn -= dt;
    if (ev.toyMarbleWarn <= 0) {
      const n = ev.toyMarbleN++, a = Math.atan2(M.dir[1], M.dir[0]) + (hash(n, 1, 152) - .5) * .5, sp = MARBLE.v * (.85 + hash(n, 2, 152) * .3);
      ev.toyMarbles.push({ x: M.out[0], y: M.out[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rest: 0, col: n % 4, rot: 0 });
      if (hash(n, 3, 152) < (lead >= 2 ? .75 : .35)) ev.toyMarbles.push({ x: M.out[0] + 4, y: M.out[1] + 2, vx: Math.cos(a + .25) * sp * .8, vy: Math.sin(a + .25) * sp * .8, rest: 0, col: (n + 2) % 4, rot: 0 });
      ev.toyMarbleNext = ev.t + MARBLE.every * (lead >= 2 ? .75 : 1) * (.8 + hash(n, 4, 152) * .4);
    }
  }
  for (const m of ev.toyMarbles) {
    const f = Math.exp(-.35 * dt); m.vx *= f; m.vy *= f;
    const nx = m.x + m.vx * dt, ny = m.y + m.vy * dt;
    let ok = nx > 26 && ny > 26 && nx < T.W - 26 && ny < T.H - 26;
    if (!ok) { if (nx <= 26 || nx >= T.W - 26) m.vx = -m.vx * .6; else m.vy = -m.vy * .6; }
    else for (const o of nearObstacles(T.grid, nx, ny)) {
      const dx = nx - o.x, dy = ny - o.y, d = Math.hypot(dx, dy);
      if (d < o.r + MARBLE.r && d > 0) { const ux = dx / d, uy = dy / d, vn = m.vx * ux + m.vy * uy; if (vn < 0) { m.vx -= 1.7 * vn * ux; m.vy -= 1.7 * vn * uy; } ok = false; break; }
    }
    if (ok) { m.x = nx; m.y = ny; }
    m.rot += Math.hypot(m.vx, m.vy) * dt / MARBLE.r;
    if (Math.hypot(m.vx, m.vy) < 10) m.rest += dt;
  }
  ev.toyMarbles = ev.toyMarbles.filter(m => m.rest < MARBLE.rest && !m.eaten);
}

// ----- the domino tower: knocked over, the stones fall one after another across the way; 20 s later it stands up again -----
function updateDomino(T, dt) {
  const D = T.ev.toyDomino, Q = T.toys.domino; D.t += dt;
  if (D.st === 'up') D.wob = Math.max(0, (D.wob || 0) - dt);
  if (D.st === 'fall') {
    const k = Math.floor(D.t / DOMINO.dt);
    if (k !== D.k && k <= Q.n) { D.k = k; if (k < Q.n) SND.domino(vol(Q.x, Q.y + k * Q.step)); }
    if (D.t > DOMINO.back) { D.st = 'rise'; D.t = 0; }
  } else if (D.st === 'rise' && D.t > DOMINO.rise) { D.st = 'up'; D.t = 0; D.gone = []; if (inView(Q.x, Q.y)) SND.plink(); }
}

// how many dominoes lie on the way already (they fall one after another)
const fallen = D => D.st === 'fall' ? Math.min(G.T.toys.domino.n, Math.floor(D.t / DOMINO.dt) + 1) : 0;

// ----- the robot vacuum: out of its dock in lap 2, then along the way on the floor, to and fro; a car near in front of it is hunted: red light, a beep,
// and it moves over to that side. It pulls the cars near it, eats marbles, fallen dominoes, the plasticine and the tyre marks -----
function updateRobot(T, dt) {
  const R = T.ev.toyRobot, S = T.toys, N = T.N, P = G.player;
  if (!R.out) {
    if (!P || P.lap < 2) return;
    R.out = true; R.blink = ROBOT.wait; SND.beep();
  }
  R.blink = Math.max(0, R.blink - dt); R.chew = Math.max(0, R.chew - dt); R.calm = Math.max(0, R.calm - dt); // (calm: after a catch it is full for a moment, no hunting, no suction)
  if ((R.wait -= dt) > 0) return;
  const ok = c => c.fall <= 0 && c.z <= 0 && c.ghost <= 0 && !(c.tySpared > T.ev.t) && !inBed(S, c.x, c.y); // (a car it has just had is left alone for a while)
  const at = p => (R.iA + clamp(Math.round(p), 0, R.len - 1)) % N, here = at(R.p), to = i => (((i - here + N + N / 2) % N) - N / 2) * R.dir;
  // the car it hunts: the nearest one in front of it
  let prey = null, bd = ROBOT.see * 2;
  if (R.calm <= 0) for (const c of G.cars) {
    if (!ok(c)) continue;
    const ahead = to(c.idx), d = Math.hypot(c.x - R.x, c.y - R.y);
    if (ahead > -12 && ahead < ROBOT.see && d < bd) { bd = d; prey = c; }
  }
  if (prey && prey !== R.prey && prey === P) SND.beep();
  R.prey = prey;
  if (R.chew <= 0) {
    const v = R.prey ? ROBOT.hunt : ROBOT.v;
    if (R.dock) {
      // out of the dock straight to the way
      const q = T.path[here], d = Math.hypot(q.x - R.x, q.y - R.y);
      if (d < 3) R.dock = false; else { R.a = Math.atan2(q.y - R.y, q.x - R.x); R.x += Math.cos(R.a) * Math.min(d, v * dt); R.y += Math.sin(R.a) * Math.min(d, v * dt); }
    } else {
      // it waits at a closed barrier; at the ends of its way it turns
      if (!S.cross.some((cr, k) => T.ev.toyGate[k] > .2 && to(cr.i) > 8 && to(cr.i) < 26)) R.p += R.dir * v * dt / 2;
      if (R.p <= 0) { R.p = 0; R.dir = 1; } else if (R.p >= R.len - 1) { R.p = R.len - 1; R.dir = -1; }
      const i = at(R.p), p = T.path[i], n = T.nrm[i], line = Math.min(i, N - i) < 62, side = (x, y) => (x - p.x) * n.x + (y - p.y) * n.y;
      // beside the middle: to the side of its prey, else to a patch of plasticine, else to and fro; at the start line far out on the pile (the line stays free)
      let want = Math.sin(T.ev.t * .5) * ROBOT.weave;
      if (line) want = (n.x < 0 ? 1 : -1) * ROBOT.swing;
      else if (R.prey) want = clamp(side(R.prey.x, R.prey.y), -24, 24);
      else S.knete.forEach(([kx, ky], k) => { if (T.ev.toyKnete[k] && Math.hypot(kx - p.x, ky - p.y) < 50) want = clamp(side(kx, ky), -22, 22); });
      const sv = (line ? 46 : ROBOT.side) * dt; R.o += clamp(want - R.o, -sv, sv);
      const nx = p.x + n.x * R.o, ny = p.y + n.y * R.o;
      if (Math.hypot(nx - R.x, ny - R.y) > .05) R.a += clamp(angDiff(Math.atan2(ny - R.y, nx - R.x), R.a), -5 * dt, 5 * dt);
      R.x = nx; R.y = ny;
    }
  }
  // the suction: inside the ring a car is pulled over (the tyres do not hold it) and held back; heavy off-road cars hold on better
  R.pull = null;
  if (R.calm <= 0) for (const c of G.cars) {
    if (!ok(c)) continue;
    const dx = R.x - c.x, dy = R.y - c.y, d = Math.hypot(dx, dy); if (d >= ROBOT.reach || d < 1) continue;
    const k = 1 - d / ROBOT.reach, s = Math.min(d, (ROBOT.base + ROBOT.pull * k) / c.def.mud * dt), f = Math.exp(-ROBOT.drag * k * dt);
    c.x += dx / d * s; c.y += dy / d * s; c.vx *= f; c.vy *= f;
    if (!c.ai) R.pull = c;
    if (Math.random() < dt * 26 * k) addP({ t: 'dust', x: c.x + dx / d * 8, y: c.y + dy / d * 8, vx: dx / d * 90, vy: dy / d * 90, life: .4, ml: .4 });
  }
  if (R.pull && (R.suckT -= dt) <= 0) { R.suckT = .45; SND.suck(clamp(1.2 - Math.hypot(R.x - R.pull.x, R.y - R.pull.y) / ROBOT.reach, .2, 1)); }
  R.humT -= dt;
  if (R.humT <= 0) { R.humT = 1.8; const v = vol(R.x, R.y); if (v > .05) SND.hum(v); }
  // it eats marbles, fallen dominoes, the plasticine (the way gets cleaner) and the tyre marks
  for (const m of T.ev.toyMarbles) if (Math.hypot(m.x - R.x, m.y - R.y) < ROBOT.eat) m.eaten = true;
  const D = T.ev.toyDomino, Q = S.domino;
  if (D && D.st === 'fall') for (let k = 0; k < fallen(D); k++) if (!D.gone[k] && Math.hypot(Q.x - R.x, Q.y + Q.step * (k + .5) - R.y) < ROBOT.eat) D.gone[k] = true;
  S.knete.forEach(([kx, ky, kr], k) => { if (T.ev.toyKnete[k] && Math.hypot(kx - R.x, ky - R.y) < kr + 6) { T.ev.toyKnete[k] = false; eatKnete(T, k); SND.slurp(vol(kx, ky, .5)); } });
  tctx.globalCompositeOperation = 'destination-out'; tctx.globalAlpha = .3; tctx.fillStyle = '#000'; tctx.fillRect(R.x - 14, R.y - 14, 28, 28); tctx.globalAlpha = 1; tctx.globalCompositeOperation = 'source-over';
}

// the robot sucks up a patch of plasticine: the baseplate or the parquet under it again (picture and terrain; events.js puts it back after the race)
function eatKnete(T, k) {
  const S = T.toys, [kx, ky, kr] = S.knete[k], R = Math.ceil(kr * 1.5), x0 = Math.max(0, kx - R | 0), y0 = Math.max(0, ky - R | 0), w = R * 2 + 2, h = R * 2 + 2;
  snap(T, x0, y0, w, h);
  const b = bctx(T), img = b.getImageData(x0, y0, w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = (y0 + y) * T.W + x0 + x, c = S.kneteUnder.get(j); if (!c || T.ter[j] !== 2) continue;
    const q = (y * w + x) * 4; d[q] = c[0][0]; d[q + 1] = c[0][1]; d[q + 2] = c[0][2]; T.ter[j] = c[1];
  }
  b.putImageData(img, x0, y0);
  for (let q = 0; q < 10; q++) addP({ t: 'dust', x: kx + (Math.random() - .5) * kr * 2, y: ky + (Math.random() - .5) * kr * 2, vx: (Math.random() - .5) * 20, vy: (Math.random() - .5) * 20, life: .6, ml: .6 });
}

// ======================================================= collisions (after the walls)

function toyCollisions() {
  const T = G.T, ev = T.ev, S = T.toys; if (!ev || !S) return;
  const floor = c => c.fall <= 0 && c.z <= 0 && c.ghost <= 0;
  // the train throws a car round (softer than the real one)
  if (ev.toyOn) for (const p of trainPieces(S, ev.toyTrain)) for (const c of G.cars) {
    if (!floor(c) || c.stun > 0) continue;
    const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy); if (d > TRAIN.hit + 9 || d === 0) continue;
    c.vx = Math.cos(p.a) * 150 + dx / d * 70; c.vy = Math.sin(p.a) * 150 + dy / d * 70; c.spin = 14; c.stun = 1.1; c.boost = 0;
    if (!c.ai) SFX.crash(); else if (near(c.x, c.y) < 260) SFX.bump();
  }
  // the wooden barriers fold away when a car drives through them
  S.cross.forEach((cr, k) => {
    if (ev.toyGate[k] < .5) return;
    const tg = T.tan[cr.i];
    for (const c of G.cars) for (const s of [0, 1]) {
      const bx = cr.x - tg.x * (s ? -18 : 18), by = cr.y - tg.y * (s ? -18 : 18), a = (c.x - bx) * tg.x + (c.y - by) * tg.y;
      if (Math.abs(a) < 6 && Math.hypot(c.x - bx, c.y - by) < HALF + 4 && ev.toyKnock[k][s] <= 0 && Math.hypot(c.vx, c.vy) > 25) { ev.toyKnock[k][s] = 1; SND.klack(c.ai ? vol(c.x, c.y, .6) : 1); }
    }
  });
  // the wind-up car: pushed away, a hard hit makes the car spin
  const w = ev.toyWind;
  if (w) for (const c of G.cars) {
    if (!floor(c)) continue;
    const dx = c.x - w.x, dy = c.y - w.y, d = Math.hypot(dx, dy), mn = WIND.r + 9; if (d >= mn || d === 0) continue;
    const nx = dx / d, ny = dy / d, vn = c.vx * nx + c.vy * ny;
    c.x = w.x + nx * mn; c.y = w.y + ny * mn;
    if (vn < -40 && !c.stun) { c.vx = nx * 120; c.vy = ny * 120; c.spin = 10; c.stun = .7; if (!c.ai) SFX.bump(); SND.klack(c.ai ? vol(c.x, c.y, .5) : 1); }
    else if (vn < 0) { c.vx -= 1.4 * vn * nx; c.vy -= 1.4 * vn * ny; }
    w.a = Math.atan2(-ny, -nx);
  }
  // marbles: the car spins for a moment (not again for 6 s), the marble flies off; the second hit sends it under the furniture, so that one lying in a
  // corner never holds a car for long
  for (const m of ev.toyMarbles) for (const c of G.cars) {
    if (!floor(c)) continue;
    const dx = c.x - m.x, dy = c.y - m.y, d = Math.hypot(dx, dy), mn = MARBLE.r + 9; if (d >= mn || d === 0) continue;
    const sp = Math.hypot(c.vx, c.vy);
    m.vx = -dx / d * (sp * 1.2 + 40); m.vy = -dy / d * (sp * 1.2 + 40); m.rest = 0;
    if ((m.hits = (m.hits || 0) + 1) >= 2) m.eaten = true;
    if (sp > 30 && !c.stun && !(c.tyMarble > ev.t)) { c.tyMarble = ev.t + 6; c.stun = .5; c.spin = (hash(m.col, ev.toyMarbleN, 154) < .5 ? -1 : 1) * 10; c.vx *= .6; c.vy *= .6; }
    SND.marbleHit(c.ai ? vol(c.x, c.y, .5) : 1);
  }
  // the domino tower falls when a car touches it (it wobbles when one comes close)
  const D = ev.toyDomino, Q = S.domino;
  if (D && D.st === 'up') for (const c of G.cars) {
    if (c.fall > 0 || c.z > 0) continue;
    const d = Math.hypot(c.x - Q.x, c.y - Q.y);
    if (d < 60) D.wob = .3;
    if (d < 17 && Math.hypot(c.vx, c.vy) > 15) { D.st = 'fall'; D.t = 0; D.k = -1; D.gone = []; break; }
  }
  // the robot swallows a car that comes too close
  const R = ev.toyRobot;
  if (R && R.out && R.calm <= 0) for (const c of G.cars) {
    if (c.tySpared > ev.t || !floor(c) || inBed(S, c.x, c.y)) continue;
    if (Math.hypot(c.x - R.x, c.y - R.y) > ROBOT.eat) continue;
    c.fall = 1.2; c.fallT0 = 1.2; c.fallKind = 'suck'; c.fx0 = c.x; c.fy0 = c.y; c.vx = c.vy = 0; c.boost = 0; c.stun = 0; c.spit = R;
    R.chew = 1.2; R.calm = ROBOT.calm; R.eaten++; R.prey = null;
    SND.slurp(c.ai ? vol(c.x, c.y, .6) : 1); SND.chew(c.ai ? vol(c.x, c.y, .4) : .8);
  }
}

// ======================================================= the ground under a car (from update.js)

function toyGround(c, j, sp, dt) {
  const T = G.T, S = T.toys, ev = T.ev;
  // the dust under the bed: slow like mud, it makes the car grey; a soft wipe
  if (c.surf === DUST) {
    c.cem = !!c.Fc; c.dirt = Math.min(1, c.dirt + .4 * dt * (sp > 8 ? 1 : .3));
    if (sp > 20 && Math.random() < dt * 14) addP({ t: 'dust', x: c.x + (Math.random() - .5) * 14, y: c.y + (Math.random() - .5) * 10, vx: (Math.random() - .5) * 16, vy: (Math.random() - .5) * 16, life: .7, ml: .7 });
    if (!c.ai && sp > 20 && Math.random() < dt * 3) SND.dust(.8);
  }
  // the baseplate of the town shakes a little
  if (c.surf === PLATE && sp > 30) c.bump = ((G.time * 12 + c.seed) | 0) % 3 === 0 ? 1 : 0;
  // fallen dominoes across the way: bumpy and slow
  const D = ev.toyDomino, Q = S.domino;
  if (D && D.st === 'fall') {
    const n = fallen(D), kk = Math.floor((c.y - Q.y) / Q.step);
    if (Math.abs(c.x - Q.x) < 9 && kk >= 0 && kk < n && !D.gone[kk]) {
      const f = Math.exp(-2.2 * dt); c.vx *= f; c.vy *= f; c.bump = ((G.time * 16) | 0) % 2;
      if (Math.random() < dt * 8) SND.domino(c.ai ? vol(c.x, c.y, .4) : .8);
    }
  }
  // the toy car wash: brushes
  if (c.washing && !c.brushIn) { c.brushIn = true; SND.brush(c.ai ? vol(c.x, c.y, .4) : 1); }
  if (!c.washing) c.brushIn = false;
}

// back after the robot swallowed a car (nothing else falls here): spat out behind it, grey
function toyRespawn(c) {
  const T = G.T, R = c.spit; if (!R) return;
  c.spit = null; c.tySpared = T.ev.t + ROBOT.spared;
  // always on the road behind it (never between the toys beside it), looking the way the race goes
  const i = (R.iA + clamp(Math.round(R.p) - R.dir * 17, 0, R.len - 1)) % T.N, p = T.path[i], n = T.nrm[i], t = T.tan[i], o = clamp(R.o, -14, 14);
  c.x = p.x + n.x * o; c.y = p.y + n.y * o; c.ang = Math.atan2(t.y, t.x); c.vx = t.x * -R.dir * 60; c.vy = t.y * -R.dir * 60; c.idx = i;
  c.cem = !!c.Fc; c.dirt = 1;
  for (let k = 0; k < 14; k++) addP({ t: 'smoke', x: c.x + (Math.random() - .5) * 14, y: c.y + (Math.random() - .5) * 10, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, life: .9, ml: .9 });
  SND.spit(c.ai ? vol(c.x, c.y, .6) : 1);
}

// on a side way (the wash bay, the trail through the dust, the lane of plasticine) a car counts as the place on the centre line its point stands for
function toyProgress(c, best) {
  const T = G.T, S = T.toys, w = S.wayM[jOf(T, c.x, c.y)];
  if (!w) return best;
  const P = S.ways[w - 1].P; let b = 0, bd = 1e12;
  for (let q = 0; q < P.length; q += 2) { const dd = (P[q].x - c.x) ** 2 + (P[q].y - c.y) ** 2; if (dd < bd) { bd = dd; b = q; } }
  return P[b].i;
}

// ======================================================= the computer cars

// a side way: decided shortly before it leaves the road, followed to its end. The dust and the plasticine: the off-road cars that hardly mind dirt; the wash
// bay: only when dirty
function toyTarget(c) {
  const T = G.T, S = T.toys, N = T.N;
  if (c.finished || (G.state !== 'race' && G.state !== 'finish')) { c.tyWay = null; return null; }
  if (!c.tyWay) {
    const diff = G.raceDiff || 0, coin = (c.seed * 4.7 + c.lap * .31) % 1, ahead = i => (i - c.idx + N) % N;
    const pick = (W, yes) => { if (!c.tyWay && ahead(W.i0) >= 2 && ahead(W.i0) < 20 && yes) c.tyWay = { P: W.P, k: 0 }; };
    const off = c.def.mud >= 1.15;
    pick(S.ways[0], c.dirt > AI.dirty[diff]);
    pick(S.ways[1], coin < (off ? AI.dust : AI.slip)[diff]);
    pick(S.ways[2], (coin * 3.7) % 1 < (off ? AI.knete : AI.slip)[diff]);
    if (!c.tyWay) return null;
  }
  const W = c.tyWay, P = W.P; let k = W.k, bd = 1e9;
  for (let q = W.k; q < Math.min(P.length, W.k + 30); q++) { const dd = (P[q].x - c.x) ** 2 + (P[q].y - c.y) ** 2; if (dd < bd) { bd = dd; k = q; } }
  W.k = k;
  if (k >= P.length - 5 || bd > 70 * 70) { c.tyWay = null; return null; }
  const t = P[Math.min(P.length - 1, k + 9)];
  return [t.x, t.y];
}

// wider through the town, waiting at the barriers
function toyLane(c, i, lane) {
  const T = G.T, S = T.toys, ev = T.ev, N = T.N, sp = Math.hypot(c.vx, c.vy), p = T.path[i];
  if (S.kind[jOf(T, p.x, p.y)] === KD.CITY) lane *= 2;
  // a closed barrier ahead: wait for the train
  if (ev) S.cross.forEach((cr, k) => { const a = (cr.i - c.idx + N) % N; if (ev.toyGate[k] > .4 && a > 6 && a < 40 && sp > 20) c.brake = true; });
  return lane;
}

// gas: slow in the wash bay
const toyThrottle = (c, thr) => c.tyWay && c.tyWay.P === G.T.toys.ways[0].P ? Math.min(thr, .6) : thr;

// ======================================================= drawing

// a car the robot swallows shrinks into it. True when the car is drawn here
function drawToyCar(c, F, rot, lv) {
  if (!(c.fall > 0 && c.fallKind === 'suck')) return false;
  const t = Math.min(1, (c.fallT0 - c.fall) / .4), R = c.spit; if (t >= 1 || !R) return true;
  const x = c.fx0 + (R.x - c.fx0) * t, y = c.fy0 + (R.y - c.fy0) * t, s = Math.max(4, Math.round(SS * (1 - t * .8)));
  ctx.drawImage(F.frames[lv][rotIndex(c.ang + t * 6)], Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  return true;
}

// a wooden barrier at a crossing: a post at the road edge, the red and white arm across the road (folded away when a car broke through)
function barrier(cr, k, s, ev) {
  const T = G.T, tg = T.tan[cr.i], nm = T.nrm[cr.i], sg = s ? -1 : 1, bx = cr.x - tg.x * 18 * sg + nm.x * sg * (HALF + 5), by = cr.y - tg.y * 18 * sg + nm.y * sg * (HALF + 5);
  const g = ev.toyGate[k], kn = ev.toyKnock[k][s], ang = Math.atan2(-nm.y * sg, -nm.x * sg) - (1 - g) * 1.45 + kn * 1.6 * Math.sin(kn * 9), len = 2 * HALF + 6;
  ctx.globalAlpha = .25; for (let q = 0; q < len; q += 2) R1(Math.round(bx + Math.cos(ang) * q) + 2, Math.round(by + Math.sin(ang) * q) + 3, 2, 2, '#000'); ctx.globalAlpha = 1;
  for (let q = 0; q < len; q++) R1(Math.round(bx + Math.cos(ang) * q) - 1, Math.round(by + Math.sin(ang) * q) - 1, 3, 3, ((q >> 3) & 1) ? '#ffffff' : '#e84a4a');
  R1(Math.round(bx) - 3, Math.round(by) - 3, 7, 7, '#5a3418'); R1(Math.round(bx) - 2, Math.round(by) - 2, 5, 5, '#c8945a');
  if (g > .5) R1(Math.round(bx) - 1, Math.round(by) - 1, 3, 3, ((G.time * 4) | 0) % 2 ? '#ff4a4a' : '#7a1a1a');
}

// on the ground (under the cars): the train, the barriers, the wind-up car, the marbles, the dominoes, the robot vacuum and its dock
function drawToyGround() {
  const T = G.T, S = T.toys, ev = T.ev; if (!ev) return;
  for (let k = 0; k < S.cross.length; k++) { const cr = S.cross[k]; if (inView(cr.x, cr.y, 70)) for (const s of [0, 1]) barrier(cr, k, s, ev); }
  // the wooden train: a red engine with a chimney, a blue and a yellow wagon, round black wheels
  for (const p of trainPieces(S, ev.toyTrain)) {
    if (!inView(p.x, p.y)) continue;
    ctx.save(); ctx.translate(Math.round(p.x), Math.round(p.y)); ctx.rotate(p.a);
    ctx.globalAlpha = .25; R1(-7, -4, 18, 11, '#000'); ctx.globalAlpha = 1;
    for (const wx of [-6, 4]) { R1(wx, -6, 4, 2, '#1b120c'); R1(wx, 4, 4, 2, '#1b120c'); }
    const col = ['#e84a4a', '#3c78e0', '#f2c230'][p.k], dk = ['#a82a2a', '#24489a', '#b8920e'][p.k];
    R1(-9, -5, 18, 10, '#1b120c'); R1(-8, -4, 16, 8, col); R1(-8, 2, 16, 2, dk);
    if (p.k === 0) { R1(-7, -3, 6, 6, '#c8945a'); R1(3, -2, 4, 4, '#1b120c'); R1(4, -1, 2, 2, '#5a5a64'); R1(8, -1, 2, 2, '#ffe9a0'); }
    else { R1(-6, -3, 12, 6, dk); R1(-5, -2, 10, 4, p.k === 1 ? '#f2c230' : '#e84a4a'); }
    ctx.restore();
  }
  if (ev.toyOn && ev.toyTrain.wait <= 0 && Math.random() < .3) { const p = trainPieces(S, ev.toyTrain)[0]; if (inView(p.x, p.y)) addP({ t: 'smoke', x: p.x, y: p.y, vx: (Math.random() - .5) * 8, vy: -8, life: .7, ml: .7 }); }
  // the wind-up car: a little tin car with a big key on its roof
  const w = ev.toyWind;
  if (w && inView(w.x, w.y)) {
    ctx.save(); ctx.translate(Math.round(w.x), Math.round(w.y)); ctx.rotate(w.a);
    ctx.globalAlpha = .25; R1(-6, -3, 16, 11, '#000'); ctx.globalAlpha = 1;
    R1(-8, -6, 16, 12, '#1b120c'); R1(-7, -5, 14, 10, '#3ab0a0'); R1(-7, -5, 14, 2, '#8ae8d8'); R1(2, -4, 4, 8, '#bfe8ff'); R1(-6, -6, 3, 1, '#1b120c'); R1(-6, 5, 3, 1, '#1b120c');
    const kw = Math.round(Math.abs(Math.cos(w.key)) * 5) + 1;
    R1(-5, -1, 4, 2, '#8a8a92'); R1(-9, -kw, 3, kw * 2, '#1b120c'); R1(-8, -kw + 1, 1, kw * 2 - 2, '#d8d8e0');
    ctx.restore();
  }
  // marbles: glass with a coloured swirl and a highlight
  for (const m of ev.toyMarbles) {
    if (!inView(m.x, m.y)) continue;
    const x = Math.round(m.x), y = Math.round(m.y), col = ['#e84a4a', '#3c78e0', '#f2c230', '#40b050'][m.col];
    ctx.globalAlpha = .25; disc(x + 2, y + 3, MARBLE.r, '#000'); ctx.globalAlpha = 1;
    disc(x, y, MARBLE.r, '#1b120c'); disc(x, y, MARBLE.r - 1, '#cfe8ff');
    R1(x + Math.round(Math.cos(m.rot) * 2) - 1, y + Math.round(Math.sin(m.rot) * 2) - 1, 3, 2, col); R1(x - 2, y - 2, 1, 1, '#ffffff');
  }
  // the domino tower (or the stones lying across the way, or standing up again); it wobbles when a car comes close
  const D = ev.toyDomino, Q = S.domino;
  if (inView(Q.x, Q.y, 80)) {
    if (!D || D.st === 'up' || D.st === 'rise') {
      const up = D && D.st === 'rise' ? D.t / DOMINO.rise : 1, wob = D && D.wob > 0 ? Math.round(Math.sin(G.time * 40)) : 0;
      ctx.globalAlpha = .3; R1(Q.x - 7 + 4, Q.y - 6 + 5, 14, 14, '#000'); ctx.globalAlpha = 1;
      for (let k = 0; k < 5; k++) { const yy = Q.y + 6 - Math.round(k * 4 * up), xx = Q.x + (k > 2 ? wob : 0); R1(xx - 8, yy - 3, 16, 6, '#1b120c'); R1(xx - 7, yy - 2, 14, 4, k % 2 ? '#f4f4ee' : '#2a2a32'); R1(xx - 4 + k, yy - 1, 2, 2, k % 2 ? '#1b120c' : '#ffffff'); R1(xx + 2 - k, yy - 1, 2, 2, k % 2 ? '#1b120c' : '#ffffff'); }
    } else {
      const n = fallen(D);
      for (let k = 0; k < Q.n; k++) {
        if (D.gone[k]) continue;
        const yy = Math.round(Q.y + Q.step * (k + .5));
        if (k < n) { R1(Q.x - 8, yy - 3, 16, 7, '#1b120c'); R1(Q.x - 7, yy - 2, 14, 5, '#f4f4ee'); R1(Q.x - 1, yy - 2, 1, 5, '#1b120c'); R1(Q.x - 4, yy, 2, 2, '#1b120c'); R1(Q.x + 3, yy - 1, 2, 2, '#1b120c'); }
        else { R1(Q.x - 2, yy - 6, 5, 11, '#1b120c'); R1(Q.x - 1, yy - 5, 3, 9, '#f4f4ee'); }
      }
    }
  }
  // the robot vacuum: a round grey disc with a bumper, two little blue lights, a turning side brush; it shakes while it chews
  const R = ev.toyRobot;
  if (R && inView(R.x, R.y, 60)) {
    const sh = R.chew > 0 ? Math.round(Math.sin(G.time * 60) * 1.5) : 0, x = Math.round(R.x) + sh, y = Math.round(R.y), fx = Math.cos(R.a), fy = Math.sin(R.a);
    // the ring it sucks in: a disc of air with streaks that run inwards (blue, red while it hunts a car)
    if (R.out && R.wait <= 0 && R.calm <= 0) {
      const col = R.prey ? '#ff5a4a' : '#8fd8ff';
      ctx.globalAlpha = R.prey ? .16 : .12; disc(x, y, ROBOT.reach * .62, col); ctx.globalAlpha = R.prey ? .8 : .55;
      for (let q = 0; q < 18; q++) {
        const u = (G.time * (R.prey ? 1.5 : 1) + hash(q, 1, 157)) % 1, a = q * TAU / 18 + u * .9, d = ROBOT.reach * (.95 - .72 * u);
        for (let k = 0; k < 4; k++) R1(Math.round(x + Math.cos(a - k * .05) * (d + k * 3)), Math.round(y + Math.sin(a - k * .05) * (d + k * 3)), k < 2 ? 2 : 1, k < 2 ? 2 : 1, col);
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = .3; disc(x + 4, y + 5, ROBOT.r, '#000'); ctx.globalAlpha = 1;
    disc(x, y, ROBOT.r, '#1b120c'); disc(x, y, ROBOT.r - 1, '#5a5e68'); disc(x, y, ROBOT.r - 4, '#7a7e88'); disc(x - 3, y - 3, 4, '#9aa0aa');
    for (let a = -1; a <= 1; a += .1) R1(Math.round(x + Math.cos(R.a + a) * (ROBOT.r - 2)), Math.round(y + Math.sin(R.a + a) * (ROBOT.r - 2)), 2, 2, '#2a2a32');
    const bl = ((G.time * (R.blink > 0 ? 10 : 3)) | 0) % 2;
    R1(Math.round(x + fx * 8 - fy * 4), Math.round(y + fy * 8 + fx * 4), 2, 2, bl ? '#4ab8ff' : '#1a4a7a'); R1(Math.round(x + fx * 8 + fy * 4), Math.round(y + fy * 8 - fx * 4), 2, 2, bl ? '#1a4a7a' : '#4ab8ff');
    if (R.prey) { disc(x, y, 5, '#1b120c'); disc(x, y, 4, bl ? '#ff4a3a' : '#a02018'); if (bl) { ctx.globalAlpha = .3; disc(x, y, 11, '#ff4a3a'); ctx.globalAlpha = 1; } }
    if (R.blink > 0 && bl) { ctx.globalAlpha = .35; disc(x, y, ROBOT.r + 6, '#4ab8ff'); ctx.globalAlpha = 1; }
    const bx = x + fx * 12 + fy * 11, by = y + fy * 12 - fx * 11;
    for (let q = 0; q < 3; q++) { const a = G.time * 20 + q * TAU / 3; R1(Math.round(bx + Math.cos(a) * 4), Math.round(by + Math.sin(a) * 4), 1, 1, '#d8d8e0'); }
    if (R.out && Math.random() < .5) addP({ t: 'dust', x: R.x + fx * 30 + (Math.random() - .5) * 30, y: R.y + fy * 30 + (Math.random() - .5) * 30, vx: -fx * 40, vy: -fy * 40, life: .5, ml: .5 });
  }
  // the dock: its light is green while the robot sleeps
  const [qx, qy] = S.robot.dock;
  if (inView(qx, qy)) R1(qx + 8, qy - 2, 3, 4, R && R.out ? '#5a1a1a' : ((G.time * 2) | 0) % 2 ? '#5fe36a' : '#2a6a2a');
}

// the bed: closed it lies over the cars; near its gates it fades away (S.open): dark under it (light falls in at the gates and along the open side), the
// slats above you only as faint shadows (they must not hide the way and the boxes), the frame round it; the eyes of the monster glow
function drawBed(cx, cy) {
  const S = G.T.toys, [x0, y0, x1, y1] = S.bed, k = S.open;
  if (x1 + 30 < cx || x0 - 20 > cx + VW || y1 + 20 < cy || y0 > cy + VH) return;
  if (k > 0) drawUnder(cx, cy, k);
  if (k < 1) { ctx.globalAlpha = 1 - k; ctx.drawImage(S.bedImg, S.bedAt[0], S.bedAt[1]); ctx.globalAlpha = 1; }
}
function drawUnder(cx, cy, k) {
  const S = G.T.toys, [x0, y0, x1, y1] = S.bed, R = { x: x0, y: y0, W: x1 - x0, H: y1 - y0 + 8 };
  darkRect(cx, cy, R, .56 * k, [], S.underLights.map(([x, y]) => ({ x, y })));
  ctx.globalAlpha = .16 * k;
  for (const sx of S.slats) if (sx > cx - 20 && sx < cx + VW + 20) R1(sx - 7, y0 + 6, 14, y1 - y0 - 12, '#1e140c');
  // the frame, open at the two gates
  const [[, gy], [gx]] = S.gates, w = HALF + 3; ctx.globalAlpha = .8 * k;
  R1(x0, y0, x1 - x0, 7, '#1e140c'); R1(x1 - 7, y0, 7, y1 - y0, '#1e140c'); R1(x0, y0, 7, gy - w - y0, '#1e140c'); R1(x0, gy + w, 7, y1 - gy - w, '#1e140c');
  R1(x0, y1 - 7, gx - w - x0, 7, '#1e140c'); R1(gx + w, y1 - 7, x1 - gx - w, 7, '#1e140c');
  ctx.globalAlpha = k;
  for (const s of [-1, 1]) for (let q = 0; q < 3; q++) { R1(x0, gy + s * (w + 3) - 3 + q * 2, 9, 2, q % 2 ? '#1b1408' : '#ffd23f'); R1(gx + s * (w + 3) - 3 + q * 2, y1 - 9, 2, 9, q % 2 ? '#1b1408' : '#ffd23f'); }
  if (k < .6) { ctx.globalAlpha = 1; return; }
  const [mx, my] = S.monster, bl = ((G.time * .7) % 4) > 3.85;
  if (!bl) for (const s of [-1, 1]) { ctx.globalAlpha = .4; disc(mx + s * 8, my - 4, 5, '#c8ff5a'); ctx.globalAlpha = 1; disc(mx + s * 8, my - 4, 3, '#e8ff9a'); R1(mx + s * 8, my - 5, 1, 2, '#1b120c'); }
}

// above the cars: the bed, the marbles rattling in the jar before one comes out, the brushes of the car wash, the keys while the countdown runs, the
// warning triangle when the robot hunts you
function drawToyAbove(cx, cy) {
  const T = G.T, S = T.toys, ev = T.ev; if (!ev) return;
  drawBed(cx, cy);
  const [mx, my] = S.marble.out;
  if (ev.toyMarbleWarn > 0 && inView(mx, my, 60)) {
    const f = 1 - ev.toyMarbleWarn / MARBLE.warn, sh = Math.round(Math.sin(G.time * 50) * 1.5);
    disc(Math.round(mx + 34 - 34 * f), my + sh, 5, '#1b120c'); disc(Math.round(mx + 34 - 34 * f), my + sh, 4, '#cfe8ff');
    warnAt(mx, my, cx, cy);
  }
  // the car wash: long rolls of brushes at both sides, one across the way, jets of water; arrows run into the bay while you are dirty
  const W = S.wash;
  if (inView(W.x, W.y, 110)) {
    const { tg, nm, half } = W, px = (a, b) => [Math.round(W.x + tg.x * a + nm.x * b), Math.round(W.y + tg.y * a + nm.y * b)];
    const roll = (a0, b0, a1, b1, w, v) => { const L = Math.hypot(a1 - a0, b1 - b0), ua = (a1 - a0) / L, ub = (b1 - b0) / L; for (let q = 0; q <= L; q += 2) for (let o = -w; o <= w; o += 2) { const [X, Y] = px(a0 + ua * q - ub * o, b0 + ub * q + ua * o), ph = ((q + o * 1.5 + G.time * v) % 10 + 10) % 10; R1(X, Y, 2, 2, Math.abs(o) >= w - 1 ? '#1b4a9a' : ph < 5 ? '#ffffff' : '#3c9ae8'); } };
    for (const s of [-1, 1]) roll(-20, s * (half - 1), 20, s * (half - 1), 4, 34 * s);
    roll(0, -half + 5, 0, half - 5, 4, 40);
    ctx.globalAlpha = .8;
    for (const s of [-1, 1]) for (const a of [-16, 16]) for (let q = 0; q < 6; q++) { const u = (G.time * 2.4 + q / 6) % 1, [X, Y] = px(a * (1 + u * .5), s * (half - 2) * (1 - u * 1.1)); R1(X, Y - Math.round(Math.sin(u * Math.PI) * 5), 2, 2, q % 2 ? '#e8f8ff' : '#8fd0ff'); }
    const P = G.player, wp = S.ways[0].P, need = P && P.dirt > .35 && !P.washing;
    for (let q = 0; q < 3; q++) {
      const k = Math.round(wp.length * (.13 + q * .07)), p = wp[k], p2 = wp[k + 3], a = Math.atan2(p2.y - p.y, p2.x - p.x), ca = Math.cos(a), sa = Math.sin(a), lit = need && ((G.time * 6) | 0) % 3 === q;
      ctx.globalAlpha = need ? 1 : .8;
      for (let o = -7; o <= 7; o++) for (let t = 0; t < 4; t++) { const l = 4 - Math.abs(o) + t; R1(Math.round(p.x + ca * l - sa * o), Math.round(p.y + sa * l + ca * o), 2, 2, lit ? '#ffd23f' : '#ffffff'); }
    }
    ctx.globalAlpha = 1;
  }
  // countdown: every car is wound up with a key
  if (G.state === 'countdown') for (const c of G.cars) {
    const kw = Math.round(Math.abs(Math.cos(G.time * 6 + c.seed)) * 6) + 1, x = Math.round(c.x - Math.cos(c.ang) * 6), y = Math.round(c.y - Math.sin(c.ang) * 6) - 14;
    R1(x - 1, y, 3, 8, '#1b120c'); R1(x, y + 1, 1, 6, '#d8d8e0'); R1(x - kw, y - 2, kw * 2 + 1, 4, '#1b120c'); R1(x - kw + 1, y - 1, kw * 2 - 1, 2, '#e8c890');
  }
  // the robot hunts you: a warning triangle over it (or at the edge of the screen in its direction)
  const R = ev.toyRobot, P = G.player;
  if (R && R.out && P && R.prey === P && Math.hypot(P.x - R.x, P.y - R.y) < 360) warnAt(R.x, R.y, cx, cy);
}

// ----- the dark room in the last lap: a veil with holes for the headlights, the night light, the door and the star projector -----
const night = mk(VW, VH), nctx = night.getContext('2d');
function veil(cx, cy, k) {
  const T = G.T, S = T.toys;
  nctx.globalCompositeOperation = 'source-over'; nctx.clearRect(0, 0, VW, VH);
  nctx.fillStyle = 'rgba(10,12,40,' + (.72 * k).toFixed(3) + ')'; nctx.fillRect(0, 0, VW, VH);
  nctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { nctx.fillStyle = 'rgba(0,0,0,' + a + ')'; nctx.beginPath(); nctx.arc(Math.round(x), Math.round(y), r, 0, TAU); nctx.fill(); };
  const soft = (x, y, r, a) => { if (x < -r || x > VW + r || y < -r || y > VH + r) return; const g = nctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); nctx.fillStyle = g; nctx.fillRect(x - r, y - r, r * 2, r * 2); };
  // (under the bed it is dark already: hardly any veil there, or nobody would see the boxes)
  if (S.open > 0) { const [x0, y0, x1, y1] = S.bed; nctx.fillStyle = 'rgba(0,0,0,' + (.7 * S.open).toFixed(3) + ')'; nctx.fillRect(x0 - cx, y0 - cy, x1 - x0, y1 - y0 + 8); }
  for (const c of G.cars) {
    if (c.fall > 0 && c.fallKind === 'suck') continue;
    const x = c.x - cx, y = c.y - cy; if (x < -90 || x > VW + 90 || y < -90 || y > VH + 90) continue;
    const fx = Math.cos(c.ang), fy = Math.sin(c.ang), nx = -fy, ny = fx;
    for (const [r, a] of [[24, .16], [16, .18]]) hole(x, y, r, a);
    for (let q = 0; q < 4; q++) {
      const len = 80 - q * 14, hw = 30 - q * 6, sx = x + fx * 8, sy = y + fy * 8;
      nctx.fillStyle = 'rgba(0,0,0,.24)'; nctx.beginPath();
      nctx.moveTo(Math.round(sx + nx * 4), Math.round(sy + ny * 4)); nctx.lineTo(Math.round(sx + fx * len + nx * hw), Math.round(sy + fy * len + ny * hw));
      nctx.lineTo(Math.round(sx + fx * len - nx * hw), Math.round(sy + fy * len - ny * hw)); nctx.lineTo(Math.round(sx - nx * 4), Math.round(sy - ny * 4)); nctx.closePath(); nctx.fill();
    }
  }
  // the night light keeps the start line and the grid in light (rule 14), the gap under the door, the projector
  const [lx, ly] = S.nightlight, p0 = T.path[0]; soft(lx - cx + 40, ly - cy + 40, 190, .75); soft(p0.x - cx, p0.y - cy, 90, .7); soft(p0.x - cx, p0.y + 110 - cy, 90, .55);
  const [d0, d1] = S.door; for (let x = d0; x < d1; x += 20) soft(x + 10 - cx, T.H - 24 - cy, 40, .45);
  const [px, py] = S.projector; soft(px - cx, py - cy, 70, .8); soft(S.wash.x - cx, S.wash.y + 24 - cy, 90, .6); // (the projector, the sign of the car wash)
  ctx.drawImage(night, 0, 0);
}

// the star projector on the night table in the dark: its dome shines, turning beams of light fan out of it, and the stars it throws over the floor lie IN
// the beams and turn with them (no moon any more: it looked like a real one flying through the room, 1S14-15). px, py = where it stands on the screen
const PROJ = { beams: 6, w: .17, far: 620, v: .16 }, STARS = ['#ffe58a', '#ff9ac8', '#8ad8ff', '#a8f0a0'];
const STAR = [[0, -4, 1, 2], [-1, -2, 3, 1], [-4, -1, 9, 1], [-3, 0, 7, 1], [-2, 1, 5, 1], [-3, 2, 3, 1], [1, 2, 3, 1], [-3, 3, 2, 1], [2, 3, 2, 1]];
function drawProjector(px, py, k) {
  const far = PROJ.far; if (px < -far || px > VW + far || py < -far || py > VH + far) return;
  const beam = q => G.time * PROJ.v + q * TAU / PROJ.beams;
  ctx.save();
  const g = ctx.createRadialGradient(px, py, 8, px, py, far); g.addColorStop(0, 'rgba(255,240,180,.34)'); g.addColorStop(.35, 'rgba(255,240,180,.16)'); g.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.globalAlpha = k; ctx.fillStyle = g; ctx.beginPath();
  for (let q = 0; q < PROJ.beams; q++) { const a = beam(q); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a - PROJ.w) * far, py + Math.sin(a - PROJ.w) * far); ctx.lineTo(px + Math.cos(a + PROJ.w) * far, py + Math.sin(a + PROJ.w) * far); ctx.closePath(); }
  ctx.fill(); ctx.restore();
  for (let q = 0; q < 84; q++) {
    const d = 46 + ((q / PROJ.beams | 0) + hash(q, 1, 156) * .7) * 38, a = beam(q % PROJ.beams) + (hash(q, 2, 156) - .5) * PROJ.w * 1.6, x = Math.round(px + Math.cos(a) * d), y = Math.round(py + Math.sin(a) * d), z = d > 260 ? 2 : 1;
    if (d > far || x < -9 || x > VW + 9 || y < -9 || y > VH + 9) continue;
    ctx.globalAlpha = k * .85 * (1 - d / far * .75);
    for (const [sx, sy, w, h] of STAR) R1(x + sx * z, y + sy * z, w * z, h * z, STARS[q % 4]);
  }
  ctx.globalAlpha = .5 * k; disc(Math.round(px), Math.round(py), 20, '#fff0b4'); ctx.globalAlpha = k;
  disc(Math.round(px), Math.round(py), 11, '#fff6d0'); for (let q = 0; q < 6; q++) { const a = beam(q); R1(Math.round(px + Math.cos(a) * 7) - 1, Math.round(py + Math.sin(a) * 7) - 1, 3, 3, STARS[q % 4]); }
  ctx.globalAlpha = 1;
}

// on the screen: the light from the window by day, the flicker before bedtime, the night with the star projector
function drawToySky(cx, cy) {
  const T = G.T, S = T.toys, ev = T.ev; if (!ev) return;
  const k = ev.toyDark;
  if (k < 1 && !S.under) {
    // sunlight falls through the window in slanted beams, dust floats only in them
    const [wx0, wx1] = S.window;
    ctx.save(); ctx.globalAlpha = .08 * (1 - k); ctx.fillStyle = '#fff3c0';
    for (let q = 0; q < 3; q++) {
      const x0 = wx0 + q * (wx1 - wx0) / 3 - cx, x1 = x0 + (wx1 - wx0) / 3 - 14;
      ctx.beginPath(); ctx.moveTo(x0, 14 - cy); ctx.lineTo(x1, 14 - cy); ctx.lineTo(x1 + 380, 560 - cy); ctx.lineTo(x0 + 350, 560 - cy); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = .55 * (1 - k);
    for (let q = 0; q < 30; q++) {
      const t = G.time * .05 + hash(q, 1, 155), u = t % 1, band = hash(q, 2, 155), x = wx0 + band * (wx1 - wx0 - 20) + u * 360 + Math.sin(G.time + q) * 6 - cx, y = 14 + u * 540 - cy;
      if (x > -2 && x < VW + 2 && y > -2 && y < VH + 2) R1(Math.round(x), Math.round(y), 1, 1, '#fff8dc');
    }
    ctx.globalAlpha = 1;
    // the curtains at the window sway
    for (const s of [-1, 1]) {
      const bx = (s < 0 ? wx0 - 30 : wx1 + 4) - cx, sw = Math.round(Math.sin(G.time * 1.3 + s) * 3);
      if (bx < -40 || bx > VW + 10) continue;
      for (let x = 0; x < 26; x++) { const f = Math.sin((x + sw) / 2.4); R1(Math.round(bx + x), -cy, 1, 34 + Math.round(Math.sin(x / 3 + G.time) * 2), f > .5 ? '#f48aa8' : f < -.5 ? '#c85a7a' : '#e87094'); }
    }
  }
  // the lamp flickers before the light goes out
  if (ev.toyFlick > 0 && ((G.time * 14) | 0) % 3 === 0) { ctx.fillStyle = 'rgba(10,12,40,.45)'; ctx.fillRect(0, 0, VW, VH); }
  if (k > 0) {
    veil(cx, cy, k);
    if (S.open < 1) drawProjector(S.projector[0] - cx, S.projector[1] - cy, k * (1 - S.open)); // (not through the bed)
    ctx.globalAlpha = .35 * k; disc(Math.round(S.nightlight[0] - cx), Math.round(S.nightlight[1] - cy), 10, '#ffd27a'); ctx.globalAlpha = 1;
    // the little blue lights of the robot in the dark
    const R = ev.toyRobot;
    if (R && R.out) { const x = Math.round(R.x - cx), y = Math.round(R.y - cy); ctx.globalAlpha = .45 * k; disc(x, y, 8, R.prey ? '#ff4a3a' : '#4ab8ff'); ctx.globalAlpha = 1; R1(x - 1, y - 1, 3, 3, '#bfe8ff'); }
  }
}

// parquet (30) is slippery like sheet ice, but only half as bad ("like in socks"); dust under the bed (120) brakes (off-road cars less) and has little grip;
// the baseplate of the town (121) is a little bumpy, full grip; the swept way under the bed (122) grips well
function toySurf(c) {
  if (c.surf === 30) return [1, 4.5 * c.def.turn * c.def.turn, .78, .8];
  if (c.surf === DUST) return [Math.min(.8, .38 + .2 * c.def.mud), 4, .75];
  if (c.surf === FLOORU) return [.94, 9, 1];
  if (c.surf === PLATE) return [.93, 9, .95];
  return null;
}

// ---------- hooks: how the core calls this track (hooks.js; what each hook does: _template.js) ----------
/** @type {import('./_template.js').TrackHooks} */
export const toyHooks = {
  surf: toySurf, init: initToys, events: { spielzeug: initToyEvents, saugroboter: initRobot, schlafenszeit: initNight }, update: toyUpdate, collisions: toyCollisions,
  target: toyTarget, lane: toyLane, throttle: toyThrottle, progress: toyProgress, ground: toyGround, respawn: toyRespawn,
  drawCar: drawToyCar, drawGround: drawToyGround, drawAbove: drawToyAbove, drawSky: drawToySky, noBeams: () => true,
};
