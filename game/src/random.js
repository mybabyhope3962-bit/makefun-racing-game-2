// A tiny seeded random generator (mulberry32). The race, the decorations and
// the staged screenshot scenes all draw from one seed, so a given seed always
// builds the same mesa and the same race.

export function makeRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random number in [min, max) from a makeRandom stream. */
export function between(random, min, max) {
  return min + random() * (max - min);
}

/** Random integer in [min, max] inclusive from a makeRandom stream. */
export function betweenInt(random, min, max) {
  return Math.floor(between(random, min, max + 1));
}
