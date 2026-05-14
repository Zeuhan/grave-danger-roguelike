// Tiny seeded RNG (mulberry32). Reproducible runs given a seed.

export interface Rng {
  next(): number;
  int(maxExclusive: number): number;
  pick<T>(arr: readonly T[]): T;
  sample<T>(arr: readonly T[], n: number): T[];
  shuffle<T>(arr: readonly T[]): T[];
  weighted<T>(items: readonly T[], weight: (t: T) => number): T;
}

export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    int(maxExclusive) {
      return Math.floor(next() * maxExclusive);
    },
    pick(arr) {
      if (arr.length === 0) throw new Error("pick from empty array");
      return arr[Math.floor(next() * arr.length)];
    },
    sample(arr, n) {
      const copy = arr.slice();
      const out: typeof copy = [];
      const k = Math.min(n, copy.length);
      for (let i = 0; i < k; i++) {
        const idx = Math.floor(next() * copy.length);
        out.push(copy.splice(idx, 1)[0]);
      }
      return out;
    },
    shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    weighted(items, weight) {
      const weights = items.map(weight);
      const total = weights.reduce((a, b) => a + b, 0);
      if (total <= 0) return items[Math.floor(next() * items.length)];
      let r = next() * total;
      for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    },
  };
}

export function timeSeed(): number {
  return (Date.now() & 0xffffffff) >>> 0;
}
