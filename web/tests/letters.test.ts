import { beforeEach, describe, expect, it } from 'vitest';
import { content } from '../src/core/content';
import { setEnv } from '../src/core/env';
import { getProgress } from '../src/core/progress';
import { store } from '../src/core/store';
import { makeRng } from '../src/core/rng';
import { pickFresh, resetSession, soundKey } from '../src/core/variety';
import { genBalloons, genBaskets, genBigSmall, genInword, genMeet, genMemory, genMonster, knownLetters } from '../src/islands/letters/gen';
import { confusable, endKey, fam, hasSoundAnywhere, pickLetter, startKey, startOk, wordsAt } from '../src/islands/letters/kit';
import type { GenCtx } from '../src/islands/letters/kit';
import { makeSoundhunt } from '../src/islands/letters/soundhunt';
import { grItem } from '../src/core/lexicon';
import { recordResult } from '../src/core/mastery';
import type { MakeCtx, RoundItem } from '../src/ui/useRound';
import type { Word } from '../src/core/types';
import { freshWorld } from './helpers';
import { games } from '../src/islands/letters';

const GROUPS: (number | 'all')[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 'all'];
const N = 14;

function setup(group: number | 'all'): void {
  setEnv({ openAll: group === 'all' });
  store.data.openedGroups = group === 'all' ? [] : Array.from({ length: group + 1 }, (_, i) => i);
}
function ctxFor(seed: number, level: number, index: number, focus?: string): GenCtx {
  const rng = makeRng(seed);
  return { rng, level, index, total: 6, fresh: (c, f, id) => pickFresh(c, f, id, rng), focus: () => focus };
}
function each(levels: number, fn: (p: ReturnType<typeof getProgress>, ctx: GenCtx, g: number | 'all', level: number) => void): number {
  let n = 0;
  for (const g of GROUPS) {
    setup(g);
    const p = getProgress();
    for (let level = 1; level <= levels; level++) {
      resetSession();
      for (let i = 0; i < N; i++) { fn(p, ctxFor(1000 * level + i + 7, level, i % 4), g, level); n++; }
    }
  }
  return n;
}
const noPairConfusable = (ws: Word[]): boolean => ws.every((a, i) => ws.every((b, j) => i === j || !confusable(a, b)));

describe('letters generators', () => {
  beforeEach(async () => { await freshWorld(false); setEnv({ openAll: false }); });

  it('real content is loaded', () => { expect(content.words().length).toBeGreaterThan(600); });

  it('every grapheme that has words has enough reliable examples to meet', () => {
    const miss: string[] = [];
    for (const gr of content.curriculum().groups.flatMap((x) => x.graphemes)) {
      const n = wordsAt(gr, 'start').length + wordsAt(gr, 'mid').length + wordsAt(gr, 'end').length;
      if (n < 3) miss.push(gr + ':' + n);
    }
    // letters without any reliable example word (q, ...) still work: meet shows the friend and the find step only
    expect(miss.length).toBeLessThanOrEqual(3);
  });

  it('meet', () => {
    const n = each(2, (p, ctx) => {
      const q = genMeet(p, ctx);
      expect(q.words.length).toBeLessThanOrEqual(6);
      expect(noPairConfusable(q.words)).toBe(true);
      q.words.forEach((w, i) => expect(wordsAt(q.g, q.positions[i]).indexOf(w)).toBeGreaterThanOrEqual(0));
      expect(q.tiles.filter((t) => t === q.g).length).toBe(1);
      for (const t of q.tiles) if (t !== q.g) expect(soundKey(t)).not.toBe(soundKey(q.g));
      expect(new Set(q.tiles).size).toBe(q.tiles.length);
      expect(p.graphemes()).toContain(q.g);
    });
    expect(n).toBeGreaterThan(200);
  });

  it('balloons', () => {
    const n = each(3, (p, ctx) => {
      const q = genBalloons(p, ctx);
      const rights = q.balloons.filter((b) => b.right);
      expect(rights.length).toBeGreaterThanOrEqual(3);
      expect(q.balloons.length).toBeLessThanOrEqual(8);
      for (const b of q.balloons) {
        if (b.right) expect(b.g).toBe(q.g);
        else { expect(soundKey(b.g)).not.toBe(soundKey(q.g)); expect(b.g).not.toBe(q.g); expect(b.text.toLowerCase()).not.toBe(q.g); }
        expect(b.text.toLowerCase()).toBe(b.g);
      }
      expect(new Set(q.balloons.map((b) => b.key)).size).toBe(q.balloons.length);
    });
    expect(n).toBeGreaterThan(300);
  });

  it('memory: every card has exactly one partner', () => {
    const sem = (c: { kind: string; text?: string; pic?: string }): string => {
      if (c.kind === 'pic') { const w = content.words().find((x) => x.pic === c.pic) as Word; return fam(startKey(w) as string); }
      return fam((c.text as string).toLowerCase() === (c.text as string) ? (c.text as string) : (c.text as string).toLowerCase());
    };
    const n = each(5, (p, ctx, _g, level) => {
      const q = genMemory(p, ctx);
      expect(q.pairs).toBeGreaterThanOrEqual(3);
      expect(q.pairs).toBeLessThanOrEqual(8);
      if (level >= 4 && p.graphemes().length >= 8) expect(q.pairs).toBeGreaterThanOrEqual(6);
      const ids = new Set(q.cards.map((c) => c.id));
      expect(ids.size).toBe(q.cards.length);
      for (const c of q.cards) {
        const partners = q.cards.filter((o) => o !== c && sem(o) === sem(c));
        expect(partners.length).toBe(1);
        expect(partners[0].pair).toBe(c.pair);
      }
      expect(noPairConfusable(q.cards.filter((c) => c.kind === 'pic').map((c) => content.words().find((w) => w.pic === c.pic) as Word))).toBe(true);
    });
    expect(n).toBeGreaterThan(500);
  });

  it('baskets', () => {
    const n = each(5, (p, ctx) => {
      const q = genBaskets(p, ctx);
      expect(q.baskets.length).toBeGreaterThanOrEqual(2);
      expect(q.baskets.length).toBeLessThanOrEqual(4);
      expect(new Set(q.baskets.map((b) => fam(b, q.pos))).size).toBe(q.baskets.length);
      expect(noPairConfusable(q.items.map((i) => i.word))).toBe(true);
      for (const b of q.baskets) expect(q.items.some((i) => i.basket === b)).toBe(true);
      for (const it of q.items) {
        const k = q.pos === 'start' ? startKey(it.word) : q.pos === 'end' ? endKey(it.word) : it.basket;
        if (q.pos !== 'mid') {
          expect(k).toBe(fam(it.basket, q.pos));
          for (const b of q.baskets) if (b !== it.basket) expect(k).not.toBe(fam(b, q.pos));
        } else {
          expect(it.word.g.filter((x) => ['a', 'e', 'i', 'o', 'u', 'aa', 'ee', 'oo', 'uu', 'ie', 'oe', 'eu', 'ui', 'ij', 'ei', 'au', 'ou', 'y'].indexOf(x) >= 0)).toEqual([it.basket]);
        }
      }
    });
    expect(n).toBeGreaterThan(500);
  });

  it('monster', () => {
    const n = each(3, (p, ctx, _g, level) => {
      const q = genMonster(p, ctx);
      const eat = q.items.filter((i) => i.eat);
      if (eat.length < 3) console.log('MON', level, q.g, q.mode, JSON.stringify(q.items.map((i) => i.id + (i.eat ? '+' : ''))), p.graphemes().join(','));
      expect(eat.length).toBeGreaterThanOrEqual(3);
      expect(q.items.length).toBeLessThanOrEqual(8);
      expect(noPairConfusable(q.items.map((i) => i.word))).toBe(true);
      for (const it of q.items) {
        if (it.eat) {
          if (q.mode === 'start') expect(it.word.g[0]).toBe(q.g);
          if (q.mode === 'end') expect(it.word.g[it.word.g.length - 1]).toBe(q.g);
          if (q.mode === 'has') expect(it.word.g.indexOf(q.g)).toBeGreaterThanOrEqual(0);
        } else {
          if (q.mode === 'start') { expect(startKey(it.word)).not.toBeNull(); expect(startKey(it.word)).not.toBe(fam(q.g, 'start')); }
          if (q.mode === 'end') { expect(endKey(it.word)).not.toBeNull(); expect(endKey(it.word)).not.toBe(fam(q.g, 'end')); }
          if (q.mode === 'has' || level === 1) expect(hasSoundAnywhere(it.word, q.g)).toBe(false);
          if (q.mode === 'has') expect(it.word.g.indexOf(q.g)).toBeLessThan(0);
        }
      }
    });
    expect(n).toBeGreaterThan(300);
  });

  it('inword: only open graphemes, exact positions, look-alikes at level 3+', () => {
    const n = each(4, (p, ctx, g, level) => {
      const q = genInword(p, ctx);
      if (g !== 0) { expect(p.canUseWord(q.word)).toBe(true); expect(p.graphemes()).toContain(q.target); }
      const right = q.tiles.filter((t) => t.right);
      expect(right.length).toBeGreaterThanOrEqual(1);
      expect(q.tiles.map((t) => t.g).join('')).toBe(q.word.w);
      for (const t of q.tiles) expect(t.right).toBe(t.g === q.target);
      // the letters of the word that are NOT the target never contain the target as a letter (no hidden 'a' in 'aa')
      const phys = (q.word.w.split(q.target).length - 1);
      if (g !== 0) expect(phys).toBe(right.length);
      if (level >= 3 && q.look) expect(q.word.g).toContain(q.look);
    });
    expect(n).toBeGreaterThan(300);
  });

  it('bigsmall: only known letters, one capital each', () => {
    const n = each(3, (p, ctx) => {
      const q = genBigSmall(p, ctx);
      expect(q.pairs.length).toBeGreaterThanOrEqual(3);
      expect(new Set(q.pairs.map((x) => x.g)).size).toBe(q.pairs.length);
      expect(new Set(q.pairs.map((x) => x.cap)).size).toBe(q.pairs.length);
      for (const x of q.pairs) { expect(x.cap.toLowerCase()).toBe(x.g); expect(p.graphemes()).toContain(x.g); }
      if (knownLetters(p).length >= 5) for (const x of q.pairs) expect(knownLetters(p)).toContain(x.g);
    });
    expect(n).toBeGreaterThan(300);
  });

  it('alternates: a new letter on every second question while older ones are due', () => {
    store.data.openedGroups = [0, 1, 2];
    const due = ['s', 'k', 'm'];
    for (const g of due) recordResult({ item: 'gr:' + g, skill: 'hear', ok: true, hinted: false, ms: 5 });
    const p = getProgress();
    for (let i = 0; i < 6; i++) {
      resetSession();
      const g = pickLetter(p, ctxFor(100 + i, 1, i), p.graphemes(), 'test.letter.' + i);
      if (i % 2 === 0) expect(due).toContain(g);
      else { expect(due).not.toContain(g); expect(p.seen(grItem(g), 'hear')).toBe(0); }
    }
    for (let i = 0; i < 6; i++) {
      resetSession();
      const rng = makeRng(300 + i);
      const ctx: MakeCtx = { rng, level: 1, index: i, total: 6, taken: [], focus: () => undefined, fresh: (c, f, id) => pickFresh(c, f, id, rng) };
      const q = makeSoundhunt(p, ctx).q;
      if (i % 2 === 0) expect(due).toContain(q.g);
      else { expect(due).not.toContain(q.g); expect(p.seen(grItem(q.g), 'hear')).toBe(0); }
    }
  });

  it('soundhunt uses startOk, excludes sjaal and soft c, and avoids confusable pairs', () => {
    for (const bad of ['sjaal', 'shirt', 'chocolade', 'circus', 'cirkel', 'citroen', 'yoghurt', 'xylofoon']) {
      const w = content.word(bad);
      if (w) expect(startOk(w), bad).toBe(false);
    }
    expect(wordsAt('s', 'start').some((w) => w.w === 'sjaal')).toBe(false);
    let n = 0;
    for (const g of [0, 5, 8, 'all'] as (number | 'all')[]) {
      setup(g);
      const p = getProgress();
      for (let level = 1; level <= 3; level++) {
        resetSession();
        const taken: RoundItem<unknown>[] = [];
        for (let i = 0; i < N; i++) {
          const rng = makeRng(2000 * level + i + 11);
          const ctx: MakeCtx = { rng, level, index: i % 4, total: 6, taken, focus: () => undefined, fresh: (c, f, id) => pickFresh(c, f, id, rng) };
          const it = makeSoundhunt(p, ctx);
          taken.push(it as RoundItem<unknown>);
          const q = it.q;
          expect(q.options.filter((o) => o.right).length).toBe(1);
          const picWords = q.options.filter((o) => !!o.pic).map((o) => content.word(o.key) as Word);
          expect(noPairConfusable(picWords)).toBe(true);
          for (const o of q.options) {
            if (!o.pic) continue;
            const w = content.word(o.key) as Word;
            expect(startOk(w), w.w).toBe(true);
            expect(w.w).not.toBe('sjaal');
            if (!o.right) expect(startKey(w)).not.toBe(fam(q.g, 'start'));
          }
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(100);
  });

  it('no game crashes or reports itemsFor with only group Start open, and ids are unique', () => {
    setup(0);
    const p = getProgress();
    const ids = new Set<string>();
    for (const gm of games) {
      expect(ids.has(gm.id)).toBe(false);
      ids.add(gm.id);
      expect(() => gm.itemsFor(p)).not.toThrow();
      expect(() => gm.isOpen(p)).not.toThrow();
    }
    expect(games.filter((gm) => gm.isOpen(p)).length).toBeGreaterThanOrEqual(3);
  });
});
