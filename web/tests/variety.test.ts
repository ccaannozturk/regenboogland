import { beforeEach, describe, expect, it } from 'vitest';
import { content } from '../src/core/content';
import { makeRng } from '../src/core/rng';
import { conflicts, makeOptions, nonRepeating, pickDistractors, pickFresh, pickGraphemeDistractors, resetSession, soundAlike, wordSoundKey } from '../src/core/variety';
import type { Word } from '../src/core/types';
import { freshWorld } from './helpers';

describe('variety', () => {
  beforeEach(async () => { await freshWorld(); });

  it('pickFresh never repeats a word in the same form until all were used', () => {
    const r = makeRng(3);
    const ws = content.words().slice(0, 8);
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) { const w = pickFresh(ws, 'form-a', (x) => x.w, r); expect(seen.has(w.w)).toBe(false); seen.add(w.w); }
    expect(seen.size).toBe(8);
    // another form is independent
    const again = pickFresh(ws, 'form-b', (x) => x.w, r);
    expect(ws).toContain(again);
    resetSession();
  });
  it('nonRepeating never gives the same item twice in a row', () => {
    const next = nonRepeating(['a', 'b', 'c'], makeRng(9));
    let last = '';
    for (let i = 0; i < 100; i++) { const v = next(); expect(v).not.toBe(last); last = v; }
  });
  it('treats ei/ij and au/ou as the same sound, and same picture as a conflict', () => {
    expect(soundAlike('ei', 'ij')).toBe(true);
    expect(soundAlike('au', 'ou')).toBe(true);
    expect(soundAlike('aa', 'ee')).toBe(false);
    const a: Word = { w: 'eis', g: ['ei', 's'], syl: ['eis'], pic: 'a', theme: [], group: 6 };
    const b: Word = { w: 'ijs', g: ['ij', 's'], syl: ['ijs'], pic: 'b', theme: [], group: 3 };
    const c: Word = { w: 'kat', g: ['k', 'a', 't'], syl: ['kat'], pic: 'a', theme: [], group: 4 };
    expect(wordSoundKey(a)).toBe(wordSoundKey(b));
    expect(conflicts(a, b)).toBe(true);
    expect(conflicts(a, c)).toBe(true); // same picture
  });
  it('distractors never conflict with the target or each other, for every strategy', () => {
    const r = makeRng(11);
    const words = content.words();
    for (const strat of ['sound', 'look', 'theme', 'random'] as const) {
      for (const t of words) {
        const d = pickDistractors(t, words, 4, strat, r);
        expect(d.length).toBe(4);
        for (const x of d) expect(conflicts(t, x)).toBe(false);
        for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) expect(conflicts(d[i], d[j])).toBe(false);
      }
    }
  });
  it('sound strategy prefers words that start or rhyme alike', () => {
    const r = makeRng(2);
    const words = content.words();
    const t = words.find((w) => w.w === 'kat') as Word;
    let alike = 0, total = 0;
    for (let i = 0; i < 30; i++) for (const d of pickDistractors(t, words, 3, 'sound', r)) { total++; if (d.g[0] === t.g[0] || d.rhyme === t.rhyme || d.g[d.g.length - 1] === t.g[2]) alike++; }
    expect(alike / total).toBeGreaterThan(0.6);
  });
  it('theme strategy prefers the same theme', () => {
    const r = makeRng(4);
    const words = content.words();
    const t = words.find((w) => w.w === 'hond') as Word;
    let same = 0, total = 0;
    for (let i = 0; i < 30; i++) for (const d of pickDistractors(t, words, 3, 'theme', r)) { total++; if (d.theme.some((x) => t.theme.indexOf(x) >= 0)) same++; }
    expect(same / total).toBeGreaterThan(0.6);
  });
  it('grapheme distractors skip sound-alikes for hear tasks and use look-alikes for look', () => {
    const r = makeRng(6);
    const pool = ['ei', 'ij', 'au', 'ou', 'b', 'd', 'p', 'q', 'aa'];
    for (let i = 0; i < 40; i++) {
      const d = pickGraphemeDistractors('ei', pool, 4, 'random', r);
      expect(d).not.toContain('ij');
      expect(d).not.toContain('ei');
      const d2 = pickGraphemeDistractors('au', pool, 4, 'random', r);
      expect(d2).not.toContain('ou');
    }
    expect(pickGraphemeDistractors('b', pool, 1, 'look', r)).toEqual(['d']);
  });
  it('makeOptions shuffles and marks the right one', () => {
    const r = makeRng(8);
    let firstRight = 0;
    for (let i = 0; i < 60; i++) { const o = makeOptions('x', ['y', 'z'], r, (s) => s); expect(o.filter((q) => q.right).length).toBe(1); if (o[0].right) firstRight++; }
    expect(firstRight).toBeGreaterThan(5);
    expect(firstRight).toBeLessThan(45);
  });
});
