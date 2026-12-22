// A seeded generator, so a race can be replayed exactly: the crates, the odds and the rivals all
// draw from it, and nothing else in the game ever asks the platform for a random number.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x2f6b1d;
  return {
    next() {
      // mulberry32: small, fast, and the same everywhere.
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(lo, hi) {
      return lo + (hi - lo) * this.next();
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length) % list.length];
    },
    chance(p) {
      return this.next() < p;
    },
    reseed(seedAgain) {
      state = (seedAgain >>> 0) || 0x2f6b1d;
    },
  };
}
