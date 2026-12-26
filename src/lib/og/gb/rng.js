/**
 * Seeded pseudo-random number generation.
 *
 * Every image the app produces is a pure function of its seed, so the same
 * seed always renders the exact same background — at any resolution.
 */

/** Hash an arbitrary string into a well-mixed 32-bit integer. */
export function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

/** Small, fast, well-distributed 32-bit PRNG. */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.seed = String(seed);
    this._next = mulberry32(hashSeed(this.seed));
  }

  /** Float in [0, 1). */
  float() {
    return this._next();
  }

  /** Float in [min, max). */
  range(min, max) {
    return min + this._next() * (max - min);
  }

  /** Integer in [min, max]. */
  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }

  /** True with probability p. */
  chance(p) {
    return this._next() < p;
  }

  pick(list) {
    return list[Math.floor(this._next() * list.length)];
  }

  /** Roughly normal distribution around 0 with the given deviation. */
  gauss(deviation = 1) {
    const u = 1 - this._next();
    const v = this._next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * deviation;
  }

  shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this._next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}

const SEED_WORDS = [
  'acid', 'amber', 'basalt', 'chrome', 'cobalt', 'drift', 'ember', 'flux',
  'glitch', 'gravel', 'haze', 'helix', 'ion', 'jetty', 'kelp', 'lumen',
  'magma', 'mesa', 'neon', 'nimbus', 'onyx', 'oxide', 'prism', 'quartz',
  'ripple', 'rust', 'signal', 'slate', 'static', 'tide', 'umber', 'vapor',
  'void', 'warp', 'xenon', 'yield', 'zinc',
];

/** A short, pronounceable, shareable seed such as "neon-warp-8412". */
export function randomSeed() {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const n = Math.floor(Math.random() * 9000) + 1000;
  return `${pick(SEED_WORDS)}-${pick(SEED_WORDS)}-${n}`;
}
