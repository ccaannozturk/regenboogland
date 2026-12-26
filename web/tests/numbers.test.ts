import { beforeEach, describe, expect, it } from 'vitest';
import { setEnv } from '../src/core/env';
import { getProgress } from '../src/core/progress';
import { makeRng } from '../src/core/rng';
import { store } from '../src/core/store';
import { pickFresh, resetSession } from '../src/core/variety';
import voiceLines from '../../content/voice-lines/numbers.json';
import { games } from '../src/islands/numbers';
import {
  genClock,
  genCompare,
  genCount,
  genFeed,
  genFlash,
  genLine,
  genMoney,
  genPattern,
  genPlusMin,
  genSplit,
} from '../src/islands/numbers/gen';
import {
  COUNT_THINGS,
  PATTERN_THINGS,
  canMakeAmount,
  decomposeAmount,
  dutchTimeAudioId,
  dutchTimeLabel,
} from '../src/islands/numbers/kit';
import type { GenCtx } from '../src/islands/numbers/kit';
import { freshWorld } from './helpers';

function ctxFor(seed: number, level: number, index: number, focus?: string): GenCtx {
  const rng = makeRng(seed);
  return {
    rng,
    level,
    index,
    total: 6,
    fresh: (c, f, id) => pickFresh(c, f, id, rng),
    focus: () => focus,
  };
}

function each(levels: number, perLevel: number, fn: (ctx: GenCtx, level: number) => void): number {
  let n = 0;
  for (let level = 1; level <= levels; level++) {
    resetSession();
    for (let i = 0; i < perLevel; i++) {
      fn(ctxFor(5000 * level + i * 13 + 7, level, i % 6), level);
      n++;
    }
  }
  return n;
}

describe('Telkasteel (numbers island)', () => {
  beforeEach(async () => {
    await freshWorld(false);
    setEnv({ openAll: false });
    store.data.openedGroups = [0];
  });

  it('registers 10 unique games, all open with only group Start unlocked, and itemsFor never throws', () => {
    const p = getProgress();
    expect(games.length).toBe(10);
    const ids = new Set<string>();
    for (const gm of games) {
      expect(gm.island).toBe('numbers');
      expect(ids.has(gm.id)).toBe(false);
      ids.add(gm.id);
      expect(gm.isOpen(p)).toBe(true);
      expect(() => gm.itemsFor(p)).not.toThrow();
      const items = gm.itemsFor(p);
      expect(items.length).toBeGreaterThan(0);
      for (const it of items) {
        expect(it.indexOf('num:')).toBe(0);
      }
    }
  });

  it('Dutch clock wording follows Dutch rule: half vier = 3:30, half één = 12:30', () => {
    expect(dutchTimeLabel(1, 0)).toBe('één uur');
    expect(dutchTimeLabel(3, 0)).toBe('drie uur');
    expect(dutchTimeLabel(3, 30)).toBe('half vier');
    expect(dutchTimeLabel(4, 30)).toBe('half vijf');
    expect(dutchTimeLabel(12, 0)).toBe('twaalf uur');
    expect(dutchTimeLabel(12, 30)).toBe('half één');
    expect(dutchTimeLabel(11, 30)).toBe('half twaalf');
    expect(dutchTimeLabel(1, 30)).toBe('half twee');
    expect(dutchTimeLabel(6, 30)).toBe('half zeven');
    expect(dutchTimeAudioId(1, 0)).toBe('v/numbers.clock.t_1_0');
    expect(dutchTimeAudioId(3, 30)).toBe('v/numbers.clock.t_3_30');
    expect(dutchTimeAudioId(12, 30)).toBe('v/numbers.clock.t_12_30');
    expect(voiceLines.find((v) => v.id === 'numbers.clock.t_1_0')?.text).toBe('één uur');
    expect(voiceLines.find((v) => v.id === 'numbers.clock.t_12_30')?.text).toBe('half één');
  });

  it('all voice line ids referenced by generators exist in content/voice-lines/numbers.json', () => {
    const defined = new Set<string>(voiceLines.map((v) => v.id));
    expect(defined.size).toBe(voiceLines.length);
    for (const v of voiceLines) {
      expect(v.text.trim().length).toBeGreaterThan(0);
    }
    const checkSay = (ids: string[]): void => {
      for (const id of ids) {
        if (id.indexOf('v/numbers.') === 0) {
          const raw = id.slice(2);
          expect(defined.has(raw), 'missing voice line: ' + raw).toBe(true);
        } else {
          expect(id.indexOf('n/')).toBe(0);
          const n = Number(id.slice(2));
          expect(n).toBeGreaterThanOrEqual(0);
          expect(n).toBeLessThanOrEqual(100);
        }
      }
    };
    each(4, 15, (ctx, lvl) => {
      if (lvl <= 3) checkSay(genCount(ctx).say);
      if (lvl <= 3) checkSay(genFlash(ctx).say);
      if (lvl <= 3) checkSay(genFeed(ctx).say);
      checkSay(genLine(ctx).say);
      if (lvl <= 3) checkSay(genCompare(ctx).say);
      if (lvl <= 3) checkSay(genSplit(ctx).say);
      checkSay(genPlusMin(ctx).say);
      checkSay(genClock(ctx).say);
      if (lvl <= 3) checkSay(genMoney(ctx).say);
      if (lvl <= 3) checkSay(genPattern(ctx).say);
    });
    for (let h = 1; h <= 12; h++) {
      expect(defined.has('numbers.clock.t_' + h + '_0')).toBe(true);
      expect(defined.has('numbers.clock.t_' + h + '_30')).toBe(true);
    }
  });

  it('1. count: 500+ valid questions with exact range and unique right option', () => {
    const n = each(3, 180, (ctx, lvl) => {
      const q = genCount(ctx);
      expect(q.target).toBeGreaterThanOrEqual(1);
      expect(q.target).toBeLessThanOrEqual(lvl === 1 ? 5 : lvl === 2 ? 10 : 20);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.find((o) => o.right)?.value).toBe(q.target);
      expect(new Set(q.options.map((o) => o.value)).size).toBe(q.options.length);
      expect(COUNT_THINGS.some((t) => t.id === q.thing.id)).toBe(true);
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('2. flash: 500+ valid questions across dots, dice, fingers, tenframe', () => {
    const n = each(3, 180, (ctx) => {
      const q = genFlash(ctx);
      if (q.kind === 'dice') expect(q.target).toBeLessThanOrEqual(6);
      if (q.kind === 'fingers') expect(q.target).toBeLessThanOrEqual(10);
      expect(q.target).toBeGreaterThanOrEqual(1);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.find((o) => o.right)?.value).toBe(q.target);
      expect(new Set(q.options.map((o) => o.value)).size).toBe(q.options.length);
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('3. feed: 500+ valid questions with reachable target and n/<target> audio', () => {
    let sawOne = false;
    let sawMany = false;
    const n = each(3, 180, (ctx, lvl) => {
      const q = genFeed(ctx);
      expect(q.target).toBeGreaterThanOrEqual(1);
      expect(q.target).toBeLessThanOrEqual(lvl === 1 ? 5 : lvl === 2 ? 10 : 20);
      expect(q.say).toContain('n/' + q.target);
      if (q.target === 1) {
        expect(q.say).toContain('v/numbers.feed.carrot');
        expect(q.say).not.toContain('v/numbers.feed.carrots');
        sawOne = true;
      } else {
        expect(q.say).toContain('v/numbers.feed.carrots');
        expect(q.say).not.toContain('v/numbers.feed.carrot');
        sawMany = true;
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
    expect(sawOne).toBe(true);
    expect(sawMany).toBe(true);
  });

  it('4. line: 500+ valid sequences with exact step +/-1', () => {
    const n = each(4, 140, (ctx) => {
      const q = genLine(ctx);
      for (let i = 1; i < q.numbers.length; i++) {
        const diff = q.numbers[i] - q.numbers[i - 1];
        expect(diff).toBe(q.task === 'back' ? -1 : 1);
      }
      expect(q.numbers[q.hiddenIndex]).toBe(q.target);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.find((o) => o.right)?.value).toBe(q.target);
      expect(new Set(q.options.map((o) => o.value)).size).toBe(q.options.length);
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('5. compare: 500+ unambiguous questions for more, fewer, equal, and crocodile sign', () => {
    const n = each(3, 180, (ctx) => {
      const q = genCompare(ctx);
      if (q.left === q.right) {
        expect(q.answer).toBe('equal');
      } else if (q.ask === 'more' || q.ask === 'sign') {
        expect(q.answer).toBe(q.left > q.right ? 'left' : 'right');
      } else if (q.ask === 'fewer') {
        expect(q.answer).toBe(q.left < q.right ? 'left' : 'right');
      } else {
        throw new Error('unexpected equal ask with unequal values');
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('6. split: 500+ valid splits where known + missing === whole', () => {
    const n = each(3, 180, (ctx, lvl) => {
      const q = genSplit(ctx);
      expect(q.whole).toBeLessThanOrEqual(lvl === 1 ? 5 : 10);
      expect(q.known).toBeGreaterThanOrEqual(0);
      expect(q.missing).toBeGreaterThanOrEqual(0);
      expect(q.known + q.missing).toBe(q.whole);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.find((o) => o.right)?.value).toBe(q.missing);
      expect(new Set(q.options.map((o) => o.value)).size).toBe(q.options.length);
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('7. plusmin: 500+ valid equations within 0..10 (L1-3) and 0..20 (L4)', () => {
    const n = each(4, 140, (ctx, lvl) => {
      const q = genPlusMin(ctx);
      const calc = q.op === '+' ? q.a + q.b : q.a - q.b;
      expect(calc).toBe(q.result);
      expect(q.result).toBeGreaterThanOrEqual(0);
      expect(q.result).toBeLessThanOrEqual(lvl <= 3 ? 10 : 20);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.find((o) => o.right)?.value).toBe(q.result);
      expect(new Set(q.options.map((o) => o.value)).size).toBe(q.options.length);
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('8. clock: 500+ valid read/set questions verifying Dutch half-hour labels', () => {
    let sawHalfVier = false;
    const n = each(4, 140, (ctx, lvl) => {
      const q = genClock(ctx);
      expect(q.hour).toBeGreaterThanOrEqual(1);
      expect(q.hour).toBeLessThanOrEqual(12);
      if (lvl === 1 || lvl === 3) expect(q.minute).toBe(0);
      if (q.hour === 3 && q.minute === 30) {
        expect(q.label).toBe('half vier');
        sawHalfVier = true;
      }
      expect(q.label).toBe(dutchTimeLabel(q.hour, q.minute));
      if (q.mode === 'read') {
        expect(q.options.filter((o) => o.right).length).toBe(1);
        expect(q.options.find((o) => o.right)?.label).toBe(q.label);
        expect(new Set(q.options.map((o) => o.key)).size).toBe(q.options.length);
      } else {
        expect(q.startHour === q.hour && q.startMinute === q.minute).toBe(false);
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
    expect(sawHalfVier).toBe(true);
  });

  it('9. money: 500+ payable amounts with valid coin/note decomposition', () => {
    const n = each(3, 180, (ctx) => {
      const q = genMoney(ctx);
      expect(canMakeAmount(q.price, q.denoms)).toBe(true);
      const combo = decomposeAmount(q.price, q.denoms);
      const sum = combo.reduce((a, b) => a + b, 0);
      expect(sum).toBe(q.price);
      for (const c of combo) {
        expect(q.denoms.indexOf(c)).toBeGreaterThanOrEqual(0);
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('10. pattern: 500+ valid picture and numeric continuation questions', () => {
    const n = each(3, 180, (ctx) => {
      const q = genPattern(ctx);
      expect(q.seq.length).toBeGreaterThanOrEqual(4);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(new Set(q.options.map((o) => o.key)).size).toBe(q.options.length);
      if (q.isNumeric) {
        const vals = q.seq.map((c) => (c.kind === 'num' ? c.val : -1));
        const step = vals[1] - vals[0];
        for (let i = 2; i < vals.length; i++) {
          expect(vals[i] - vals[i - 1]).toBe(step);
        }
        expect(q.answer.kind === 'num' ? q.answer.val : -1).toBe(vals[vals.length - 1] + step);
      } else {
        for (const c of q.seq) {
          expect(c.kind).toBe('pic');
          if (c.kind === 'pic') {
            expect(PATTERN_THINGS.some((t) => t.id === c.thing.id)).toBe(true);
          }
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });
});
