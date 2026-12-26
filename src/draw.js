import { G, PREFS } from './g.js';
import { carSet } from './cars.js';
import { HALF, LAPS, SS, TAU, VH, VW, clamp, ctx, hash, rotIndex } from './core.js';
import { drawEventsAbove, drawEventsGround, drawNight, drawRain } from './events.js';
import { crossingAhead } from './physics.js';
import { placeOf } from './rank.js';
import { drawRunFinish, drawRunHud, drawRunLayer } from './run.js';
import { drawStartLights, ghostUp } from './ring.js';
import { trackHooks } from './hooks.js';
import { cam } from './state.js';
import { GHOST_DT, fmtDelta, fmtTime, ghostAt } from './timetrial.js';
import { tctx } from './tracks.js';
import { blink, disc, drawConfetti, drawFlag, drawTag, ell, medal, medalL, panel, R1, star, text } from './gfx.js';
import { trainOf } from './trainsprite.js';

// ---------- drawing ----------


function drawCar(c) {
  const F = c.cem && c.Fc ? c.Fc : c.F, rot = rotIndex(c.ang), lv = Math.min(5, Math.round(c.dirt * 5)), H = trackHooks(G.T);
  if (H.drawCar?.(c, F, rot, lv)) return; // kids' room: bigger up on the bed and the desk, in the marble run, swallowed by the robot
  if (c.fall > 0) {
    if (H.drawFall?.(c, F, lv)) return; // drifting off into space, through a cloud hole of the rainbow
    // into the gorge or under the quicksand: the car gets smaller for a moment, then it is gone (under water it is gone at once)
    const t = c.fallKind ? (c.fallT0 - c.fall) / .55 : 1; if (t >= 1) return;
    if (c.fallKind === 'lava') { // like on a hot stove: the car jumps up and is gone
      ctx.globalAlpha = 1 - t * .7; ctx.drawImage(F.frames[lv][rot], Math.round(c.fx0 - SS / 2), Math.round(c.fy0 - SS / 2 - Math.sin(t * Math.PI) * 18 - t * 6)); ctx.globalAlpha = 1;
      return;
    }
    const S = Math.max(4, Math.round(SS * (c.fallKind === 'sand' ? .55 : 1) * (1 - t * .85)));
    ctx.globalAlpha = 1 - t * .6; ctx.drawImage(F.frames[lv][rot], Math.round(c.fx0 - S / 2), Math.round(c.fy0 - S / 2 + (c.fallKind === 'abyss' ? t * 10 : 0)), S, S); ctx.globalAlpha = 1;
    return;
  }
  if (c.ghost > 0 && ((G.time * 12) | 0) % 2) return; // blinks after coming back out of the water
  if (c.flatT > 0) { // flattened by the stone ball: wide and thin for a moment
    const s = Math.min(1, c.flatT / .3);
    ctx.drawImage(F.frames[lv][rotIndex(c.ang)], Math.round(c.x - SS * (.5 + .25 * s)), Math.round(c.y - SS * (.5 - .3 * s)), Math.round(SS * (1 + .5 * s)), Math.round(SS * (1 - .6 * s)));
    return;
  }
  const x = Math.round(c.x) - SS / 2, y = Math.round(c.y) - SS / 2 - c.bump;
  if (c.sink > 0) { // sinking in quicksand: smaller, sand trickles round it
    const S = Math.round(SS * (1 - .45 * Math.min(1, c.sink / 1.2)));
    ctx.drawImage(F.frames[lv][rot], Math.round(c.x - S / 2), Math.round(c.y - S / 2), S, S);
    return;
  }
  // lift: up on a road that climbs (the rainbow arch): bigger, the shadow falls far away
  const L = c.lift || 0;
  if (c.z > 0 || L > .02) { // in the air: bigger car, shadow left on the ground
    const S = Math.round(SS * (1 + c.z / 90 + L * .3)), lift = Math.round(c.z * .6);
    ctx.globalAlpha = .3 * Math.max(.2, 1 - c.z / 80 - L * .4); ctx.drawImage(F.shadow[rot], x + 3 + Math.round(c.z * .3 + L * 26), y + 4 + Math.round(c.z * .4 + L * 38)); ctx.globalAlpha = 1;
    ctx.drawImage(F.frames[lv][rot], Math.round(c.x - S / 2), Math.round(c.y - S / 2) - lift, S, S);
    return;
  }
  ctx.globalAlpha = .3; ctx.drawImage(F.shadow[rot], x + 3, y + 4 + c.bump); ctx.globalAlpha = 1;
  ctx.drawImage(F.frames[lv][rot], x, y);
}


function drawParticles() {
  for (const p of G.parts) {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (p.t === 'd') { ctx.fillStyle = p.col; ctx.fillRect(x, Math.round(p.y - p.z), p.s, p.s); }
    else if (p.t === 'ring') {
      const r = 2 + (1 - p.life / p.ml) * 11; ctx.fillStyle = '#d8f1ff';
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; ctx.fillRect(Math.round(p.x + Math.cos(a) * r), Math.round(p.y + Math.sin(a) * r * .6), 1, 1); }
    } else if (p.t === 'bub') { ctx.fillStyle = '#bfe6ff'; ctx.fillRect(x, y, 3, 3); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 2, 2); }
    else if (p.t === 'mb') {
      const pr = 1 - p.life / p.ml; ctx.fillStyle = G.T.th.mudHi;
      if (pr < .35) ctx.fillRect(x, y, 2, 2); else if (pr < .7) { ctx.fillRect(x - 1, y, 4, 2); ctx.fillRect(x, y - 1, 2, 4); }
      else { ctx.fillRect(x - 2, y, 1, 1); ctx.fillRect(x + 3, y, 1, 1); ctx.fillRect(x, y - 2, 1, 1); ctx.fillRect(x + 1, y + 3, 1, 1); }
    } else if (p.t === 'dust') { ctx.globalAlpha = .4 * p.life / p.ml; ctx.fillStyle = '#e8d2a8'; ctx.fillRect(x, y, 3, 3); ctx.globalAlpha = 1; }
    else if (p.t === 'shoot') { for (let k = 0; k < 8; k++) { ctx.globalAlpha = (1 - k / 8) * Math.min(1, p.life); ctx.fillStyle = k < 2 ? '#ffffff' : '#ffe9a8'; ctx.fillRect(Math.round(p.x - p.vx * k * .012), Math.round(p.y - p.vy * k * .012), k < 2 ? 2 : 1, k < 2 ? 2 : 1); } ctx.globalAlpha = 1; }
  }
}


function drawSmoke() {
  for (const p of G.parts) if (p.t === 'smoke') {
    const pr = 1 - p.life / p.ml;
    ctx.globalAlpha = .55 * (1 - pr); disc(Math.round(p.x), Math.round(p.y), 2 + Math.round(pr * 7), pr < .3 ? '#f0f0f0' : '#b8b8b8');
  }
  ctx.globalAlpha = 1;
}

// beach life: rolling foam lines, a sailing boat and sideways-walking crabs

function drawBeach(cx) {
  const sy = G.T.shoreY;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let x = cx; x < cx + VW; x++) ctx.fillRect(x, Math.round(sy[x] + 3 + Math.sin(G.time * 1.3 + x * .025) * 2.5), 1, 1);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  for (let x = cx; x < cx + VW; x++) { const y = Math.round(sy[x] + 11 + Math.sin(G.time * .9 + x * .035 + 1) * 3); ctx.fillRect(x, y, 1, x % 3 ? 1 : 2); }
  const bx = Math.round(G.T.boat.x), by = 438 + Math.round(Math.sin(G.time * 1.5));
  ctx.fillStyle = 'rgba(255,255,255,.6)'; for (let k = 0; k < 8; k++) ctx.fillRect(bx - 12 - k * 3, by + 1 + (k % 2), 2, 1);
  ctx.fillStyle = '#1b120c'; ctx.fillRect(bx - 10, by - 3, 21, 7);
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(bx - 9, by - 2, 19, 5);
  ctx.fillStyle = '#c49a6c'; ctx.fillRect(bx - 7, by - 1, 14, 3);
  for (let k = 0; k < 13; k++) { ctx.fillStyle = k === 4 ? '#e84a5f' : '#ffffff'; ctx.fillRect(bx, by - 3 - k, Math.max(1, 9 - Math.round(k * .7)), 1); }
  ctx.fillStyle = '#5a3a1c'; ctx.fillRect(bx - 1, by - 16, 1, 15);
}

// little animals on the ground: crabs, bunnies, a duck family, squirrels, hedgehogs


function drawCritters() {
  for (const c of G.T.critters) {
    if (c.type === 'crab') {
      const x = Math.round(c.x + Math.sin(G.time * .7 + c.ph) * c.range), y = Math.round(c.y), st = ((G.time * 8 + c.ph) | 0) % 2;
      if (G.T.ter[y * G.T.W + x] === 3) continue; // under water
      R1(x - 4, y + st, 1, 1, '#8a2a1a'); R1(x + 4, y + 1 - st, 1, 1, '#8a2a1a'); R1(x - 4, y + 2 - st, 1, 1, '#8a2a1a'); R1(x + 4, y + 1 + st, 1, 1, '#8a2a1a');
      R1(x - 3, y - 1, 7, 4, '#1b120c'); R1(x - 6, y - 3, 3, 3, '#1b120c'); R1(x + 4, y - 3, 3, 3, '#1b120c');
      R1(x - 2, y, 5, 2, '#e8452c'); R1(x - 5, y - 2, 1, 1, '#e8452c'); R1(x + 5, y - 2, 1, 1, '#e8452c');
      R1(x - 2, y, 5, 1, '#ff8a6a'); R1(x - 1, y - 2, 1, 1, '#ffffff'); R1(x + 1, y - 2, 1, 1, '#ffffff');
    } else if (c.type === 'bunny') {
      const p = G.time * .6 + c.ph, x = Math.round(c.x + Math.sin(p) * c.range), dir = Math.cos(p) >= 0 ? 1 : -1;
      const hop = Math.round(Math.abs(Math.sin(G.time * 7 + c.ph)) * 3), y = Math.round(c.y) - hop;
      const B = c.brown ? '#b08a60' : '#f4f1ea', B2 = c.brown ? '#8a6a48' : '#d8d2c4';
      ctx.globalAlpha = .25; R1(x - 3, Math.round(c.y) + 3, 7, 2, '#000'); ctx.globalAlpha = 1;
      R1(x - 4, y - 1, 8, 5, '#1b120c'); R1(x + dir * 3 - 1, y - 3, 3, 4, '#1b120c'); R1(x + dir * 2, y - 6, 1, 4, '#1b120c'); R1(x + dir * 4, y - 6, 1, 4, '#1b120c');
      R1(x - 3, y, 6, 3, B); R1(x - 3, y + 2, 6, 1, B2); R1(x + dir * 3, y - 2, 2, 2, B); R1(x + dir * 2, y - 5, 1, 3, B); R1(x + dir * 4, y - 5, 1, 3, B);
      R1(x + dir * 2, y - 4, 1, 1, '#ffb3c6'); R1(x + dir * 4 - (dir > 0 ? 0 : 1), y - 2, 1, 1, '#1b120c'); R1(x - dir * 4, y, 2, 2, '#ffffff');
    } else if (c.type === 'koi') {
      // koi swim slow circles under the surface
      const a = G.time * .32 + c.ph, x = c.x + Math.cos(a) * c.rx, y = c.y + Math.sin(a) * c.ry, h = Math.atan2(Math.cos(a) * c.ry, -Math.sin(a) * c.rx), wag = Math.sin(G.time * 6 + c.ph * 4) * .4;
      // only in open water: head, middle and tail all over deep water, never over a stepping stone or a bridge
      if ([-8, 0, 6].some(u => G.T.ter[Math.round(y + Math.sin(h) * u) * G.T.W + Math.round(x + Math.cos(h) * u)] !== 5)) continue;
      const B = [['#ff7a1a', '#fff7e8'], ['#fff7e8', '#ff7a1a'], ['#2b2b30', '#ff7a1a']][c.col];
      ctx.save(); ctx.globalAlpha = .85; ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(h);
      R1(-5, -2, 9, 4, B[0]); R1(0, -2, 3, 4, B[1]); R1(3, -1, 2, 2, B[0]);
      ctx.save(); ctx.translate(-5, 0); ctx.rotate(wag); R1(-4, -2, 4, 4, B[0]); ctx.restore();
      ctx.restore();
    } else if (c.type === 'float') {
      // a paper lantern drifting on the lake (GARTEN): warm glow on the water, a wooden float, the lit paper box, bobbing a little
      const a = G.time * c.sp + c.ph, x = Math.round(c.x + Math.cos(a) * c.rx), y = Math.round(c.y + Math.sin(a) * c.ry), bob = Math.round(Math.sin(G.time * 2.2 + c.ph * 3) * .6);
      const glow = .2 + Math.sin(G.time * 3.1 + c.ph * 5) * .05;
      ctx.globalAlpha = glow; ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.ellipse(x, y + 2, 9, 5, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = .35; R1(x - 1, y + 4, 3, 3, '#fff0b0'); ctx.globalAlpha = 1;
      R1(x - 4, y - 1, 9, 5, '#3a2414'); R1(x - 3, y, 7, 3, '#6b4a2e');
      R1(x - 3, y - 6 + bob, 7, 7, '#1b120c'); R1(x - 2, y - 5 + bob, 5, 5, '#ffe9a8'); R1(x - 1, y - 4 + bob, 3, 3, '#fff8dc'); R1(x - 2, y - 5 + bob, 5, 1, '#e8452c');
    } else if (c.type === 'ducks') {
      for (let k = 0; k < 4; k++) {
        const a = G.time * .25 + c.ph - k * .22, x = Math.round(c.x + Math.cos(a) * c.rx), y = Math.round(c.y + Math.sin(a) * c.ry), dir = -Math.sin(a) >= 0 ? 1 : -1;
        R1(x - dir * 6, y + 2, 3, 1, 'rgba(255,255,255,.6)');
        if (!k) { R1(x - 4, y - 1, 8, 5, '#1b120c'); R1(x - 3, y, 6, 3, '#f4f4f0'); R1(x + dir * 3 - 1, y - 3, 3, 3, '#1b120c'); R1(x + dir * 3 - (dir > 0 ? 1 : 0), y - 2, 2, 2, '#f4f4f0'); R1(x + dir * 5 - (dir > 0 ? 0 : 1), y - 2, 1, 1, '#ff9f1c'); R1(x + dir * 3, y - 2, 1, 1, '#1b120c'); }
        else { R1(x - 2, y, 4, 3, '#1b120c'); R1(x - 1, y + 1, 2, 1, '#ffd93d'); R1(x + dir * 2 - (dir > 0 ? 1 : 0), y, 2, 1, '#ffd93d'); R1(x + dir * 3 - (dir > 0 ? 0 : 1), y, 1, 1, '#ff9f1c'); }
      }
    } else if (c.type === 'squirrel') {
      const p = G.time * .8 + c.ph, run = Math.sin(p), x = Math.round(c.x + Math.sign(run) * Math.pow(Math.abs(run), .4) * c.range), dir = Math.cos(p) >= 0 ? 1 : -1, y = Math.round(c.y);
      R1(x - 3, y - 1, 6, 4, '#1b120c'); R1(x - dir * 5 - 1, y - 4, 4, 5, '#1b120c');
      R1(x - 2, y, 4, 2, '#b5562a'); R1(x - dir * 5, y - 3, 2, 3, '#d9803e'); R1(x + dir * 2, y - 1, 1, 1, '#1b120c'); R1(x - 1, y + 1, 2, 1, '#e8c7a0');
    } else if (c.type === 'hedgehog') {
      const p = G.time * .3 + c.ph, x = Math.round(c.x + Math.sin(p) * c.range), dir = Math.cos(p) >= 0 ? 1 : -1, y = Math.round(c.y);
      R1(x - 4, y - 2, 8, 5, '#1b120c'); R1(x - 3, y - 1, 6, 3, '#5a4632');
      for (let q = -3; q < 3; q += 2) R1(x + q, y - 1 + (q & 1), 1, 1, '#2e2418');
      R1(x + dir * 4 - (dir > 0 ? 0 : 1), y, 2, 2, '#d8b89a'); R1(x + dir * 5 - (dir > 0 ? 0 : 1), y, 1, 1, '#1b120c');
    } else if (c.type === 'cow') {
      // ZUG: Fleckvieh (brown and white) or black and white cows stroll a few steps, stop and graze (head down), stroll back
      const p = G.time * .12 + c.ph, walk = Math.sin(p), x = Math.round(c.x + walk * c.range), dir = Math.cos(p) >= 0 ? 1 : -1, y = Math.round(c.y);
      const graze = Math.abs(Math.cos(p)) < .5, B = c.brown ? '#9a4f24' : '#1f1f22';
      ctx.globalAlpha = .22; R1(x - 5, y + 4, 12, 2, '#000'); ctx.globalAlpha = 1;
      R1(x - 6, y - 3, 13, 7, '#1b120c'); R1(x - 5, y - 2, 11, 5, '#f4f0e8'); R1(x - 4 + (c.ph * 3 | 0) % 3, y - 2, 4, 3, B); R1(x + 1, y, 3, 2, B);
      const hx = x + dir * 7 - (dir > 0 ? 0 : 3), hy = y - (graze ? 0 : 3);
      R1(hx - 1, hy - 1, 5, 5, '#1b120c'); R1(hx, hy, 3, 3, c.brown ? '#f4f0e8' : B); R1(hx + (dir > 0 ? 2 : 0), hy + 2, 1, 1, '#e8a6a0');
      R1(hx, hy - 1, 1, 1, '#d8d0c0'); R1(hx + 2, hy - 1, 1, 1, '#d8d0c0');
      if (((G.time * 2 + c.ph) | 0) % 6 === 0) R1(x - dir * 7, y - 1 + ((G.time * 8) | 0) % 2, 1, 3, '#1b120c'); // the tail swishes
    } else if (c.type === 'hens') {
      for (let k = 0; k < 4; k++) {
        const a = G.time * .4 + c.ph + k * 1.7, x = Math.round(c.x + Math.cos(a) * (10 + k * 4)), y = Math.round(c.y + Math.sin(a * 1.3) * 6), peck = ((G.time * 3 + k) | 0) % 3 === 0;
        R1(x - 2, y - 1, 5, 4, '#1b120c'); R1(x - 1, y, 3, 2, k === 3 ? '#a8642c' : '#f6f2ea'); R1(x + 1, y - (peck ? -1 : 1), 2, 2, k === 3 ? '#a8642c' : '#f6f2ea'); R1(x + 1, y - (peck ? 0 : 2), 1, 1, '#e2332f');
      }
    } else if (c.type === 'tractor') {
      // a green tractor ploughs the field: along a row, turn, back along the next one (the earth behind it is darker)
      const span = c.x1 - c.x0, rows = Math.max(1, Math.floor((c.y1 - c.y0) / 24)), s = (G.time * 14 + c.ph * 40) % (span * 2 * rows), row = Math.floor(s / (span * 2) * 2) % (rows * 2);
      const f = (s % span) / span, dir = row % 2 ? -1 : 1, x = Math.round(dir > 0 ? c.x0 + f * span : c.x1 - f * span), y = Math.round(c.y0 + Math.floor(row / 2) * 24 + (row % 2) * 12);
      ctx.globalAlpha = .3; R1(Math.min(x, x - dir * 40), y - 2, 40, 5, '#3b2512'); ctx.globalAlpha = .22; R1(x - 6, y + 4, 14, 2, '#000'); ctx.globalAlpha = 1;
      R1(x - dir * 10 - 2, y - 3, 4, 7, '#6e6e68'); // the plough behind it
      R1(x - 6, y - 4, 13, 9, '#1b120c'); R1(x - 5, y - 3, 11, 7, '#3d8b3d'); R1(x - 5 + (dir > 0 ? 0 : 6), y - 3, 5, 7, '#2f6d2f'); R1(x + (dir > 0 ? -4 : 1), y - 2, 3, 5, '#bfe0ff');
      R1(x - 5, y - 5, 4, 2, '#1b120c'); R1(x - 5, y + 4, 4, 2, '#1b120c'); R1(x + 3, y - 4, 3, 1, '#1b120c'); R1(x + 3, y + 4, 3, 1, '#1b120c');
      if (((G.time * 6) | 0) % 2) R1(x + dir * 2, y - 6, 1, 1, '#9a9a96'); // a puff from the exhaust
    }
  }
}


const GULL = [[[-4, -2], [-3, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, -1], [4, -2]], [[-4, 0], [-3, 0], [-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1], [3, 0], [4, 0]]];

// everything that flies above the trees: gulls, butterflies, fireflies, falling leaves

function drawFlyers() {
  for (const p of G.parts) {
    if (p.t === 'gull') {
      const x = Math.round(p.x), y = Math.round(p.y + Math.sin(G.time * 2 + p.ph) * 3), shape = GULL[((G.time * 5 + p.ph) | 0) % 2];
      ctx.fillStyle = 'rgba(0,0,0,.16)'; for (const [dx, dy] of shape) ctx.fillRect(x + dx * 2 + 18, y + dy * 2 + 30, 2, 2);
      for (const [dx, dy] of shape) { ctx.fillStyle = Math.abs(dx) === 4 ? '#7d8a96' : '#ffffff'; ctx.fillRect(x + dx * 2, y + dy * 2, 2, 2); }
      ctx.fillStyle = '#ffb347'; ctx.fillRect(x + 2, y + 1, 1, 1);
    } else if (p.t === 'bfly') {
      const x = Math.round(p.x), y = Math.round(p.y), open = ((G.time * 10 + p.ph) | 0) % 2;
      ctx.globalAlpha = .2; R1(x + 6, y + 10, 3, 1, '#000'); ctx.globalAlpha = 1;
      R1(x, y - 1, 1, 3, '#1b120c');
      if (open) { R1(x - 3, y - 2, 3, 2, p.col); R1(x + 1, y - 2, 3, 2, p.col); R1(x - 2, y, 2, 2, p.col); R1(x + 1, y, 2, 2, p.col); }
      else { R1(x - 1, y - 2, 1, 3, p.col); R1(x + 1, y - 2, 1, 3, p.col); }
    } else if (p.t === 'ffly') {
      const glow = .5 + .5 * Math.sin(G.time * 4 + p.ph); if (glow < .15) continue;
      ctx.globalAlpha = .25 * glow; disc(Math.round(p.x), Math.round(p.y), 3, '#fff7a0');
      ctx.globalAlpha = glow; R1(Math.round(p.x), Math.round(p.y), 1, 1, '#fffde0'); ctx.globalAlpha = 1;
    } else if (p.t === 'leaf') {
      const f = ((G.time * 4 + p.ph) | 0) % 2; R1(Math.round(p.x), Math.round(p.y), f ? 2 : 1, f ? 1 : 2, p.col);
    } else if (p.t === 'petal') {
      const f = ((G.time * 5 + p.ph) | 0) % 3; R1(Math.round(p.x), Math.round(p.y), f === 1 ? 1 : 2, f === 1 ? 2 : 1, p.col);
    } else if (p.t === 'lantern') {
      // a paper lantern drifting over the track: a soft glow, the flickering flame inside, a shadow far below on the ground
      const x = Math.round(p.x + Math.sin(G.time * 1.4 + p.ph) * 2), y = Math.round(p.y), fl = .75 + .25 * Math.sin(G.time * 9 + p.ph * 3);
      ctx.globalAlpha = .18; R1(x - 3, y + 24, 8, 3, '#000');
      ctx.globalAlpha = .16 * fl; disc(x + 3, y + 4, 11, '#ffb347'); ctx.globalAlpha = .2 * fl; disc(x + 3, y + 4, 7, '#ffd27a'); ctx.globalAlpha = 1;
      R1(x, y - 1, 7, 1, '#3b2512'); R1(x, y + 9, 7, 1, '#3b2512'); R1(x - 1, y, 9, 9, '#1b120c'); R1(x, y, 7, 9, p.col);
      R1(x + 1, y + 2, 5, 5, fl > .85 ? '#fff3b0' : '#ffd96a'); R1(x + 3, y, 1, 9, 'rgba(120,40,20,.5)'); R1(x + 3, y + 10, 1, 3, '#e8c06a');
    }
  }
}


function drawWindmill() {
  const W = G.T.windmill; if (!W) return;
  for (const pass of [0, 1]) for (let k = 0; k < 4; k++) {
    const a = G.time * 1.1 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), ox = pass ? 0 : 7, oy = pass ? 0 : 9;
    if (!pass) ctx.globalAlpha = .18;
    for (let s = 3; s <= 27; s++) for (let w = s > 9 ? -3 : 0; w <= (s > 9 ? 3 : 0); w++) {
      const edge = s === 27 || Math.abs(w) === 3 || s % 4 === 0 || w === 0;
      ctx.fillStyle = pass ? (edge ? '#6b4226' : '#f4efe0') : '#000';
      ctx.fillRect(Math.round(W.x + ca * s - sa * w) + ox, Math.round(W.y + sa * s + ca * w) + oy, 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  disc(W.x, W.y, 3, '#3b2512'); R1(W.x - 1, W.y - 1, 2, 2, '#8a5a2b');
}


G.VIGNETTE = null;

// forest mood: slanted sunbeams and a soft dark vignette

function drawMood() {
  if (!G.T.th.beams && !G.T.th.dark) return;
  if (G.T.th.beams && !trackHooks(G.T).noBeams?.()) { // (hook noBeams: not here, e.g. inside the temple of the jungle)
    ctx.save(); ctx.globalAlpha = .07; ctx.fillStyle = '#fff3b0';
    for (let k = 0; k < 4; k++) {
      const span = VW + 260, bx = (((k * 170 + G.time * 6 - cam.x * .3) % span) + span) % span - 100;
      ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx + 46, 0); ctx.lineTo(bx - 64, VH); ctx.lineTo(bx - 130, VH); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  if (!G.VIGNETTE) { G.VIGNETTE = ctx.createRadialGradient(VW / 2, VH / 2, VH * .45, VW / 2, VH / 2, VW * .62); G.VIGNETTE.addColorStop(0, 'rgba(10,25,15,0)'); G.VIGNETTE.addColorStop(1, 'rgba(10,25,15,.28)'); }
  ctx.fillStyle = G.VIGNETTE; ctx.fillRect(0, 0, VW, VH);
}


function drawCrossings(R) {
  const flash = ((G.time * 3) | 0) % 2;
  // one warning light per crossing (1S4-8, no booms): a post beside the road on the side without the jump lane, a St Andrew's cross on top
  // and under it a red lamp that blinks while the train of this line is coming (every line has its own train)
  for (const cr of R.cross) {
    const px = cr.lx, py = cr.ly, sig = R.trains.find(q => q.x === cr.x).signal, on = sig && flash;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(px - 1, py - 1, 6, 6); ctx.fillRect(px + 3, py - 8, 4, 10);
    ctx.fillStyle = '#1b120c'; ctx.fillRect(px - 2, py - 2, 5, 5); ctx.fillRect(px - 1, py - 12, 3, 12);
    ctx.fillStyle = '#9a9a9a'; ctx.fillRect(px, py - 11, 1, 11);
    // the cross: two red and white diagonal boards
    for (let k = -4; k <= 4; k++) {
      ctx.fillStyle = '#1b120c'; ctx.fillRect(px + k - 1, py - 18 + k - 1, 3, 3); ctx.fillRect(px - k - 1, py - 18 + k - 1, 3, 3);
    }
    for (let k = -4; k <= 4; k++) { ctx.fillStyle = (Math.abs(k) >> 1) & 1 ? '#e53935' : '#ffffff'; ctx.fillRect(px + k, py - 18 + k, 1, 1); ctx.fillRect(px - k, py - 18 + k, 1, 1); }
    // the lamp box
    ctx.fillStyle = '#1b120c'; ctx.fillRect(px - 4, py - 12, 9, 9);
    ctx.fillStyle = on ? '#ff2d2d' : '#5a1010'; ctx.fillRect(px - 3, py - 11, 7, 7);
    if (on) { ctx.fillStyle = '#ffe0d0'; ctx.fillRect(px - 1, py - 9, 3, 3); ctx.globalAlpha = .4; disc(px, py - 8, 12, '#ff4040'); ctx.globalAlpha = 1; }
  }
}


function drawTrain(tr) {
  const x = tr.x - 15, y = Math.round(tr.y);
  const S = trainOf(tr.n); // (every train has its own length)
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 5, y + 6, 28, S.LEN);
  if (tr.dir > 0) ctx.drawImage(S.c, x, y);
  else { ctx.save(); ctx.translate(x, y + S.LEN); ctx.scale(1, -1); ctx.drawImage(S.c, 0, 0); ctx.restore(); }
}


// the ghost of the best run (only when switched on); it waits on the grid during the countdown and parks at the line once it is done

function ghostPose() {
  if (!G.tt || !PREFS.selGhost || PREFS.kids || !G.tt.rec0) return null; // no ghosts in the kids mode
  const g = G.tt.rec0.g, len = (g.length / 4 - 1) * GHOST_DT, t = G.state === 'countdown' ? 0 : G.tt.t;
  return t > len + 2 ? null : ghostAt(g, t);
}


export function drawRace() {
  // the camera shakes after a jump (Matschfahrt) and a little on the kerbs (race circuit)
  const P = G.player, kerb = P && P.kerb && G.state === 'race' && Math.hypot(P.vx, P.vy) > 40 ? Math.round(Math.random()) : 0;
  const shake = G.T.run && G.run && G.run.shake > 0 ? Math.round((Math.random() - .5) * 20 * G.run.shake) : G.jumpShake > 0 ? Math.round((Math.random() - .5) * 14 * G.jumpShake) : kerb;
  const cx = clamp(Math.round(cam.x) + shake, 0, G.T.W - VW), cy = clamp(Math.round(cam.y) + shake, 0, G.T.H - VH), R = G.T.rail;
  if (G.T.run) drawRunLayer('base', cx, cy, 0, 0); else ctx.drawImage(G.T.base, cx, cy, VW, VH, 0, 0, VW, VH);
  tctx.draw(ctx, cx, cy, VW, VH, 0, 0);
  ctx.save(); ctx.translate(-cx, -cy);
  const wp = G.T.watPix, k = Math.floor(G.time * 3);
  if (wp.length) for (let j = 0; j < 40; j++) { const p = wp[(hash(j, k, 77) * wp.length) | 0]; ctx.fillStyle = j % 2 ? '#e8f7ff' : '#9fd6ff'; ctx.fillRect(p % G.T.W, (p / G.T.W) | 0, 1, 1); }
  const cp = G.T.cemPix; if (cp && cp.length) for (let j = 0; j < 6; j++) { const p = cp[(hash(j, k, 78) * cp.length) | 0]; ctx.fillStyle = '#d4d8dc'; ctx.fillRect(p % G.T.W, (p / G.T.W) | 0, 1, 1); }
  if (G.T.shoreY) drawBeach(cx);
  drawCritters();
  drawEventsGround();
  const sp = G.T.starPix; if (sp.length) for (let j = 0; j < 30; j++) { const p = sp[(hash(j, Math.floor(G.time * 2), 91) * sp.length) | 0], x = p % G.T.W, y = (p / G.T.W) | 0; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); }
  const H = trackHooks(G.T);
  H.drawGround?.();
  const gh = ghostPose(), drawGhost = () => {
    const F = carSet(G.player.def, G.T.th.goo);
    ctx.globalAlpha = .45; ctx.drawImage(F.frames[Math.round(gh.dirt * 5)][rotIndex(gh.ang)], Math.round(gh.x) - SS / 2, Math.round(gh.y) - SS / 2); ctx.globalAlpha = 1;
  };
  // the bridge of the race circuit (the bed of the kids' room): first the cars on the road below, then the bridge, then the cars up on it
  const deck = (G.T.ring && G.T.ring.deck) || H.deck?.(), ghUp = gh && deck && ghostUp(gh); // (hook deck: the bed of the kids' room)
  if (gh && !ghUp) drawGhost();
  // cars in the air (a ramp, a jump) come after the trains, so whoever jumps over a train is seen above it (1S4-9)
  const order = [...G.cars].sort((a, b) => a.y - b.y), air = c => (c.z || 0) > 0;
  for (const c of order) if ((!deck || c.lvl !== 1) && !air(c)) drawCar(c);
  if (deck) { ctx.drawImage(deck.c, deck.x, deck.y); if (ghUp) drawGhost(); for (const c of order) if (c.lvl === 1 && !air(c)) drawCar(c); }
  if (R) for (const tr of R.trains) if (tr.phase === 'run') drawTrain(tr);
  for (const c of order) if (air(c) && !H.airTop?.(c)) drawCar(c);
  drawParticles();
  drawSmoke();
  if (G.T.run) drawRunLayer('top', cx, cy, cx, cy); else ctx.drawImage(G.T.top, cx, cy, VW, VH, cx, cy, VW, VH);
  for (const c of order) if (air(c) && H.airTop?.(c)) drawCar(c); // (high above the pine crowns of the ice track)
  if (R) drawCrossings(R);
  drawWindmill();
  const dark = G.T.th.dark;
  if (!dark) drawFlyers();
  for (const c of G.cars) {
    if (c.honk > 0 && c.def.siren) {
      const f = ((G.time * 8) | 0) % 2, n = { x: -Math.sin(c.ang), y: Math.cos(c.ang) }, s = f ? 9 : -9;
      ctx.globalAlpha = .55; disc(Math.round(c.x + n.x * s), Math.round(c.y + n.y * s), 5, f ? '#3d7bff' : '#9cc3ff'); ctx.globalAlpha = 1;
    }
    if (c.stun > 0) for (let q = 0; q < 3; q++) { const a = G.time * 6 + q * TAU / 3; star(Math.round(c.x + Math.cos(a) * 13) - 3, Math.round(c.y - 22 + Math.sin(a) * 4) - 3, true); }
  }
  const px = Math.round(G.player.x), py = Math.round(G.player.y);
  // no arrow back to the road on the stepping stones and on a second way (rope bridge, frozen lake)
  const pj = clamp(py, 0, G.T.H - 1) * G.T.W + clamp(px, 0, G.T.W - 1);
  if (!G.T.run && G.state === 'race' && G.player.off > HALF + 20 && !G.player.pit && !(G.T.stone && G.T.stone[pj]) && !(G.T.alt && G.T.alt[pj]) && !(G.player.fall > 0) && !(G.player.z > 0) && ((G.time * 3) | 0) % 2 === 0) {
    const p = G.T.path[(G.player.idx + 14) % G.T.N], a = Math.atan2(p.y - G.player.y, p.x - G.player.x);
    ctx.save(); ctx.translate(px + Math.cos(a) * 28, py + Math.sin(a) * 28); ctx.rotate(a);
    ctx.fillStyle = '#1b120c'; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -10); ctx.lineTo(-3, 0); ctx.lineTo(-7, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawEventsAbove();
  H.drawAbove?.(cx, cy);
  ctx.restore();
  if (dark) { drawNight(cx, cy); ctx.save(); ctx.translate(-cx, -cy); drawFlyers(); ctx.restore(); }
  drawRain();
  H.drawSky?.(cx, cy);
  drawMood();
  // the 1P sign floats over your car the whole race, above night, storm and snow, so you find yourself among dirty (or snowed-in) cars;
  // at the start it bounces higher
  if (!(G.player.fall > 0)) {
    const hop = G.state === 'countdown' || (G.state === 'race' && G.stateTime < 2.5) ? Math.abs(Math.sin(G.time * 7)) * 6 : Math.abs(Math.sin(G.time * 3)) * 2;
    drawTag(px - cx, py - cy - 17 - Math.round((G.player.z || 0) * .6 + hop));
  }
  // HUD
  if (G.T.run) drawRunHud(); else {
  ctx.fillStyle = 'rgba(27,18,12,.6)'; ctx.fillRect(0, 0, VW, 15);
  drawFlag(31, 2);
  text('RUNDE ' + clamp(G.player.lap, 1, LAPS) + '/' + LAPS, 44, 4, 8, '#fff3dc');
  const pl = G.player.finished ? G.player.place : placeOf(G.player);
  if (G.tt) {
    text(fmtTime(G.tt.t), VW / 2 - 20, 4, 8, '#ffffff', 'center');
    text('BEST ' + (G.tt.rec0 ? fmtTime(G.tt.rec0.t) : '-:--.--'), VW - 6, 4, 8, '#ffd23f', 'right');
    if (G.tt.deltaT > 0 && G.tt.delta !== null) text(fmtDelta(G.tt.delta), VW / 2 - 20, 19, 8, G.tt.delta <= 0 ? '#7bd37b' : '#ff6b6b', 'center');
  } else {
    // place in the middle (word and medal as one group), the cup and race number on the right
    const hx = VW / 2 - 29;
    text('PLATZ', hx, 4, 8, '#fff3dc');
    disc(hx + 52, 7, 6, '#1b120c'); disc(hx + 52, 7, 5, medal(pl));
    text(String(pl), hx + 53, 4, 8, '#1b120c', 'center', null);
    if (G.mode === 'gp') text((G.gp.cup.label || G.gp.cup.name + ' CUP') + ' ' + (G.gp.race + 1) + '/' + G.gp.tracks.length, VW - 6, 4, 8, '#ffd23f', 'right');
  }
  }
  // train warning: big stop sign while the lights flash and a crossing is ahead
  if (R && R.signal && G.state === 'race' && !G.player.stun) {
    const d = crossingAhead(G.player);
    if (d > 6 && d < 110 && ((G.time * 4) | 0) % 2 === 0) {
      const sx = VW / 2, sy = 44;
      disc(sx, sy, 19, '#1b120c'); disc(sx, sy, 18, '#ffffff'); disc(sx, sy, 15, '#d62828');
      text('STOP', sx + 1, sy - 4, 8, '#ffffff', 'center', null);
    }
  }
  // countdown
  if (G.T.th.lights && (G.state === 'countdown' || (G.state === 'race' && G.stateTime < .9))) {
    drawStartLights();
    if (G.state === 'race') text('LOS!', VW / 2, VH / 2 - 20, 40, '#7bd37b', 'center');
  } else if (G.state === 'countdown') {
    const n = 3 - Math.floor(G.stateTime), f = G.stateTime % 1, sz = f < .15 ? 48 : 40;
    ell(VW / 2, VH / 2, 42, 32, 'rgba(27,18,12,.55)');
    text(String(n), VW / 2 + 2, VH / 2 - sz / 2, sz, ['#7bd37b', '#ffd23f', '#ff5a5a'][n - 1], 'center');
  } else if (G.state === 'race' && G.stateTime < .9) {
    text('LOS!', VW / 2, VH / 2 - 20, 40, '#7bd37b', 'center');
  }
  if (G.state === 'finish') { if (G.T.run) drawRunFinish(); else drawFinish(); }
}


function drawFinish() {
  if (G.stateTime < .6) { text('ZIEL!', VW / 2, VH / 2 - 20, 40, '#ffd23f', 'center'); drawConfetti(); return; }
  ctx.fillStyle = 'rgba(27,18,12,.5)'; ctx.fillRect(0, 0, VW, VH);
  const w = 240, h = 222, x = VW / 2 - w / 2, y = 24;
  panel(x, y, w, h);
  if (G.tt) {
    const fast = Math.min(...G.tt.laps);
    text(G.tt.newBest ? 'NEUER REKORD!' : 'GESCHAFFT!', VW / 2, y + 12 + Math.round(Math.sin(G.time * 6) * 2), 16, G.tt.newBest ? '#ffd23f' : '#ffffff', 'center');
    text(fmtTime(G.tt.total), VW / 2, y + 40, 16, '#ffffff', 'center');
    if (G.tt.unsaved) text('NICHT GESPEICHERT', VW / 2, y + 64, 8, '#ff6b6b', 'center');
    else text(G.tt.diff === null ? 'ERSTE BESTZEIT' : fmtDelta(G.tt.diff) + ' ZUR BESTZEIT', VW / 2, y + 64, 8, G.tt.diff === null || G.tt.diff < 0 ? '#7bd37b' : '#ff6b6b', 'center');
    G.tt.laps.forEach((l, i) => {
      text('RUNDE ' + (i + 1), x + 28, y + 84 + i * 14, 8, '#d8c4a8');
      text(fmtTime(l), x + w - 28, y + 84 + i * 14, 8, l === fast ? '#7bd37b' : '#fff3dc', 'right');
    });
    ctx.drawImage(G.player.F.frames[Math.min(5, Math.round(G.player.dirt * 5))][0], VW / 2 - 28, y + 130, 56, 56);
    if (G.stateTime > 2) { text('ENTER: NOCHMAL', VW / 2, y + 192, 8, blink() ? '#ffd23f' : '#d8c4a8', 'center'); text('ESC: MENUE', VW / 2, y + 206, 8, '#d8c4a8', 'center'); }
    if (G.tt.newBest) drawConfetti();
    return;
  }
  const pl = G.player.place;
  text(pl === 1 ? 'GEWONNEN!' : 'SUPER!', VW / 2, y + 14 + Math.round(Math.sin(G.time * 6) * 2), 16, '#ffd23f', 'center');
  ctx.fillStyle = '#d62828'; ctx.fillRect(VW / 2 - 13, y + 40, 10, 24); ctx.fillStyle = '#1f5fd1'; ctx.fillRect(VW / 2 + 3, y + 40, 10, 24);
  disc(VW / 2, y + 80, 22, '#1b120c'); disc(VW / 2, y + 80, 20, medal(pl)); disc(VW / 2, y + 79, 14, medalL(pl));
  text(String(pl), VW / 2 + 1, y + 72, 16, '#1b120c', 'center', null);
  text(G.mode === 'gp' ? 'PLATZ ' + pl + '  +' + G.player.entry.last + ' PUNKTE' : 'PLATZ ' + pl, VW / 2, y + 110, 8, '#fff3dc', 'center');
  ctx.drawImage(G.player.F.frames[Math.min(5, Math.round(G.player.dirt * 5))][0], VW / 2 - 44, y + 116, 88, 88);
  if (G.stateTime > 2 && blink()) text('TASTE DRUECKEN', VW / 2, y + 204, 8, '#d8c4a8', 'center');
  drawConfetti();
}
