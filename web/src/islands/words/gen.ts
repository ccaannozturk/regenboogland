import { content } from '@/core/content';
import { wordItem } from '@/core/lexicon';
import { makeOptions, soundScore } from '@/core/variety';
import type { Option } from '@/core/variety';
import type { ProgressView, Word } from '@/core/types';
import {
  articleWords,
  colourBinsOverlap,
  DEHET_FORMS,
  EXPLORE_THEMES,
  formLineId,
  hasZoomFocus,
  localBin,
  maskFillRatio,
  maskIoU,
  membersOfTheme,
  ODD_BROAD_THEMES,
  ODD_NARROW_THEMES,
  OPPOSITES,
  oppsTooClose,
  picturedWords,
  THEME_META,
  wordInThemeFamily,
} from './data/lexicon';
import type { NounForm, ThemeMeta } from './data/lexicon';
import {
  availableRiddles,
  fitsRiddle,
  matchesCat,
  matchesCol,
  riddleFor,
  riddleLineId,
  riddleWordsInCat,
  RIDDLES,
  SPY_CATS,
  SPY_COLOURS,
} from './data/riddles';
import type { RiddleItem } from './data/riddles';
import { articleSay, confusable, independentCount, pickFocusWord, pickMany, spokenStartG, startKey } from './kit';
import type { GenCtx } from './kit';

/**
 * Pure question generators for all 8 Woordentuin games (no Preact), so web/tests/words.test.ts can run 500+ checks per game.
 */

/* ============================== 1. words.explore ============================== */
export interface ExploreQ {
  theme: string;
  meta: ThemeMeta;
  items: Word[];
  surpriseIdx: number;
  surpriseKind: 'gift' | 'bush' | 'cloud' | 'egg';
  finds: Word[];
}

export function exploreThemePool(level: number): string[] {
  const maxTier = level <= 1 ? 1 : level === 2 ? 2 : 3;
  const ok = EXPLORE_THEMES.filter((t) => {
    const m = THEME_META[t];
    if (!m || m.tier > maxTier) return false;
    return independentCount(membersOfTheme(t).filter((w) => !!w.pic)) >= 6;
  });
  return ok.length ? ok : EXPLORE_THEMES.filter((t) => independentCount(membersOfTheme(t).filter((w) => !!w.pic)) >= 4);
}

export function genExplore(_p: ProgressView, ctx: GenCtx): ExploreQ {
  const pool = exploreThemePool(ctx.level);
  const theme = ctx.fresh(pool, 'explore.theme', (t) => t);
  const meta = THEME_META[theme] || { id: theme, label: theme, scene: 'garden' as const, icon: 'bloem', tier: 1 as const };
  const cands = membersOfTheme(theme).filter((w) => !!w.pic);
  const count = Math.min(ctx.level <= 1 ? 6 : 8, independentCount(cands));
  const items = pickMany(ctx.fresh, cands, count, 'explore.word.' + theme);
  const finds = ctx.rng.shuffle(items).slice(0, Math.min(3, items.length));
  const kinds: ExploreQ['surpriseKind'][] = ['gift', 'bush', 'cloud', 'egg'];
  return {
    theme,
    meta,
    items,
    surpriseIdx: ctx.rng.int(4),
    surpriseKind: ctx.rng.pick(kinds),
    finds,
  };
}

/* ============================== 2. words.find ============================== */
export type FindMode = 'other' | 'same' | 'sound' | 'riddle';
export interface FindQ {
  mode: FindMode;
  target: Word;
  riddle: RiddleItem | null;
  options: Option<Word>[];
  say: string[];
}

export function genFind(_p: ProgressView, ctx: GenCtx): FindQ {
  const lv = ctx.level;
  const mode: FindMode = lv <= 1 ? 'other' : lv === 2 ? 'same' : lv === 3 ? 'sound' : 'riddle';

  if (mode === 'riddle') {
    const rList = availableRiddles();
    const focus = ctx.focus();
    let pick = focus && focus.indexOf('word:') === 0
      ? rList.find((x) => x.word.w === focus.slice(5))
      : undefined;
    if (!pick) pick = ctx.fresh(rList, 'find.riddle', (x) => x.riddle.w);
    const target = pick.word;
    const riddle = pick.riddle;
    // Distractors MUST come from RIDDLES so every single one has checked tags & never fits `riddle`.
    const wrongPool = rList
      .filter((x) => !confusable(x.word, target) && !fitsRiddle(x.word, riddle))
      .map((x) => x.word);
    // Prefer same-category distractors when possible (more interesting!), fall back to any verified non-fitting riddle word.
    const sameCat = wrongPool.filter((w) => {
      const rw = riddleFor(w.w);
      return rw ? rw.cat === riddle.cat : false;
    });
    const wrongs: Word[] = [];
    for (const w of ctx.rng.shuffle(sameCat)) {
      if (wrongs.length >= 3) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
    for (const w of ctx.rng.shuffle(wrongPool)) {
      if (wrongs.length >= 3) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
    return {
      mode,
      target,
      riddle,
      options: makeOptions(target, wrongs, ctx.rng, (w) => w.w),
      say: ['v/words.find.riddle', 'v/' + riddleLineId(riddle.w)],
    };
  }

  const all = picturedWords();
  const target = pickFocusWord(ctx, all, 'find.' + mode);
  const nOpt = lv <= 1 ? (ctx.index % 2 === 0 ? 2 : 3) : lv === 2 ? 4 : (ctx.index % 2 === 0 ? 5 : 6);
  const wrongs: Word[] = [];

  if (mode === 'other') {
    const other = all.filter((w) => !confusable(w, target) && w.theme.every((t) => target.theme.every((tt) => !wordInThemeFamily(w, tt) && t !== tt)));
    const fallback = all.filter((w) => !confusable(w, target) && w.theme.every((t) => target.theme.indexOf(t) < 0));
    const pool = other.length >= nOpt - 1 ? other : fallback.length >= nOpt - 1 ? fallback : all.filter((w) => !confusable(w, target));
    for (const w of ctx.rng.shuffle(pool)) {
      if (wrongs.length >= nOpt - 1) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
  } else if (mode === 'same') {
    const same = all.filter((w) => !confusable(w, target) && w.theme.some((t) => target.theme.indexOf(t) >= 0));
    for (const w of ctx.rng.shuffle(same)) {
      if (wrongs.length >= nOpt - 1) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
    for (const w of ctx.rng.shuffle(all.filter((x) => !confusable(x, target)))) {
      if (wrongs.length >= nOpt - 1) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
  } else {
    // sound-alike: rank by soundScore (shared rhyme, start, end, low edit distance)
    const cands = all.filter((w) => !confusable(w, target));
    const scored = ctx.rng.shuffle(cands).map((w) => ({ w, s: soundScore(target, w) }));
    scored.sort((a, b) => b.s - a.s);
    const top = ctx.rng.shuffle(scored.slice(0, 20)).map((x) => x.w);
    for (const w of top.concat(ctx.rng.shuffle(cands))) {
      if (wrongs.length >= nOpt - 1) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
  }

  return {
    mode,
    target,
    riddle: null,
    options: makeOptions(target, wrongs, ctx.rng, (w) => w.w),
    say: ['v/words.find.ask' + ((ctx.index % 3) + 1)].concat(articleSay(target)),
  };
}

/* ============================== 3. words.memory ============================== */
export interface WordMemCard {
  id: string;
  pair: string;
  kind: 'pic' | 'sound';
  word: Word;
  say: string[];
}
export interface WordMemoryQ {
  cards: WordMemCard[];
  pairs: number;
  mode: 'picpic' | 'picsound';
  focus: Word;
}

export function genWordMemory(_p: ProgressView, ctx: GenCtx): WordMemoryQ {
  const lv = ctx.level;
  const pairs = lv <= 1 ? 3 : lv === 2 ? 4 : lv === 3 ? 4 : 6;
  const mode: WordMemoryQ['mode'] = lv <= 2 ? 'picpic' : 'picsound';
  const all = picturedWords();
  let pool = all;
  if (lv === 2) {
    // Same-theme memory makes L2 slightly richer and more fun!
    const goodThemes = EXPLORE_THEMES.filter((t) => independentCount(membersOfTheme(t).filter((w) => !!w.pic)) >= pairs + 1);
    if (goodThemes.length) {
      const th = ctx.fresh(goodThemes, 'memory.theme', (t) => t);
      pool = membersOfTheme(th).filter((w) => !!w.pic);
    }
  }
  const chosen = pickMany(ctx.fresh, pool, pairs, 'memory.word.' + mode);
  const cards: WordMemCard[] = [];
  chosen.forEach((w, i) => {
    const pair = 'p' + i;
    const say = articleSay(w);
    cards.push({ id: pair + 'a', pair, kind: 'pic', word: w, say });
    cards.push({ id: pair + 'b', pair, kind: mode === 'picsound' ? 'sound' : 'pic', word: w, say });
  });
  return {
    cards: ctx.rng.shuffle(cards),
    pairs: chosen.length,
    mode,
    focus: chosen[0],
  };
}

/* ============================== 4. words.oddone ============================== */
export type OddKind = 'broad' | 'narrow' | 'prop';
export interface OddOneQ {
  kind: OddKind;
  groupLabel: string;
  groupKey: string;
  same: Word[];
  odd: Word;
  options: Option<Word>[];
}

export function genOddOne(_p: ProgressView, ctx: GenCtx): OddOneQ {
  const lv = ctx.level;
  const all = picturedWords();

  if (lv >= 3) {
    // Property-based odd one out from descriptions.json (colour or trait tag)
    const props: { key: string; label: string; has: (r: RiddleItem) => boolean }[] = [
      { key: 'col:rood', label: 'rood', has: (r) => r.col.indexOf('rood') >= 0 },
      { key: 'col:geel', label: 'geel', has: (r) => r.col.indexOf('geel') >= 0 },
      { key: 'col:groen', label: 'groen', has: (r) => r.col.indexOf('groen') >= 0 },
      { key: 'col:blauw', label: 'blauw', has: (r) => r.col.indexOf('blauw') >= 0 },
      { key: 't:vliegt', label: 'vliegt', has: (r) => r.tags.indexOf('t:vliegt') >= 0 },
      { key: 't:water', label: 'in het water', has: (r) => r.tags.indexOf('t:water') >= 0 },
      { key: 't:boerderij', label: 'boerderij', has: (r) => r.tags.indexOf('t:boerderij') >= 0 },
      { key: 't:rond', label: 'rond', has: (r) => r.tags.indexOf('t:rond') >= 0 },
      { key: 't:winter', label: 'winter', has: (r) => r.tags.indexOf('t:winter') >= 0 },
      { key: 't:wielen', label: 'wielen', has: (r) => r.tags.indexOf('t:wielen') >= 0 },
      { key: 'cat:dier', label: 'een dier', has: (r) => r.cat === 'dier' },
      { key: 'cat:eten', label: 'eten', has: (r) => r.cat === 'eten' },
    ];
    const validProps = props.filter((pr) => {
      const yes = RIDDLES.filter(pr.has).map((r) => content.word(r.w)).filter((w): w is Word => !!w && !!w.pic);
      return independentCount(yes) >= 3;
    });
    if (validProps.length) {
      const pr = ctx.fresh(validProps, 'oddone.prop', (x) => x.key);
      const yesWords = RIDDLES.filter(pr.has).map((r) => content.word(r.w)).filter((w): w is Word => !!w && !!w.pic);
      const same = pickMany(ctx.fresh, yesWords, 3, 'oddone.yes.' + pr.key);
      // Odd word MUST be in RIDDLES, MUST NOT have the property, and MUST NOT share category/theme with all 3 same items!
      const noWords = RIDDLES.filter((r) => !pr.has(r)).map((r) => content.word(r.w)).filter((w): w is Word => {
        if (!w || !w.pic) return false;
        if (same.some((s) => confusable(s, w))) return false;
        if (pr.key.indexOf('cat:') === 0) return !matchesCat(w, pr.key.slice(4));
        // For colour/trait properties, ensure the odd word also comes from a DIFFERENT category so a child can't misread it as theme-grouped!
        if (pr.key.indexOf('col:') === 0) return rColSafe(w.w, pr.key.slice(4));
        return true;
      });
      const oddPool = noWords.length ? noWords : all.filter((w) => !same.some((s) => confusable(s, w)));
      const odd = ctx.fresh(oddPool, 'oddone.odd.' + pr.key, (w) => w.w);
      return {
        kind: 'prop',
        groupLabel: pr.label,
        groupKey: pr.key,
        same,
        odd,
        options: makeOptions(odd, same, ctx.rng, (w) => w.w),
      };
    }
  }

  const themeList = (lv <= 1 ? ODD_BROAD_THEMES : ODD_NARROW_THEMES)
    .filter((t) => independentCount(membersOfTheme(t).filter((w) => !!w.pic)) >= 3);
  const theme = ctx.fresh(themeList, 'oddone.theme.' + lv, (t) => t);
  const samePool = membersOfTheme(theme).filter((w) => !!w.pic);
  const same = pickMany(ctx.fresh, samePool, 3, 'oddone.same.' + theme);

  // Odd word must not belong to theme OR any overlapping family, and must not be confusable with any of the 3!
  const oddPool = all.filter((w) => {
    if (wordInThemeFamily(w, theme)) return false;
    if (same.some((s) => confusable(s, w))) return false;
    // Also reject if same description category as all 3
    const rw = riddleFor(w.w);
    if (rw) {
      const sameCats = same.map((s) => riddleFor(s.w)?.cat).filter((c): c is string => !!c);
      if (sameCats.indexOf(rw.cat) >= 0) return false;
    }
    return true;
  });
  const odd = ctx.fresh(oddPool.length ? oddPool : all.filter((w) => same.every((s) => !confusable(s, w))), 'oddone.odd.' + theme, (w) => w.w);

  return {
    kind: lv <= 1 ? 'broad' : 'narrow',
    groupLabel: (THEME_META[theme] && THEME_META[theme].label) || theme,
    groupKey: theme,
    same,
    odd,
    options: makeOptions(odd, same, ctx.rng, (w) => w.w),
  };
}

function rColSafe(w: string, col: string): boolean {
  const r = riddleFor(w);
  return !!r && r.col.indexOf(col) < 0;
}

/* ============================== 5. words.opposites ============================== */
export interface OppositesQ {
  target: Word;
  opposite: Word;
  options: Option<Word>[];
  showPromptPic: boolean;
}

export function validOppositePairs(): { a: Word; b: Word }[] {
  const out: { a: Word; b: Word }[] = [];
  for (const [wa, wb] of OPPOSITES) {
    const a = content.word(wa), b = content.word(wb);
    if (a && b && a.pic && b.pic) out.push({ a, b });
  }
  return out;
}

export function genOpposites(_p: ProgressView, ctx: GenCtx): OppositesQ {
  const pairs = validOppositePairs();
  const pr = ctx.fresh(pairs, 'opposites.pair', (x) => x.a.w + '-' + x.b.w);
  const flip = ctx.rng.chance(0.5);
  const target = flip ? pr.b : pr.a;
  const opposite = flip ? pr.a : pr.b;
  const nOpt = ctx.level <= 1 ? 2 : ctx.level === 2 ? 3 : 4;

  // Build distractor pool from other opposite words (so cards look visually similar in concept!), avoiding close pairs!
  const oppWords: Word[] = [];
  for (const p2 of pairs) {
    if (oppWords.indexOf(p2.a) < 0) oppWords.push(p2.a);
    if (oppWords.indexOf(p2.b) < 0) oppWords.push(p2.b);
  }
  const cands = oppWords.filter((w) => (
    w.w !== target.w &&
    w.w !== opposite.w &&
    !confusable(w, target) &&
    !confusable(w, opposite) &&
    !oppsTooClose(w.w, target.w) &&
    !oppsTooClose(w.w, opposite.w)
  ));
  const wrongs: Word[] = [];
  for (const w of ctx.rng.shuffle(cands)) {
    if (wrongs.length >= nOpt - 1) break;
    if (wrongs.every((x) => !confusable(x, w) && !oppsTooClose(x.w, w.w))) wrongs.push(w);
  }
  if (wrongs.length < nOpt - 1) {
    for (const w of ctx.rng.shuffle(picturedWords())) {
      if (wrongs.length >= nOpt - 1) break;
      if (w.w !== target.w && w.w !== opposite.w && !confusable(w, target) && !confusable(w, opposite) && wrongs.every((x) => !confusable(x, w))) {
        wrongs.push(w);
      }
    }
  }
  return {
    target,
    opposite,
    options: makeOptions(opposite, wrongs, ctx.rng, (w) => w.w),
    showPromptPic: ctx.level <= 2,
  };
}

/* ============================== 6. words.dehet ============================== */
export type DeHetKind = 'noun' | 'plural' | 'dim';
export interface DeHetItem {
  id: string;
  word: Word;
  art: 'de' | 'het';
  kind: DeHetKind;
  displayLabel: string;
  bareSay: string;
  fullSay: string[];
}
export interface DeHetQ {
  mode: 'noun' | 'rule';
  items: DeHetItem[];
  focus: Word;
}

function validDeHetForms(): { form: NounForm; word: Word }[] {
  const out: { form: NounForm; word: Word }[] = [];
  for (const form of DEHET_FORMS) {
    const word = content.word(form.w);
    if (word && word.pic && (word.art === 'de' || word.art === 'het')) out.push({ form, word });
  }
  return out;
}

export function genDeHet(_p: ProgressView, ctx: GenCtx): DeHetQ {
  const lv = ctx.level;
  if (lv >= 3) {
    // Plural (always de!) and diminutive (always het!)
    const forms = validDeHetForms();
    const chosen: { form: NounForm; word: Word }[] = [];
    let pool = forms.slice();
    while (chosen.length < 6 && pool.length) {
      const pick = ctx.fresh(pool, 'dehet.rule', (x) => x.form.w);
      chosen.push(pick);
      pool = pool.filter((x) => !confusable(x.word, pick.word));
    }
    const kinds: ('plural' | 'dim')[] = ctx.rng.shuffle(['plural', 'plural', 'plural', 'dim', 'dim', 'dim']);
    const items: DeHetItem[] = chosen.map((c, i) => {
      const kind = kinds[i % kinds.length];
      const art: 'de' | 'het' = kind === 'plural' ? 'de' : 'het';
      const label = kind === 'plural' ? c.form.pl : c.form.dim;
      return {
        id: (kind === 'plural' ? 'pl-' : 'dim-') + c.form.w,
        word: c.word,
        art,
        kind,
        displayLabel: label,
        bareSay: 'v/' + formLineId(kind === 'plural' ? 'bare_pl' : 'bare_dim', c.form.w),
        fullSay: ['v/' + formLineId(kind === 'plural' ? 'pl' : 'dim', c.form.w)],
      };
    });
    return {
      mode: 'rule',
      items: ctx.rng.shuffle(items),
      focus: chosen[0].word,
    };
  }

  const per = lv <= 1 ? 2 : 3;
  const dePool = articleWords('de');
  const hetPool = articleWords('het');
  const des = pickMany(ctx.fresh, dePool, per, 'dehet.de');
  const hets = pickMany(ctx.fresh, hetPool, per, 'dehet.het', (c) => des.every((d) => !confusable(d, c)));
  const combined = des.concat(hets);
  const items: DeHetItem[] = combined.map((w) => ({
    id: 'n-' + w.w,
    word: w,
    art: w.art as 'de' | 'het',
    kind: 'noun',
    displayLabel: w.w,
    bareSay: 'w/' + w.w,
    fullSay: articleSay(w),
  }));
  return {
    mode: 'noun',
    items: ctx.rng.shuffle(items),
    focus: combined[0],
  };
}

/* ============================== 7. words.spy ============================== */
export type SpyKind = 'sound' | 'cat' | 'col';
export interface SpyQ {
  kind: SpyKind;
  scene: 'meadow' | 'kitchen' | 'park';
  count: number;
  target: Word;
  items: Word[];
  soundG: string | null;
  cat: string | null;
  col: string | null;
  say: string[];
  clueText: string;
}

export function genSpy(_p: ProgressView, ctx: GenCtx): SpyQ {
  const lv = ctx.level;
  const count = lv <= 1 ? 6 : lv === 2 ? 8 : 10;
  const scenes: SpyQ['scene'][] = ['meadow', 'kitchen', 'park'];
  const scene = scenes[ctx.index % scenes.length];

  let kind: SpyKind = 'sound';
  if (lv === 2) kind = ctx.index % 2 === 0 ? 'cat' : 'col';
  else if (lv >= 3) kind = (['sound', 'cat', 'col'] as const)[ctx.index % 3];

  const all = picturedWords();

  if (kind === 'sound') {
    const reliable = all.filter((w) => startKey(w) !== null && spokenStartG(w) !== null);
    const target = pickFocusWord(ctx, reliable, 'spy.sound');
    const tk = startKey(target) as string;
    const g = spokenStartG(target) as string;
    const wrongPool = all.filter((w) => {
      if (confusable(w, target)) return false;
      const k = startKey(w);
      return k !== null && k !== tk;
    });
    const wrongs = pickMany(ctx.fresh, wrongPool, count - 1, 'spy.wrong.sound');
    return {
      kind: 'sound',
      scene,
      count,
      target,
      items: ctx.rng.shuffle([target].concat(wrongs)),
      soundG: g,
      cat: null,
      col: null,
      say: ['v/words.spy.sound' + ((ctx.index % 2) + 1), 'ph/' + g],
      clueText: g,
    };
  }

  if (kind === 'cat') {
    const validCats = SPY_CATS.filter((c) => riddleWordsInCat(c.cat).length >= 1);
    const pickCat = ctx.fresh(validCats, 'spy.cat', (c) => c.cat);
    const catPool = riddleWordsInCat(pickCat.cat);
    const target = ctx.fresh(catPool, 'spy.cat.target.' + pickCat.cat, (w) => w.w);
    // Distractors MUST NOT match this category (neither in RIDDLES nor in words.json overlapping themes)!
    const wrongPool = RIDDLES
      .map((r) => content.word(r.w))
      .filter((w): w is Word => !!w && !!w.pic && !confusable(w, target) && !matchesCat(w, pickCat.cat));
    const wrongs = pickMany(ctx.fresh, wrongPool, count - 1, 'spy.wrong.cat');
    return {
      kind: 'cat',
      scene,
      count,
      target,
      items: ctx.rng.shuffle([target].concat(wrongs)),
      soundG: null,
      cat: pickCat.cat,
      col: null,
      say: ['v/' + pickCat.lineId],
      clueText: pickCat.label,
    };
  }

  // Colour spy: only pick distractors from RIDDLES whose colour list definitely excludes `col`!
  const validCols = SPY_COLOURS.filter((c) => RIDDLES.some((r) => r.col.length === 1 && r.col[0] === c.col) || RIDDLES.some((r) => r.col.indexOf(c.col) >= 0));
  const pickCol = ctx.fresh(validCols, 'spy.col', (c) => c.col);
  const colTargets = RIDDLES.filter((r) => r.col.indexOf(pickCol.col) >= 0)
    .map((r) => content.word(r.w))
    .filter((w): w is Word => !!w && !!w.pic);
  const singleCol = colTargets.filter((w) => {
    const r = riddleFor(w.w);
    return !!r && r.col.length === 1;
  });
  const target = ctx.fresh(singleCol.length ? singleCol : colTargets, 'spy.col.target.' + pickCol.col, (w) => w.w);
  const wrongPool = RIDDLES
    .map((r) => content.word(r.w))
    .filter((w): w is Word => !!w && !!w.pic && !confusable(w, target) && !matchesCol(w, pickCol.col));
  const wrongs = pickMany(ctx.fresh, wrongPool, count - 1, 'spy.wrong.col');
  return {
    kind: 'col',
    scene,
    count,
    target,
    items: ctx.rng.shuffle([target].concat(wrongs)),
    soundG: null,
    cat: null,
    col: pickCol.col,
    say: ['v/' + pickCol.lineId],
    clueText: pickCol.col,
  };
}

/* ============================== 8. words.shadow ============================== */
export type ShadowMode = 'pickPic' | 'pickShadow' | 'zoom';
export interface ShadowQ {
  mode: ShadowMode;
  target: Word;
  options: Option<Word>[];
}

export function genShadow(_p: ProgressView, ctx: GenCtx): ShadowQ {
  const lv = ctx.level;
  const mode: ShadowMode = lv <= 1 ? 'pickPic' : lv === 2 ? 'pickShadow' : 'zoom';
  const all = picturedWords();

  if (mode === 'zoom') {
    const withFocus = all.filter((w) => hasZoomFocus(w.pic) && w.theme.every((t) => t !== 'kleuren' && t !== 'getallen'));
    const target = pickFocusWord(ctx, withFocus.length ? withFocus : all, 'shadow.zoom');
    const tBin = localBin(target.pic);
    // Prefer distractors whose colour bins do NOT overlap the zoomed cell's dominant colour bin (lb)
    const distinctCol = all.filter((w) => {
      if (confusable(w, target)) return false;
      if (tBin === null) return !colourBinsOverlap(target.pic, w.pic);
      return !colourBinsOverlap(target.pic, w.pic) || localBin(w.pic) !== tBin;
    });
    const nonBin = distinctCol.filter((w) => !colourBinsOverlap(target.pic, w.pic));
    const wrongs: Word[] = [];
    for (const w of ctx.rng.shuffle(nonBin.concat(distinctCol))) {
      if (wrongs.length >= 3) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
    if (wrongs.length < 3) {
      for (const w of ctx.rng.shuffle(all.filter((x) => !confusable(x, target)))) {
        if (wrongs.length >= 3) break;
        if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
      }
    }
    return {
      mode,
      target,
      options: makeOptions(target, wrongs, ctx.rng, (w) => w.w),
    };
  }

  // Silhouette shadow: skip generic full-square emojis (fill > 0.86) so silhouettes are clearly recognizable!
  const goodShapes = all.filter((w) => {
    const fill = maskFillRatio(w.pic);
    return fill > 0.15 && fill < 0.84 && w.theme.every((t) => t !== 'kleuren' && t !== 'getallen');
  });
  const pool = goodShapes.length >= 10 ? goodShapes : all;
  const target = pickFocusWord(ctx, pool, 'shadow.' + mode);
  const nOpt = lv <= 1 ? 3 : 4;
  // Choose distractors whose 16x16 silhouette IoU is clearly different from target AND from each other!
  const diffPool = pool.filter((w) => !confusable(w, target) && maskIoU(target.pic, w.pic) < 0.68);
  const wrongs: Word[] = [];
  for (const w of ctx.rng.shuffle(diffPool)) {
    if (wrongs.length >= nOpt - 1) break;
    if (wrongs.every((x) => !confusable(x, w) && maskIoU(x.pic, w.pic) < 0.72)) wrongs.push(w);
  }
  if (wrongs.length < nOpt - 1) {
    for (const w of ctx.rng.shuffle(pool.filter((x) => !confusable(x, target) && maskIoU(target.pic, x.pic) < 0.78))) {
      if (wrongs.length >= nOpt - 1) break;
      if (wrongs.every((x) => !confusable(x, w))) wrongs.push(w);
    }
  }
  return {
    mode,
    target,
    options: makeOptions(target, wrongs, ctx.rng, (w) => w.w),
  };
}

export function allWordItems(): string[] {
  return picturedWords().map(wordItem);
}
export function riddleWordItems(): string[] {
  return availableRiddles().map((x) => wordItem(x.word));
}
export function deHetWordItems(): string[] {
  return articleWords().map(wordItem);
}
export function oppositeWordItems(): string[] {
  const s = new Set<string>();
  for (const p of validOppositePairs()) { s.add(wordItem(p.a)); s.add(wordItem(p.b)); }
  return Array.from(s);
}
