/** Seedable random numbers (mulberry32). Same seed gives same sequence; used by tests and ?seed=1. */
export interface Rng {
  next(): number;
  int(n: number): number;
  range(a: number, b: number): number;
  pick<T>(a: readonly T[]): T;
  shuffle<T>(a: readonly T[]): T[];
  chance(p: number): boolean;
}

export function makeRng(seed?: number): Rng {
  let s = (seed === undefined ? (Math.random() * 4294967296) : seed) >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number): number => Math.floor(next() * n);
  return {
    next,
    int,
    range: (a, b) => a + int(b - a + 1),
    pick: <T>(a: readonly T[]): T => a[int(a.length)],
    shuffle: <T>(a: readonly T[]): T[] => {
      const r = a.slice();
      for (let i = r.length - 1; i > 0; i--) {
        const j = int(i + 1);
        const t = r[i]; r[i] = r[j]; r[j] = t;
      }
      return r;
    },
    chance: (p) => next() < p,
  };
}

/** The rng the whole app shares; seeded by ?seed=N, otherwise random. */
let shared: Rng = makeRng();
export function rng(): Rng { return shared; }
export function seedShared(seed: number | undefined): void { shared = makeRng(seed); }
