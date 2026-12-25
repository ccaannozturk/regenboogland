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
  it('segments all lowercase letter pairs and multi-stroke words cleanly', () => {
    const layout = (word: string): { polys: Pt[][]; counts: number[] } => {
      const polys: Pt[][] = [];
      const counts: number[] = [];
      let x = 8;
      for (const ch of word) {
        const g = STROKES.glyphs[ch];
        counts.push(g.strokes.length);
        for (const s of g.strokes) {
          const pts = s.p || [s.dot as Pt, s.dot as Pt];
          polys.push(pts.map((p) => [p[0] + x, p[1]] as Pt));
        }
        x += g.adv - 2;
      }
      return { polys, counts };
    };
    const badPairs: string[] = [];
    for (const a of LOWER) for (const b of LOWER) {
      const { polys, counts } = layout(a + b);
      const got = segment(polys, 2).map((p) => p.length);
      if (got.length !== 2 || got[0] !== counts[0] || got[1] !== counts[1]) badPairs.push(a + b);
    }
    expect(badPairs.join(' ')).toBe('');
    for (const word of ['aap', 'maan', 'kip', 'dak', 'ui', 'kikker']) {
      const { polys, counts } = layout(word);
      const parts = segment(polys, word.length);
      expect(parts.map((p) => p.length), word).toEqual(counts);
      for (let i = 0; i < word.length; i++) expect(isRight(rank(parts[i], STROKES.glyphs, LOWER), word[i]), word + '[' + i + ']').toBe(true);
    }
  });
});
