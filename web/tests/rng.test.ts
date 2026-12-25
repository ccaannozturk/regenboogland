import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/rng';

describe('rng', () => {
  it('is repeatable with a seed and differs between seeds', () => {
    const a = makeRng(1), b = makeRng(1), c = makeRng(2);
    const sa = [a.next(), a.next(), a.next()], sb = [b.next(), b.next(), b.next()];
    expect(sa).toEqual(sb);
    expect(c.next()).not.toBe(sa[0]);
  });
  it('int, range, shuffle behave', () => {
    const r = makeRng(5);
    for (let i = 0; i < 200; i++) { const v = r.int(7); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(7); }
    for (let i = 0; i < 200; i++) { const v = r.range(3, 5); expect(v >= 3 && v <= 5).toBe(true); }
    const s = r.shuffle([1, 2, 3, 4, 5, 6]);
    expect(s.slice().sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
