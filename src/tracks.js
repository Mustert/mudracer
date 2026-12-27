import { G } from './g.js';
import { HALF, TAU, VH, VW, WH, WW, angDiff, clamp, hash, hex, inRange, mk, outlineImg, rng, toCanvas, vnoise } from './core.js';
import { obstacleGrid } from './grid.js';
import { TiledLayer } from './layer.js';
import { nearestIdx, paintSite, siteRing, siteYards } from './bau.js';
import { paintRing, ringTerrain } from './ringmap.js';
import { desertTerrain, paintDesert } from './desertmap.js';
import { iceTerrain, paintIce } from './icemap.js';
import { paintVolcano, volcanoTerrain } from './volcanomap.js';
import { jungleTerrain, paintJungle } from './junglemap.js';
import { paintSpace, spaceTerrain } from './spacemap.js';
import { paintSuess, suessTerrain } from './suessmap.js';
import { paintToys, toyTerrain } from './toymap.js';
import { paintRainbow, rainbowTerrain } from './rainbowmap.js';
import { beachTerrain, paintBeach } from './strandmap.js';
import { paintVillage } from './bahnmap.js';

// ---------- tracks (800x450 world) ----------

const MUDDY = { mud: ['#5a3a1f', '#4b301a', '#664327'], mudEdge: '#3b2512', mudHi: '#8a6440', water: ['#2f69ad', '#3f86d0', '#4b97df', '#5aa8ec'],
  shore: ['#6b4a2b', '#5c3f24'], mudP: ['#4a2f18', '#5a3a1f', '#6b4626', '#7d5a36'], mudTrail: ['#3a2410', '#5a3a1c'], goo: false };


export const THEMES = {
  wiese:  { ...MUDDY, grass: ['#63c24a', '#55b03e', '#74d05a'], grassEdge: '#4a9a36', tuft: '#3e8e2e', track: ['#c99e69', '#bb905b', '#d5ad79'], trackEdge: '#9b7349', trail: '#2f6d24', decor: 'wiese', tree: 'round', treeCol: ['#2d7a34', '#3f9a3f', '#66c25a', '#17401c'], trees: 26, fence: 'picket', ambient: 'butterfly' },
  gelaende: { ...MUDDY, grass: ['#6cbf4a', '#5eae3f', '#7ccc58'], grassEdge: '#4f9a36', tuft: '#468a30', track: ['#b98b58', '#aa7e4d', '#c79a66'], trackEdge: '#8a6440', trail: '#2f6d24', treeCol: ['#2d7a34', '#3f9a3f', '#66c25a', '#17401c'], ambient: 'butterfly' },
  wald:   { ...MUDDY, water: ['#1f4a5e', '#2a6078', '#35708a', '#4f8ea6'], leafWater: true, dark: true, mudEdge: '#d9b886', mudHi: '#b99468', fence: 'log', ambient: 'firefly', grass: ['#3f8d3c', '#367c33', '#4a9c47'], grassEdge: '#2f6e2c', tuft: '#27612a', track: ['#a9815a', '#9b744f', '#b68e65'], trackEdge: '#7b583a', trail: '#1f4a1f', decor: 'wald', tree: 'pine', treeCol: ['#1b573a', '#277048', '#3d9160', '#0d2e1e'], trees: 170, treeGap: 17, treeEdge: true },
  strand: { ...MUDDY, mud: ['#7d6038', '#6e522f', '#8b6c40'], mudEdge: '#5a4226', mudHi: '#b39566', mudP: ['#7d6038', '#8b6c40', '#6e522f', '#a58552'], water: ['#1d8fb3', '#2bb3cc', '#48cfd9', '#8aeee6'], shore: ['#c9a060', '#bf9655'],
    grass: ['#f3d995', '#ebcc81', '#f8e6b0'], grassEdge: '#dcb96c', tuft: '#e2c275', track: ['#bb8c5a', '#ae8050', '#c69864'], trackEdge: '#8f6a42', trail: '#b89656',
    decor: 'strand', tree: 'palm', treeCol: ['#2a8a3c', '#3cac4e', '#74d66c', '#18521f'], trees: 18, sea: true, fence: 'rope', ambient: 'gull' },
  garten: { ...MUDDY, water: ['#2a7184', '#34899b', '#43a0ae', '#7ccfd2'], shore: ['#8d8f86', '#777970'], grass: ['#6fb85a', '#62a84e', '#7ec766'], grassEdge: '#54944a', tuft: '#4d8a42',
    track: ['#c4ad86', '#b59d76', '#d0ba94'], trackEdge: '#948063', trail: '#3f7a35', decor: 'garten', tree: 'cherry', treeCol: ['#c4547f', '#e98cb0', '#f9cfdf', '#4a2438'], trees: 0, fence: 'bamboo', ambient: 'sakura' },
  baustelle: { ...MUDDY, water: ['#5d7f86', '#6b909a', '#7da3ac', '#a9cdd3'], shore: ['#5a4630', '#4d3a26'], grass: ['#9b9684', '#8f8a79', '#a8a392'], grassEdge: '#6f6a5a', tuft: '#7c7766',
    track: ['#b78a57', '#a97d4c', '#c39662'], trackEdge: '#845e38', trail: '#6a5a44', decor: 'bau', tree: 'none', treeCol: ['#000000', '#000000', '#000000', '#1b120c'], trees: 0, fence: 'mesh' },
  // race circuit: asphalt (faster than earth roads), oil instead of mud (it makes the cars black: goo 'oil'), start lights instead of 3-2-1
  ring: { ...MUDDY, mud: ['#1a1a1f', '#141418', '#24242b'], mudEdge: '#0a0a0c', mudHi: '#5a4f86', mudP: ['#101014', '#1c1c22', '#2a2a32', '#0a0a0c'], mudTrail: ['#0e0e10', '#18181c'], goo: 'oil',
    grass: ['#5fb04a', '#55a242', '#6bbd55'], grassEdge: '#4a9038', tuft: '#478a35', track: ['#55565b', '#4d4e53', '#5d5e63'], trackEdge: '#ecece6', trail: '#2f6d24', roadTrail: '#232327',
    decor: 'ring', tree: 'round', treeCol: ['#2d7a34', '#3f9a3f', '#66c25a', '#17401c'], trees: 12, asphalt: 1.03, lights: true,
    // on asphalt the cars are closer together: only this share of the difference in top speed counts (so the fast cars do not run away)
    flat: .5 },
  // desert: a sand road, the dunes beside it make the cars sandy (dusty), sand drifts instead of mud (goo 'sand': beige cars), an oasis washes
  wueste: { ...MUDDY, mud: ['#d9b77a', '#cfa96a', '#e3c48c'], mudEdge: '#b8915a', mudHi: '#f6e2b4', mudP: ['#e3c48c', '#d4b074', '#c49a5c', '#f0d9a6'], mudTrail: ['#b8915a', '#c9a46c'], goo: 'sand',
    water: ['#1f8c9c', '#2fa6b2', '#46bcc2', '#8ee0dc'], shore: ['#c2a266', '#b39256'], grass: ['#ecca8a', '#e2bf7c', '#f4d69e'], grassEdge: '#d6b070', tuft: '#c9a060',
    track: ['#d9b57c', '#cfaa6e', '#e2c08a'], trackEdge: '#b8915a', trail: '#c69a5c', roadTrail: '#9c7444', trailA: .16, decor: 'wueste', tree: 'none', treeCol: ['#2a8a3c', '#3cac4e', '#74d66c', '#18521f'], trees: 0, dusty: true },
  // ice: packed snow road, deep snow instead of mud (goo 'snow': white cars), sheet ice (terrain 12), a hot spring washes
  eis: { ...MUDDY, mud: ['#f2f6fb', '#e4ecf5', '#fdfeff'], mudEdge: '#c2d2e2', mudHi: '#ffffff', mudP: ['#ffffff', '#eef4fa', '#dce8f2', '#f8fbff'], mudTrail: ['#c8d6e4', '#dde7f0'], goo: 'snow',
    water: ['#2c98a6', '#3eb2ba', '#5ac8c8', '#a4ece8'], shore: ['#9aa8b6', '#8b99a8'], grass: ['#eef4fa', '#e3ebf4', '#f9fbfe'], grassEdge: '#cfdbe8', tuft: '#d6e0ec',
    track: ['#dfe6ef', '#d3dbe6', '#e9eef5'], trackEdge: '#aebdcd', trail: '#c4d0dc', roadTrail: '#8f9eb0', trailA: .14, decor: 'eis', tree: 'pine', treeCol: ['#2b5a45', '#e6f0f6', '#ffffff', '#163428'], trees: 0,
    landCol: ['#ffffff', '#e6eef6', '#cfdcea'] },
  // volcano (Rev 5): the south face of the mountain from green meadows at its foot over dry grass and grey scree to black ash at the crater; light gravel roads
  // and an asphalt start straight (they stand out), lava (terrain 15) burns, the fire brigade washes; soot after the lava (goo 'ash'), and a burning car is put
  // out with an extinguisher and is half white with foam afterwards (goo2 'foam', the second set)
  vulkan: { ...MUDDY, mud: ['#aaa49c', '#9a948c', '#bcb6ae'], mudEdge: '#7c766e', mudHi: '#d2ccc4', mudP: ['#bcb6ae', '#9a948c', '#7c766e', '#d2ccc4'], mudTrail: ['#7c766e', '#9a948c'], goo: 'ash', goo2: 'foam',
    water: ['#2a7fa8', '#3a98c2', '#58b4d8', '#9edcf0'], shore: ['#3a3634', '#2e2a28'], grass: ['#6a7e4a', '#5e7242', '#768a54'], grassEdge: '#4e5e38', tuft: '#56683e',
    track: ['#c2a47c', '#b69870', '#ccb088'], trackEdge: '#8a7254', trail: '#5a4632', roadTrail: '#6a543c', trailA: .16, decor: 'vulkan', tree: 'none', treeCol: ['#000000', '#000000', '#000000', '#140c0a'], trees: 0,
    landCol: ['#6a7e4a', '#8a7a5a', '#c2a47c'] },
  // jungle: a wet earth road, swamp instead of mud (goo 'swamp': green cars), a river (deep: you fall in), dense trees everywhere
  dschungel: { ...MUDDY, mud: ['#4e5a2a', '#424e22', '#5a6a32'], mudEdge: '#33401a', mudHi: '#8aa83a', mudP: ['#4e5a2a', '#5a6a32', '#6a8a3a', '#3a4a1e'], mudTrail: ['#33401a', '#465626'], goo: 'swamp',
    water: ['#2a6a6a', '#2f8080', '#3c9490', '#7cc4b4'], shore: ['#4a3a22', '#3e301c'], grass: ['#2f6a2a', '#286024', '#367a30'], grassEdge: '#22501e', tuft: '#1e4a1a',
    track: ['#7a5a36', '#6e5030', '#86643e'], trackEdge: '#4e3a22', trail: '#1e4a1a', roadTrail: '#4a3420', decor: 'dschungel', tree: 'round', treeCol: ['#1e5a24', '#2f7a2e', '#5aa83e', '#0e2e12'], trees: 200, treeGap: 24, ambient: 'butterfly', beams: true },
  // space: metal platforms in zero gravity (terrain 17, little grip), the station and the glass tube with gravity (terrain 1), the moon (its road 1,
  // its ground 13), moon dust instead of mud (goo 'dust': silver cars), next to the platforms is nothing (terrain 0: you drift off, a tractor beam
  // brings you back). flat: the top speeds are closer together, here the acceleration counts
  weltall: { ...MUDDY, mud: ['#b9bcc4', '#a9acb5', '#c9ccd3'], mudEdge: '#8c8f99', mudHi: '#eceef3', mudP: ['#c9ccd3', '#b0b3bb', '#9a9da6', '#e2e4ea'], mudTrail: ['#8c8f99', '#a4a7b0'], goo: 'dust',
    grass: ['#05061a', '#0a0b26', '#14103c'], grassEdge: '#1c1e40', tuft: '#05061a', track: ['#3c465a', '#363f52', '#434e63'], trackEdge: '#5fe8ff', trail: '#2a2c48', roadTrail: '#4a4e5c', trailA: .07,
    decor: 'weltall', tree: 'none', treeCol: ['#000000', '#000000', '#000000', '#0a0a16'], trees: 0, space: true, glowTrail: true, flat: .6 },
  // Süßigkeitenland: a liquorice road, icing with sprinkles beside it, chocolate instead of mud (goo 'choco': brown cars), caramel that sticks
  // (goo2 'caramel': golden cars, see suess.js), the lake and the river are deep chocolate (water: its colours), the lemonade bay washes;
  // the flat chocolate of the streams is milk brown with a cream rim (mud colours: it must stand out from the black liquorice)
  suess: { ...MUDDY, mud: ['#8a5030', '#7a4428', '#9a5c38'], mudEdge: '#f6e6cc', mudHi: '#d09a70', mudP: ['#8a5030', '#9a5c38', '#7a4428', '#c08060'], mudTrail: ['#6a3a20', '#8a5030'], goo: 'choco', goo2: 'caramel',
    water: ['#40200f', '#4a2615', '#56301c', '#70422a'], shore: ['#fff8ec', '#f6e6cc'], grass: ['#f7b6d0', '#f2a8c6', '#fbc6dc'], grassEdge: '#e48cb2', tuft: '#ffffff',
    track: ['#2a2028', '#241b22', '#30262e'], trackEdge: '#0e080c', trail: '#e48cb2', roadTrail: '#4a3a44', trailA: .1, decor: 'suess', tree: 'none', treeCol: ['#000000', '#000000', '#000000', '#3a1a24'], trees: 0, ownGround: true,
    ambient: 'butterfly', landCol: ['#ff4d6d', '#ffd93d', '#6bcb77', '#4d96ff', '#ffffff'] },
  // kids' room: the printed road of the play mat, parquet (terrain 30, slippery), the way under the bed, plasticine instead of mud in four
  // colours (goo 'knete': colourful cars), the robot vacuum spits cars out grey (the cement set, see toys.js)
  spielzimmer: { ...MUDDY, mud: ['#e04848', '#3c6ee0', '#f2cc30'], mudEdge: '#7a2a2a', mudHi: '#ffffff', mudP: ['#e04848', '#3c6ee0', '#f2cc30', '#40b850'], mudTrail: ['#c84a6a', '#8a6ab0'], goo: 'knete',
    grass: ['#c8915a', '#bd8650', '#d29c64'], grassEdge: '#7e5230', tuft: '#ad7844', track: ['#6e747c', '#666c74', '#787e86'], trackEdge: '#f4f4ee', trail: '#4a7a3e', roadTrail: '#5a4a3a', trailA: .06,
    decor: 'spielzimmer', tree: 'none', treeCol: ['#000000', '#000000', '#000000', '#2a1a10'], trees: 0, ownGround: true },
  // the rainbow (the finale): a rainbow road of six colour lanes over a sea of clouds (terrain 41..46, see rainbowmap.js), soft clouds beside it (slow, the
  // car stays clean), cloud holes further out (48: you fall through), storm clouds instead of mud (goo 'storm': grey cars; the brown mud puddle of the
  // bronze coin uses the second set of sprites, def.goo2). rainbow: no tyre tracks on the rainbow road
  regenbogen: { ...MUDDY, mud: ['#6c7280', '#5d6270', '#7e8492'], mudEdge: '#454a56', mudHi: '#c8ccd6', mudP: ['#6c7280', '#7e8492', '#9aa0ad', '#545a66'], mudTrail: ['#4a4f5c', '#5d6270'], goo: 'storm',
    water: ['#5a9ac0', '#7fc4e8', '#95d2f0', '#e8f6ff'], grass: ['#e3e6f7', '#f2f3fc', '#ffffff'], grassEdge: '#cfd4ef', tuft: '#e3e6f7', track: ['#ff4d6d', '#ffd93d', '#4d96ff'], trackEdge: '#ffffff',
    trail: '#cfd4ef', roadTrail: '#8a7a6a', trailA: .07, decor: 'regenbogen', tree: 'none', treeCol: ['#000000', '#000000', '#000000', '#1b120c'], trees: 0, rainbow: true,
    landCol: ['#ffffff', '#e6eef6', '#cfdcea'], ownGround: true },
  bahn:   { ...MUDDY, grass: ['#8fbf4a', '#7fae3f', '#9fcc5a'], grassEdge: '#6f9a33', tuft: '#5f8a2a', track: ['#c99e69', '#bb905b', '#d5ad79'], trackEdge: '#9b7349', trail: '#4f7a22', decor: 'farm', tree: 'round', treeCol: ['#2d7a34', '#3f9a3f', '#66c25a', '#17401c'], trees: 18 },
};


// the wooden pier along the lower part of the beach track: it is there from the start, the flood rises around it later.
// It runs from where the track first dips below the line y (a wavy line, the same as the later shoreline, at the mud) to where it
// comes back up shortly before the finish, and bridges the dry stretch in between. 2 x half wide.
// Rev 3: half 12 instead of 8 (wider, easier to drive), flood = how high the sea rises (events.js FLOOD), lower than the line y
export const PIER = { half: 12, y: 284, flood: 310 };
export const PILE = [[138, 100, 64], [59, 37, 18]]; // a pile beside the pier: its lit top, the dark wood
export const PIER_WAVE = x => Math.sin(x / 40) * 5 + Math.sin(x / 13) * 2;
export function pierColor(d, nr, x, y) {
  if (hash(x, y, 53) < .03) return [118, 82, 40];
  return d > PIER.half - 1.6 ? [74, 47, 24] : ((nr >> 1) & 1) ? [184, 134, 76] : [163, 114, 56];
}


const S2 = a => a.map(p => [p[0] * 2, p[1] * 2]);


const B2 = a => a.map(m => [m[0], m[1] * 2, m[2] * 2, m[3] * 2]);


// points on a circle (centre, radius, from and to in degrees, clockwise on the screen), as plain poly points: a big even curve
const ARC = (cx, cy, r, a0, a1, step = 5) => { const out = []; for (let a = a0; a <= a1 + .01; a += step) out.push([cx + Math.cos(a * Math.PI / 180) * r, cy + Math.sin(a * Math.PI / 180) * r, 0]); return out; };


const TRACK_DEFS = [
  { name: 'WIESE', rev: 2, events: ['kuehe'], theme: 'wiese', song: 'kart', wallStyle: 'fence', wall: [{ x: 420, y: 190, ang: 0 }], pts: S2([[66, 72], [76, 48], [150, 38], [215, 72], [285, 40], [352, 60], [365, 140], [322, 193], [238, 188], [182, 152], [124, 193], [68, 195], [64, 140]]),
    // rev 2: the start moved up the straight on the left (the grid stands straight); mud and puddles sit on the inside of the bends (the short line),
    // the outside stays clean (the long line): [t, offset from the centre line (+ = inside), half length, half width]
    mud: [[.097, 16, 52, 19], [.418, 16, 58, 19], [.661, 15, 48, 18]], water: [[.253, -14, 34, 19], [.525, 17, 40, 19], [.778, 14, 32, 18]], ponds: [[400, 226, 46, 26]], wash: .865 },
  // rev 3: mud on the top left and top right only on the outer side (on the inside the line stays clean), the mud on the lower left only on
  // the lower edge; mud and puddles are half full (grow: half the area) until the rain fills them up (events.js growPuddles)
  { name: 'WALD', rev: 3, grow: .5, events: ['regen'], theme: 'wald', song: 'forest', wallStyle: 'logs', wall: [{ x: 410, y: 248, ang: 0 }], pts: S2([[58.6, 80], [59.4, 66], [72, 48], [150, 42], [205, 98], [262, 42], [345, 58], [360, 150], [292, 192], [205, 150], [125, 193], [80, 214], [50, 206], [52.5, 170], [54.5, 140], [56.1, 116], [57.6, 94]]),
    mud: B2([[.104, -7, 14, 10], [.35, -8, 15, 9], [.55, 5, 12, 12], [.754, -10, 13, 8]]), water: B2([[.22, -5, 10, 9], [.64, 0, 14, 18], [.86, 4, 10, 8]]), ponds: [], wash: .94 },
  // Revision 2: the start line moved to the long straight on top (the grid stands straight; the control points are rotated, the t values moved by -.327),
  // the big mud on the right corner sits higher (the flood line cut it in half), the small mud on the flooded lower road moved to the left bend,
  // the mud looks like wet sand, the showers wash more slowly (update.js).
  // Revision 3: the lagoon in the infield is a beach volleyball court with a narrow short cut through it (volley: the lane, its half width,
  // the court [cx, cy, half width, half height]; strandmap.js, strand.js), the shower behind the finish line moved up the top straight (before the line).
  { name: 'STRAND', rev: 3, events: ['flut'], pier: true, beach: true, theme: 'strand', song: 'beach', wallStyle: 'bar', wall: [{ x: 330, y: 190, ang: 0 }], pts: S2([[250, 50], [322, 52], [358, 96], [335, 152], [262, 135], [205, 178], [120, 184], [52, 160], [60, 105], [112, 52], [180, 50]]),
    mud: B2([[.165, 0, 18, 18], [.72, 0, 14, 18], [.8, 4, 6, 7]]), water: [], ponds: [], wash: null,
    volley: { pts: [[530, 268, 0], [462, 252, 40], [300, 250, 0], [196, 251, 40], [146, 236, 26], [126, 200, 0]], half: 12, court: [300, 250, 66, 36] },
    // small beach showers that run all the time, each one leaves a mini puddle (t along the track, offset from the centre line); none on the lower part that gets flooded
    showers: [[.89, -15], [.105, -15], [.77, -15]] },
  // Rev 1 (1S4-1): a bigger map, the start on the straight left side; a ramp on the outer half of the road before the lower crossing
  // (jumps = [x, y, speed upwards, side: -1 outer half, 1 inner half]) lets you jump over the train; the train comes more often from lap to lap (train.js)
  // Rev 2 (1S4-2): the mud moved (one between the crossings on top, a new one on the outer half, the right one split into two halves, one straight
  // before the first ramp), a second ramp on the inner half before the left crossing, both ramps of grey concrete, the car wash on the left
  // straight behind the grid, no pond and no puddle in the lower left bend; a Bavarian village around the track (bahnmap.js); a train on each line.
  // Rev 3: a ramp at every crossing, in a lane of its own beside the barrier (railJump, see buildTrack): the road widens by w px on one side
  // (sides in the order of rail.cross: line 602 top, bottom, line 420 top, bottom; -1 outer, 1 inner) from `from` to `to` px along the road
  // around the crossing (Rev 3 had an island with the post of the boom between road and lane); the lip lies `lip` px before the rails, and every jump
  // leaves it with a forward speed between push and cap, so it always lands well behind the rails (the train only hits cars on the ground)
  // Rev 4 (1S4-8): no booms and no islands any more (the lane is simply wider road); one blinking warning light per crossing on the other side
  { name: 'ZUG', rev: 4, seed: 4, W: 1120, H: 630, events: ['zug'], theme: 'bahn', song: 'train', wallStyle: 'barrier', wall: [{ x: 511, y: 300, ang: 0 }], tunnels: [{ x: 511, y: 300, hw: 164, portals: [420, 602] }],
    pts: [[180, 240], [180, 160], [240, 112], [364, 112], [602, 123], [840, 112], [980, 182], [994, 420], [896, 518], [602, 507], [350, 518], [260, 548], [180, 500], [180, 400], [180, 320]],
    mud: [[.182, 12, 28, 22], [.254, -15, 24, 16], [.452, -15, 26, 16], [.487, 15, 26, 16], [.641, -16, 22, 15]], water: [[.36, -10, 20, 18], [.55, 0, 24, 36]], ponds: [], rail: { x: 602, lines: [602, 420] }, wash: 0, washAt: [180, 482],
    railJump: { w: 38, from: -100, to: 95, lip: -36, vz: 105, push: 170, cap: 200, sides: [-1, 1, -1, 1] }, village: true },
  // The building site: the road is packed earth. Everything inside the ring road is yard (solid, see bau.js), the road narrows at barriers, a crane
  // holds a concrete pipe over the road, a cement mixer leaks a grey puddle onto it, and dump trucks tip earth beside it (event kipper).
  // poly = [x, y, curve radius] (rounded corners), mudAt/waterAt/cement = [x, y, half length along the road, half width across]
  { name: 'BAUSTELLE', rev: 4, seed: 6, theme: 'baustelle', song: 'site', events: ['kipper'], wall: [], wash: 0, washAt: [215, 375],
    poly: [[75, 130, 0], [75, 75, 30], [265, 75, 45], [265, 215, 45], [405, 215, 45], [405, 75, 45], [725, 75, 45], [725, 185, 45], [565, 185, 45], [565, 280, 45], [725, 280, 45], [725, 375, 52],
      [475, 375, 45], [475, 300, 45], [335, 300, 45], [335, 375, 45], [75, 375, 30]],
    mud: [], water: [], ponds: [],
    // no puddles: whoever got dirty washes at one of the two hoses or in the car wash at the end of the lap (grey cement stays until then)
    // (rev 4: the puddle in the bend at the top left, right after the line, is gone, 1S5-5)
    mudAt: [[650, 280, 15, 17], [475, 340, 30, 34]],
    // cement on the inner side of the left bend (the mixer leaks onto it); the outer 28 px stay clean, a longer line around it
    cement: [[283, 150, 22, 20]],
    yards: [[96, 96, 610, 270], [296, -10, 82, 120], [366, 350, 78, 110], [690, 196, 120, 60]],
    narrows: [[175, 75, 1], [560, 375, 1], [165, 375, -1]],
    // cones: a narrow place built from traffic cones on both sides. hoses: spray spots (x, y, r) on the outer lane of a curve (top right, bottom right), hydrant at rx/ry
    cones: [[645, 185]],
    hoses: [{ x: 721, y: 79, r: 10, rx: 744, ry: 56 }, { x: 721, y: 371, r: 10, rx: 744, ry: 394 }],
    mixer: { x: 322, y: 96 }, crane: { x: 588, y: 128, pipe0: 552, pipeLen: 72, pipeD: 20, pipeY: 75 },
    // [x, y, side, seconds between two visits, first arrival]: the truck stands beside the road, outside
    kipper: [[75, 160, -1, 23, 12], [470, 75, -1, 26, 3], [725, 130, -1, 29, 8], [620, 375, -1, 25, 14]] },
  // GARTEN Rev 3: start on the straight in the middle of the left half (the left road moved west for a straight grid), a big lake between the
  // three bridges with a path of stepping stones from the right road (past a torii) to the corner after the slanted bridge: it saves all three
  // bridges. Floating lanterns, two koi leaps over the stones and a koi that spits from beside the big stone (events.js). The bridges end square.
  // Rev 4: the way into the short cut is open (two stones in the grass, the torii moved beside it, 1S6-10); the palisade at the water is one
  // solid line whose obstacles match what you see (1S6-11). The torii is gone again (1S6-13): it looked out of place beside the hedge.
  { name: 'GARTEN', rev: 4, seed: 5, theme: 'garten', song: 'garden', events: ['kois'], wall: [], wash: null, squareBridges: true,
    pts: [[308,198], [334,195], [347,167], [338,135], [305,120], [240,120], [180,120], [148,108], [134,80],
      [148,52], [180,40], [250,40], [320,40], [392,42], [424,52], [444,80], [447,125], [458,168], [484,198], [515,211], [546,198], [572,168], [583,125],
      [585,90], [595,62], [620,43], [642,38], [665,43], [690,62], [700,90], [706,140], [700,200], [692,255], [690,282], [690,300], [688,335], [678,368],
      [654,392], [620,402], [560,403], [500,403], [440,402], [410,400], [388,393], [375,377], [372,355], [370,335], [360,322], [345,317], [300,316],
      [260,318], [232,328], [212,350], [205,376], [204,392], [192,405], [165,412], [128,409], [96,394], [72,368], [60,332], [57,290], [57,252],
      [59,226], [67,209], [84,200], [120,198], [170,198], [220,198], [262,198]],
    // mud and puddles [x, y, half length along the road, half width across]: on the inner line of a bend (or one half of a straight), the other
    // half of the road stays clean, so driving through is a choice. The puddles wash, there is no car wash.
    mud: [], water: [], ponds: [],
    mudAt: [[257, 331, 22, 17], [155, 96, 22, 17], [236, 26, 26, 17], [688, 102, 24, 17], [711, 220, 24, 17]],
    waterAt: [[150, 397, 22, 16], [515, 196, 26, 17], [671, 395, 22, 16]],
    // deep water: rivers, ponds and the lake as chains of circles [x, y, radius]. The river from the top runs into the pool inside the first U, the
    // river from the right edge runs under the right bridge into the lake, the lake drains south under the lower bridge and west through a
    // channel under the slanted bridge into the pond, which has a stream to the south. You fall into deep water, roads over it are bridges.
    rivers: [
      [[515, -14, 10], [515, 38, 11], [515, 82, 35], [515, 114, 14], [515, 140, 22]],
      [[812, 299, 13], [742, 301, 13], [664, 302, 13]],
      [[438, 278, 26], [490, 284, 38], [545, 290, 42], [594, 280, 36], [630, 292, 22], [664, 302, 13]],
      [[432, 312, 24], [470, 334, 24], [520, 336, 22], [560, 326, 24], [604, 316, 18]],
      [[510, 345, 14], [500, 386, 13], [500, 422, 13], [502, 462, 13]],
      [[446, 326, 12], [410, 352, 11], [372, 354, 10], [330, 354, 10], [300, 366, 14]],
      [[264, 378, 24], [312, 378, 24]], [[288, 378, 26], [288, 378, 26]],
      [[288, 400, 12], [288, 462, 13]]],
    // stepping stones [x, y, radius, stretch, angle]: the short cut across the pool at the top, and the path across the lake from the right road
    // over the big stone to the corner after the slanted bridge
    // (Rev 4, 1S6-10: two stones in the grass lead from the road edge to the water;
    // 1S6-12: the big stone is larger, the stone after it moved closer, all lake stones 5 % larger, no gap wider than about 12 px)
    stones: [[493, 84, 10], [517, 74, 10], [540, 86, 10],
      [650, 252, 8.4], [632, 257, 8.4], [613, 261, 9.5], [587, 278, 9.5], [560, 296, 10.5], [524, 318, 14, 2.2, .1], [478, 319, 9.5], [454, 318, 9.5], [430, 318, 9.5]],
    // clipped hedges that keep you from cutting across the garden: [x1, y1, x2, y2]; the right one bends along the lake to the way in.
    // koiSpit: the koi beside the big stone that spits across it (events.js)
    hedges: [[12, 159, 333, 159], [172, 80, 396, 80], [100, 258, 396, 258], [396, 78, 396, 300], [642, 98, 642, 222], [642, 222, 570, 241], [152, 260, 152, 376]],
    koiSpit: true,
    pagodas: [[764, 142, 4, 1.15], [764, 388, 4, 1.15]],
    // the decoration is laid out by hand, in lines and pairs: cherry trees, stone lanterns, bonsai in pots
    cherries: [[28, 34], [78, 34], [28, 104], [78, 104], [768, 40], [768, 236]],
    lanterns: [[53, 72], [13, 215], [13, 265], [13, 315], [13, 365], [13, 415], [486, 122], [544, 122], [628, 190], [656, 190], [764, 100], [764, 188], [764, 346], [764, 440]],
    bonsai: [[118, 292], [118, 340], [628, 104], [656, 104]],
    // floating lanterns on the lake [x, y, rx, ry] and koi swimming circles [x, y, rx, ry] (both shrink until they keep clear of stones and shore)
    floats: [[443, 274, 8, 4], [482, 280, 10, 4], [542, 266, 10, 4], [598, 318, 7, 4]],
    koi: [[515, 140, 11, 9], [515, 106, 14, 5], [288, 382, 16, 7], [470, 290, 18, 6], [560, 336, 14, 5], [440, 290, 10, 6]] },
  // The race circuit: an 8 on asphalt, the road crosses itself on a bridge (first over it, later underneath). Kerbs inside the corners, gravel
  // outside, oil instead of mud, a pit lane along the start straight whose box washes the car, barriers all around (see ringmap.js, ring.js).
  // oilAt = [x, y, half length, half width]; gravel and stacks (tyre walls) = [x, y, radius]; pit = lane points, half width, box (y from, to),
  // pit wall [x, y from, to], garages [x0, y0, x1, y1]; rollers = [x, y, seconds between two tyres, first one] (event reifen: the first tyre
  // at each place comes about when the field gets there in lap 1; only in turn 1 and the chicane after it it waits until the field has gone.
  // The times count from the start of the countdown, the race starts at 3 s: turn 1 throws first 8 s, the chicane 9 s into the race, 1S7-6)
  // Rev 4: the start line moved back down the straight (y 150; the bend at the bottom left is tighter so that the grid still fits on the straight), the pit lane
  // comes back onto the track after the line (1S7-8)
  { name: 'RENNSTRECKE', rev: 4, seed: 7, theme: 'ring', song: 'circuit', events: ['reifen'], wall: [], wash: null, ring: true,
    poly: [[70, 150, 0], [70, 55, 55], [165, 55, 22], [195, 100, 22], [255, 100, 22], [285, 55, 22], [345, 55, 60], [540, 395, 65], [730, 395, 55], [730, 55, 48], [630, 55, 48],
      [630, 175, 50], [270, 395, 65], [70, 395, 30]],
    mud: [], water: [], ponds: [],
    // the small patch on the lower right straight lies on the upper half of the road: along the lower edge there is a clean lane
    oilAt: [[730, 150, 30, 22], [300, 64, 22, 18], [340, 362, 26, 18], [640, 386, 17, 11]],
    gravel: [[40, 30, 85], [700, 22, 95], [760, 425, 70]], stacks: [[680, 125, 40]],
    // the pit lane forks off at the start of the bottom straight, runs behind the pit wall and joins the start straight again before turn 1.
    // The pit wall stands right at the edge of the lane, the barrier in front of the garages closes the other side: no way past the box.
    pit: { pts: [[238, 381, 0], [148, 381, 32], [148, 190, 40], [96, 104, 0]], half: 15, box: [270, 306], wall: [126, 232, 350], garage: [174, 226, 212, 348] },
    rollers: [[730, 262, 12, 11], [600, 395, 13, 9], [120, 55, 11, 11], [400, 316, 12, 16], [225, 100, 14, 12]],
    // scenery: stands [x, y, w, h, facing down 1 / up -1], team trucks [x, y, team], helipad, big screen, a flag mown into the grass, camera towers
    stands: [[405, 6, 168, 32, 1], [358, 410, 136, 36, -1]], heli: [530, 118], screen: [450, 58], flag: [575, 275, 56, 40], towers: [[268, 210], [380, 388]],
    trucks: [[230, 158, 0], [248, 158, 1], [266, 158, 2], [284, 158, 3], [302, 158, 4], [230, 262, 5], [248, 262, 6], [266, 262, 7], [284, 262, 1]] },
  // The desert rally (rev 3, plaene/WUESTE_REV3.md): from the start line up the left straight and round one bend, then open desert (rally sand, no road)
  // as far as the ram avenue and the sphinx gate; there the road begins again, turns down to the doorway on the east side of the big pyramid and runs
  // through it from right to left (two forks), out of its west side onto the start straight (see desertmap.js, desert.js).
  // pyramid = [x0, y0, x1, y1] of its footprint (solid, the road is cut into it); field = [x1, y1]: the open field is x < x1, y < y1 (rally sand);
  // forks = the centre line between from and to is a wall, the branches up / down are narrow roads (points, half width), jump = the branch with the shaft (lip x, width),
  // dark = x range of the pitch dark stretch (lower branch), bugs = x of the scarab swarms (upper branch).
  // Revision 3: the whole track rebuilt (1600 x 720, the pyramid is the main part, the field is open), new records.
  { name: 'WUESTE', rev: 3, seed: 8, W: 1600, H: 720, theme: 'wueste', song: 'desert', events: ['sandsturm'], wall: [], wash: null, desert: true,
    poly: [[90, 300, 0], [90, 150, 70], [420, 270, 100], [720, 160, 100], [1000, 280, 100], [1240, 240, 0], [1500, 240, 60], [1500, 600, 60], [1360, 640, 70], [1280, 580, 50],
      [850, 580, 30], [750, 640, 55], [650, 580, 30], [250, 580, 0], [90, 580, 60]],
    mud: [], water: [], ponds: [],
    pyramid: [250, 400, 1560, 720], field: [1290, 400],
    // places in the field: [x along the line, offset to its right, ...]; soft = soft sand [x, off, rx, ry]; oases = [x, y, rx, ry]; dunes = x of the crests; blocks = sandstone
    // [x, off]; cacti and signs; avenue = [x of the mouth, y of its north end, y of its south end, x of the gate]; gate = middle of the two sphinxes
    // (no soft sand right behind a dune: at least 30 px between the shadow of a crest and the rim of a patch)
    soft: [[300, 0, 46, 26], [805, 10, 46, 28], [1040, -20, 44, 24], [430, 80, 45, 26], [1110, -75, 40, 24]],
    oases: [[645, 295, 60, 26], [955, 135, 56, 24]],
    dunes: [205, 540, 900], blocks: [[380, 22], [740, -26], [1075, 32]], cacti: [[520, -40], [690, 42], [905, -32], [1150, 36]], signs: [170, 420, 660, 860, 1050],
    avenue: [1090, 112, 398, 1325], gate: [1345, 240],
    // the event: quicksand fields [x along the line, offset, r] (they open from lap 2, see desert.js), the place where the air flickers in lap 1 [x0, y0, x1, y1] (not over the start grid)
    quick: [[455, 4, 26], [630, -2, 26], [955, 6, 24], [1185, -16, 22]], heat: [[1380, 205, 1500, 275]],
    // the car wash: a bay beside the start straight (lane = the way in and out, half = half its width, wash = [x0, y0, x1, y1] of the washing floor under the arch,
    // wall = [x, y0, y1] of the low wall between the road and the bay (wall2: the one on the far side), sign = [x, y] of the signpost before the entrance)
    // (the lane leaves and comes back at a slant, like a pit lane, not square to the straight)
    bay: { lane: [[88, 540, 0], [158, 495, 30], [158, 410, 30], [92, 350, 0]], half: 22, wash: [138, 440, 182, 464], wall: [127, 428, 472], wall2: [191, 420, 490], sign: [142, 540] },
    forks: [
      // fork 1: the upper branch has the shaft (ramp, then the jump), the lower one is pitch dark (no torches, no glow on the floor): safe but you see nothing
      { from: [1230, 580], to: [880, 580], half: 28, jump: 'up', up: [[1230, 580, 0], [1180, 528, 28], [930, 528, 28], [880, 580, 0]], down: [[1230, 580, 0], [1180, 632, 28], [930, 632, 28], [880, 580, 0]],
        shaft: { lip: 1130, w: 40 }, dark: [955, 1155], pillars: [1055] }, // (pillars = x of the columns in the middle of the dark branch: slalom)
      // fork 2: the upper branch is safe but full of scarab swarms (x of each swarm), the lower one has the shaft
      { from: [620, 580], to: [270, 580], half: 28, jump: 'down', up: [[620, 580, 0], [570, 528, 28], [320, 528, 28], [270, 580, 0]], down: [[620, 580, 0], [570, 632, 28], [320, 632, 28], [270, 580, 0]],
        shaft: { lip: 520, w: 40 }, bugs: [525, 465, 405, 350] },
    ] },
  // The ice (rev 2, plaene/EIS_REV2.md): a winter-sports mountain on a tall map. From the start line a chair lift carries every car up the left edge, on top the long
  // bob run (four legs, three hairpins), then the snow road to the ski jump, which throws the cars down into the pine wood (open powder-snow field), the wood runs out onto the snow road (a rock knoll fills the inside of the bend), which brings
  // them back onto the road, uphill to the serpentines (snowballs roll down them), down the right edge and over the big frozen lake, back to the start.
  // lift = [x, y of the valley station, y where the cars are set down] of the lift line, chess = [x, y] of the stump of the chess players; bob = road from [x, y] to [x, y]; jump = lip [x, y] and the speed upwards; field = the polygon of the wood (powder snow, open);
  // fence = [x, y0, y1] of the fence between the lift and the wood; blocks = solid massifs [x0, y0, x1, y1]; ridges = rock walls [x0, y0, x1, y1, half width];
  // lake = [x, y, rx, ry] (the road leads across it); village = the ski hut [x, y]
  { name: 'EIS', rev: 2, seed: 9, W: 1000, H: 1500, theme: 'eis', song: 'ice', events: ['schneeball', 'eisbruch'], wall: [], wash: null, ice: true,
    poly: [[72, 1130, 0], [72, 70, 55], [880, 70, 47], [880, 165, 47], [440, 165, 47], [440, 260, 47], [880, 260, 47], [880, 355, 47], [300, 355, 45], [300, 1120, 60], [520, 1120, 60],
      [520, 470, 50], [930, 470, 55], [930, 580, 55], [680, 580, 55], [680, 690, 55], [930, 690, 55], [930, 800, 55], [680, 800, 55], [680, 910, 55], [930, 910, 50], [930, 1400, 55], [72, 1400, 55]],
    mud: [], water: [], ponds: [],
    lift: [72, 1105, 180], chess: [134, 700], bob: [[150, 70], [700, 355]], jump: [300, 520, 230],
    // slopes = [x, y from, x, y to, push]: the bob run goes downhill (a push along the road, more top speed)
    slopes: [[150, 70, 700, 355, 40], [520, 1050, 520, 520, -24], [570, 470, 930, 1300, 26]],
    field: [[172, 415], [480, 415], [480, 1000], [332, 1090], [268, 1090], [172, 1000]],
    // deep = hollows of deep snow in the wood [x, y, rx, ry, angle], eight = the "8" of the mock-up between the pines
    deep: [[318, 760, 46, 26, .2], [262, 880, 40, 24, -.3], [335, 955, 38, 20, 0], [624, 635, 22, 40, 0], [624, 855, 22, 40, 0]], eight: [222, 640],
    // bay = the foehn: a lane that leaves the road, a washing floor under the hut with the big hot-air blower (wash), low walls between the road and the lane, a sign
    bay: { lane: [[520, 1052, 0], [585, 1030, 26], [585, 985, 26], [520, 965, 0]], half: 22, wash: [567, 988, 603, 1028], wall: [556, 990, 1030], wall2: [614, 985, 1035], sign: [556, 1088] },
    // animals = looks only: bears on the rock wall in front of the lake, reindeer and penguins in the snow strip below it
    animals: { bears: [[330, 1229], [560, 1231], [770, 1229]], deer: [[250, 1262, 1], [620, 1130, -1], [430, 1192, 1], [840, 1264, -1]], penguins: [[410, 1270], [440, 1272], [720, 1270], [748, 1272], [690, 1273]] },
    fence: [172, 105, 1235],
    // blocks = the massifs [x0, y0, x1, y1, rounding]; they melt with the ridges and cliffs into one mountain (icemap.js paintMountains); summit = the cross on the round one
    blocks: [[182, 114, 388, 318, 80], [338, 1004, 486, 1088, 34], [105, 0, 1000, 30, 12], [922, 0, 1000, 410, 16], [966, 425, 1000, 1500, 16]], summit: [285, 205],
    // looks only (solid where they stand): single pines in the snow, the Christmas hut at the top of the jump [x, y, x, y of its lit fir], skiers waiting at the in-run,
    // a yeti hiding behind a pine, two snowmen in a snowball fight
    pines: [[760, 1010], [880, 1015], [735, 1085], [878, 1198], [790, 1212], [660, 1070], [690, 1170], [590, 1210], [205, 1150], [250, 1208], [370, 1205], [470, 1208], [142, 470], [145, 1000]],
    hut: [222, 372, 192, 345], skiers: [[256, 436], [250, 458], [257, 480]], yeti: [877, 1198], snowfight: [[772, 1150], [858, 1108]],
    ridges: [[338, 415, 560, 415, 7], [560, 415, 1000, 415, 12, 1], [480, 415, 480, 1070, 6], [172, 1235, 895, 1235, 10, 1],
      [585, 510, 585, 925, 6], [585, 925, 660, 975, 6], [660, 975, 852, 975, 6], [715, 975, 715, 1235, 6]],
    // balls = the snowballs of the event: the stretch of the rock face they come loose from (x0 to x1, anywhere), y of its foot and of the place where they burst, y of the cliffs they hop over
    balls: { x0: 625, x1: 900, y0: 436, y1: 955, hops: [525, 635, 745, 855] },
    klippen: [[585, 525, 875, 525], [735, 635, 966, 635], [585, 745, 875, 745], [735, 855, 966, 855]],
    // lake = [x, y, rx, ry south of the middle, r north of it (wider and flatter: up to the rock wall), the y of the foot of the wall]
    lake: [600, 1390, 270, 105, 146, 1246],
    village: [140, 1290] },
  // The volcano (Rev 5, plaene/VULKAN_REV5.md, the user's sketch Obsidian/Mudracer/Mockups/VUlkan_rev_selber.png): we drive only the south face of the mountain.
  // The start straight at its foot (asphalt; the base camp of the press and the police below it, the fire brigade's washing bay beside it), the serpentine up the
  // east of the face (terraces with dry-stone walls; fireballs, event ausbruch), a steel bridge along the face below the crater over the lava that pours out of it
  // (from lap 2 plates fall out of the deck: slalom, event brueckenloch; who falls through is brought back by a helicopter), and down the west of the face through
  // gullies washed into the slope, some of which lava fills, other ones from lap to lap (event lavastrom; Rev 6, plaene/VULKAN_REV6.md: the lava comes from
  // the fan under the bridge, which overflows at its west end, and from cracks in the slope; see volcanomap.js, volcano.js).
  // cone = [x, y, radius] (the height for the light on the slopes and the colours); crater = the lava lake [x, y, rx, ry], rim = the solid crater rim;
  // fan = the lava under the steel bridge [x, y, rx, ry]; flows = lava streams as chains of circles [x, y, half width] (bridge: a steel bridge where the road
  // crosses); pools = lava pools [x, y, rx, ry]; maze = the gullies: nodes {name: [x, y]}, edges 'A-B' (with a bend: [a, b, [x, y]]), every gully has banks
  // of rock (solid) and the slope lies between them, gw = half width of a gully, nr = radius of a node, route = the nodes the centre line takes, gates = where
  // lava enters [x, y, node] (with a fourth [x, y]: the overflow of the fan from there; without: a crack in the slope), tongues = the lava tongues {gate,
  // nodes} (along edges), laps = which tongues run in lap 1, 2, 3 (every set leaves a way down,
  // volcano.js mazeOpen); holes = plates of the bridge that fall [along 0..1, column -1/0/1, from lap] (two of three in a row: one column stays whole, it changes sides: a slalom); walls = [x0, y0, x1, y1, r, style] ('d' a dry-stone retaining wall between the serpentine legs, 'r' a ridge of boulders)
  // (they stop at the road by themselves); bay = the fire brigade on the start straight; camp = the base camp [x, y]; serp = the serpentine (from, to);
  // slopes = pushes [x0, y0, x1, y1, f]; fountains = lava fountains in the lake [x, y]; old = cold old lava flows on the face (chains); hornitos = [x, y, r]
  { name: 'VULKAN', rev: 6, seed: 10, W: 1700, H: 1100, theme: 'vulkan', song: 'volcano', events: ['ausbruch', 'lavastrom', 'brueckenloch'], wall: [], wash: null, volcano: true,
    poly: [[790, 880, 0], [1630, 880, 50], [1630, 790, 47], [1440, 790, 47], [1440, 695, 47], [1640, 695, 47], [1640, 595, 47], [1300, 595, 50], [1300, 495, 50],
      [1600, 495, 50], [1600, 390, 55], [1180, 380, 150], [880, 430, 300], [600, 372, 90], [470, 282, 60], [320, 262, 60],
      [305, 350, 30], [255, 465, 30], [235, 590, 30], [215, 712, 30], [200, 818, 30], [235, 868, 30], [400, 872, 30], [565, 880, 25]],
    mud: [], water: [], ponds: [],
    cone: [880, 150, 1150], crater: [880, 150, 150, 85], rim: 24, fan: [880, 372, 245, 106],
    flows: [
      { c: [[880, 200, 30], [880, 262, 36], [880, 330, 60]] },
      { c: [[905, 455, 40], [928, 540, 32], [946, 630, 28], [916, 730, 27], [876, 810, 26], [864, 880, 26], [870, 1000, 28], [880, 1110, 30]], bridge: true }],
    pools: [],
    // the gullies run down the slope (south and a little west, away from the crater) in four strands with diagonal links between them; they gather at Y and Z
    maze: {
      nodes: { A: [305, 350], B1: [130, 460], B2: [255, 465], B3: [390, 455], B4: [520, 450], C1: [115, 585], C2: [235, 590], C3: [365, 580], C4: [495, 575],
        D1: [100, 705], D2: [215, 712], D3: [345, 700], D4: [470, 695], E1: [95, 815], E2: [200, 818], E3: [330, 812], E4: [445, 812], Y: [235, 868], Z: [400, 872] },
      edges: ['A-B1', 'A-B2', 'A-B3', 'A-B4', 'B1-C1', 'B2-C2', 'B3-C3', 'B4-C4', 'C1-D1', 'C2-D2', 'C3-D3', 'C4-D4', 'D1-E1', 'D2-E2', 'D3-E3', 'D4-E4',
        'B4-C3', 'C2-D1', 'D4-E3', 'C1-C2', 'D2-D3', 'E1-Y', 'E2-Y', 'E3-Z', 'E4-Z', 'Y-Z'],
      gw: 16, nr: 23, route: ['A', 'B2', 'C2', 'D2', 'E2', 'Y', 'Z'],
      gates: { gO: [590, 440, 'B4', [735, 445]], kW1: [50, 470, 'B1'], kM: [310, 520, 'C3'], kW2: [40, 705, 'D1'] },
      tongues: [{ gate: 'kW1', nodes: ['B1', 'C1'] }, { gate: 'kM', nodes: ['C3', 'D3'] }, { gate: 'gO', nodes: ['B4', 'C4', 'D4'] }, { gate: 'kW2', nodes: ['D1', 'E1'] },
        { gate: 'kW1', nodes: ['B1', 'C1', 'C2'] }, { gate: 'kM', nodes: ['C3', 'D3', 'D2'] }],
      laps: [[0, 1], [2, 3, 4], [1, 3, 4, 5]] },
    holes: [[.1, 1, 2], [.1, 0, 2], [.64, 0, 2], [.64, -1, 2], [.37, 0, 3], [.37, -1, 3], [.91, 1, 3], [.91, 0, 3]],
    walls: [[1360, 835, 1700, 835, 7, 'd'], [1440, 742, 1700, 742, 7, 'd'], [1300, 645, 1700, 645, 7, 'd'], [1300, 545, 1700, 545, 7, 'd'], [1255, 446, 1700, 446, 7, 'd'],
      [960, 446, 1255, 446, 7, 'r'], [1255, 446, 1255, 650, 7, 'r'], [1255, 650, 1300, 648, 7, 'r'], [1395, 650, 1395, 835, 7, 'r']],
    bay: { lane: [[950, 880, 0], [1010, 945, 30], [1190, 945, 30], [1250, 880, 0]], half: 15, wash: [1050, 930, 1150, 961], wall: [1032, 1168, 918], engine: [1100, 1000],
      hydrant: [1030, 985], sign: [1245, 965], crew: [[1060, 985], [1140, 985]] },
    camp: [640, 1000], serp: [[1400, 880], [1560, 385]],
    slopes: [[1400, 880, 1560, 385, -30]],
    fountains: [[800, 120], [950, 130], [880, 185], [820, 175], [960, 175]],
    old: [[[1000, 470, 30], [1060, 600, 40], [1080, 760, 34], [1110, 840, 20]], [[700, 480, 22], [690, 620, 30], [720, 780, 26]], [[1250, 260, 26], [1420, 300, 34], [1650, 330, 30]]],
    hornitos: [[1000, 650, 11], [745, 700, 10], [1170, 560, 12]] },
  // The jungle (Rev 2, plaene/DSCHUNGEL_REV2.md): an expedition through a river valley. The river falls off the table mountain at the top, runs through a gorge
  // under the road, wide and deep through the middle and out at the bottom edge. From the start straight (bottom left, east) through the mangrove swamp (the
  // boardwalk bows round it to the south), across the ford (the current pushes you towards the deep water; crocodiles), fork 1 before the canopy (the swamp
  // gully north through the undergrowth, or the dry trail round the east), over the gorge under the waterfall (the liana when it hangs on your side, or the log),
  // through the dark temple pyramid (fork 2 in its hall: the ball corridor, or the waterfall grotto, the only place that washes), down the temple stairs past
  // the camp to the line (see junglemap.js, jungle.js).
  // river = chain of circles [x, y, r] from the waterfall to the bottom edge; cliff = the edge of the table mountain (y); falls = foot of the waterfall [x, y];
  // gorge = where the road crosses it: y, the liana lane (y from, to), the log (y, half width); liana = its branch [x, y]; swamp = hollows [x, y, rx, ry];
  // quick = deep swamp [x, y, r]; boards = the boardwalk (points, half width); ford = y, half height, current, gravel banks [x, y, r], stones [x, y, r];
  // trail = the dry trail of fork 1 (points, half width); field = the undergrowth round the gully (from, to on the centre line, half width, fig blobs, root walls
  // across the bends [x0, y0, x1, y1, half width]);
  // canopy = [x0, y0, x1, y1]; temple = footprint, door (y), hall [x, y, r], grotto (points, half width), waterfall in it [x, y], the row of pillars (x from, to)
  // and its y; stairs = from, to, push; basin = where the stone ball sinks [x, y, r]; ruins = overgrown walls [x0, y0, x1, y1, half width]; trees = rotten trees [x, y, side, 'c' road / 'p' trail] (event baeume);
  // crocs = [x, y] (event kroko); camp, heads, signs, monkeys = [x, y]
  { name: 'DSCHUNGEL', rev: 2, seed: 11, W: 1700, H: 1150, theme: 'dschungel', song: 'jungle', events: ['baeume', 'kroko', 'steinkugel'], wall: [], wash: null, jungle: true,
    poly: [[550, 960, 0], [1180, 960, 70], [1310, 820, 80], [1110, 690, 90], [1310, 560, 90], [1110, 430, 90], [1290, 310, 80], [1200, 190, 60],
      [300, 185, 50], [300, 300, 45], [620, 305, 50], [615, 600, 60], [330, 640, 60], [240, 960, 55]],
    mud: [], water: [], ponds: [],
    river: [[880, -10, 14], [880, 60, 18], [882, 108, 30], [878, 155, 22], [874, 205, 22], [868, 290, 30], [858, 360, 54], [876, 500, 84], [892, 670, 78], [880, 830, 60], [888, 960, 48], [894, 1040, 44], [890, 1162, 40]],
    cliff: 75, falls: [880, 75], gorge: { y: 187, lane: [158, 182], log: 202, lh: 7 }, liana: [880, 120],
    swamp: [[600, 928, 34, 16], [672, 992, 38, 16], [740, 930, 30, 15], [630, 1040, 60, 30], [750, 1050, 50, 30], [660, 888, 60, 24], [580, 1090, 50, 30]],
    quick: [[665, 882, 11], [710, 1080, 12]],
    boards: { pts: [[565, 976, 0], [610, 1028, 30], [775, 1032, 30], [810, 984, 0]], half: 12 },
    ford: { y: 960, half: 50, push: 55, banks: [[862, 978, 12], [918, 944, 11]], stones: [[856, 924, 5], [930, 996, 5], [896, 1008, 4]] },
    trail: { pts: [[1120, 960, 0], [1360, 962, 70], [1580, 860, 110], [1600, 560, 120], [1560, 300, 90], [1420, 165, 60], [1170, 178, 0]], half: 17 },
    field: { from: [1192, 900], to: [1240, 240], r: 80, blobs: 6, ridges: [[1020, 815, 1200, 815, 9], [1400, 690, 1215, 690, 9], [1020, 560, 1205, 560, 9], [1400, 430, 1215, 430, 9], [1020, 315, 1190, 315, 9]] },
    canopy: [1030, 240, 1440, 920],
    temple: { rect: [200, 92, 760, 420], door: 186, hall: [420, 300, 36], grotto: { pts: [[440, 305, 0], [470, 380, 30], [580, 382, 30], [617, 345, 0]], half: 20 }, fall: [520, 382], pillars: [440, 590], pillarY: 330 },
    stairs: [[617, 340], [615, 560], 26], basin: [700, 600, 20],
    ruins: [[362, 706, 830, 712, 9]],
    trees: [[618, 470, -1, 'c'], [470, 632, 1, 'c'], [292, 800, -1, 'c'], [1590, 720, -1, 'p'], [1598, 480, 1, 'p'], [1500, 230, -1, 'p']],
    crocs: [[862, 1012], [932, 916], [676, 994], [745, 926]], camp: [120, 760], heads: [[40, 140], [1662, 1112], [36, 1112], [1662, 170]], signs: [1120, 1000],
    monkeys: [[1010, 340], [1480, 700], [720, 470], [1660, 620]] },
  // Weltall Rev 3 (plaene/WELTALL_REV2.md, "Nacharbeit"): the orbit. Out of the hangar of the station (the start, gravity) north, through the glass tube
  // onto the platforms in zero gravity (a hairpin loop round the satellite with force fields at its bends; two forks: a narrower grating bridge or a wide
  // platform round a gentle bow), in a wide curve round the ringed planet (its ring is a sickle of ice inside the road: shorter and faster, a swing-by at
  // its end), west through the asteroid field (three lanes between big asteroids, or the wormhole gate at its mouth, out on the moon), over the moon with
  // the long jump over the big crater (little gravity) and north into the hangar; the decontamination hall (it washes) stands on a loop of its own outside
  // the last bend. The black hole opens at the top edge of the asteroid field; meteorites strike and leave moon dust on the road (spacemap.js, space.js).
  // station = the deck [x0, y0, x1, y1]; modules, tower = boxes on it [x, y, w, h]; shuttle = docked [x, y]; tube = the glass tube from [x, y] to
  // [x, y]; wheel = the turning ring of the station [x, y, r]; bay = the way through the decontamination hall (points, half width; hall = its inside
  // [x0, y0, x1, y1], arrows = where along the way (share), sign [x, y]); forks = narrow bridge on the road from [x, y] to [x, y] (half width; it narrows
  // softly) or the wide way (points, half width); planet = middle, radius, ring [inner, outer radius], lane = radius of the ring lane, chunks of ice
  // [degrees, radius, r], exit = golden chevrons (degrees); belt = the asteroid field round the road from [x, y] to [x, y] (half width), its asteroids
  // [x, y, r]; portals = the wormhole: its gate [x, y, r of the platform], where you come out on the road [x, y], arrows towards it; hole = the black hole
  // [x, y] and its reach [lap 2, last lap] (event schwarzesloch); moon = [x, y, r]; crater = the big crater with the jump (lip x, speed upwards,
  // gravity); craters = small ones [x, y, r]; impacts = where meteorites strike (event asteroiden): the spot, half length of the dust along the road,
  // side (0 = right across, 1 = only the half of the road it lies on), the lap; fields = force fields outside sharp bends [x, y, half length in steps];
  // sat, flag, lander, buggy = [x, y]; earth = [x, y, r]
  { name: 'WELTALL', rev: 3, seed: 12, W: 1700, H: 1000, theme: 'weltall', song: 'space', events: ['asteroiden', 'schwarzesloch'], wall: [], wash: null, space: true,
    poly: [[150, 480, 0], [150, 70, 70], [460, 70, 60], [460, 380, 60], [800, 380, 60], [800, 70, 60], [985, 70, 70], [1080, 225, 70], ...ARC(1390, 470, 245, -90, 90, 6), [1250, 800, 80], [740, 800, 70], [640, 880, 60], [150, 880, 80]],
    mud: [], water: [], ponds: [],
    boostAt: [[280, 70]],
    station: [40, 140, 270, 820], tube: [[150, 150], [400, 70]], wheel: [345, 300, 50],
    modules: [[50, 160, 40, 90], [50, 280, 40, 130], [50, 440, 40, 160], [196, 180, 58, 70], [196, 560, 58, 100], [196, 690, 58, 105]], tower: [196, 280, 58, 110], shuttle: [228, 470],
    bay: { pts: [[326, 880, 0], [250, 966, 50], [84, 966, 32], [76, 800, 40], [150, 712, 0]], half: 17, hall: [128, 948, 224, 984], arrows: [.09, .15, .21], sign: [316, 924] },
    forks: [{ from: [528, 380], to: [732, 380], half: 20, pts: [[498, 380, 0], [566, 445, 60], [694, 445, 60], [778, 372, 0]], wide: 25 },
      { from: [1146, 225], to: [1334, 225], half: 20, pts: [[1112, 225, 0], [1180, 160, 60], [1300, 160, 60], [1400, 222, 0]], wide: 25 }],
    planet: { x: 1390, y: 470, r: 95, ring: [130, 212], lane: 165, chunks: [[-42, 203, 8], [-14, 205, 9], [14, 205, 8], [42, 203, 9]], exit: [66, 74, 82, 90] },
    belt: { from: [1310, 775], to: [745, 800], half: 114, rocks: [[1130, 746, 20], [1136, 862, 21], [944, 866, 23], [768, 744, 18], [776, 862, 18]] },
    portals: { a: [1192, 698, 34], b: [590, 880], arrows: [[1262, 738], [1246, 729], [1230, 720]] }, hole: [962, 700], holeR: [300, 360],
    moon: [330, 1180, 440], crater: { x: 430, y: 880, r: 66, lip: 506, vz: 110, g: 150 },
    craters: [[414, 976, 15], [540, 962, 20], [468, 786, 11], [612, 948, 12], [306, 768, 9]],
    impacts: [{ x: 1226, y: 792, L: 44, side: 0, lap: 1 }, { x: 226, y: 854, L: 52, side: 1, lap: 1 }, { x: 630, y: 380, L: 60, side: 0, lap: 2 }, { x: 766, y: 348, L: 48, side: 1, lap: 3 }, { x: 1042, y: 818, L: 42, side: 0, lap: 3 }, { x: 1000, y: 100, L: 48, side: 1, lap: 3 }],
    fields: [[474, 110, 58], [460, 380, 30], [800, 380, 30], [800, 70, 30], [985, 70, 24], [1080, 225, 16], [740, 800, 18]],
    sat: [630, 215], flag: [300, 822], lander: [346, 800], buggy: [668, 948], earth: [1620, 960, 130] },
  // Süßigkeitenland Rev 2 (plaene/SUESS_REV2.md): the land round the chocolate mountain. From the gingerbread village (the start straight on the
  // left, north) through the lollipop forest (an open field of icing, three caramel brooks run into ponds across it, gummy-bear trampolines throw
  // you over them), east through the caramel moor on the cookie road (or round it on the brittle lane), up the candyfloss pass on the west flank
  // of the mountain, over the chocolate river under its source (the waffle bridge down in the dip, or straight on over the springy marshmallows),
  // down into the sweet factory (conveyor belts and the sweet press, or the maintenance walk beside them), west over the brittle bridge, through the
  // fizz field (fizz pads behind bubblegum), round two giant cakes, then the gingerbread village: round its square past a
  // fizz pad and the lemonade bay (it washes), or straight on through the bakers' lane (short: caramel, a rolling pin), to the line. The chocolate comes out of the fountain on the summit,
  // runs down to the lake in the middle (nobody cuts across) and out at the bottom edge (see suessmap.js, suess.js).
  // mountain = [x, y, r] (the fountain on the summit); rivers = the river from the source, the lake, its way to the bottom edge (deep chocolate);
  // stones = the marshmallows; stonePath = the liquorice path over them (points, half width); forest = the open field round the road from [x, y]
  // to [x, y] (its half width r; ridges = hedges reaching in from the edge between the bends [x0, y0, x1, y1, half width]), brooks = caramel brooks (share of the field; each comes from the narrower side); moor = the caramel moor [x, y, rx, ry],
  // spur = the brittle lane round it (points, half width); pass, descent = the slope [from, to, push]; factory = its footprint, the maintenance walk,
  // belts [x0, y0, x1, y1, push x, push y], the press [x, y]; fizz = fizz pads [x, y, side, 1 = no gum] (bubblegum lies in front of the others), gum = more
  // bubblegum [x, y]; cakes = the giant cakes [x, y, r]; bay = the lemonade bay (points, half width, the wash [x, y], glass = where the lemonade comes from); lane = the
  // bakers' lane (points, half width, cara = caramel from x to x, pin = the rolling pin: x, from y to y, half width, its strip as a box); streams = the chocolate streams of the event schoko (points,
  // half width; they run down the rills and pool on one side of the road); clouds = where the candyfloss clouds drift [x0, y0, x1, y1] (event
  // zuckerwatte), machine = the candyfloss machine [x, y]; houses = gingerbread houses [x, y, w, h]; men = gingerbread men walking [x, y, x, y];
  // donuts, lamps, bears = [x, y]; fence = the candy-cane fences of the village, each a line of points (solid, beside the houses); signs = signposts [x, y of the board, kind] (beside the road, test/tracks.test.js); monster = the cookie monster in the moor [x, y]; candyBow = the candy rainbow [x, y, radius] (a picture; not `rainbow`: that flag builds the rainbow track); signs = [x, y, kind]
  { name: 'SUESS', rev: 3, seed: 13, W: 1500, H: 1000, theme: 'suess', song: 'candy', events: ['schoko', 'zuckerwatte'], wall: [], wash: null, suess: true,
    poly: [[120, 600, 0], [120, 470, 60], [420, 410, 90], [210, 260, 90], [420, 110, 70], [720, 110, 80], [880, 290, 60], [935, 450, 40], [1065, 450, 40], [1120, 310, 60],
      [1300, 360, 60], [1300, 920, 80], [1155, 920, 45], [1095, 765, 42], [1025, 765, 42], [968, 920, 38], [480, 920, 60], [480, 690, 60], [260, 690, 60], [260, 920, 50], [120, 920, 50]],
    mud: [], water: [], ponds: [],
    mountain: [1010, 128, 150],
    rivers: [[[1010, 140, 7], [1020, 180, 9], [998, 222, 11], [1014, 266, 14], [1004, 322, 20], [1002, 385, 18], [1000, 445, 19], [962, 505, 24], [905, 565, 34]],
      [[880, 600, 60], [790, 650, 96], [670, 662, 86], [600, 640, 48]], [[740, 720, 44], [820, 790, 32], [872, 858, 30], [893, 920, 30], [898, 1012, 30]]],
    stones: [[989, 322, 6, 1.9, 1.5708], [1004, 322, 6, 1.9, 1.5708], [1019, 322, 6, 1.9, 1.5708]], stonePath: { pts: [[903, 322, 0], [1104, 322, 0]], half: 12 },
    forest: { from: [120, 540], to: [392, 122], r: 92, ridges: [[30, 388, 345, 374, 8], [510, 262, 300, 256, 8]] }, brooks: [.24, .52, .8],
    moor: [565, 108, 195, 86], spur: { pts: [[440, 110, 0], [492, 186, 30], [628, 186, 30], [688, 110, 0]], half: 15 },
    pass: [[724, 114], [876, 286], -38], descent: [[1124, 312], [1292, 372], 30],
    factory: { rect: [1160, 440, 1440, 850], way: { pts: [[1300, 468, 0], [1212, 508, 26], [1212, 786, 26], [1300, 826, 0]], half: 15 },
      belts: [[1270, 470, 1330, 578, 0, 50], [1270, 596, 1330, 640, -48, 0], [1270, 660, 1330, 812, 0, 50], [1197, 600, 1227, 700, 0, -42]], press: [1300, 736] },
    fizz: [[780, 920, 1], [480, 762, -1, 1]], gum: [[1060, 771], [700, 934], [1300, 882], [494, 806]], cakes: [[1060, 893, 40], [1060, 829, 22]],
    bay: { pts: [[476, 704, 0], [446, 626, 34], [296, 626, 34], [266, 704, 0]], half: 15, fount: [368, 626], glass: [368, 566] },
    lane: { pts: [[566, 920, 0], [196, 920, 0]], half: 18, cara: [[274, 343], [401, 470]], pin: { x: 372, y0: 880, y1: 960, hw: 17, box: [350, 862, 394, 978] } },
    streams: [[[[996, 142], [950, 152], [900, 166], [850, 180], [812, 192], [836, 222], [864, 254]], 15], [[[1024, 142], [1070, 182], [1120, 236], [1165, 285], [1196, 318], [1232, 326], [1264, 334]], 15],
      [[[598, 626], [548, 576], [500, 520], [452, 470], [404, 430]], 16]],
    clouds: [[40, 140, 520, 500], [400, 24, 740, 196]], machine: [688, 246],
    fence: [[[160, 590], [558, 590]], [[221, 590], [221, 862], [204, 881]], [[944, 606], [1160, 612]],
      [[297, 876], [297, 738], [308, 727], [432, 727], [443, 738], [443, 876], [450, 898], [394, 898], [394, 862], [350, 862], [350, 898], [291, 898], [297, 876]],
      [[566, 958], [520, 956], [492, 945], [394, 942], [394, 978], [350, 978], [350, 942], [254, 943], [232, 954], [196, 958]]],
    houses: [[160, 660, 44, 40], [160, 735, 44, 40], [160, 810, 44, 40], [312, 742, 52, 42], [380, 788, 50, 40]],
    men: [[308, 846, 432, 846], [536, 690, 536, 836]],
    donuts: [[40, 40], [1462, 40], [1462, 962], [60, 120]], lamps: [[640, 962], [840, 962], [1060, 962], [1230, 880], [166, 608], [520, 760]],
    bears: [[760, 300], [600, 270], [1100, 560], [960, 700], [520, 566], [330, 826], [1460, 300], [1460, 600]],
    monster: [600, 50], candyBow: [1350, 240, 80], signs: [[502, 208, 'moor'], [1344, 394, 'factory'], [826, 344, 'stones'], [548, 838, 'dorf'], [506, 632, 'wash']] },
  // Spielzimmer Rev 3 (plaene/SPIELZIMMER_REV2.md, "Nacharbeit"): the kids' room as a room (walls all round, the toy car is small, the furniture huge),
  // all of it on the floor. Start on the printed road of the play mat (north), the parquet corner, east over the wooden train, straight under the bed
  // (dark, a taped way between boxes, a trail through the dust as a short cut), out at its south side, west along the xylophone, back east, round the toy
  // garage (or down the lane full of plasticine), west through the building-block town on its baseplate, past the wash bay to the line (toymap.js, toys.js).
  // rug, bed = [x0, y0, x1, y1]; pillows (on the bed); sheet = x where the duvet ends at the head; teddy = [x, y]; under = below the bed: in = y where
  // the way goes in at the west side, out = x where it comes out at the south side, trail = the trail through the dust (points, half width), dust =
  // [x, y, r] in the bends, boxes, toys, monster, lights = where light falls in, slats = x of the slats seen from below; kneteWay = the lane full of
  // plasticine (points, half width, full = from y to y); knete = patches of plasticine [x, y, r, colour]; city = the building-block town (box of the
  // baseplate, houses [x, y, w, h, colour], the castle); blockWalls = the walls of blocks [x0, y0, x1, y1]; bay = the wash bay (points, half
  // width), washBoard = its sign; train = the loop [x, y, rx, ry] (event spielzeug), station; wind = the wind-up car (start, box); marble = where the
  // marbles come out of the jar and where they roll; domino = the tower [x, y], n stones, step; robot = its dock (event saugroboter); xylo, chest,
  // garage, jar, nightTable, books, bricks = boxes [x, y, w, h, colour], basket, drums, tops, rings = [x, y, r, colour]; the rest is furniture and toys
  { name: 'SPIELZIMMER', rev: 3, seed: 14, W: 1600, H: 1000, theme: 'spielzimmer', song: 'toys', events: ['spielzeug', 'saugroboter', 'schlafenszeit'], wall: [], wash: null, toys: true, cement: [],
    poly: [[150, 580, 0], [150, 130, 80], [1090, 130, 45], [1090, 260, 45], [1250, 260, 45], [1250, 130, 45], [1440, 130, 50], [1440, 540, 55], [960, 540, 60], [960, 700, 60], [1460, 700, 60], [1460, 875, 60], [780, 875, 45], [780, 770, 45], [600, 770, 50], [600, 925, 45], [400, 925, 50], [330, 870, 40], [150, 870, 70]],
    mud: [], water: [], ponds: [],
    rug: [70, 200, 800, 800],
    bed: [960, 26, 1548, 420], pillows: [[1400, 40, 1534, 226], [1400, 238, 1534, 404]], sheet: 1392, teddy: [1240, 250],
    under: { in: 130, out: 1440, trail: { pts: [[1030, 130, 0], [1110, 82, 40], [1230, 82, 40], [1310, 130, 0]], half: 22 },
      dust: [[1064, 166, 11], [1118, 236, 12], [1222, 236, 12], [1068, 284, 12], [1412, 162, 12], [1466, 330, 14], [1274, 284, 11]],
      boxes: [[1128, 114, 84, 106], [1288, 168, 60, 78], [1296, 250, 56, 74], [1288, 328, 62, 84], [972, 176, 74, 60], [990, 262, 60, 56], [1010, 336, 80, 64], [1140, 310, 92, 60], [1490, 56, 48, 64], [1492, 200, 46, 70], [1490, 330, 44, 60], [980, 36, 60, 44], [1370, 36, 60, 46]],
      toys: [[1112, 316, 'marble', 1], [1388, 330, 'die', 0], [1246, 316, 'sock', 3], [1500, 150, 'stub', 2]], monster: [1378, 238],
      lights: [[968, 112], [968, 150], [1424, 414], [1456, 414], [1010, 418], [1110, 418], [1250, 418], [1360, 418], [1540, 418]], slats: [1000, 1060, 1120, 1180, 1240, 1300, 1360, 1420, 1480] },
    kneteWay: { pts: [[1250, 700, 0], [1346, 712, 45], [1346, 862, 45], [1250, 875, 0]], half: 28, full: [728, 840] },
    knete: [[1044, 897, 15, 0], [578, 850, 15, 1], [470, 948, 16, 2], [690, 750, 15, 3], [1310, 519, 15, 2], [1150, 519, 15, 1], [1092, 722, 15, 0], [1340, 897, 15, 3]],
    city: { box: [360, 712, 890, 970], houses: [[640, 830, 110, 52, 1], [650, 906, 100, 44, 2], [370, 740, 70, 40, 3], [810, 935, 70, 26, 5]], castle: [455, 790, 545, 850] },
    blockWalls: [[195, 703, 871, 703], [880, 452, 880, 781], [871, 452, 952, 452], [871, 790, 1151, 790]],
    bay: { pts: [[322, 870, 0], [292, 936, 24], [235, 936, 24], [218, 872, 0]], half: 17 }, washBoard: [214, 957, 100, 40],
    train: [440, 160, 170, 100], station: [440, 46], wind: { start: [420, 470], box: [90, 215, 790, 690] },
    marble: { out: [956, 822], dir: [-.45, .9] }, domino: { x: 520, y: 872, n: 12, step: 7 }, robot: { dock: [38, 380] },
    dollhouse: [250, 360, 120, 70], toybox: [560, 260, 76, 50], shelf: [780, 940], window: [150, 330], door: [520, 680],
    drawings: [[560, 30, 16, 0], [600, 28, 14, 1], [1600 - 600, 26, 12, 2]], nightlight: [30, 540], sign: [884, 202], nightTable: [1500, 452, 64, 40], projector: [1532, 472],
    xylo: [1030, 584, 330, 72], chest: [1366, 582, 114, 62], basket: [1528, 612, 38], garage: [1158, 746, 156, 88], jar: [962, 806, 48, 32],
    drums: [[838, 330, 26, 0], [1004, 756, 18, 1], [1396, 944, 20, 3]], tops: [[1044, 757, 11], [1100, 757, 11]], rings: [[1534, 730, 24]],
    books: [[1090, 926, 84, 40, 0], [1190, 932, 54, 34, 2], [1510, 900, 54, 60, 1], [1040, 456, 70, 42, 4]], bricks: [[1376, 748, 48, 40, 3], [1376, 792, 48, 40, 1], [1430, 940, 40, 20, 0], [1478, 930, 20, 30, 2], [1524, 800, 40, 30, 3], [1200, 456, 40, 30, 5], [1246, 466, 20, 20, 0]], slippers: [[1336, 474, 1]],
    ball: [640, 560, 13], duck: [96, 950], socks: [[820, 420, 0], [1270, 944, 1]], puzzle: [[1150, 480, 1], [1006, 950, 2], [1530, 680, 0], [660, 360, 2], [300, 600, 1], [880, 600, 3], [540, 640, 0]],
    streets: [[200, 520, 780, 528], [460, 220, 468, 690]], prints: [[230, 470, 26, 22], [520, 470, 28, 22], [600, 300, 24, 20], [520, 560, 26, 20], [680, 620, 30, 22]],
    ptrees: [[300, 560, 9], [420, 560, 10], [560, 420, 9], [720, 400, 8], [380, 270, 9]], ppond: [640, 440, 34, 18], zebra: [150, 300] },
  // The rainbow Rev 2 (the finale, plaene/REGENBOGEN_REV2.md): a lap of honour over the clouds between five floating coins, each with two
  // landmarks of its cup (see rainbowmap.js, rainbow.js). From the Fantasy coin (start under a gate of clouds) north and east over the bronze coin
  // (earth road, a puddle at the edge, two cows, a pier with a shower), over the rainbow arch (the biggest jump of the game over the gap at its
  // top), then the fork: the rainbow road round the north or the cloud path across the gorge; the silver coin (a red bridge over a cloud pond with
  // koi, the cloud train with a ramp on one half of the road), the gold coin (an asphalt S with kerbs and gravel, the sphinx gate, the chair lift
  // over the crevasse), the platinum coin (lava tube, liana over a crack, wormhole), the spiral (boost arrows; in the last lap of the storm the
  // double rainbow cuts it short) and the rain bay before the finish (the only place that washes).
  // coins = [x, y, r]; arch = start, end, gap from, gap to ([x, y] on the road); crevasse = where the gap under the lift begins and ends on the road;
  // cloudPath = the points of the cloud path; bay = the points of the rain bay; jetty = the pier of the bronze coin (points; not `pier`: that is the beach); puddle = [x, y, rx, ry];
  // cows = [x, y, how far it walks, phase]; pines, cherries, lantern, sphinx (the gate), podium = [x, y]; pond = the cloud pond [x, y, rx, ry];
  // gravel = [x, y, r]; train = the cloud train: rails from [x, y] to [x, y], the ramp on the road [x, y], the warning light [x, y];
  // cone = the lava tube [x, y, r]; liana = the chord over the crack from a to b; portals = the wormhole: its platform [x, y, r], where you come out
  // [x, y]; storm, stormAt = storm clouds on the road [t, offset, half length, half width] (always / brought by the storm); boostAt = boost arrows [x, y] (core);
  // emblems = the cup symbols [x, y, size]; double = the double rainbow (start, two control points, end)
  { name: 'REGENBOGEN', rev: 2, seed: 15, W: 1800, H: 1000, theme: 'regenbogen', song: 'rainbow', events: ['einhorn', 'gewitter'], wall: [], wash: null, rainbow: true, goo2: 'mud',
    poly: [[200, 580, 0], [200, 130, 110], [1170, 130, 70], [1280, 60, 60], [1560, 60, 90], [1560, 400, 70], [1690, 500, 70], [1650, 640, 50], [1665, 925, 80],
      [1250, 925, 90], [1120, 400, 130], [780, 360, 140], [700, 600, 90], [760, 870, 120], [460, 905, 110], [200, 905, 110]],
    mud: [], water: [], ponds: [],
    coins: { bronze: [440, 150, 110], silver: [1490, 200, 125], gold: [1610, 520, 130], platinum: [1580, 850, 140], fantasy: [200, 560, 130] },
    arch: [[640, 130], [1080, 130], [810, 130], [910, 130]], crevasse: [[1653, 662], [1656, 722]],
    cloudPath: [[1148, 132, 0], [1235, 250, 50], [1380, 280, 50], [1440, 380, 40], [1548, 372, 0]],
    bay: [[520, 912, 0], [470, 960, 30], [330, 962, 30], [285, 912, 0]], jetty: [[400, 158, 0], [400, 232, 0]],
    puddle: [478, 156, 26, 12], cows: [[392, 118, 14, 0], [500, 134, 9, 2.4]], pines: [[350, 214], [520, 214], [452, 62], [366, 74]],
    pond: [1560, 210, 48, 22], cherries: [[1420, 120], [1450, 290]], lantern: [1500, 150],
    train: { from: [1486, 290], to: [1800, 290], ramp: [1560, 256], light: [1604, 278] },
    gravel: [[1515, 440, 20], [1730, 545, 18], [1600, 640, 16]], sphinx: [1625, 450],
    cone: [1640, 895, 46], liana: { a: [1665, 762], b: [1500, 925] }, portals: { a: [1468, 882, 14], b: [1190, 790] },
    storm: [[.135, -16, 24, 12], [.345, 16, 22, 11], [.745, 15, 24, 12], [.805, -16, 26, 12], [.875, 15, 24, 12]],
    stormAt: [[.105, 14, 22, 11], [.325, -15, 22, 11], [.715, -14, 24, 12], [.775, 15, 24, 12], [.845, 14, 22, 11], [.95, -14, 22, 11]],
    boostAt: [[950, 380], [740, 760]], podium: [110, 610],
    emblems: { bronze: [500, 205, 18], silver: [1430, 200, 22], gold: [1545, 565, 18], platinum: [1505, 790, 16], fantasy: [275, 520, 24] },
    double: [[1240, 925], [1060, 975], [860, 975], [680, 882]] }
];


// every line of the railway has its own train (ZUG Rev 2: twice as many trains, now and then one on each line at the same time, train.js);
// the first one comes after 4 s, the second 2 s later from the other end, after that each runs on its own clock
export const newTrains = lines => lines.map((x, k) => ({ x, phase: 'wait', t: 4 + k * 2, dir: k ? -1 : 1, y: -9999, n: 4, len: 0, smokeT: 0, signal: false }));


// where the centre line crosses the rail lines (x): { i (index on the centre line), x, y }, line by line, in driving order
const railCross = (path, N, lines) => {
  const cross = [];
  for (const RX of lines) for (let i = 0; i < N; i++) { const a = path[i], b = path[(i + 1) % N]; if ((a.x - RX) * (b.x - RX) <= 0 && !cross.some(c => c.x === RX && Math.abs(c.i - i) < 30)) cross.push({ i, x: RX, y: (a.y + b.y) / 2 }); }
  return cross;
};


// the centre line with rounded corners: [x, y, r] (r = 0: plain point), a circle-like curve of size r at every corner, straight in between
function roundedPath(poly) {
  const raw = [], n = poly.length, k = .5523;
  const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / 2)); for (let s = 0; s < m; s++) raw.push([a[0] + (b[0] - a[0]) * s / m, a[1] + (b[1] - a[1]) * s / m]); };
  let cur = [poly[0][0], poly[0][1]];
  for (let i = 1; i <= n; i++) {
    const [x, y, r] = poly[i % n];
    if (i === n || !r) { line(cur, [x, y]); cur = [x, y]; continue; }
    const [qx, qy] = poly[i - 1], [nx, ny] = poly[(i + 1) % n], dp = Math.hypot(qx - x, qy - y), dn = Math.hypot(nx - x, ny - y), rp = Math.min(r, dp / 2), rn = Math.min(r, dn / 2);
    const A = [x + (qx - x) / dp * rp, y + (qy - y) / dp * rp], B = [x + (nx - x) / dn * rn, y + (ny - y) / dn * rn];
    line(cur, A);
    const P1 = [A[0] + (x - A[0]) * k, A[1] + (y - A[1]) * k], P2 = [B[0] + (x - B[0]) * k, B[1] + (y - B[1]) * k], m = Math.max(8, Math.ceil((rp + rn) * .6));
    for (let q = 0; q < m; q++) { const t = q / m, u = 1 - t; raw.push([0, 1].map(c => u * u * u * A[c] + 3 * u * u * t * P1[c] + 3 * u * t * t * P2[c] + t * t * t * B[c])); }
    cur = B;
  }
  return raw;
}


// the centre line of a track: closed Catmull-Rom (pts) or rounded corners (poly), resampled every 2px, with tangents and normals.
// Cheap, so the menus can show the shape of a track before it is built.
// stepping stones [x, y, r, stretch, angle]: round, or an oval stretch times longer along the angle. stoneD is the distance of a point
// from the middle measured in r (the rim lies at r), stoneR the radius of the circle around the whole stone
const stoneD = ([sx, sy, , st = 1, an = 0], x, y) => { const dx = x - sx, dy = y - sy, c = Math.cos(an), s = Math.sin(an); return Math.hypot((dx * c + dy * s) / st, -dx * s + dy * c); };
const stoneR = ([, , sr, st = 1]) => sr * Math.max(1, st);

export function centreLine(def) {
  const P = def.pts || [], n = P.length, raw = def.poly ? roundedPath(def.poly) : [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      const f = q => .5 * (2 * b[q] + (-a[q] + c[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (-a[q] + 3 * b[q] - 3 * c[q] + d[q]) * t3);
      raw.push([f(0), f(1)]);
    }
  }
  raw.push(raw[0]);
  const path = [{ x: raw[0][0], y: raw[0][1] }]; let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let ax = raw[i - 1][0], ay = raw[i - 1][1]; const bx = raw[i][0], by = raw[i][1];
    let seg = Math.hypot(bx - ax, by - ay);
    while (acc + seg >= 2) { const f = (2 - acc) / seg; ax += (bx - ax) * f; ay += (by - ay) * f; path.push({ x: ax, y: ay }); seg = Math.hypot(bx - ax, by - ay); acc = 0; }
    acc += seg;
  }
  const lp = path[path.length - 1]; if (Math.hypot(lp.x - path[0].x, lp.y - path[0].y) < 1) path.pop();
  const N = path.length, tan = [], nrm = [];
  for (let i = 0; i < N; i++) {
    const a = path[(i - 2 + N) % N], b = path[(i + 2) % N], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    tan.push({ x: dx / l, y: dy / l }); nrm.push({ x: -dy / l, y: dx / l });
  }
  return { path, tan, nrm, N };
}


// Building a track takes a few hundred milliseconds, so it is a generator: every `yield` is a point where the work can pause
// until the next frame (see idle.js). The yielded number is roughly how far the build is (0..1), for the loading bar.
// The terrain and paint functions of the big maps (ringmap.js, desertmap.js ...) are generators as well (yield*).

// The special tracks: the flag in their TRACK_DEFS entry -> their map module. terrain(S) runs before the painting (on def.<flag>), paint(S)
// paints the decor (on th.decor; it gets what terrain returned as S.RT). What paint returns becomes T.<flag>; its jumps, pushes and alt
// are the Cup 3 building blocks (trackfx.js). The runtime side of the track: hooks.js, _template.js.
const MAPS = [
  { flag: 'ring', decor: 'ring', terrain: ringTerrain, paint: paintRing },
  { flag: 'desert', decor: 'wueste', terrain: desertTerrain, paint: paintDesert },
  { flag: 'ice', decor: 'eis', terrain: iceTerrain, paint: paintIce },
  { flag: 'volcano', decor: 'vulkan', terrain: volcanoTerrain, paint: paintVolcano },
  { flag: 'jungle', decor: 'dschungel', terrain: jungleTerrain, paint: paintJungle },
  { flag: 'space', decor: 'weltall', terrain: spaceTerrain, paint: paintSpace },
  { flag: 'suess', decor: 'suess', terrain: suessTerrain, paint: paintSuess },
  { flag: 'toys', decor: 'spielzimmer', terrain: toyTerrain, paint: paintToys },
  { flag: 'rainbow', decor: 'regenbogen', terrain: rainbowTerrain, paint: paintRainbow },
  // the beach keeps its decor in buildTrack (th.decor 'strand') and paints only the volleyball court on top of it
  { flag: 'beach', decor: 'strand', terrain: beachTerrain, paint: paintBeach },
];
function* buildTrack(def, ti) {
  // the size of the map: WW x WH unless the track brings its own (W, H)
  const MW = def.W || WW, MH = def.H || WH;
  const th = THEMES[def.theme], sd = (def.seed !== undefined ? def.seed : ti) * 131 + 17, r = rng(sd);
  const { path, tan, nrm, N } = centreLine(def);
  // distance to centre line (and which centre point is nearest)
  const RJ = def.railJump, A = MW * MH, dist = new Float32Array(A).fill(1e8), near = new Int32Array(A), RR = HALF + 22 + (RJ ? RJ.w : 0);
  for (let pi = 0; pi < N; pi++) {
    const p = path[pi];
    const x0 = Math.max(0, Math.floor(p.x - RR)), x1 = Math.min(MW - 1, Math.ceil(p.x + RR));
    const y0 = Math.max(0, Math.floor(p.y - RR)), y1 = Math.min(MH - 1, Math.ceil(p.y + RR));
    for (let y = y0; y <= y1; y++) { const row = y * MW, dy = y + .5 - p.y, dy2 = dy * dy; for (let x = x0; x <= x1; x++) { const dx = x + .5 - p.x, dd = dx * dx + dy2; if (dd < dist[row + x]) { dist[row + x] = dd; near[row + x] = pi; } } }
    if (pi % 25 === 24) yield .2 * pi / N;
  }
  for (let j = 0; j < A; j++) dist[j] = Math.sqrt(dist[j]);
  // ZUG Rev 3: the jump lanes beside the crossings. The road gets w px wider on the side of the lane (dist gets smaller there, so everything that
  // asks dist sees the wider road: terrain, edge, planks over the rails, decor); it widens and narrows again over 30 px (no islands since 1S4-8)
  const jumpX = RJ ? railCross(path, N, def.rail.lines || [def.rail.x]).map((cr, k) => ({ ...cr, side: RJ.sides[k] || -1 })) : [];
  if (RJ) for (let j = 0; j < A; j++) {
    if (dist[j] > HALF + RJ.w + 30) continue;
    const i = near[j], p = path[i], x = j % MW, y = (j / MW) | 0, c = (x + .5 - p.x) * nrm[i].x + (y + .5 - p.y) * nrm[i].y;
    for (const cr of jumpX) {
      let a = (i - cr.i + N) % N; if (a > N / 2) a -= N; a *= 2;
      if (c * cr.side <= 0 || a < RJ.from - 30 || a > RJ.to + 30) continue;
      const w = RJ.w * clamp(a < RJ.from ? (a - RJ.from + 30) / 30 : (RJ.to + 30 - a) / 30, 0, 1), ac = Math.abs(c);
      if (w > 0) dist[j] = Math.min(dist[j], Math.max(HALF - 3.5, ac - w));
    }
  }
  yield .2;
  const band = (i, alongMax, fn) => {
    const p = path[i], tg = tan[i], nm = nrm[i], R = HALF + 16;
    for (let y = Math.max(0, Math.floor(p.y - R)); y <= Math.min(MH - 1, p.y + R); y++)
      for (let x = Math.max(0, Math.floor(p.x - R)); x <= Math.min(MW - 1, p.x + R); x++) {
        const dx = x + .5 - p.x, dy = y + .5 - p.y, a = dx * tg.x + dy * tg.y, c = dx * nm.x + dy * nm.y;
        if (Math.abs(a) < alongMax) fn(x, y, a, c);
      }
  };
  // terrain: 0 grass/space, 1 track, 2 mud, 3 water, 4 boost pad
  const ter = new Uint8Array(A), sea = new Uint8Array(A);
  for (let j = 0; j < A; j++) ter[j] = dist[j] < HALF ? 1 : 0;
  const shoreY = th.sea ? new Float32Array(MW) : null;
  if (th.sea) for (let x = 0; x < MW; x++) {
    shoreY[x] = 412 + Math.sin(x / 40) * 5 + Math.sin(x / 13) * 2;
    for (let y = Math.ceil(shoreY[x]); y < MH; y++) { ter[y * MW + x] = 3; sea[y * MW + x] = 1; }
  }
  // grow (def.grow, the Wald): mud and puddles are only stamped up to that share of their size (q = 0 middle .. 1 rim; .5 = half the area),
  // all their pixels are kept with q, and the rain fills the rest (events.js growPuddles)
  const growing = [];
  const stamp = (cx, cy, tg, nm, rx, ry, type, grow) => {
    const R = Math.ceil(Math.max(rx, ry) * 1.25) + 2, g = grow ? { type, px: [], q: [] } : null;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(MH - 1, cy + R); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(MW - 1, cx + R); x++) {
        const dx = x + .5 - cx, dy = y + .5 - cy, a = dx * tg.x + dy * tg.y, c = dx * nm.x + dy * nm.y;
        const q = ((a / rx) ** 2 + (c / ry) ** 2) / (.8 + .4 * vnoise(x * .14, y * .14, sd + type));
        if (q >= 1) continue;
        if (g) { g.px.push(y * MW + x); g.q.push(q); if (q >= grow) continue; }
        ter[y * MW + x] = type;
      }
    if (g) growing.push(g);
  };
  const onPath = (t, off, rx, ry, type) => { const i = Math.floor(t * N) % N, p = path[i]; stamp(p.x + nrm[i].x * off, p.y + nrm[i].y * off, tan[i], nrm[i], rx, ry, type, def.grow); };
  // deep water (type 5): rivers, pools and lakes next to the road. A road over it stays road = a bridge. Stepping stones are road again.
  const deep = new Uint8Array(A), stoneMask = new Uint8Array(A), bridgeMask = new Uint8Array(A), isBridge = new Uint8Array(N), bridges = [];
  // where on a bridge deck is a point (x, y, nearest centre point k)? null: not on a bridge. Normally the bridge is a stretch of the centre
  // line, so its ends follow the road's bends; with def.squareBridges each bridge is cut off straight across its middle direction, 10 px from
  // the water instead of 16 (the garden, 1S6-8), and the result is the distance along that direction (its planks lie across it)
  const deckAt = (x, y, k) => {
    for (const [a, b] of bridges) {
      const len = (b - a + N) % N, m = (a + (len >> 1)) % N, u = (x - path[m].x) * tan[m].x + (y - path[m].y) * tan[m].y;
      if (inRange(k, (a - 14 + N) % N, (b + 14) % N) && Math.abs(u) <= len - 6) return u;
    }
    return null;
  };
  const onDeck = (x, y, k) => def.squareBridges ? deckAt(x, y, k) !== null : !!isBridge[k];
  const capsule = (c0, c1) => {
    const st = Math.max(1, Math.ceil(Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) / 2));
    for (let s = 0; s <= st; s++) {
      const f = s / st, cx = c0[0] + (c1[0] - c0[0]) * f, cy = c0[1] + (c1[1] - c0[1]) * f, rad = c0[2] + (c1[2] - c0[2]) * f, R = Math.ceil(rad + 4);
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(MH - 1, Math.ceil(cy + R)); y++)
        for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(MW - 1, Math.ceil(cx + R)); x++)
{
          const j = y * MW + x; if (deep[j]) continue;
          const q = Math.hypot(x + .5 - cx, y + .5 - cy) - rad; // (the noise moves the rim by less than 2 px: it is only asked for there)
          if (q < -2.01 || (q < 2.01 && q + rad < rad + (vnoise(x * .12, y * .12, sd + 9) - .5) * 4)) deep[j] = 1;
        }
    }
  };
  (def.rivers || []).forEach(ch => { for (let k = 1; k < ch.length; k++) capsule(ch[k - 1], ch[k]); });
  if (def.rivers) yield .25;
  for (let j = 0; j < A; j++) if (deep[j] && ter[j] === 0) ter[j] = 5;
  if (def.rivers) {
    const inW = path.map(p => deep[Math.round(clamp(p.y, 0, MH - 1)) * MW + Math.round(clamp(p.x, 0, MW - 1))]), s0 = inW.indexOf(0);
    for (let k = 0, a = -1; k <= N; k++) {
      const i = (s0 + k) % N;
      if (k < N && inW[i]) { if (a < 0) a = k; }
      else if (a >= 0) { bridges.push([(s0 + a - 8 + N) % N, (s0 + k - 1 + 8) % N]); a = -1; }
    }
    for (const [a, b] of bridges) for (let i = a; ; i = (i + 1) % N) { isBridge[i] = 1; if (i === b) break; }
    for (let j = 0; j < A; j++) if (dist[j] < HALF && onDeck(j % MW + .5, (j / MW | 0) + .5, near[j])) bridgeMask[j] = 1;
  }
  // stoneMask holds the number of the stone (1, 2 …) so that each stone is painted only over its own pixels, not over a neighbour's (1S6-14)
  (def.stones || []).forEach((st, k) => {
    const [sx, sy, sr] = st, R = stoneR(st);
    for (let y = Math.floor(sy - R - 3); y <= Math.ceil(sy + R + 3); y++) for (let x = Math.floor(sx - R - 3); x <= Math.ceil(sx + R + 3); x++)
      if (x >= 0 && y >= 0 && x < MW && y < MH && !stoneMask[y * MW + x] && stoneD(st, x + .5, y + .5) < sr + (vnoise(x * .3, y * .3, sd + 4) - .5) * 2) { ter[y * MW + x] = 1; stoneMask[y * MW + x] = k + 1; }
  });
  def.mud.forEach(m => onPath(m[0], m[1], m[2], m[3], 2));
  def.water.forEach(m => onPath(m[0], m[1], m[2], m[3], 3));
  def.ponds.forEach(p => stamp(p[0], p[1], { x: 1, y: 0 }, { x: 0, y: 1 }, p[2], p[3], 3));
  // puddles at fixed places: the direction of the road is taken from the nearest point of the centre line
  const stampAt = (m, type, grow) => { const i = nearestIdx(path, m[0], m[1]); stamp(m[0], m[1], tan[i], nrm[i], m[2], m[3], type, grow); };
  (def.mudAt || []).forEach(m => stampAt(m, 2, def.grow));
  (def.waterAt || []).forEach(m => stampAt(m, 3, def.grow));
  (def.cement || []).forEach(m => stampAt(m, 6));
  const showers = (def.showers || []).map(([t, off]) => {
    const i = Math.floor(t * N) % N, p = path[i], x = p.x + nrm[i].x * off, y = p.y + nrm[i].y * off, s = Math.sign(off) || 1;
    stamp(x, y, tan[i], nrm[i], 14, 12, 3);
    return { i, x, y, px: x + nrm[i].x * s * 18, py: y + nrm[i].y * s * 18 };
  });
  const boosts = (def.boost || []).concat((def.boostAt || []).map(([x, y]) => nearestIdx(path, x, y) / N));
  boosts.forEach(t => band(Math.floor(t * N) % N, 16, (x, y, a, c) => { if (Math.abs(c) < 18) ter[y * MW + x] = 4; }));
  yield .3;
  const map = MAPS.find(m => def[m.flag]), RT = map ? yield* map.terrain({ MW, MH, def, ter, dist, near, path, tan, nrm, N, deep, stampAt }) : null;
  yield .35;
  // railway: a straight vertical line through the whole world
  let rail = null;
  if (def.rail) {
    const lines = def.rail.lines || [def.rail.x];
    for (const RX of lines) for (let y = 0; y < MH; y++) for (let x = RX - 18; x <= RX + 18; x++) { const j = y * MW + x; if (ter[j] >= 2) ter[j] = dist[j] < HALF ? 1 : 0; }
    const cross = RJ ? jumpX : railCross(path, N, lines); // (side: where the jump lane is)
    // one warning light per crossing (1S4-8, instead of the booms): on the side without the jump lane, 36 px before the rails, beside the road
    for (const cr of cross) {
      const k = (cr.i - 18 + N) % N, s = -(cr.side || -1);
      cr.lx = Math.round(path[k].x + nrm[k].x * s * (HALF + 8)); cr.ly = Math.round(path[k].y + nrm[k].y * s * (HALF + 8));
    }
    rail = { x: def.rail.x, lines, cross, signal: false, bellT: 0, chuffT: 0, chuffN: 0, trains: newTrains(lines) };
  }
  const yard = siteYards(def, ter, dist, MW, MH), cemPix = [];
  const shore = new Uint8Array(A);
  for (let y = 0; y < MH; y++) {
    if (y % 30 === 29) yield .35 + .05 * y / MH;
    for (let x = 0; x < MW; x++) {
      const j = y * MW + x; if ((ter[j] !== 3 && ter[j] !== 5) || sea[j]) continue;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 10) continue;
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
        const k = yy * MW + xx; if (ter[k] !== 3 && ter[k] !== 5 && (ter[j] === 3 || ter[k] === 0)) shore[k] = 1;
      }
    }
  }
  yield .4;
  const ed = (x, y, type, mr) => {
    for (let rr = 1; rr <= mr; rr++) for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      if (ter[yy * MW + xx] !== type) return rr;
    }
    return mr + 1;
  };
  // paint ground
  const img = new ImageData(MW, MH), d = img.data;
  const set = (j, c) => { d[j * 4] = c[0]; d[j * 4 + 1] = c[1]; d[j * 4 + 2] = c[2]; d[j * 4 + 3] = 255; };
  const GRS = th.grass.map(hex), TRK = th.track.map(hex), TE = hex(th.trackEdge), GE = hex(th.grassEdge), TU = hex(th.tuft);
  const MUD = th.mud.map(hex), MUDE = hex(th.mudEdge), MUDH = hex(th.mudHi);
  const WAT = th.water.map(hex), SHORE = th.shore.map(hex);
  const SEA = ['#f4fbff', '#9df0e6', '#4fd0d8', '#2fa6d6', '#2285c4'].map(hex), WET = [hex('#c9a060'), hex('#d8b66e'), hex('#e2c47e')];
  const PEB = [hex('#e2cda6'), hex('#86653f')];
  const PLANK = [hex('#8d8373'), hex('#7a7163')], BAL = ['#8a8580', '#77726c', '#9c968f'].map(hex), SLEEPER = [hex('#6b4a2e'), hex('#56391f')], RAIL = [hex('#d5dae2'), hex('#6f757d')];
  const mudPix = [], watPix = [], starPix = [];
  for (let y = th.ownGround ? MH : 0; y < MH; y++) for (let x = 0; x < MW; x++) { // (th.ownGround: the map module paints all the ground itself: toymap.js, suessmap.js, rainbowmap.js)
    const j = y * MW + x, t = ter[j];
    if (th.space && t !== 4) { if (x === MW - 1 && y % 12 === 11) yield .4 + .3 * y / MH; continue; } // (space paints its ground itself, spacemap.js)
    const nv = vnoise(x / 9, y / 9, sd), h = hash(x, y, sd);
    let col;
    if (bridgeMask[j]) {
      // wooden bridge: planks across the road, rails along both edges (they are solid, see below)
      const u = def.squareBridges ? deckAt(x + .5, y + .5, near[j]) : null, i = u === null ? near[j] : Math.floor((u + 1000) / 2), dd = dist[j];
      col = dd > HALF - 2.5 ? (i % 6 < 2 ? [206, 156, 92] : [124, 82, 44]) : dd > HALF - 4.5 ? (i % 6 < 2 ? [168, 118, 66] : [84, 52, 26]) : i % 3 === 0 ? [96, 64, 34] : (Math.floor(i / 3) & 1) ? [176, 128, 74] : [160, 112, 62];
      if (h < .03 && dd < HALF - 4.5) col = [128, 88, 46];
    } else if (t === 3 || t === 5) {
      if (sea[j]) {
        // tropical sea: foam, turquoise shallows, deeper blue further out
        const dp = y - shoreY[x] + (nv - .5) * 3;
        col = dp < 2 ? SEA[0] : dp < 6 ? SEA[1] : dp < 14 ? SEA[2] : dp < 24 ? SEA[3] : SEA[4];
        if (dp > 8) watPix.push(j);
      }
      else {
        watPix.push(j); const e = ed(x, y, t, 4); col = e === 1 ? WAT[0] : e <= 3 ? WAT[1] : nv > .55 ? WAT[3] : WAT[2];
        if (th.leafWater && e > 2 && hash(x, y, sd + 5) < .012) col = [[224, 138, 44], [217, 180, 58], [181, 86, 42]][(h * 3) | 0];
      }
    } else if (shore[j]) col = SHORE[h < .5 ? 0 : 1];
    else if (t === 6) {
      // cement: grey and smooth, a darker rim
      const e = ed(x, y, 6, 1);
      if (e === 1) col = [92, 96, 102]; else { cemPix.push(j); const v = nv * .6 + h * .4; col = v < .38 ? [125, 129, 136] : v > .66 ? [154, 160, 167] : [140, 144, 151]; if (h < .03) col = [196, 201, 206]; }
    }
    else if (t === 2) {
      const e = ed(x, y, 2, 1);
      if (e === 1) col = MUDE; else { mudPix.push(j); const v = nv * .6 + h * .4; col = v < .38 ? MUD[1] : v > .66 ? MUD[2] : MUD[0]; if (h < .025) col = MUDH; }
    } else if (t === 1 || t === 4) {
      const v = nv * .6 + h * .4; col = v < .35 ? TRK[1] : v > .68 ? TRK[2] : TRK[0];
      if (dist[j] > HALF - 3) col = TE; else if (h > .988) col = PEB[0]; else if (h < .01) col = PEB[1];
    } else if (th.sea && y > shoreY[x] - 14 && dist[j] >= HALF + 2.5) {
      const dd = shoreY[x] - y + (nv - .5) * 4; // wet sand darkens towards the waterline
      col = dd < 5 ? WET[0] : dd < 10 ? WET[1] : WET[2];
    } else {
      if (dist[j] < HALF + 2.5) col = GE;
      else { const v = nv * .7 + h * .3; col = v < .38 ? GRS[1] : v > .66 ? GRS[2] : GRS[0]; if (h < .025 || hash(x, y + 1, sd) < .025 || hash(x, y + 2, sd) < .012) col = TU; }
    }
    if (rail) for (const RX of rail.lines) {
      const dx = x - RX, ax = Math.abs(dx);
      if (ax <= 16) {
        if (dist[j] < HALF) col = (y >> 2) & 1 ? PLANK[0] : PLANK[1];
        else { col = BAL[(h * 3) | 0]; if (ax <= 12 && y % 7 < 3) col = SLEEPER[y % 7 === 0 ? 1 : 0]; }
        if (dx === -7 || dx === 6) col = RAIL[0]; else if (dx === -6 || dx === 7) col = RAIL[1];
      }
    }
    set(j, col);
    if (x === MW - 1 && y % 12 === 11) yield .4 + .3 * y / MH;
  }
  yield .7;
  // the pier: planks across the track and piles on both sides (still normal ground for the cars)
  let pier = null; const piles = [];
  if (def.pier) {
    let a = -1, b = -1;
    for (let i = Math.floor(.3 * N); i < N; i++) { const p = path[i]; if (p.y >= PIER.y + PIER_WAVE(p.x)) { if (a < 0) a = i; b = i; } }
    pier = [a, b];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const j = y * MW + x;
      if (dist[j] >= PIER.half || near[j] < pier[0] || near[j] > pier[1]) continue;
      ter[j] = 1; set(j, pierColor(dist[j], near[j], x, y));
    }
    // the piles are kept (piles): the rising flood paints exactly these again (events.js paintFloodRows)
    for (let i = pier[0]; i <= pier[1]; i += 7) {
      const p = path[i];
      for (const s of [-1, 1]) {
        const x = Math.round(p.x + nrm[i].x * s * (PIER.half + 2)), y = Math.round(p.y + nrm[i].y * s * (PIER.half + 2));
        piles.push([x, y]);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < MW && y + dy < MH) set((y + dy) * MW + x + dx, dy === -1 && dx === 0 ? PILE[0] : PILE[1]);
      }
    }
  }
  // stepping stones: round grey stones with a dark rim, some moss, a ripple in the water around them
  (def.stones || []).forEach((st, k) => {
    const [sx, sy, sr] = st, R = stoneR(st);
    for (let y = Math.floor(sy - R - 4); y <= Math.ceil(sy + R + 4); y++) for (let x = Math.floor(sx - R - 4); x <= Math.ceil(sx + R + 4); x++) {
      if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      const j = y * MW + x, dx = x + .5 - sx, dy = y + .5 - sy, dd = stoneD(st, x + .5, y + .5);
      if (stoneMask[j] && stoneMask[j] !== k + 1) continue;
      if (!stoneMask[j]) { if (ter[j] === 5 && dd < sr + 3.5 && hash(x, y, sd + 6) < .5) set(j, [150, 214, 220]); continue; }
      const sh = (dx + dy) / R;
      let c = dd > sr - 1.6 ? [84, 84, 80] : sh < -.35 ? [196, 194, 184] : sh > .4 ? [128, 127, 120] : [164, 162, 153];
      if (dd <= sr - 1.6 && hash(x, y, sd + 7) < .1) c = [96, 138, 72];
      set(j, c);
    }
  });
  // boost pads: yellow chevrons pointing the way
  boosts.forEach(t => band(Math.floor(t * N) % N, 16, (x, y, a, c) => {
    const ac = Math.abs(c); if (ac >= 18) return;
    set(y * MW + x, ac > 16 || Math.abs(a) > 14.5 ? [255, 255, 255] : ((a + ac * .8 + 100) % 10) < 4 ? [255, 230, 109] : [74, 36, 140]);
  }));
  // start line (checkered), stop lines at the level crossings, car wash
  band(0, 6, (x, y, a, c) => { if (Math.abs(c) < HALF) set(y * MW + x, ((Math.floor(a + 6) >> 2) + (Math.floor(c + 100) >> 2)) & 1 ? [245, 245, 240] : [34, 30, 28]); });
  if (rail) for (const cr of rail.cross) band(cr.i, 34, (x, y, a, c) => { if (Math.abs(c) < HALF - 2 && Math.abs(Math.abs(a) - 30) < 1.6) set(y * MW + x, [245, 245, 240]); });
  const hasWash = def.wash != null, wi = hasWash ? (def.washAt ? nearestIdx(path, def.washAt[0], def.washAt[1]) : Math.floor(def.wash * N) % N) : 0, washMask = new Uint8Array(A);
  const tp = new Uint8ClampedArray(A * 4);
  const setT = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= MW || y >= MH) return; const i = (y * MW + x) * 4; tp[i] = c[0]; tp[i + 1] = c[1]; tp[i + 2] = c[2]; tp[i + 3] = 255; };
  const FLOOR = [hex('#a9bccd'), hex('#93a8bb')], BEAM = [hex('#ffffff'), hex('#e84a5f'), hex('#b8354a')], POST = [hex('#4a5a8a'), hex('#6d7fb3')];
  if (hasWash) band(wi, 16, (x, y, a, c) => {
    const j = y * MW + x, ac = Math.abs(c), aa = Math.abs(a);
    if (ac < HALF && aa < 14) { washMask[j] = 1; set(j, ((Math.floor(a + 20) / 5 | 0) + (Math.floor(c + 100) / 5 | 0)) & 1 ? FLOOR[0] : FLOOR[1]); }
    if (aa < 5 && ac <= HALF + 5) setT(x, y, aa > 3.5 ? BEAM[2] : (Math.floor(c + 100) / 5 | 0) & 1 ? BEAM[0] : BEAM[1]);
    if (ac > HALF + 4 && ac <= HALF + 11 && aa < 7) setT(x, y, (ac < HALF + 7 || aa < 2) ? POST[1] : POST[0]);
  });
  // beach showers: a pole next to the track, an arm and the shower head hanging over the puddle
  for (const s of showers) {
    const bx = Math.round(s.px), by = Math.round(s.py), hx = Math.round(s.x), hy = Math.round(s.y) - 13;
    for (let k = 0; k <= 13; k++) { setT(bx, by - k, k % 4 === 3 ? hex('#8d97a3') : hex('#d4dbe3')); setT(bx + 1, by - k, hex('#9aa4b0')); }
    for (let k = -1; k <= 2; k++) setT(bx + k, by + 1, hex('#6b6f78'));
    const steps = Math.max(1, Math.abs(hx - bx)); for (let k = 0; k <= steps; k++) setT(bx + (hx - bx) * k / steps, by - 13 + (hy - (by - 13)) * k / steps, hex('#d4dbe3'));
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const dd = dx * dx + dy * dy; if (dd <= 9) setT(hx + dx, hy + dy, dd <= 3 ? hex('#4fb3e6') : hex('#b8c4d0')); }
  }
  yield .72;
  // central wall across the infield: nobody can cut across the middle. Its ends stop at the track edge, solid circles every 8px.
  const walls = [], wallTrees = [], wallMask = new Uint8Array(A), wsegs = [];
  const maskAt = (x, y) => { for (let dy = -20; dy <= 20; dy++) for (let dx = -20; dx <= 20; dx++) { const xx = Math.round(x + dx), yy = Math.round(y + dy); if (dx * dx + dy * dy <= 400 && xx >= 0 && yy >= 0 && xx < MW && yy < MH) wallMask[yy * MW + xx] = 1; } };
  for (const w of def.wall || []) {
    const ca = Math.cos(w.ang), sa = Math.sin(w.ang);
    const end = dir => {
      let x = w.x, y = w.y;
      for (let k = 0; k < 500; k++) {
        const nx = x + ca * dir * 2, ny = y + sa * dir * 2;
        if (nx < 10 || ny < 10 || nx > MW - 10 || ny > MH - 10 || dist[(ny | 0) * MW + (nx | 0)] < HALF + 7) break;
        x = nx; y = ny;
      }
      return [x, y];
    };
    const dirs = w.dirs || [-1, 1], a = dirs.includes(-1) ? end(-1) : [w.x, w.y], b = dirs.includes(1) ? end(1) : [w.x, w.y];
    wsegs.push({ a, b, ca, sa, len: Math.hypot(b[0] - a[0], b[1] - a[1]) });
  }
  for (const sg of wsegs) for (let t = 0; t <= sg.len; t += 2) { const x = sg.a[0] + sg.ca * t, y = sg.a[1] + sg.sa * t; if (t % 8 === 0) walls.push({ x, y, r: 4 }); maskAt(x, y); }
  if (def.gate && rail) for (let x = rail.x - 24; x <= rail.x + 24; x += 8) { walls.push({ x, y: def.gate.y, r: 4 }); maskAt(x, def.gate.y); }
  // the posts of the warning lights at the crossings are solid (no trees or decor on them either)
  if (rail) for (const cr of rail.cross) { walls.push({ x: cr.lx, y: cr.ly, r: 3 }); for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) wallMask[clamp(cr.ly + dy, 0, MH - 1) * MW + clamp(cr.lx + dx, 0, MW - 1)] = 1; }
  // decor
  const ok = (x, y) => {
    x |= 0; y |= 0; if (x < 3 || y < 3 || x >= MW - 3 || y >= MH - 3) return false;
    const j = y * MW + x; return ter[j] === 0 && dist[j] > HALF + 4 && !shore[j] && !washMask[j] && !wallMask[j] && !yard[j] && (!rail || rail.lines.every(L => Math.abs(x - L) > 20));
  };
  const px = (x, y, c) => { if (x >= 0 && y >= 0 && x < MW && y < MH) set(y * MW + x, c); };
  const scatter = (n, rad, fn) => { for (let k = 0, tries = 0; k < n && tries < n * 30; tries++) { const x = 5 + (r() * (MW - 10) | 0), y = 5 + (r() * (MH - 10) | 0); if (ok(x, y) && ok(x - rad, y) && ok(x + rad, y) && ok(x, y + rad) && ok(x, y - rad)) { fn(x, y); k++; } } };
  const rock = (x, y) => { const L2 = hex('#c4c4bb'), M2 = hex('#9a9a92'), D2 = hex('#6e6e68'); for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 4; dx++) if (!((dx === 0 || dx === 3) && (dy === 0 || dy === 2))) px(x + dx, y + dy, dy === 0 ? L2 : dy === 2 ? D2 : M2); };
  const trees = [], critters = [], C = th.treeCol.map(hex);
  let windmill = null, lights = [], mixer = null, hoses = [], tight = [];
  const decorMap = MAPS.find(m => m.decor === th.decor), special = Object.fromEntries(MAPS.map(m => [m.flag, null])); // T.ring, T.desert ... (null: not this track)
  const darken = (x, y, rad, ox, oy) => { for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { if (dx * dx + dy * dy > rad * rad) continue; const xx = x + dx + ox, yy = y + dy + oy; if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue; const i = (yy * MW + xx) * 4; d[i] *= .78; d[i + 1] *= .76; d[i + 2] *= .76; } };
  const flowers = (n, PET) => scatter(n, 2, (x, y) => { const pc = PET[(r() * PET.length) | 0]; px(x - 1, y, pc); px(x + 1, y, pc); px(x, y - 1, pc); px(x, y + 1, pc); px(x, y, pc === PET[1] ? hex('#ff8c1a') : hex('#ffe14d')); });
  // wall look: fence + hay (meadow), log pile + pines (forest), beach bar + surfboards + palms (beach), railway barrier (train)
  const kind = def.wallStyle, along = (sg, step, fn) => { for (let t = 0; t <= sg.len; t += step) fn(sg.a[0] + sg.ca * t, sg.a[1] + sg.sa * t, t); };
  const frac = (sg, fs) => { if (th.tree !== 'none') for (const f of fs) wallTrees.push({ x: Math.round(sg.a[0] + sg.ca * sg.len * f), y: Math.round(sg.a[1] + sg.sa * sg.len * f) }); };
  const at = (sg, x, y, a, b) => [Math.round(x + sg.ca * a - sg.sa * b), Math.round(y + sg.sa * a + sg.ca * b)];
  for (const sg of wsegs) {
    const shadow = rad => along(sg, 3, (x, y) => darken(Math.round(x), Math.round(y), rad, 2, 3));
    if (kind === 'fence') {
      const LT = hex('#d9b27c'), DK = hex('#7a5230'), PO = hex('#5a3a1c'), PH = hex('#c99e69');
      shadow(2);
      along(sg, 1, (x, y) => { for (const [k, c] of [[-2, LT], [2, DK]]) { const [qx, qy] = at(sg, x, y, 0, k); px(qx, qy, c); } });
      along(sg, 10, (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -3; b <= 3; b++) { const [qx, qy] = at(sg, x, y, a, b); px(qx, qy, a < 0 && b < 3 ? PH : PO); } });
      along(sg, 1, (x, y, t) => {
        if (Math.round(t) % 70 !== 35) return;
        const X = Math.round(x), Y = Math.round(y); darken(X, Y, 6, 2, 3);
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const dd = Math.hypot(dx, dy); if (dd > 6) continue; px(X + dx, Y + dy, dd > 5.2 ? hex('#a8863a') : (Math.round(dd) % 2 ? hex('#e3c16f') : hex('#cfa84f'))); }
      });
      frac(sg, [.3, .7]);
    } else if (kind === 'logs') {
      const DK = hex('#4e3420'), R1c = hex('#d8b27a'), R2c = hex('#c49a5e'), RC = hex('#a07a45');
      shadow(4);
      along(sg, 1, (x, y) => { for (let b = -5; b <= 5; b++) { const [qx, qy] = at(sg, x, y, 0, b); px(qx, qy, DK); } });
      along(sg, 6, (x, y) => {
        for (const row of [-2.5, 2.5]) {
          const [cx, cy] = at(sg, x, y, row > 0 ? 3 : 0, row);
          for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const dd = Math.hypot(dx, dy); if (dd > 3) continue; px(cx + dx, cy + dy, dd > 2.2 ? DK : dd < 1 ? RC : Math.floor(dd * 1.3) % 2 ? R1c : R2c); }
        }
      });
      frac(sg, [.12, .3, .5, .7, .88]);
    } else if (kind === 'bar') {
      const SB = [['#ff7a45', '#ffd8b0'], ['#2fb5c8', '#e6fbff'], ['#ff5a9e', '#ffe0f0'], ['#ffd93d', '#fff6c8']].map(p => p.map(hex)), OU = hex('#6b4a2b');
      shadow(3);
      let n = 0;
      along(sg, 11, (x, y, t) => {
        if (Math.abs(t - sg.len / 2) < 36) return;
        const [c0, c1] = SB[n++ % 4];
        for (let a = -2; a <= 2; a++) for (let b = -6; b <= 6; b++) { const e = (a / 2.6) ** 2 + (b / 6.4) ** 2; if (e > 1) continue; const [qx, qy] = at(sg, x, y, a, b); px(qx, qy, e > .7 ? OU : Math.abs(a) < 1 ? c1 : c0); }
      });
      // the bar: plank floor, counter and stools on the ground, thatched roof with bunting on the top layer
      const mx = sg.a[0] + sg.ca * sg.len / 2, my = sg.a[1] + sg.sa * sg.len / 2;
      for (let a = -27; a <= 27; a++) for (let b = -15; b <= 15; b++) { const [qx, qy] = at(sg, mx, my, a, b); px(qx, qy, ((a + 40) >> 2) & 1 ? hex('#b8864c') : hex('#a8763c')); }
      for (let a = -24; a <= 24; a++) for (let b = 6; b <= 10; b++) { const [qx, qy] = at(sg, mx, my, a, b); px(qx, qy, b === 6 ? hex('#e8c88c') : hex('#5a3a1c')); }
      for (let a = -20; a <= 20; a += 10) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5) { const [qx, qy] = at(sg, mx, my, a + dx, dy); px(qx, qy, a % 20 ? hex('#ffffff') : hex('#e84a5f')); }
      const TH = [[224, 184, 90], [201, 160, 64], [236, 206, 120]], BUN = ['#ff5a7a', '#ffd93d', '#4d96ff', '#6bcb77', '#ffffff'].map(hex);
      for (let a = -29; a <= 29; a++) for (let b = -17; b <= 14; b++) {
        const e = Math.max(Math.abs(a) / 29, Math.abs(b + 1.5) / 15.5); if (e > 1) continue;
        const [qx, qy] = at(sg, mx, my, a, b), v = hash(qx, qy, 3);
        setT(qx, qy, e > .92 ? [150, 110, 40] : (Math.abs(b) + (a >> 1)) % 4 === 0 ? TH[1] : v < .15 ? TH[2] : TH[0]);
      }
      for (let a = -26; a <= 26; a += 4) { const bc = BUN[(a / 4 + 7) % 5 | 0]; for (const bb of [15, 16]) { const [qx, qy] = at(sg, mx, my, a, bb); setT(qx, qy, bc); } }
      frac(sg, [.18, .3, .7, .82]);
    } else if (kind === 'barrier') {
      const RD = hex('#e84a5f'), WH2 = hex('#ffffff'), PO = hex('#444444');
      shadow(2);
      along(sg, 1, (x, y, t) => { for (let b = -2; b <= 2; b++) { const [qx, qy] = at(sg, x, y, 0, b); px(qx, qy, ((Math.floor(t) >> 3) & 1) ? RD : WH2); } });
      along(sg, 24, (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -4; b <= 4; b++) { const [qx, qy] = at(sg, x, y, a, b); px(qx, qy, PO); } });
    }
  }
  if (def.gate && rail) {
    // closed boom gate across the rail corridor
    const gy = def.gate.y, RD = hex('#e84a5f'), WH2 = hex('#ffffff'), PO = hex('#444444');
    for (let x = rail.x - 26; x <= rail.x + 26; x++) for (let b = -2; b <= 2; b++) px(x, gy + b, ((x >> 3) & 1) ? RD : WH2);
    for (const sx of [rail.x - 28, rail.x + 28]) { for (let dy = -4; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) px(sx + dx, gy + dy, PO); px(sx, gy - 3, hex('#ff3b3b')); }
  }
  yield .74;
  // the garden palisade (1S6-11): the fence spots along one side of the road with deep water behind them are joined into one solid line,
  // 5 px wide (dark rim, light and darker bamboo), a post every 9 px, a shadow to the bottom right; the obstacles lie on that same line every
  // 4 px (r 2.5 = half its width), so what you see is exactly what stops you. Spots up to 10 points and 16 px apart are joined (no gaps at the bends).
  const palisade = sides => {
    const SL = hex('#c8b25a'), SM = hex('#8f7a30'), SD = hex('#24190a'), SP = hex('#5a4318'), col = new Map(), posts = new Map(), sh = new Set();
    const put = (x, y, c, m = col) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < MW && y < MH) m.set(y * MW + x, c); };
    const post = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) put(x + dx, y + dy, Math.abs(dx) === 2 || Math.abs(dy) === 2 ? SD : dx + dy < -1 ? SL : SP, posts); };
    for (const spots of sides) {
      let i0 = spots.findIndex(p => !p); if (i0 < 0) i0 = 0;
      let prev = null, gap = 0, run = 0;
      for (let k = 1; k <= N; k++) {
        const p = spots[(i0 + k) % N];
        if (!p) { if (++gap > 10) prev = null; continue; }
        gap = 0;
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 16) { post(p.x, p.y); walls.push({ x: p.x, y: p.y, r: 2.5 }); run = 0; prev = p; continue; }
        const L = Math.hypot(p.x - prev.x, p.y - prev.y); if (L < .5) continue;
        const ux = (p.x - prev.x) / L, uy = (p.y - prev.y) / L;
        for (let t = .5; t <= L; t += .5) {
          const cx = prev.x + ux * t, cy = prev.y + uy * t, lit = uy - ux > 0 ? 1 : -1; // the side facing the top left is the light one
          for (let w = -2; w <= 2; w += .5) {
            put(cx - uy * w, cy + ux * w, Math.abs(w) > 1.5 ? SD : w * lit > 0 ? SL : SM);
            for (const o of [2, 3]) { const sx = Math.round(cx - uy * w + o), sy = Math.round(cy + ux * w + o); if (sx >= 0 && sy >= 0 && sx < MW && sy < MH) sh.add(sy * MW + sx); }
          }
          run += .5;
          if (run % 4 === 0) walls.push({ x: cx, y: cy, r: 2.5 });
          if (run % 9 === 0) post(cx, cy);
        }
        prev = p;
      }
    }
    for (const j of sh) if (!col.has(j) && !posts.has(j)) { const q = j * 4; d[q] *= .58; d[q + 1] *= .6; d[q + 2] *= .62; }
    for (const [j, c] of col) set(j, c);
    for (const [j, c] of posts) set(j, c);
  };
  // fence along both sides of the track: rope (beach), white pickets (meadow), logs (forest)
  const FENCE = { rope: ['#f0dcaa', '#7a4f2a', '#a8743f', '#5a3a1c', 9], bamboo: ['#c9d49a', '#5f7d34', '#87a24b', '#364a1c', 9], picket: ['#e6e1d2', '#ffffff', '#f4f1e6', '#8a8472', 6], log: ['#8a6440', '#5a3a1c', '#7a5230', '#3b2512', 12], mesh: ['#e8872a', '#5a6068', '#7b838c', '#2c3036', 9] }[th.fence];
  if (FENCE) {
    const RL = hex(FENCE[0]), P0 = hex(FENCE[1]), P1 = hex(FENCE[2]), P2 = hex(FENCE[3]), RL2 = hex('#6b4a2e');
    const garden = th.decor === 'garten', pal = garden ? [new Array(N).fill(null), new Array(N).fill(null)] : null; // palisade spots per side (garden)
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
      // the garden: if the first spot is already water, the fence moves out onto the grass strip next to the pond
      let x = 0, y = 0, j = -1;
      for (const o of th.decor === 'garten' ? [5, 7, 9, 11] : [5]) {
        x = Math.round(path[i].x + nrm[i].x * s * (HALF + o)); y = Math.round(path[i].y + nrm[i].y * s * (HALF + o));
        if (x < 1 || y < 1 || x >= MW - 3 || y >= MH - 3) { j = -1; break; }
        j = y * MW + x; if (ter[j] === 0 && dist[j] >= HALF + 4 && !washMask[j] && (!shore[j] || th.decor === 'garten')) break; j = -1;
      }
      if (j < 0) continue;
      if ((def.kipper || []).some(k => Math.hypot(k[0] - x, k[1] - y) < 52)) continue; // the dump trucks drive through a gap in the fence
      // the garden: where deep water lies right behind the fence it is a solid barrier (except at the stepping stones, that is where you go in on purpose)
      // it looks different from the low decoration fence: a thick dark bamboo palisade with posts (drawn below as one line, 1S6-11)
      if (garden && !(def.stones || []).some(q => Math.hypot(q[0] - x, q[1] - y) < 60)) {
        let wet = false; for (let dy = -12; dy <= 12 && !wet; dy += 4) for (let dx = -12; dx <= 12; dx += 4) { const xx = clamp(x + dx, 0, MW - 1), yy = clamp(y + dy, 0, MH - 1); if (ter[yy * MW + xx] === 5 && !bridgeMask[yy * MW + xx]) { wet = true; break; } }
        if (wet) { pal[s > 0 ? 1 : 0][i] = { x, y }; continue; }
      }
      if (i % FENCE[4] === 0) { px(x + 2, y + 2, P2); px(x, y, P1); px(x + 1, y, P0); px(x, y + 1, P0); px(x + 1, y + 1, P2); }
      else { px(x, y, RL); if (th.fence === 'log') px(x + Math.round(nrm[i].x * s), y + Math.round(nrm[i].y * s), RL2); }
    }
    if (garden) palisade(pal);
  }
  // the ramps over the railway (ZUG Rev 3, railJump): one at every crossing, grey concrete across the whole jump lane beside the road, yellow
  // and black stripes at the lip, a shadow behind it; whoever takes one flies over the rails beside the road (the train does not hit cars in the
  // air, train.js). Optional: the road itself stays flat. Since 1S4-8 there are no booms and no islands: the lane is part of the wider road and
  // the ramp starts 4 px outside the normal road edge; on the other side stands one warning light per crossing (solid post, draw.js drawCrossings).
  const ramps = [];
  if (RJ) for (const cr of jumpX) {
    const L = cr.side, i = (cr.i + Math.round(RJ.lip / 2) + N) % N, p = path[i], t = tan[i], nx = -t.y, ny = t.x;
    const l0 = Math.min(L * (HALF + 4), L * (HALF + RJ.w - 2)), l1 = Math.max(L * (HALF + 4), L * (HALF + RJ.w - 2));
    ramps.push({ x: p.x, y: p.y, tx: t.x, ty: t.y, lo: l0 - 3, hi: l1 + 3, vz: RJ.vz, push: RJ.push, cap: RJ.cap });
    const CO = [hex('#a4a8ad'), hex('#b6babf'), hex('#70757c')], YE = hex('#f2c230'), BK = hex('#2a2420'), SH = hex('#5e5040');
    for (let a = -38; a <= 3; a++) for (let l = l0; l <= l1; l++) {
      const x = Math.round(p.x + t.x * a + nx * l), y = Math.round(p.y + t.y * a + ny * l);
      // concrete gets lighter towards the lip (it rises), seams every 8 px, a dark rim on both long edges
      px(x, y, a > 0 ? SH : a >= -2 ? (((l >> 2) & 1) ? YE : BK) : l === l0 || l === l1 ? CO[2] : (a & 7) === 0 ? CO[2] : a > -16 || hash(x, y, 31) < .2 ? CO[1] : CO[0]);
    }
  }
  yield .76;
  // tunnel hills: a rocky hill with a grassy top on the wall line, the train disappears into it (the hill lies on the top layer, so it covers the train). Solid for cars.
  for (const { x: hx, y: hy, hw, portals } of def.tunnels || []) {
    const hh = 33, rr = 12, inside = (x, y) => { const qx = Math.abs(x - hx) - (hw - rr), qy = Math.abs(y - hy) - (hh - rr); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr; };
    for (let q = hx - hw + 20; q <= hx + hw - 20; q += 20) darken(q, hy, 40, 6, 8);
    for (let y = hy - hh - 1; y <= hy + hh + 1; y++) for (let x = hx - hw - 1; x <= hx + hw + 1; x++) {
      const out = inside(x + .5, y + .5); if (out > 0) continue;
      const dep = -out, lit = ((hx - x) + (hy - y)) / (hw + hh) * 18;
      let c;
      if (dep < 2) c = [52, 52, 58];
      else {
        // one natural rock formation over the whole hill, lit from the top left, with boulders, ridges and a few dark cracks; the rim is a bit darker
        const H = (X, Y) => vnoise(X * .1, Y * .1, sd + 14) * .55 + vnoise(X * .24, Y * .24, sd + 15) * .3 + vnoise(X * .6, Y * .6, sd + 16) * .15;
        const sl = (H(x - 1, y - 1) - H(x + 1, y + 1)) * 170, crack = Math.abs(vnoise(x * .07, y * .09, sd + 17) - .5) < .012;
        let g = 130 + (H(x, y) - .5) * 60 + sl + lit * .6; if (hash(x, y, sd + 13) < .05) g -= 12;
        if (crack) g -= 30;
        g *= .72 + .28 * Math.min(1, (dep - 2) / 12);
        c = [g, g - 3, g - 8];
      }
      setT(x, y, c);
    }
    for (let gy = hy - hh + 4; gy <= hy + hh - 4; gy += 8) for (let gx = hx - hw + 4; gx <= hx + hw - 4; gx += 8) if (inside(gx, gy) < -3) walls.push({ x: gx, y: gy, r: 7 });
    for (let y = hy - hh - 8; y <= hy + hh + 8; y++) for (let x = hx - hw - 4; x <= hx + hw + 4; x++) if (y >= 0 && y < MH && x >= 0 && x < MW) wallMask[y * MW + x] = 1;
    // the tunnel mouths on both faces: stone frame and lintel, dark opening
    for (const sy of [-1, 1]) {
      const ye = hy + sy * hh;
      for (const px0 of portals) for (let k = -3; k <= 14; k++) for (let dx = -19; dx <= 19; dx++) {
        const ad = Math.abs(dx), y = ye - sy * k; let c;
        if (k < 0) c = k === -3 ? [112, 108, 98] : [188, 184, 170];
        else if (ad <= 14) c = k < 3 && ad >= 12 ? [96, 94, 100] : [Math.max(62, 118 - k * 4), Math.max(62, 118 - k * 4), Math.max(66, 124 - k * 4)];
        else c = ad === 19 ? [112, 108, 98] : [176, 172, 160];
        if (c) setT(px0 + dx, y, c);
      }
    }
  }
  yield .78;
  if (th.decor === 'wiese') {
    const PET = ['#ff5a7a', '#ffe14d', '#ffffff', '#b36bff', '#5ab4ff'].map(hex);
    flowers(320, PET);
    // pond life: lily pads, reeds and a duck family
    for (const p of def.ponds) {
      for (let k = 0; k < 10; k++) {
        const a = r() * TAU, q = Math.sqrt(r()) * .72, lx = Math.round(p[0] + Math.cos(a) * p[2] * q), ly = Math.round(p[1] + Math.sin(a) * p[3] * q), notch = r() * TAU;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const dd = dx * dx + dy * dy; if (dd > 10 || (dd > 1 && Math.abs(angDiff(Math.atan2(dy, dx), notch)) < .5)) continue;
          px(lx + dx, ly + dy, dx + dy < -1 ? hex('#6fca57') : hex('#3f9a3f'));
        }
        if (r() < .45) { px(lx, ly, hex('#ff9ecf')); px(lx + 1, ly, hex('#ffd1e8')); px(lx, ly - 1, hex('#ff9ecf')); }
      }
      for (let k = 0; k < 40; k++) {
        const a = r() * TAU, rx = Math.round(p[0] + Math.cos(a) * (p[2] + 6)), ry = Math.round(p[1] + Math.sin(a) * (p[3] + 6)); if (!ok(rx, ry)) continue;
        const hgt = 4 + (r() * 4 | 0);
        for (let q = 0; q < hgt; q++) px(rx, ry - q, hex(q > hgt - 3 ? '#6b4226' : '#2f6d24'));
        px(rx + 1, ry, hex('#3f8f2f'));
      }
      critters.push({ type: 'ducks', x: p[0], y: p[1], rx: p[2] * .55, ry: p[3] * .5, ph: r() * TAU });
    }
    // flower beds
    scatter(12, 8, (x, y) => { const pc = PET[(r() * PET.length) | 0]; for (let k = 0; k < 22; k++) { const a = r() * TAU, q = r() * 7, fx = Math.round(x + Math.cos(a) * q), fy = Math.round(y + Math.sin(a) * q); px(fx - 1, fy, pc); px(fx + 1, fy, pc); px(fx, fy - 1, pc); px(fx, fy + 1, pc); px(fx, fy, hex('#ffe14d')); } });
    scatter(40, 3, (x, y) => { const pc = PET[(r() * PET.length) | 0]; for (const [dx, dy] of [[-1, -2], [1, -2], [-2, 0], [2, 0], [-1, 2], [1, 2], [0, -2], [-2, -1], [2, -1], [-2, 1], [2, 1], [0, 2]]) px(x + dx, y + dy, pc); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) px(x + dx, y + dy, hex('#ffc93c')); });
    scatter(16, 6, (x, y) => { for (let dy = -5; dy <= 5; dy++) for (let dx = -6; dx <= 6; dx++) if ((dx / 6) ** 2 + (dy / 5) ** 2 <= 1) px(x + dx, y + dy, hash(x + dx, y + dy, 3) < .06 ? hex('#e84a5f') : dx + dy < -3 ? hex('#6fca57') : dx + dy > 3 ? hex('#2f7a26') : hex('#439a35')); });
    // picnic blanket with basket and plates
    scatter(2, 14, (x, y) => {
      darken(x, y, 10, 3, 3);
      for (let dy = -7; dy < 7; dy++) for (let dx = -10; dx < 10; dx++) px(x + dx, y + dy, (((dx + 10) / 4 | 0) + ((dy + 7) / 4 | 0)) & 1 ? hex('#e84a5f') : hex('#ffffff'));
      for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) px(x + 4 + dx, y - 1 + dy, (dx + dy) & 1 ? hex('#a8743f') : hex('#8a5a2b'));
      px(x + 3, y - 4, hex('#5a3a1c')); px(x + 4, y - 5, hex('#5a3a1c')); px(x + 5, y - 4, hex('#5a3a1c'));
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 4) px(x - 5 + dx, y + 2 + dy, hex('#f4f4f4'));
      px(x - 5, y + 2, hex('#e03b3b')); px(x - 4, y + 2, hex('#7bd37b'));
    });
    // windmill with a conical roof; the sails turn while you race
    scatter(1, 30, (x, y) => {
      windmill = { x, y }; trees.push({ x, y, r: 12 }); darken(x, y, 12, 7, 9);
      for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
        const dd = Math.hypot(dx, dy); if (dd > 11) continue;
        const band2 = Math.floor(dd / 2.5) % 2, lit = dx + dy < 0;
        setT(x + dx, y + dy, dd > 10 ? [120, 70, 40] : band2 ? (lit ? [196, 120, 70] : [160, 90, 50]) : (lit ? [222, 146, 92] : [182, 106, 62]));
      }
    });
    scatter(7, 8, (x, y) => critters.push({ type: 'bunny', x, y, ph: r() * TAU, range: 10 + r() * 18, brown: r() < .5 }));
    scatter(26, 3, rock);
  } else if (th.decor === 'wald') {
    const LEAF = ['#e08a2c', '#d9b43a', '#b5562a', '#8a5a2b'].map(hex);
    scatter(800, 1, (x, y) => { const c = LEAF[(r() * 4) | 0]; px(x, y, c); if (r() < .5) px(x + 1, y, c); });
    scatter(50, 3, (x, y) => { const R2 = hex('#e03b3b'), R3 = hex('#a82424'), Wt = hex('#ffffff'); for (let dx = -2; dx <= 2; dx++) px(x + dx, y, R2); for (let dx = -1; dx <= 1; dx++) { px(x + dx, y - 1, R2); px(x + dx, y + 1, R3); } px(x - 1, y, Wt); px(x + 1, y - 1, Wt); px(x, y + 2, hex('#efe3c8')); px(x, y + 3, hex('#d8c9a8')); });
    // ferns
    const F1 = hex('#3f9a3f'), F2 = hex('#2c7a2f'), F3 = hex('#62b85a');
    scatter(50, 6, (x, y) => {
      const off = r() * TAU;
      for (let k = 0; k < 5; k++) {
        const a = off + k * TAU / 5, ca = Math.cos(a), sa = Math.sin(a);
        for (let s = 1; s <= 6; s++) { const fx = Math.round(x + ca * s), fy = Math.round(y + sa * s); px(fx, fy, F2); if (s > 1 && s < 6) { px(Math.round(fx - sa), Math.round(fy + ca), s % 2 ? F1 : F3); px(Math.round(fx + sa), Math.round(fy - ca), s % 2 ? F3 : F1); } }
      }
    });
    // mossy rocks
    scatter(16, 5, (x, y) => {
      darken(x, y, 4, 2, 3);
      for (let dy = -3; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) if ((dx / 4.3) ** 2 + (dy / 3.3) ** 2 <= 1) px(x + dx, y + dy, dy < 0 ? (hash(x + dx, y + dy, 4) < .5 ? hex('#5cb85c') : hex('#3f9a3f')) : dy > 1 ? hex('#6e6e68') : hex('#9a9a92'));
    });
    // tree stumps (solid)
    scatter(10, 7, (x, y) => {
      trees.push({ x, y, r: 5 }); darken(x, y, 5, 3, 4);
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) { const dd = Math.hypot(dx, dy); if (dd > 5.2) continue; px(x + dx, y + dy, dd > 4.3 ? hex('#5a3a1c') : dd < 1 ? hex('#a07a45') : Math.floor(dd * 1.3) % 2 ? hex('#d8b27a') : hex('#c49a5e')); }
    });
    // fallen logs (solid)
    scatter(6, 16, (x, y) => {
      const ang = r() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
      for (const q of [-8, 0, 8]) trees.push({ x: x + ca * q, y: y + sa * q, r: 5 });
      darken(x, y, 13, 3, 4);
      for (let dy = -15; dy <= 15; dy++) for (let dx = -15; dx <= 15; dx++) {
        const a = dx * ca + dy * sa, b = -dx * sa + dy * ca; if (Math.abs(a) > 14 || Math.abs(b) > 4.5) continue;
        let col = Math.abs(a) > 12.5 ? (Math.round(Math.abs(b) * 1.2) % 2 ? '#d8b27a' : '#b8905a') : b < -2.5 ? '#8a6440' : b > 2 ? '#4e3420' : Math.round(a) % 4 === 0 ? '#4e3420' : '#6b4a2e';
        if (Math.abs(a) <= 12.5 && b < 0 && hash(x + dx, y + dy, 6) < .1) col = '#5cb85c';
        px(x + dx, y + dy, hex(col));
      }
    });
    scatter(5, 6, (x, y) => critters.push({ type: 'squirrel', x, y, ph: r() * TAU, range: 10 + r() * 16 }));
    scatter(4, 6, (x, y) => critters.push({ type: 'hedgehog', x, y, ph: r() * TAU, range: 8 + r() * 10 }));
    scatter(20, 3, rock);
  } else if (th.decor === 'strand') {
    const SH = ['#ffffff', '#ffd1dc', '#f7e9d7'].map(hex), OUTL = hex('#6b4a2b');
    scatter(150, 2, (x, y) => { const c = SH[(r() * 3) | 0]; px(x, y, c); px(x + 1, y, c); px(x - 1, y, c); px(x, y - 1, c); px(x, y + 1, hex('#c9b8a0')); });
    scatter(22, 4, (x, y) => { const c = hex('#ff8a3d'), c2 = hex('#ffb77d'); px(x, y, c2); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU - Math.PI / 2; for (let s = 1; s <= 3; s++) px(Math.round(x + Math.cos(a) * s), Math.round(y + Math.sin(a) * s), c); } });
    scatter(8, 3, rock);
    // striped beach towels
    const TOW = [['#ff5a7a', '#ffffff'], ['#4d96ff', '#ffffff'], ['#ffd93d', '#ff9f43'], ['#6bcb77', '#ffffff'], ['#b36bff', '#ffd1f0']].map(p => p.map(hex));
    scatter(8, 12, (x, y) => {
      const [c0, c1] = TOW[(r() * TOW.length) | 0], vert = r() < .5, w = vert ? 11 : 19, h = vert ? 19 : 11;
      darken(x, y, 9, 2, 2);
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) { const q = vert ? dy : dx; px(x - (w >> 1) + dx, y - (h >> 1) + dy, (q >> 2) & 1 ? c1 : c0); }
    });
    // sandcastles with a little flag
    scatter(6, 10, (x, y) => {
      const S = ['#f5dca0', '#e9c57d', '#d9b064', '#b8904a'].map(hex);
      for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) { const dd = Math.hypot(dx, dy); if (dd > 8.5 && dd < 10) px(x + dx, y + dy, WET[0]); }
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) px(x + dx, y + dy, dx + dy < -4 ? S[0] : dx + dy > 4 ? S[2] : S[1]);
      for (const [cx2, cy2] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [0, 0]]) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5) px(x + cx2 + dx, y + cy2 + dy, dx + dy < 0 ? S[0] : dx + dy > 1 ? S[3] : S[1]);
      px(x, y - 1, hex('#6b4a2b')); px(x, y - 2, hex('#6b4a2b')); px(x + 1, y - 3, hex('#e03b3b')); px(x + 2, y - 3, hex('#e03b3b')); px(x + 1, y - 2, hex('#e03b3b'));
    });
    // beach balls
    scatter(7, 5, (x, y) => {
      const BC = ['#e03b3b', '#ffffff', '#2e86de', '#ffffff', '#ffd93d', '#ffffff'].map(hex);
      darken(x, y, 4, 2, 3);
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const dd = Math.hypot(dx, dy); if (dd > 4.3) continue; px(x + dx, y + dy, dd > 3.5 ? OUTL : dd < 1 ? hex('#ffffff') : BC[Math.floor((Math.atan2(dy, dx) + Math.PI) / TAU * 6) % 6]); }
    });
    // surfboards
    const SB = [['#ff7a45', '#ffd8b0'], ['#2fb5c8', '#e6fbff'], ['#ff5a9e', '#ffe0f0'], ['#ffd93d', '#fff6c8']].map(p => p.map(hex));
    scatter(5, 13, (x, y) => {
      const [c0, c1] = SB[(r() * SB.length) | 0], ang = r() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
      darken(x, y, 8, 3, 4);
      for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) {
        const a = dx * ca + dy * sa, b = -dx * sa + dy * ca, e = (a / 12) ** 2 + (b / 3.6) ** 2; if (e > 1) continue;
        px(x + dx, y + dy, e > .72 ? OUTL : Math.abs(b) < .7 ? c1 : c0);
      }
    });
    // beach umbrellas: solid obstacles, the striped canopy sits on the top layer
    const UM = ['#e84a5f', '#2e86de', '#ff9f43', '#6bcb77', '#b36bff'].map(hex), UW = hex('#ffffff');
    scatter(8, 14, (x, y) => {
      trees.push({ x, y, r: 9 });
      darken(x, y, 11, 6, 8);
      const c = UM[(r() * UM.length) | 0], rot = r() * TAU;
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
        const dd = Math.hypot(dx, dy), an = Math.atan2(dy, dx) + rot, wedge = Math.floor(((an % TAU) + TAU) % TAU / (TAU / 8));
        const edge = 11 - Math.abs(Math.sin(an * 4)) * 1.2; if (dd > edge) continue;
        let col = wedge % 2 ? UW : c;
        if (dx + dy < -8) col = col === UW ? [255, 255, 255] : col.map(v => Math.min(255, v + 40));
        else if (dx + dy > 8) col = col.map(v => v * .78 | 0);
        if (dd < 1.5) col = [240, 240, 240];
        setT(x + dx, y + dy, col);
      }
    });
    scatter(7, 8, (x, y) => critters.push({ type: 'crab', x, y, ph: r() * TAU, range: 8 + r() * 18 }));
    if (decorMap && map === decorMap) special[decorMap.flag] = yield* decorMap.paint({ MW, MH, def, d, set, setT, ter, dist, walls, wallMask, RT });
  } else if (th.decor === 'garten') {
    const rc = (x0, y0, w, h, c) => { for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) setT(x0 + xx, y0 + yy, c); };
    const GR = ['#2f6b3a', '#3f8a47', '#58a85a', '#e8a6c0', '#ffffff'].map(hex);
    // the rails of the bridges are solid: red lacquered railings with dark posts and golden caps, a shadow on the water
    for (let i = 0; i < N; i += 3) for (const s of [-1, 1]) {
      const x = path[i].x + nrm[i].x * s * HALF, y = path[i].y + nrm[i].y * s * HALF;
      if (onDeck(x, y, i)) walls.push({ x, y, r: 3 });
    }
    const BR = [hex('#2a120c'), hex('#b8321f'), hex('#e0543a'), hex('#ff8a6a')], BP = hex('#3a1a10'), BG = hex('#e8c14a');
    for (let j = 0; j < A; j++) {
      if (dist[j] < HALF - 3 || dist[j] > HALF + 3 || !onDeck(j % MW + .5, (j / MW | 0) + .5, near[j])) continue;
      const dd = dist[j], i = near[j], x = j % MW, y = (j / MW) | 0;
      if (dd > HALF + 1.5) { if (ter[j] === 5 || ter[j] === 3) { const q = j * 4; d[q] *= .6; d[q + 1] *= .6; d[q + 2] *= .65; } continue; }
      const post = i % 9 < 2;
      setT(x, y, post ? (dd > HALF - 2.4 && dd < HALF + .4 && i % 9 === 0 ? BG : BP) : dd < HALF - 2.2 || dd > HALF + .8 ? BR[0] : dd < HALF - 1.2 ? BR[3] : dd < HALF - .2 ? BR[2] : BR[1]);
    }
    // clipped hedges between the roads: solid, a few blossoms
    for (const [x1, y1, x2, y2] of def.hedges || []) {
      const L = Math.hypot(x2 - x1, y2 - y1);
      for (let t = 0; t <= L; t += 4) {
        const x = Math.round(x1 + (x2 - x1) * t / L), y = Math.round(y1 + (y2 - y1) * t / L), j = y * MW + x;
        if (dist[j] < HALF + 3 || ter[j] !== 0) continue;
        if (t % 8 === 0) { walls.push({ x, y, r: 5 }); darken(x, y, 5, 2, 3); for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 49) wallMask[clamp(y + dy, 0, MH - 1) * MW + clamp(x + dx, 0, MW - 1)] = 1; }
        for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
          if (dx * dx + dy * dy > 28) continue;
          const sh = (dx + dy) / 6, hh = hash(x + dx, y + dy, 3);
          setT(x + dx, y + dy, hh < .05 ? GR[3 + (hh < .02 ? 1 : 0)] : sh < -.4 ? GR[2] : sh > .4 ? GR[0] : GR[1]);
        }
      }
    }
    // large pagodas outside of the track: stone base, tiers of white walls with red posts and dark curved roofs
    const pagoda = (cx, cy, n, sc) => {
      // seen from above: stacked square tile roofs (four facets, ridges on the diagonals), each tier a bit smaller, a gold finial on top
      const hw0 = Math.round(21 * sc), RF = [['#8793a6', '#6c778a'], ['#566174', '#3f4859']].map(p => p.map(hex)), RD = hex('#2b303c'), EV = hex('#b83a2a'), EV2 = hex('#8a2a1e'), GD = hex('#e8c14a');
      walls.push({ x: cx, y: cy, r: Math.round(hw0 * .85) }); darken(cx, cy, Math.round(hw0 * 1.1), 5, 6);
      for (let dy = -hw0 - 3; dy <= hw0 + 3; dy++) for (let dx = -hw0 - 3; dx <= hw0 + 3; dx++) wallMask[clamp(cy + dy, 0, MH - 1) * MW + clamp(cx + dx, 0, MW - 1)] = 1;
      for (let t = 0; t < n; t++) {
        const hw = Math.round(hw0 - t * hw0 * .8 / n);
        for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) {
          const ax = Math.abs(dx), ay = Math.abs(dy), m = Math.max(ax, ay);
          let c;
          if (m >= hw - 1) c = (dx + dy) > 0 ? EV2 : EV;
          else if (Math.abs(ax - ay) <= 0) c = RD;
          else { const up = ay >= ax ? dy < 0 : dx < 0; c = RF[(m + t) % 4 < 1 ? 1 : 0][up ? 0 : 1]; }
          setT(cx + dx, cy + dy, c);
        }
      }
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5) setT(cx + dx, cy + dy, dx + dy < 0 ? hex('#fff0a8') : GD);
    };
    for (const [x, y, n, sc] of def.pagodas || []) pagoda(x, y, n, sc);
    flowers(240, ['#ffc2d6', '#ffffff', '#ff9fbf', '#ffe14d', '#b9a2ff'].map(hex));
    // the decoration stands where the track says, in lines and pairs (a laid-out garden, nothing at random; 1S6-8): bonsai trees in their pots,
    // stone lanterns, cherry trees (drawn with the trees below)
    for (const [x, y] of def.bonsai || []) {
      walls.push({ x, y, r: 5 }); darken(x, y, 5, 2, 3);
      rc(x - 4, y + 1, 9, 4, hex('#8a5a3a')); rc(x - 5, y, 11, 1, hex('#b07a52')); rc(x - 3, y + 4, 7, 1, hex('#5a3a22'));
      for (let k = 0; k < 9; k++) rc(x - 1 + Math.round(Math.sin(k * .55) * 2), y - k, 2, 1, hex('#6b4a2e'));
      for (const [bx, by, rr] of [[x - 5, y - 7, 4], [x + 4, y - 10, 4], [x - 1, y - 14, 5]])
        for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr - 1; dx <= rr + 1; dx++) if ((dx / (rr + 1)) ** 2 + (dy / rr) ** 2 <= 1) setT(bx + dx, by + dy, dx + dy < -2 ? GR[2] : dx + dy > 2 ? GR[0] : GR[1]);
    }
    for (const [x, y] of def.lanterns || []) {
      const L0 = hex('#b9b7ac'), L1 = hex('#8f8d82'), L2 = hex('#6d6b62');
      walls.push({ x, y, r: 4 }); darken(x, y, 4, 2, 3);
      rc(x - 4, y, 9, 2, L1); rc(x - 1, y - 6, 3, 6, L0); rc(x - 4, y - 11, 9, 5, L1); rc(x - 3, y - 10, 7, 3, L0); rc(x - 1, y - 10, 3, 3, hex('#ffd36a'));
      rc(x - 5, y - 13, 11, 2, L2); rc(x - 3, y - 15, 7, 2, L1); rc(x - 1, y - 17, 3, 2, L0);
    }
    for (const [x, y] of def.cherries || []) wallTrees.push({ x, y });
    // lotus pads on the ponds and the lake
    for (const [lx, ly] of [[503, 152], [528, 141], [515, 164], [500, 102], [532, 100], [283, 376], [305, 381], [262, 394], [456, 296], [508, 348], [584, 310], [620, 296], [548, 268]]) {
      let free = true; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (ter[(ly + dy) * MW + lx + dx] !== 5) free = false;
      if (!free) continue;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const dd = dx * dx + dy * dy; if (dd > 10 || (dd > 1 && dx > 0 && dy === 0)) continue; px(lx + dx, ly + dy, dx + dy < -1 ? hex('#6fca57') : hex('#3f9a3f')); }
      px(lx - 1, ly - 1, hex('#ffb3cf')); px(lx, ly - 1, hex('#ffffff')); px(lx - 1, ly, hex('#ff8fb8'));
    }
    // koi and floating lanterns move on ellipses over open water: the ellipse shrinks until the whole thing (m px around its middle) stays
    // clear of stones, bridges and shore all the way round (1S6-6: the koi never swim over a stone)
    const open = (x, y) => { const xx = Math.round(x), yy = Math.round(y); return xx >= 0 && yy >= 0 && xx < MW && yy < MH && ter[yy * MW + xx] === 5 && !bridgeMask[yy * MW + xx]; };
    const fit = (cx, cy, rx, ry, m) => {
      for (let s = 1; s > .15; s -= .1) {
        let fits = true;
        for (let k = 0; k < 48 && fits; k++) {
          const a = k / 48 * TAU, x = cx + Math.cos(a) * rx * s, y = cy + Math.sin(a) * ry * s;
          for (let q = 0; q < 9 && fits; q++) fits = open(x + (q ? Math.cos(q * TAU / 8) * m : 0), y + (q ? Math.sin(q * TAU / 8) * m : 0));
        }
        if (fits) return [rx * s, ry * s];
      }
      if (import.meta.env.DEV) console.warn(def.name + ': kein Platz im Wasser bei', cx, cy);
      return null;
    };
    for (const [kx, ky, krx, kry] of def.koi || []) { const f = fit(kx, ky, krx, kry, 9); if (f) for (let k = 0; k < 3; k++) critters.push({ type: 'koi', x: kx, y: ky, rx: f[0], ry: f[1], ph: r() * TAU + k * 2.1, col: (r() * 3) | 0 }); }
    for (const [fx, fy, frx, fry] of def.floats || []) { const f = fit(fx, fy, frx, fry, 6); if (f) critters.push({ type: 'float', x: fx, y: fy, rx: f[0], ry: f[1], ph: r() * TAU, sp: .08 + r() * .05 }); }
  } else if (th.decor === 'bau') {
    siteRing(yard, walls, MW, MH);
    const site = paintSite({ MW, MH, def, d, set, setT, px, darken, band, path, tan, nrm, yard, walls, scatter, rock, sd, washMask });
    lights = site.lights; mixer = site.mixer; hoses = site.hoses; tight = site.tight;
  } else if (decorMap) {
    special[decorMap.flag] = yield* decorMap.paint({ MW, MH, def, d, set, setT, band, path, tan, nrm, N, ter, dist, near, walls, wallMask, washMask, shore, deep, bridgeMask, isBridge,
      stoneMask, sd, th, r, critters, darken, starPix, mudPix, watPix, RT: decorMap === map ? RT : null });
  } else if (th.decor === 'farm') {
    // ZUG: the Bavarian village first (bahnmap.js), the flowers, hay bales and trees keep out of it
    if (def.village) { const left = paintVillage({ MW, MH, d, set, ter, dist, walls, wallMask, critters, rail, r, sd }); if (left.length && import.meta.env.DEV) console.warn('Dorf: kein Platz für', left.join(' ')); }
    flowers(160, ['#ff5a7a', '#ffe14d', '#ffffff'].map(hex));
    scatter(30, 4, (x, y) => { const Y = hex('#ffcf1f'), B = hex('#5a3a1f'); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; px(Math.round(x + Math.cos(a) * 3), Math.round(y + Math.sin(a) * 3), Y); } for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) px(x + dx, y + dy, B); });
    scatter(14, 7, (x, y) => { for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const dd = Math.hypot(dx, dy); if (dd > 6) continue; px(x + dx, y + dy, dd > 5.2 ? hex('#a8863a') : (Math.round(dd) % 2 ? hex('#e3c16f') : hex('#cfa84f'))); } });
    scatter(20, 3, rock);
  }
  yield .86;
  // trees: shadow on the ground, canopy on the top layer
  const forced = wallTrees.slice(), want = th.trees + forced.length;
  for (let tries = 0; (forced.length || trees.length < want) && tries < 12000; tries++) {
    const f = forced.shift();
    // a forest (treeEdge) also grows right up to the edge of the map, the trees are cut off there
    const m = th.treeEdge ? 2 : 14, x = f ? f.x : m + (r() * (MW - 2 * m) | 0), y = f ? f.y : m + (r() * (MH - 2 * m) | 0), j = y * MW + x;
    if (!f) {
      if (ter[j] !== 0 || dist[j] < HALF + 18 || shore[j] || wallMask[j]) continue;
      if (rail && rail.lines.some(L => Math.abs(x - L) < 36)) continue;
      if (trees.some(o => Math.hypot(o.x - x, o.y - y) < (th.treeGap || 26)) || walls.some(o => Math.hypot(o.x - x, o.y - y) < 17)) continue;
      let wet = false; for (let dy = -14; dy <= 14 && !wet; dy += 7) for (let dx = -14; dx <= 14; dx += 7) { const xx = clamp(x + dx, 0, MW - 1), yy = clamp(y + dy, 0, MH - 1); if (ter[yy * MW + xx] === 3 || ter[yy * MW + xx] === 5) wet = true; }
      if (wet) continue;
    }
    trees.push({ x, y, r: th.tree === 'palm' ? 5 : 9 });
    for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
      if (dx * dx + dy * dy > 110) continue;
      const xx = x + dx + 5, yy = y + dy + 7; if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      const i = (yy * MW + xx) * 4; d[i] *= .7; d[i + 1] *= .7; d[i + 2] *= .72;
    }
    if (th.tree === 'round' || th.tree === 'cherry') {
      for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
        const X = x + dx, Y = y + dy, dd = Math.hypot(dx, dy) + (vnoise(X * .45, Y * .45, 5) - .5) * 3.5; if (dd > 11.5) continue;
        const s = (dx + dy) / 11 + (vnoise(X * .5, Y * .5, 6) - .5) * .9;
        let col = s < -.55 ? C[2] : s > .45 ? C[0] : C[1];
        if (vnoise(X * .7, Y * .7, 8) > .74 && s < .3) col = C[2];
        if (hash(X, Y, 7) < .015) col = th.tree === 'cherry' ? [255, 246, 250] : [224, 59, 59];
        setT(X, Y, col);
      }
    } else if (th.tree === 'pine') {
      const rot = r() * TAU;
      for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) {
        const X = x + dx, Y = y + dy, dd = Math.hypot(dx, dy), an = Math.atan2(dy, dx);
        const rad = 9 + 3 * Math.abs(Math.cos(an * 4 + rot)), inner = 5 + 2 * Math.abs(Math.cos(an * 4 + rot + Math.PI / 4));
        if (dd > rad) continue;
        setT(X, Y, dd < 2 ? C[2] : dd < inner ? ((dx + dy) < 0 ? C[2] : C[1]) : ((dx + dy) < -2 ? C[1] : C[0]));
      }
    } else {
      const off = r() * TAU;
      for (let k = 0; k < 7; k++) {
        const a = off + k * TAU / 7, ca = Math.cos(a), sa = Math.sin(a);
        for (let s = 1; s <= 15; s++) {
          const X = x + ca * s, Y = y + sa * s + (s > 9 ? (s - 9) * .5 : 0);
          setT(X, Y, s < 5 ? C[2] : C[1]); setT(X + ca * .5, Y + sa * .5, s < 5 ? C[2] : C[1]);
          if (s >= 4 && s <= 13) { const w = s < 11 ? 2 : 1; for (let q = 1; q <= w; q++) { setT(X - sa * q, Y + ca * q + q * .4, C[0]); setT(X + sa * q, Y - ca * q + q * .4, s % 2 ? C[2] : C[1]); } }
        }
      }
      for (const [dx, dy] of [[-1, -1], [1, -1], [0, 1]]) { setT(x + dx, y + dy, [107, 68, 35]); setT(x + dx + 1, y + dy, [138, 90, 43]); }
    }
    if (trees.length % 12 === 0) yield .86 + .08 * Math.min(1, trees.length / want);
  }
  yield .94;
  const base = toCanvas(img);
  yield .97;
  const top = toCanvas(outlineImg(new ImageData(tp, MW, MH), MW, MH, C[3]));
  const wp = path[wi], solid = trees.concat(walls);
  return { W: MW, H: MH, def, th, name: def.name, path, tan, nrm, N, ter, washMask, trees: solid, grid: obstacleGrid(solid, MW, MH), critters, windmill, shoreY, boat: { x: 60 }, base, top, mudPix, watPix, starPix, rail,
    grow: growing.length ? { sd, at: def.grow, patches: growing } : null,
    washC: hasWash ? { x: wp.x, y: wp.y, tg: tan[wi], nm: nrm[wi] } : null, dist, near, showers, pier, piles, stone: stoneMask, bridges, lights, mixer, cemPix, hoses, tight, ...special,
    // Cup 3 building blocks (see trackfx.js): ramps to jump from, stretches that push the cars, where a second way runs beside the road
    jumps: (decorMap && special[decorMap.flag] || {}).jumps || ramps, pushes: (decorMap && special[decorMap.flag] || {}).pushes || [], alt: (decorMap && special[decorMap.flag] || {}).alt || null };
}


// ---------- the tracks: built when they are needed ----------
// TRACKS holds one light entry per track from the start (name, def, theme). The heavy part (terrain, distance field, pictures,
// obstacles) is built by buildTrack in slices while a menu is shown (idle.js), or at once when a race needs it, and is merged
// into the same object, so G.T === TRACKS[i] keeps working. A built track leaves a small preview picture for the menus.
// Only the KEEP most recently raced tracks keep their heavy data (several MB each, more on bigger maps); the others let it go
// and are built again when they are raced next (the build is deterministic, the track comes out the same).

const KEEP = 2, LIGHT = new Set(['def', 'ti', 'name', 'th', 'W', 'H', 'built', 'job', 'progress', 'used', 'preview', 'shape']);
let clock = 0;

/** @type {Array<Record<string, any>>} */
export const TRACKS = TRACK_DEFS.map((def, ti) => ({ def, ti, name: def.name, th: THEMES[def.theme], W: def.W || WW, H: def.H || WH, built: false, job: null, progress: 0, used: 0, preview: null, shape: null }));

// one more slice of the build, until the clock (performance.now()) reaches `until`; true when the track is built
export function stepTrack(T, until) {
  if (T.built) return true;
  T.job = T.job || buildTrack(T.def, T.ti);
  for (;;) {
    const s = T.job.next();
    if (s.done) { finishTrack(T, s.value); return true; }
    if (s.value !== undefined) T.progress = s.value; // the map modules (ringmap.js ...) pause without a number
    if (performance.now() >= until) return false;
  }
}

// the track is needed now (a race): built at once if it is not, and it counts as just used
export function ensureTrack(T) { useTrack(T); stepTrack(T, Infinity); return T; }

// tracks that are used last are the ones that keep their data
export function useTrack(T) { T.used = ++clock; }

function finishTrack(T, data) {
  Object.assign(T, data); T.built = true; T.job = null; T.progress = 1;
  T.preview = makePreview(T); T.shape = null;
  trimTracks();
}

// let go of the heavy data of all but the KEEP most recently used tracks; the track of the current race (G.T) always stays
export function trimTracks() {
  const cur = TRACKS.includes(G.T) && G.T.built, built = TRACKS.filter(T => T.built && T !== G.T).sort((a, b) => b.used - a.used);
  for (const T of built.slice(cur ? KEEP - 1 : KEEP)) releaseTrack(T);
}

function releaseTrack(T) { for (const k of Object.keys(T)) if (!LIGHT.has(k)) delete T[k]; T.built = false; }

// the menu picture of a track: the whole map at screen size (VW x VH), smoothed once (no pixel noise when it is shrunk)
// where the map goes in the 480 x 270 picture: all of it, with a margin at the sides when the map is not 16:9 (the tall ice track)
function previewBox(T) {
  const s = Math.min(VW / T.W, VH / T.H), w = Math.round(T.W * s), h = Math.round(T.H * s);
  return [(VW - w) >> 1, (VH - h) >> 1, w, h];
}

function makePreview(T) {
  const c = mk(VW, VH), g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const [ox, oy, w, h] = previewBox(T);
  if (w < VW || h < VH) { g.fillStyle = T.th.grass[0]; g.fillRect(0, 0, VW, VH); }
  g.drawImage(T.base, 0, 0, T.W, T.H, ox, oy, w, h); g.drawImage(T.top, 0, 0, T.W, T.H, ox, oy, w, h);
  return c;
}

// what the menus show of a track: its preview, or while it is not built yet its ground colour and the shape of the road
export function trackPicture(T) {
  if (T.preview) return T.preview;
  if (!T.shape) {
    const c = mk(VW, VH), g = c.getContext('2d'), th = T.th, { path } = centreLine(T.def), [ox, oy, w] = previewBox(T), s = w / T.W;
    g.fillStyle = th.grass[0]; g.fillRect(0, 0, VW, VH);
    g.lineJoin = 'round'; g.beginPath(); path.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, ox + p.x * s, oy + p.y * s)); g.closePath();
    g.strokeStyle = th.trackEdge; g.lineWidth = (HALF + 2) * 2 * s; g.stroke();
    g.strokeStyle = th.track[0]; g.lineWidth = (HALF - 2) * 2 * s; g.stroke();
    T.shape = c;
  }
  return T.shape;
}

// the tyre tracks and mud splashes of the race: a tiled layer as big as the world (layer.js; sized per race in race.js resetWorld)
export const tctx = new TiledLayer(WW, WH);
