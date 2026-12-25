import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/rng';
import { isRight, rank, segment, strokePolys } from '../src/islands/writing/recognise';
import type { Pt } from '../src/islands/writing/engine';
import { jitterStroke, KEYS, STROKES } from './writing.helpers';

const LOWER = KEYS.filter((k) => /[a-z]/.test(k));
function written(key: string, seed: number, scale = 1): Pt[][] {
  const r = makeRng(seed);
  return STROKES.glyphs[key].strokes.map((s) => jitterStroke(s, r, 5, 2, 4).map((p) => [p[0] * scale + (scale - 1) * 0, 100 + (p[1] - 100) * scale] as Pt));
}

describe('recogniser', { timeout: 120000 }, () => {
  it('knows jittered lowercase letters among all lowercase letters', () => {
    let ok = 0, n = 0; const bad: string[] = [];
    for (const k of LOWER) for (let i = 0; i < 4; i++) {
      n++;
      const rk = rank(written(k, i * 13 + 1, [0.9, 1, 1.1][i % 3]), STROKES.glyphs, LOWER);
      if (isRight(rk, k)) ok++; else bad.push(k + '>' + rk[0].key);
    }
    expect(ok / n, bad.join(' ')).toBeGreaterThanOrEqual(0.9);
  });
  it('rarely accepts a wrong letter as right', () => {
    let wrong = 0, n = 0;
    for (const k of LOWER) {
      const rk = rank(written(k, 5), STROKES.glyphs, LOWER); // one ranking per letter, asked against every other target
      for (const t of LOWER) { if (k === t) continue; n++; if (isRight(rk, t)) wrong++; }
    }
    expect(wrong / n).toBeLessThan(0.01);
  });
  it('does not accept a scribble', () => {
    const r = makeRng(3);
    const pts: Pt[] = []; for (let i = 0; i < 80; i++) pts.push([r.next() * 60, 20 + r.next() * 100]);
    expect(isRight(rank([pts], STROKES.glyphs, LOWER), 'a')).toBe(false);
  });
  it('reads two letters written side by side', () => {
    const a = written('a', 1), e = written('e', 2).map((s) => s.map((p) => [p[0] + 70, p[1]] as Pt));
    const parts = segment(a.concat(e), 2);
    expect(parts.length).toBe(2);
    expect(rank(parts[0], STROKES.glyphs, LOWER)[0].key).toBe('a');
    expect(rank(parts[1], STROKES.glyphs, LOWER)[0].key).toBe('e');
    void strokePolys;
  });
});
