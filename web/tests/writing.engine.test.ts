import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/rng';
import { cfgForLevel, runTrace, Tracer } from '../src/islands/writing/engine';
import type { Pt } from '../src/islands/writing/engine';
import { goodTrace, KEYS, scribble, STROKES } from './writing.helpers';

describe('strokes.json', () => {
  it('has 62 glyphs with strokes', () => {
    expect(KEYS.length).toBe(62);
    for (const k of KEYS) {
      const g = STROKES.glyphs[k];
      expect(g.strokes.length, k).toBeGreaterThan(0);
      for (const s of g.strokes) { if (s.p) expect(s.p.length, k).toBeGreaterThan(5); else expect(s.dot, k).toBeTruthy(); }
    }
  });
});

describe('tracing engine', () => {
  it('accepts jittered good traces, 97 percent or more, every glyph, every level', () => {
    for (const level of [1, 2, 3, 4]) {
      const cfg = cfgForLevel(level);
      let bad: string[] = [];
      let n = 0;
      for (const k of KEYS) {
        for (let i = 0; i < 25; i++) {
          const r = makeRng(level * 100000 + i * 997 + k.charCodeAt(0));
          const tr = goodTrace(STROKES.glyphs[k], r, cfg.tol * 0.45, cfg.startTol * 0.5, i % 4 === 3);
          const res = runTrace(STROKES.glyphs[k].strokes, tr, cfg);
          n++;
          if (!res.done) bad.push(k);
        }
      }
      const rate = 1 - bad.length / n;
      expect(rate, 'level ' + level + ' failed: ' + Array.from(new Set(bad)).join('')).toBeGreaterThanOrEqual(0.97);
      // and every single glyph at 90% or better
      for (const k of KEYS) expect(bad.filter((x) => x === k).length, 'glyph ' + k + ' level ' + level).toBeLessThanOrEqual(2);
    }
  });

  it('refuses scribbles', () => {
    const cfg = cfgForLevel(3);
    let accepted = 0, n = 0;
    for (const k of KEYS) for (let i = 0; i < 10; i++) {
      n++;
      if (runTrace(STROKES.glyphs[k].strokes, scribble(STROKES.glyphs[k], makeRng(i * 31 + k.charCodeAt(0))), cfg).done) accepted++;
    }
    expect(accepted, 'scribbles accepted of ' + n).toBe(0);
  });

  it('refuses reversed strokes', () => {
    const cfg = cfgForLevel(3);
    const bad: string[] = [];
    for (const k of KEYS) {
      const g = STROKES.glyphs[k];
      if (g.strokes.every((s) => s.dot)) continue;
      const tr = goodTrace(g, makeRng(5), 3, 3).map((l) => l.slice().reverse());
      if (runTrace(g.strokes, tr, cfg).done) bad.push(k);
    }
    expect(bad.join(' ')).toBe('');
  });

  it('refuses the wrong stroke order', () => {
    const cfg = cfgForLevel(3);
    const bad: string[] = [];
    for (const k of KEYS) {
      const g = STROKES.glyphs[k];
      if (g.strokes.length < 2) continue;
      const tr = goodTrace(g, makeRng(7), 3, 3).reverse();
      if (runTrace(g.strokes, tr, cfg).done) bad.push(k);
    }
    expect(bad.join(' ')).toBe('');
  });

  it('refuses a different letter', () => {
    const cfg = cfgForLevel(3);
    const same = ['lI', 'Il', 'vV', 'xX', 'zZ'];
    const accepted: string[] = [];
    let pairs = 0;
    for (const target of KEYS) for (const drawn of KEYS) {
      if (target === drawn) continue;
      pairs++;
      const tr = goodTrace(STROKES.glyphs[drawn], makeRng(3), 3, 3);
      // accepted = the target is complete and she did not draw more strokes than the target has
      if (STROKES.glyphs[drawn].strokes.length === STROKES.glyphs[target].strokes.length && runTrace(STROKES.glyphs[target].strokes, tr, cfg).done && same.indexOf(drawn + target) < 0) accepted.push(drawn + '>' + target);
    }
    expect(pairs).toBe(62 * 61);
    // strokes that sit inside each other's tolerance corridor (like 2 and 1) cannot all be told apart by a tracer; with a guide on screen that
    // is harmless (the recogniser handles free writing). The confusable letters children really mix up must be refused:
    const critical = ['bd', 'db', 'pq', 'qp', 'bp', 'pb', 'dq', 'qd', 'nu', 'un', 'mn', 'nm', 'hn', 'nh', '69', '96', '25', '52', '38', '83', '17', 'ae', 'ea', 'ao', 'oa', 'ec', 'ce', 'sz', 'zs', 'kh', 'hk', 'li', 'il', 'vw', 'wv', 'ft', 'tf', 'gq', 'qg', 'rn', 'ou', 'uo', 'uv', 'vu', 'yv'];
    for (const c of critical) expect(accepted.indexOf(c[0] + '>' + c[1]), c).toBe(-1);
    expect(accepted.length / pairs, accepted.join(' ')).toBeLessThan(0.015);
  });

  it('lets her lift the finger and continue where she stopped', () => {
    const g = STROKES.glyphs.n;
    const cfg = cfgForLevel(2);
    const t = new Tracer(g.strokes, cfg);
    const s1 = t.prep[0];
    t.pointerDown(s1.start);
    for (let a = 4; a < s1.len * 0.5; a += 4) { const q = s1.pts[Math.round(a / 2)]; t.pointerMove(q); }
    expect(t.pointerUp().t).toBe('lift');
    const mid = s1.pts[Math.round(s1.len * 0.5 / 2)];
    expect(t.pointerDown(mid).t).toBe('progress');
  });

  it('forgives a small slip', () => {
    const g = STROKES.glyphs.l;
    const cfg = cfgForLevel(2);
    const t = new Tracer(g.strokes, cfg);
    t.pointerDown([6, 16]);
    let miss = false;
    for (let y = 20; y <= 100; y += 4) {
      const p: Pt = [6 + (y >= 40 && y <= 64 ? 22 * Math.sin(((y - 40) / 24) * Math.PI) : 0), y]; // a short wobble to the right, 22 units at most
      const e = t.pointerMove(p);
      if (e.t === 'off' || e.t === 'scribble' || e.t === 'reversed') miss = true;
    }
    t.pointerUp();
    expect(miss).toBe(false);
    expect(t.done).toBe(true);
  });

  it('gives a soft hint, no miss, when she starts at the wrong place or stroke', () => {
    const g = STROKES.glyphs.x;
    const t = new Tracer(g.strokes, cfgForLevel(2));
    expect(t.pointerDown([40, 100]).t).toBe('badstart');
    t.pointerUp();
    const e = t.pointerDown(g.strokes[1].p![0]);
    expect(e.t).toBe('wrongorder');
  });
});
