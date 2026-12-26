import { G, PREFS } from './g.js';
import { getItem, setItem } from './save.js';
import { CAR_DEFS } from './cars.js';
import { standings } from './rank.js';
import { TRACKS } from './tracks.js';

// ---------- cups: a Grand Prix is one cup (a short series of races). The first win of a cup unlocks its reward car ----------
// tracks: names of the TRACKS in racing order. A cup without tracks is not built yet and cannot be started.
// all: n = every track of the cups 1..n in a row (Supercup, Superdupercup). custom: the tracks are chosen by the player.
// unlock: a cup that has to be earned first (the kids mode opens everything).
// (see Obsidian/Mudracer/Strecken.md for the planned cups)

export const CUPS = [
  { n: 1, name: 'BRONZE', tracks: ['WIESE', 'WALD', 'STRAND'] },
  { n: 2, name: 'SILBER', tracks: ['ZUG', 'BAUSTELLE', 'GARTEN'] },
  { n: 3, name: 'GOLD', tracks: ['RENNSTRECKE', 'WUESTE', 'EIS'] },
  { n: 4, name: 'PLATIN', tracks: ['VULKAN', 'DSCHUNGEL', 'WELTALL'] },
  { n: 5, name: 'FANTASY', tracks: ['SUESS', 'SPIELZIMMER', 'REGENBOGEN'] },
  { n: 6, name: 'SUPER', label: 'SUPERCUP', all: 4, unlock: () => [1, 2, 3, 4].every(n => PREFS.cupsWon.includes(n)), need: 'GEWINNE CUP 1 BIS 4' },
  { n: 7, name: 'SUPERDUPER', label: 'SUPERDUPER', all: 5, unlock: () => PREFS.cupsWon.includes(5), need: 'GEWINNE CUP 5 (FANTASY)' },
  { n: 8, name: 'CUSTOM', label: 'CUSTOM CUP', custom: true },
];

export const cupLabel = cup => cup.label || 'CUP ' + cup.n;
export const cupLocked = cup => !PREFS.kids && !!cup.unlock && !cup.unlock();
export const cupTrackIdx = cup => {
  if (cup.custom) return PREFS.custom.tracks.slice();
  const names = cup.all ? CUPS.filter(c => c.n <= cup.all).flatMap(c => c.tracks) : cup.tracks;
  return names.map(name => TRACKS.findIndex(t => t.name === name));
};
export const cupReady = cup => cup.custom || cupTrackIdx(cup).length > 0;
export const cupReward = cup => CAR_DEFS.find(d => d.cup === cup.n);
export const cupWon = cup => PREFS.cupsWon.includes(cup.n);

export function markCupWon(cup) {
  if (cupWon(cup)) return false;
  PREFS.cupsWon.push(cup.n);
  try { setItem('mudracer-cups', JSON.stringify(PREFS.cupsWon)); } catch (e) {}
  return true;
}

// ----- the custom cup: which tracks (in order, a track may come more than once) and how many opponents -----
// It is put together for the moment and not kept: every time the custom cup is chosen it starts empty. (Old games kept it under
// 'mudracer-custom'; that key is no longer read and never written, see ANALYSE.md T17.)

export const CUSTOM_MAX = 12;
export function resetCustom() { PREFS.custom = { tracks: [], count: 5 }; }
resetCustom();

// ----- best final place and trophies of one car in one cup, per difficulty (0 LEICHT, 1 MITTEL, 2 SCHWER) -----
// Saves from before the difficulties have no level in the key: those races were LEICHT (same opponents), a win there is the LEICHT trophy.

const placeKey = (cup, def, d) => 'mudracer-gp-' + cup.n + (d ? '-d' + d : '') + '-' + def.id;

export function loadBestPlace(cup, def, d) {
  try { const v = parseInt(getItem(placeKey(cup, def, d)), 10); return v >= 1 ? v : 0; } catch (e) { return 0; }
}

// false: it could not be saved (storage full or blocked)
export function saveBestPlace(cup, def, place, d) {
  const old = loadBestPlace(cup, def, d);
  return !old || place < old ? setItem(placeKey(cup, def, d), String(place)) : true;
}

// The end of a cup: the final table, the trophy and the new car, saved at once. Called when the last race is over (race.js finishRace),
// so whoever leaves before the award ceremony keeps everything; the ceremony only shows it.
// The custom cup has no trophies and unlocks nothing; the kids mode wins trophies (LEICHT) but does not unlock cars for the normal game.
// trophy: the difficulty when the place is better than the best one so far (a new cup in gold, silver or bronze, or a new ribbon)
export function awardCup() {
  const gp = G.gp; if (gp.award) return gp.award;
  const sorted = standings(), won = sorted[0].me, cup = gp.cup, d = gp.diff, mine = sorted.find(e => e.me), place = sorted.indexOf(mine) + 1;
  let newCar = null, trophy = -1, saved = true;
  if (!cup.custom) {
    const old = loadBestPlace(cup, mine.def, d);
    if (!old || place < old) trophy = d;
    saved = saveBestPlace(cup, mine.def, place, d);
    if (won && !PREFS.kids && markCupWon(cup)) newCar = cupReward(cup) || null;
  }
  gp.award = { sorted, won, newCar, trophy, diff: d, place, def: mine.def, saved };
  return gp.award;
}

// a trophy is the cup won (first place in the final standings) on that difficulty
export const hasTrophy = (cup, def, d) => loadBestPlace(cup, def, d) === 1;
export const trophies = (cup, def) => [0, 1, 2].map(d => hasTrophy(cup, def, d));
// the best final place per difficulty (0 = not raced yet): 1-3 a gold, silver or bronze cup, from 4 on a ribbon
export const places = (cup, def) => [0, 1, 2].map(d => loadBestPlace(cup, def, d));
