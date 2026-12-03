// A small seeded random number generator (mulberry32): the same seed always gives the same race
export function makeRng(seed) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    // a bell-shaped number around 0 (sum of uniforms), roughly -1..1
    gauss: () => (next() + next() + next() - 1.5) / 1.5,
    get state() {
      return a
    },
  }
}
export const newSeed = () => Math.floor(Math.random() * 2 ** 31)
