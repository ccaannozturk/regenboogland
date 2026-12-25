import { content } from '@/core/content';
import { grItem } from '@/core/lexicon';
import { pickGraphemeDistractors, soundAlike } from '@/core/variety';
import type { ProgressView, Word } from '@/core/types';
import { capital, confusable, endKey, fam, hasSoundAnywhere, indepAt, independent, isVowelG, labelFor, pickLetter, pickMany, startKey, wordsAt } from './kit';
import type { GenCtx, Pos } from './kit';

/* Question generators of the Letterbos. Pure functions (no Preact), so the unit tests can run thousands of them. */

export const POS_LINE: Record<Pos, string> = { start: 'start', mid: 'mid', end: 'end' };

/** open graphemes that have at least `n` reliable words at a position */
export function lettersAt(p: ProgressView, pos: Pos, n: number): string[] {
  return p.graphemes().filter((g) => indepAt(g, pos) >= n);
}
export function knownLetters(p: ProgressView): string[] {
  return p.graphemes().filter((g) => p.openAll || p.isKnown(grItem(g)) || p.bestBox(grItem(g)) >= 3);
}
function lookAlikes(g: string): string[] {
  const out: string[] = [];
  for (const pr of content.curriculum().lookAlike || []) { if (pr[0] === g) out.push(pr[1]); else if (pr[1] === g) out.push(pr[0]); }
  return out;
}
/** pick n graphemes with different sounds, starting with `first` */
function otherLetters(ctx: GenCtx, pool: string[], first: string[], n: number, pos: Pos): string[] {
  const out = first.slice();
  for (const g of ctx.rng.shuffle(pool)) {
    if (out.length >= n) break;
    if (out.every((x) => fam(x, pos) !== fam(g, pos))) out.push(g);
  }
  return out;
}

/* ============================== letters.meet ============================== */
export interface MeetQ { g: string; words: Word[]; tiles: string[]; positions: Pos[] }
export function genMeet(p: ProgressView, ctx: GenCtx): MeetQ {
  const g = pickLetter(p, ctx, p.graphemes(), 'meet.letter');
  const picked: Word[] = [];
  const positions: Pos[] = [];
  const order: Pos[] = ['start', 'end', 'mid'];
  for (const pos of order) {
    if (picked.length >= 6) break;
    const cands = wordsAt(g, pos).filter((w) => picked.every((x) => !confusable(x, w)));
    const take = pickMany(ctx.fresh, cands, 6 - picked.length, 'meet.word.' + g + '.' + pos);
    for (const w of take) { picked.push(w); positions.push(pos); }
  }
  const nTiles = ctx.level >= 2 ? 4 : 3;
  const wrong = pickGraphemeDistractors(g, p.graphemes(), nTiles - 1, ctx.level >= 2 ? 'look' : 'random', ctx.rng, true);
  const tiles = ctx.rng.shuffle([g].concat(wrong));
  return { g, words: picked, tiles, positions };
}

/* ============================== letters.balloons ============================== */
export interface Balloon { key: string; g: string; text: string; right: boolean }
export interface BalloonsQ { g: string; balloons: Balloon[] }
export function genBalloons(p: ProgressView, ctx: GenCtx): BalloonsQ {
  const g = pickLetter(p, ctx, p.graphemes(), 'balloons.letter');
  const nRight = ctx.level <= 1 ? 3 : 4;
  const nWrong = ctx.level <= 1 ? 3 : 4;
  const kinds = ctx.level >= 2 ? 'look' : 'random';
  const pool = pickGraphemeDistractors(g, p.graphemes(), 4, kinds, ctx.rng, true);
  const wrongG = pool.length ? pool : pickGraphemeDistractors(g, p.graphemes(), 2, 'random', ctx.rng, false);
  const cap = capital(g);
  const show = (x: string): string => {
    const c = capital(x);
    return ctx.level >= 3 && c && ctx.rng.chance(0.45) ? c : x;
  };
  const balloons: Balloon[] = [];
  for (let i = 0; i < nRight; i++) balloons.push({ key: 'r' + i, g, text: ctx.level >= 3 && cap && (i % 2 === 1) ? cap : g, right: true });
  for (let i = 0; i < nWrong; i++) { const w = wrongG[i % wrongG.length]; balloons.push({ key: 'w' + i, g: w, text: show(w), right: false }); }
  return { g, balloons: ctx.rng.shuffle(balloons) };
}

/* ============================== letters.memory ============================== */
export interface MemCard { id: string; pair: string; kind: 'letter' | 'cap' | 'pic'; text?: string; pic?: string; say: string; label?: string }
export interface MemoryQ { cards: MemCard[]; pairs: number; item: string; mode: string }
export function memoryPairs(level: number): number { return [3, 4, 4, 6, 8][Math.min(4, Math.max(0, level - 1))]; }
export function genMemory(p: ProgressView, ctx: GenCtx): MemoryQ {
  const pairs = memoryPairs(ctx.level);
  const open = p.graphemes();
  // which pair kinds: 1 identical letters, 2 big-small, 3 letter-picture, 4/5 mixed
  const kindFor = (i: number): 'letter' | 'cap' | 'pic' => {
    if (ctx.level <= 1) return 'letter';
    if (ctx.level === 2) return 'cap';
    if (ctx.level === 3) return 'pic';
    return (['pic', 'cap', 'letter', 'pic', 'cap', 'pic', 'letter', 'cap'] as const)[i % 8];
  };
  const withPic = open.filter((g) => wordsAt(g, 'start').length > 0);
  const withCap = open.filter((g) => capital(g));
  const letters: string[] = [];
  const kinds: ('letter' | 'cap' | 'pic')[] = [];
  const first = pickLetter(p, ctx, open, 'memory.letter');
  const take = (g: string): void => { letters.push(g); };
  take(first);
  const lookLevel = ctx.level >= 4 ? lookAlikes(first).filter((x) => open.indexOf(x) >= 0) : [];
  if (lookLevel.length && lookLevel[0] !== first) take(lookLevel[0]);
  for (const g of ctx.rng.shuffle(open)) {
    if (letters.length >= pairs) break;
    if (letters.every((x) => fam(x) !== fam(g))) take(g);
  }
  // assign kinds; swap letters so the kind fits the letter
  const picCount = letters.filter((g) => withPic.indexOf(g) >= 0).length;
  for (let i = 0; i < letters.length; i++) {
    let k = kindFor(i);
    if (k === 'pic' && withPic.indexOf(letters[i]) < 0) k = 'letter';
    if (k === 'cap' && withCap.indexOf(letters[i]) < 0) k = 'letter';
    kinds.push(k);
  }
  void picCount;
  const cards: MemCard[] = [];
  const used: Word[] = [];
  letters.forEach((g, i) => {
    const k = kinds[i];
    const pair = 'p' + i;
    if (k === 'pic') {
      const cands = wordsAt(g, 'start').filter((w) => used.every((x) => !confusable(x, w)));
      const w = cands.length ? ctx.fresh(cands, 'memory.pic.' + g, (x) => x.w) : null;
      if (w) {
        used.push(w);
        cards.push({ id: pair + 'a', pair, kind: 'letter', text: g, say: 'ph/' + g });
        cards.push({ id: pair + 'b', pair, kind: 'pic', pic: w.pic, say: 'w/' + w.w, label: labelFor(p, w) });
        return;
      }
    }
    if (k === 'cap') {
      cards.push({ id: pair + 'a', pair, kind: 'letter', text: g, say: 'ph/' + g });
      cards.push({ id: pair + 'b', pair, kind: 'cap', text: capital(g) || g, say: 'ph/' + g });
      return;
    }
    cards.push({ id: pair + 'a', pair, kind: 'letter', text: g, say: 'ph/' + g });
    cards.push({ id: pair + 'b', pair, kind: 'letter', text: g, say: 'ph/' + g });
  });
  const mode = ctx.level <= 1 ? 'letters' : ctx.level === 2 ? 'bigsmall' : ctx.level === 3 ? 'pictures' : 'mixed';
  return { cards: ctx.rng.shuffle(cards), pairs: cards.length / 2, item: grItem(first), mode };
}

/* ============================== letters.baskets ============================== */
export interface BasketsQ { pos: Pos; baskets: string[]; items: { id: string; word: Word; basket: string }[]; focus: string }
function onlyVowel(w: Word, g: string): boolean { return w.g.filter(isVowelG).length === 1 && w.g.indexOf(g) >= 0; }
export function genBaskets(p: ProgressView, ctx: GenCtx): BasketsQ {
  const lv = ctx.level;
  let pos: Pos = lv >= 5 ? 'mid' : lv === 4 ? 'end' : 'start';
  let nBaskets = lv === 1 ? 2 : lv === 2 ? 3 : lv === 3 ? 4 : lv === 4 ? 2 + (ctx.index % 2) : 3;
  const per = 2;
  const poolFor = (ps: Pos): string[] => {
    if (ps === 'mid') return p.graphemes().filter((g) => ['a', 'e', 'i', 'o', 'u'].indexOf(g) >= 0 && wordsAt(g, 'mid').filter((w) => onlyVowel(w, g)).length >= per);
    return lettersAt(p, ps, per + 1);
  };
  let pool = poolFor(pos);
  if (pool.length < 2 && pos !== 'start') { pos = 'start'; pool = poolFor('start'); }
  if (pool.length < 2) pool = p.graphemes().filter((g) => wordsAt(g, 'start').length + wordsAt(g, 'end').length > 0);
  nBaskets = Math.max(2, Math.min(nBaskets, pool.length));
  const f = ctx.focus();
  const firstL = f && f.indexOf('gr:') === 0 && pool.indexOf(f.slice(3)) >= 0 ? f.slice(3) : pickLetter(p, ctx, pool, 'baskets.letter.' + pos);
  const letters = otherLetters(ctx, pool, [firstL], nBaskets, pos);
  const items: BasketsQ['items'] = [];
  const chosen: Word[] = [];
  for (const g of letters) {
    let cands = wordsAt(g, pos);
    if (pos === 'mid') cands = cands.filter((w) => onlyVowel(w, g));
    cands = cands.filter((w) => chosen.every((x) => !confusable(x, w)));
    const take = pickMany(ctx.fresh, cands, per, 'baskets.' + pos + '.' + g);
    for (const w of take) { chosen.push(w); items.push({ id: w.w, word: w, basket: g }); }
  }
  return { pos, baskets: letters, items: ctx.rng.shuffle(items), focus: firstL };
}

/* ============================== letters.monster ============================== */
export interface MonsterQ { g: string; mode: 'start' | 'end' | 'has'; items: { id: string; word: Word; eat: boolean }[]; colour: number }
export function genMonster(p: ProgressView, ctx: GenCtx): MonsterQ {
  const mode: MonsterQ['mode'] = ctx.level <= 1 ? 'start' : ctx.level === 2 ? 'end' : 'has';
  const posOf = (m: MonsterQ['mode']): Pos[] => (m === 'start' ? ['start'] : m === 'end' ? ['end'] : ['start', 'mid', 'end']);
  const rightFor = (g: string, m: MonsterQ['mode']): Word[] => {
    const seen = new Set<string>();
    const out: Word[] = [];
    for (const ps of posOf(m)) for (const w of wordsAt(g, ps)) if (!seen.has(w.w)) { seen.add(w.w); out.push(w); }
    return out;
  };
  let m = mode;
  const enough = (g: string, mm: MonsterQ['mode'], n: number): boolean => independent(rightFor(g, mm), 'mon|' + g + '|' + mm) >= n;
  let pool = p.graphemes().filter((g) => enough(g, m, 3));
  if (pool.length < 1) { m = 'has'; pool = p.graphemes().filter((g) => enough(g, 'has', 3)); }
  if (pool.length < 1) pool = p.graphemes().filter((x) => enough(x, 'has', 1));
  const g = pickLetter(p, ctx, pool, 'monster.letter.' + m);
  const nRight = 3;
  const nWrong = ctx.level <= 1 ? 3 : 4;
  const right = pickMany(ctx.fresh, rightFor(g, m), nRight, 'monster.right.' + g + '.' + m);
  const key = fam(g, m === 'end' ? 'end' : 'start');
  const wrongPool = content.words().filter((w) => {
    if (right.some((r) => confusable(r, w))) return false;
    if (m === 'start') { const k = startKey(w); return k !== null && k !== key && (ctx.level > 1 || !hasSoundAnywhere(w, g)); }
    if (m === 'end') { const k = endKey(w); return k !== null && k !== key; }
    return !hasSoundAnywhere(w, g) && w.pic.length > 0;
  });
  const wrong = pickMany(ctx.fresh, wrongPool, nWrong, 'monster.wrong.' + m, (c, chosen) => chosen.concat(right).every((x) => !confusable(x, c)));
  const items = ctx.rng.shuffle(right.map((w) => ({ id: w.w, word: w, eat: true })).concat(wrong.map((w) => ({ id: w.w, word: w, eat: false }))));
  return { g, mode: m, items, colour: ctx.rng.int(3) };
}

/* ============================== letters.inword ============================== */
export interface InwordQ { word: Word; target: string; tiles: { key: string; g: string; right: boolean }[]; look: string | null }
/** physical occurrences of the letters equal the grapheme occurrences (no 'a' hidden inside 'aa', no 'e' inside 'ee') */
function cleanCount(w: Word, g: string): number {
  const n = w.g.filter((x) => x === g).length;
  let phys = 0;
  for (let i = 0; i + g.length <= w.w.length; i++) if (w.w.substr(i, g.length) === g) phys++;
  return n === phys ? n : 0;
}
let memoFor: Word[] | null = null;
const memo = new Map<string, Word[]>();
export function inwordCandidates(p: ProgressView, g: string, lv: number): Word[] {
  const ws = content.words();
  if (memoFor !== ws) { memo.clear(); memoFor = ws; }
  const key = p.graphemes().join(',') + '|' + g + '|' + (lv >= 3 ? 1 : 0);
  const hit = memo.get(key);
  if (hit) return hit;
  const out = inwordCandidatesRaw(p, g, lv);
  memo.set(key, out);
  return out;
}
function inwordCandidatesRaw(p: ProgressView, g: string, lv: number): Word[] {
  return content.words().filter((w) => p.canUseWord(w) && /^[a-z]+$/.test(w.w) && w.g.join('') === w.w && w.g.length >= 3 && w.g.length <= (lv >= 3 ? 9 : 7) && cleanCount(w, g) > 0);
}
export function genInword(p: ProgressView, ctx: GenCtx): InwordQ {
  const open = p.graphemes();
  const lv = ctx.level;
  const ok = open.filter((g) => inwordCandidates(p, g, lv).length >= 2);
  let look: string | null = null;
  let g: string;
  let words: Word[];
  if (lv >= 3) {
    // look-alike level: the word holds the letter AND a look-alike of it
    const withLook = ok.filter((x) => lookAlikes(x).some((l) => inwordCandidates(p, x, lv).some((w) => w.g.indexOf(l) >= 0 && cleanCount(w, l) > 0)));
    if (withLook.length) {
      g = pickLetter(p, ctx, withLook, 'inword.letter.look');
      const ls = lookAlikes(g).filter((l) => inwordCandidates(p, g, lv).some((w) => w.g.indexOf(l) >= 0 && cleanCount(w, l) > 0));
      look = ctx.rng.pick(ls);
      const lk = look;
      words = inwordCandidates(p, g, lv).filter((w) => w.g.indexOf(lk) >= 0 && cleanCount(w, lk) > 0);
      return buildInword(ctx, g, words, look);
    }
  }
  g = pickLetter(p, ctx, ok.length ? ok : open, 'inword.letter');
  words = inwordCandidates(p, g, lv);
  if (lv >= 2) { const multi = words.filter((w) => cleanCount(w, g) >= 2); if (multi.length >= 2 && ctx.rng.chance(0.6)) words = multi; }
  else words = words.filter((w) => cleanCount(w, g) === 1).concat([]);
  if (!words.length) words = inwordCandidates(p, g, lv);
  if (!words.length) words = content.words().filter((w) => /^[a-z]+$/.test(w.w) && w.g.join('') === w.w && w.g.indexOf(g) >= 0 && cleanCount(w, g) > 0);
  if (!words.length) { g = 'k'; words = content.words().filter((w) => w.g.indexOf('k') >= 0 && cleanCount(w, 'k') > 0); }
  return buildInword(ctx, g, words, null);
}
function buildInword(ctx: GenCtx, g: string, words: Word[], look: string | null): InwordQ {
  const word = ctx.fresh(words, 'inword.word', (w) => w.w);
  return { word, target: g, look, tiles: word.g.map((x, i) => ({ key: 't' + i, g: x, right: x === g })) };
}
export function inwordPool(p: ProgressView): string[] { return p.graphemes().filter((g) => inwordCandidates(p, g, 1).length >= 2); }

/* ============================== letters.bigsmall ============================== */
export interface BigSmallQ { pairs: { g: string; cap: string }[]; variant: 'trein' | 'sleutel' }
export function genBigSmall(p: ProgressView, ctx: GenCtx): BigSmallQ {
  const n = ctx.level <= 1 ? 3 : ctx.level === 2 ? 4 : 5;
  const known = knownLetters(p).filter((g) => capital(g));
  const open = p.graphemes().filter((g) => capital(g));
  const pool = known.length >= 3 ? known : open;
  const first = pickLetter(p, ctx, pool, 'bigsmall.letter', 'see');
  const letters: string[] = [first];
  if (ctx.level >= 2) {
    const la = lookAlikes(first).filter((x) => pool.indexOf(x) >= 0 && capital(x));
    if (la.length) letters.push(ctx.rng.pick(la));
  }
  for (const g of ctx.rng.shuffle(pool)) {
    if (letters.length >= Math.min(n, pool.length)) break;
    if (letters.indexOf(g) < 0 && capital(g)) letters.push(g);
  }
  // no two pairs that look the same in either case (e.g. 'ij' 'IJ' with 'i' 'I' is fine, but the caps must differ)
  const pairs = letters.map((g) => ({ g, cap: capital(g) as string }));
  return { pairs: ctx.rng.shuffle(pairs), variant: ctx.rng.chance(0.5) ? 'trein' : 'sleutel' };
}

export { soundAlike };
