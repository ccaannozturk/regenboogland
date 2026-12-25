import { beforeEach, describe, expect, it } from 'vitest';
import { content } from '../src/core/content';
import { setEnv } from '../src/core/env';
import { getProgress } from '../src/core/progress';
import { store } from '../src/core/store';
import { makeRng } from '../src/core/rng';
import { pickFresh, resetSession } from '../src/core/variety';
import type { Word } from '../src/core/types';
import { freshWorld } from './helpers';
import { games } from '../src/islands/words';
import {
  genDeHet,
  genExplore,
  genFind,
  genOddOne,
  genOpposites,
  genShadow,
  genSpy,
  genWordMemory,
  validOppositePairs,
} from '../src/islands/words/gen';
import {
  DEHET_FORMS,
  formLineId,
  maskIoU,
  membersOfTheme,
  OPPOSITES,
  shapeOf,
  THEME_EXCLUDED,
  THEME_META,
  wordInThemeFamily,
} from '../src/islands/words/data/lexicon';
import {
  fitsRiddle,
  matchesCat,
  matchesCol,
  riddleFor,
  riddleLineId,
  RIDDLES,
  riddleWordsInCat,
  SPY_CATS,
  SPY_COLOURS,
} from '../src/islands/words/data/riddles';
import { confusable, fam, startKey } from '../src/islands/words/kit';
import type { GenCtx } from '../src/islands/words/kit';

const GROUPS: (number | 'all')[] = [0, 3, 6, 'all'];
const N = 45;

function setup(group: number | 'all'): void {
  setEnv({ openAll: group === 'all' });
  store.data.openedGroups = group === 'all' ? [] : Array.from({ length: group + 1 }, (_, i) => i);
}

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

function each(
  levels: number,
  fn: (p: ReturnType<typeof getProgress>, ctx: GenCtx, g: number | 'all', level: number) => void,
): number {
  let n = 0;
  for (const g of GROUPS) {
    setup(g);
    const p = getProgress();
    for (let level = 1; level <= levels; level++) {
      resetSession();
      for (let i = 0; i < N; i++) {
        fn(p, ctxFor(2000 * level + i * 13 + 7, level, i % 6), g, level);
        n++;
      }
    }
  }
  return n;
}

const noPairConfusable = (ws: Word[]): boolean =>
  ws.every((a, i) => ws.every((b, j) => i === j || !confusable(a, b)));

describe('words content & voice lines', () => {
  beforeEach(async () => {
    await freshWorld(false);
    setEnv({ openAll: false });
  });

  it('real content is loaded (600+ words, 120+ riddles, all shapes present)', () => {
    expect(content.words().length).toBeGreaterThan(600);
    expect(RIDDLES.length).toBeGreaterThanOrEqual(120);
    for (const w of content.words()) {
      if (w.pic) expect(shapeOf(w.pic)).toBeDefined();
    }
  });

  it('every riddle word exists with a picture, has its claims in tags, never mentions itself, and has a voice line', () => {
    for (const r of RIDDLES) {
      const w = content.word(r.w);
      expect(w, 'word exists: ' + r.w).toBeDefined();
      expect(w?.pic, 'word has pic: ' + r.w).toBeTruthy();
      for (const c of r.claims) {
        expect(r.tags, r.w + ' claim ' + c).toContain(c);
      }
      const re = new RegExp('\\b' + r.w + '\\b', 'i');
      expect(re.test(r.d), 'riddle mentions self: ' + r.w).toBe(false);
      expect(content.line(riddleLineId(r.w)), 'voice line for ' + r.w).toBeDefined();
    }
  });

  it('all opposite pairs exist with pictures and are unique', () => {
    expect(OPPOSITES.length).toBeGreaterThanOrEqual(20);
    expect(validOppositePairs().length).toBe(OPPOSITES.length);
    const seen = new Set<string>();
    for (const [a, b] of OPPOSITES) {
      expect(a).not.toBe(b);
      const k = [a, b].sort().join('|');
      expect(seen.has(k), 'duplicate opp: ' + k).toBe(false);
      seen.add(k);
    }
  });

  it('all de/het plural & diminutive forms exist with pictures and voice lines', () => {
    expect(DEHET_FORMS.length).toBeGreaterThanOrEqual(30);
    for (const f of DEHET_FORMS) {
      const w = content.word(f.w);
      expect(w, 'form word: ' + f.w).toBeDefined();
      expect(w?.pic).toBeTruthy();
      expect(w?.art === 'de' || w?.art === 'het').toBe(true);
      expect(content.line(formLineId('pl', f.w))).toBeDefined();
      expect(content.line(formLineId('dim', f.w))).toBeDefined();
      expect(content.line(formLineId('bare_pl', f.w))).toBeDefined();
      expect(content.line(formLineId('bare_dim', f.w))).toBeDefined();
    }
    expect(content.line('words.art.de')).toBeDefined();
    expect(content.line('words.art.het')).toBeDefined();
  });

  it('all theme, spy, and game voice lines exist', () => {
    for (const t of Object.keys(THEME_META)) {
      expect(content.line('words.theme.' + t), 'theme line: ' + t).toBeDefined();
    }
    for (const c of SPY_CATS) {
      expect(content.line(c.lineId), 'spy cat line: ' + c.lineId).toBeDefined();
    }
    for (const c of SPY_COLOURS) {
      expect(content.line(c.lineId), 'spy col line: ' + c.lineId).toBeDefined();
    }
    const fixed = [
      'words.explore.intro', 'words.explore.tap1', 'words.explore.tap2',
      'words.explore.surprise1', 'words.explore.surprise2',
      'words.explore.find1', 'words.explore.find2', 'words.explore.find3',
      'words.find.intro', 'words.find.ask1', 'words.find.ask2', 'words.find.ask3', 'words.find.riddle',
      'words.memory.intro', 'words.memory.ask1', 'words.memory.ask2',
      'words.oddone.intro', 'words.oddone.ask1', 'words.oddone.ask2', 'words.oddone.ask3',
      'words.opposites.intro', 'words.opposites.ask1', 'words.opposites.ask2', 'words.opposites.ask3',
      'words.dehet.intro', 'words.dehet.ask1', 'words.dehet.ask2', 'words.dehet.rule_mix',
      'words.spy.intro', 'words.spy.sound1', 'words.spy.sound2',
      'words.shadow.intro', 'words.shadow.ask_pic1', 'words.shadow.ask_pic2',
      'words.shadow.ask_sh1', 'words.shadow.ask_sh2', 'words.shadow.ask_zoom1', 'words.shadow.ask_zoom2',
    ];
    for (const id of fixed) {
      expect(content.line(id), 'voice line: ' + id).toBeDefined();
    }
  });

  it('riddleWordsInCat excludes paddenstoel, tent, and microfoon while matchesCat keeps them', () => {
    const skipped: readonly (readonly [string, string])[] = [
      ['plant', 'paddenstoel'],
      ['gebouw', 'tent'],
      ['instrument', 'microfoon'],
    ];
    for (const [cat, word] of skipped) {
      expect(riddleWordsInCat(cat).map((w) => w.w), cat + ' excludes ' + word).not.toContain(word);
      const item = content.word(word);
      expect(item, 'word exists: ' + word).toBeDefined();
      if (item) expect(matchesCat(item, cat), 'matchesCat keeps ' + word + ' in ' + cat).toBe(true);
    }
    for (const c of SPY_CATS) {
      const words = riddleWordsInCat(c.cat).map((w) => w.w);
      expect(words, c.cat + ' skips paddenstoel').not.toContain('paddenstoel');
      expect(words, c.cat + ' skips tent').not.toContain('tent');
      expect(words, c.cat + ' skips microfoon').not.toContain('microfoon');
    }
  });

  it('membersOfTheme drops excluded words, keeps motor in voertuigen, and keeps wordInThemeFamily intact', () => {
    for (const theme of Object.keys(THEME_EXCLUDED)) {
      const excluded = THEME_EXCLUDED[theme];
      const members = membersOfTheme(theme).map((w) => w.w);
      for (const word of excluded) {
        expect(members, theme + ' excludes ' + word).not.toContain(word);
        const item = content.word(word);
        expect(item, 'excluded word exists: ' + word).toBeDefined();
        if (item) expect(wordInThemeFamily(item, theme), 'wordInThemeFamily keeps ' + word + ' in ' + theme).toBe(true);
      }
    }
    expect(membersOfTheme('voertuigen').map((w) => w.w)).toContain('motor');
  });
});

describe('words generators (500+ each)', () => {
  beforeEach(async () => {
    await freshWorld(false);
    setEnv({ openAll: false });
  });

  it('explore', () => {
    const n = each(3, (p, ctx) => {
      const q = genExplore(p, ctx);
      expect(q.items.length).toBeGreaterThanOrEqual(4);
      expect(q.items.length).toBeLessThanOrEqual(8);
      expect(noPairConfusable(q.items)).toBe(true);
      expect(q.finds.length).toBe(3);
      for (const f of q.finds) expect(q.items).toContain(f);
      expect(new Set(q.finds.map((x) => x.w)).size).toBe(3);
      const excluded = THEME_EXCLUDED[q.theme];
      if (excluded) {
        for (const w of q.items) {
          expect(excluded, q.theme + ' explore item ' + w.w).not.toContain(w.w);
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('find (including L4 riddles never having a fitting distractor)', () => {
    const n = each(4, (p, ctx, _g, level) => {
      const q = genFind(p, ctx);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(6);
      expect(noPairConfusable(q.options.map((o) => o.value))).toBe(true);
      if (level >= 4) {
        expect(q.mode).toBe('riddle');
        expect(q.riddle).not.toBeNull();
        for (const o of q.options) {
          if (!o.right && q.riddle) {
            expect(fitsRiddle(o.value, q.riddle), q.riddle.w + ' vs ' + o.value.w).toBe(false);
          }
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('memory: every pair matches exactly once, no confusable pairs', () => {
    const n = each(4, (p, ctx, _g, level) => {
      const q = genWordMemory(p, ctx);
      expect(q.pairs).toBeGreaterThanOrEqual(3);
      expect(q.pairs).toBeLessThanOrEqual(6);
      expect(q.cards.length).toBe(q.pairs * 2);
      expect(new Set(q.cards.map((c) => c.id)).size).toBe(q.cards.length);
      const uniqueWords: Word[] = [];
      for (const c of q.cards) {
        const partners = q.cards.filter((o) => o !== c && o.word.w === c.word.w);
        expect(partners.length).toBe(1);
        expect(partners[0].pair).toBe(c.pair);
        if (uniqueWords.indexOf(c.word) < 0) uniqueWords.push(c.word);
      }
      expect(noPairConfusable(uniqueWords)).toBe(true);
      if (level >= 3) {
        expect(q.mode).toBe('picsound');
        for (const w of uniqueWords) {
          const kinds = q.cards.filter((c) => c.word.w === w.w).map((c) => c.kind).sort();
          expect(kinds).toEqual(['pic', 'sound']);
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('oddone: exactly one odd item, never overlapping theme or property', () => {
    const n = each(3, (p, ctx) => {
      const q = genOddOne(p, ctx);
      expect(q.same.length).toBe(3);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.length).toBe(4);
      expect(noPairConfusable(q.options.map((o) => o.value))).toBe(true);
      if (q.kind === 'broad' || q.kind === 'narrow') {
        expect(wordInThemeFamily(q.odd, q.groupKey), q.groupKey + ' vs ' + q.odd.w).toBe(false);
        const excluded = THEME_EXCLUDED[q.groupKey];
        for (const s of q.same) {
          expect(s.theme).toContain(q.groupKey);
          if (excluded) expect(excluded, q.groupKey + ' oddone same ' + s.w).not.toContain(s.w);
        }
      } else {
        const ro = riddleFor(q.odd.w);
        expect(ro).toBeDefined();
        if (q.groupKey.indexOf('col:') === 0) {
          const col = q.groupKey.slice(4);
          expect(ro?.col).not.toContain(col);
          for (const s of q.same) expect(riddleFor(s.w)?.col).toContain(col);
        } else if (q.groupKey.indexOf('cat:') === 0) {
          const cat = q.groupKey.slice(4);
          expect(matchesCat(q.odd, cat)).toBe(false);
          for (const s of q.same) expect(riddleFor(s.w)?.cat).toBe(cat);
        } else {
          expect(ro?.tags).not.toContain(q.groupKey);
          for (const s of q.same) expect(riddleFor(s.w)?.tags).toContain(q.groupKey);
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('opposites: exactly one right opposite, no confusable choices', () => {
    const n = each(3, (p, ctx) => {
      const q = genOpposites(p, ctx);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      expect(noPairConfusable([q.target].concat(q.options.map((o) => o.value)))).toBe(true);
      const pairOk = OPPOSITES.some(
        ([a, b]) => (a === q.target.w && b === q.opposite.w) || (b === q.target.w && a === q.opposite.w),
      );
      expect(pairOk).toBe(true);
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('dehet: balanced nouns at L1–L2, plurals=de and diminutives=het at L3', () => {
    const n = each(3, (p, ctx, _g, level) => {
      const q = genDeHet(p, ctx);
      expect(q.items.length).toBeGreaterThanOrEqual(4);
      expect(q.items.length).toBeLessThanOrEqual(6);
      expect(noPairConfusable(q.items.map((i) => i.word))).toBe(true);
      const deCount = q.items.filter((i) => i.art === 'de').length;
      const hetCount = q.items.filter((i) => i.art === 'het').length;
      expect(deCount).toBeGreaterThanOrEqual(1);
      expect(hetCount).toBeGreaterThanOrEqual(1);
      if (level >= 3) {
        expect(q.mode).toBe('rule');
        for (const it of q.items) {
          if (it.kind === 'plural') expect(it.art).toBe('de');
          if (it.kind === 'dim') expect(it.art).toBe('het');
        }
      } else {
        expect(q.mode).toBe('noun');
        for (const it of q.items) expect(it.word.art).toBe(it.art);
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('spy: 6/8/10 items, exactly one matching clue (sound/cat/col)', () => {
    const n = each(3, (p, ctx, _g, level) => {
      const q = genSpy(p, ctx);
      const expectCount = level <= 1 ? 6 : level === 2 ? 8 : 10;
      expect(q.items.length).toBe(expectCount);
      expect(noPairConfusable(q.items)).toBe(true);
      expect(q.items).toContain(q.target);
      if (q.kind === 'sound') {
        const g = q.soundG as string;
        expect(startKey(q.target)).toBe(fam(g));
        for (const w of q.items) {
          if (w.w !== q.target.w) {
            expect(startKey(w)).not.toBeNull();
            expect(startKey(w)).not.toBe(fam(g));
          }
        }
      } else if (q.kind === 'cat') {
        const cat = q.cat as string;
        expect(matchesCat(q.target, cat)).toBe(true);
        for (const w of q.items) {
          if (w.w !== q.target.w) expect(matchesCat(w, cat), cat + ' vs ' + w.w).toBe(false);
        }
      } else {
        const col = q.col as string;
        expect(matchesCol(q.target, col)).toBe(true);
        for (const w of q.items) {
          if (w.w !== q.target.w) expect(matchesCol(w, col), col + ' vs ' + w.w).toBe(false);
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('shadow: distinct silhouettes and zoom focus at L3', () => {
    const n = each(3, (p, ctx, _g, level) => {
      const q = genShadow(p, ctx);
      expect(q.options.filter((o) => o.right).length).toBe(1);
      expect(q.options.length).toBe(level <= 1 ? 3 : 4);
      expect(noPairConfusable(q.options.map((o) => o.value))).toBe(true);
      if (level <= 2) {
        for (const o of q.options) {
          if (!o.right) expect(maskIoU(q.target.pic, o.value.pic)).toBeLessThan(0.79);
        }
      } else {
        expect(q.mode).toBe('zoom');
      }
    });
    expect(n).toBeGreaterThanOrEqual(500);
  });

  it('all 8 games registered, unique ids, valid icons, open with group Start only', () => {
    setup(0);
    const p = getProgress();
    expect(games.length).toBe(8);
    const ids = new Set<string>();
    const pics = new Set(content.words().map((w) => w.pic));
    for (const gm of games) {
      expect(gm.island).toBe('words');
      expect(ids.has(gm.id)).toBe(false);
      ids.add(gm.id);
      expect(pics.has(gm.icon), 'icon exists: ' + gm.icon).toBe(true);
      expect(() => gm.itemsFor(p)).not.toThrow();
      expect(() => gm.isOpen(p)).not.toThrow();
      expect(gm.isOpen(p)).toBe(true);
    }
  });
});
