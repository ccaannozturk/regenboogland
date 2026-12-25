import { content } from '@/core/content';
import { speak } from '@/native/bridge';
import { audio } from '@/audio';
import type { MakeCtx } from '@/ui';
import type { ProgressView, Word } from '@/core/types';
import { lookScore, soundKey, soundScore, wordSoundKey } from '@/core/variety';
import type { Rng } from '@/core/rng';
import extraWords from '@content/words-extra.json';
import bookWords from '@content/words-books.json';

/** A word entry with the extra fields of content/words*.json that the shared Word type does not list. */
export interface RW extends Word {
  irr?: boolean;
  sight?: boolean;
  alt?: string[];
  first?: string;
  last?: string;
  pos?: string;
}

/* ------------------------------------------------------------------ word banks */
/** All words with a picture (words.json). */
export function pictured(): RW[] { return content.words() as RW[]; }
/** Words without a picture (words-extra.json): sight words, little words, action words. Used as text only. */
let extraCache: RW[] | null = null;
export function extras(): RW[] {
  if (!extraCache) extraCache = (extraWords as unknown as RW[]).filter((w) => w && typeof w.w === 'string' && Array.isArray(w.g));
  return extraCache;
}
export function textWords(): RW[] { return pictured().concat(extras()); }

/** Words that may appear in reading tasks: regular spelling and every grapheme open. Sight words are always allowed. */
export function readable(p: ProgressView, w: RW): boolean {
  if (w.sight || (content.curriculum().sight.indexOf(w.w) >= 0)) return true;
  return !w.irr && p.canUseWord(w);
}
export function readablePics(p: ProgressView): RW[] { return pictured().filter((w) => readable(p, w)); }

/* ------------------------------------------------------------------ audio for single words */
let audioSet: Set<string> | null = null;
function audioWords(): Set<string> {
  if (!audioSet) {
    audioSet = new Set<string>();
    for (const w of textWords()) audioSet.add(w.w);
    for (const w of (bookWords as { w: string }[])) audioSet.add(w.w);
  }
  return audioSet;
}
/** Normalise a token of running text: lowercase letters only. */
export function norm(t: string): string { return t.toLowerCase().replace(/[^a-zëïéèüöäê]/g, ''); }
/** Audio id for a word if a clip is (or will be made) for it, else null. */
export function wordClip(word: string): string | null {
  const n = norm(word);
  if (n === 'mila') return '@name';
  return audioWords().has(n) ? 'w/' + n : null;
}
/** Say one word: its clip when it exists, otherwise the system voice. Resolves when done. */
export function sayWord(word: string): Promise<void> {
  const c = wordClip(word);
  if (c) return audio.play(c);
  audio.stop();
  return speak(norm(word));
}
/** The picture id of a word is mostly the word; the other way round for tapping scene pictures. */
export function wordOfPic(pic: string): string {
  const w = pictured().find((x) => x.pic === pic);
  return w ? w.w : pic;
}

/* ------------------------------------------------------------------ patterns */
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'aa', 'ee', 'oo', 'uu', 'oe', 'eu', 'ie', 'ou', 'au', 'ui', 'ij', 'ei', 'y']);
const SHORT = new Set(['a', 'e', 'i', 'o', 'u']);
export function cvPattern(w: Word): string { return w.g.map((g) => (VOWELS.has(g) ? 'V' : 'C')).join(''); }
/** Graphemes that are not taught as plain sounds in the first blending levels. */
const ODD = new Set(['c', 'q', 'x', 'y']);
export function hasOdd(w: Word): boolean { return w.g.some((g) => ODD.has(g)); }
/** 1 CVC short vowel, 2 CVC with a long vowel (CVVC), 3 CCVC, 4 CVCC, 5 two syllables, 0 = not for blending. */
export function blendLevel(w: RW): number {
  if (w.irr || hasOdd(w) || w.g.length > 7) return 0;
  const pat = cvPattern(w);
  if (w.syl.length === 2) return w.g.length >= 4 ? 5 : 0;
  if (w.syl.length !== 1) return 0;
  if (pat === 'CVC') { const v = w.g[1]; return SHORT.has(v) ? 1 : 2; }
  if (pat === 'CCVC') return 3;
  if (pat === 'CVCC') return 4;
  return 0;
}

/* ------------------------------------------------------------------ sounds */
const FOLD: Record<string, string> = { v: 'f', z: 's', sch: 's', ng: 'ng' };
const DEVOICE: Record<string, string> = { d: 't', b: 'p', v: 'f', z: 's', g: 'ch' };
/** Key under which two graphemes sound the same, or close enough that a 6 year old cannot tell them apart. */
export function sKey(g: string): string { const k = soundKey(g); return FOLD[k] || k; }
/** First sound: graphemes as they are said at the start of a word. Words that start with a letter that is not said as its sound give null. */
export function firstGrapheme(w: RW): string | null {
  const g = w.g[0];
  if (g === 'c' || g === 'q' || g === 'x' || g === 'y' || g === 'ch') return null;
  return g;
}
/** The grapheme whose clip (ph/..) is what the word really ends with (final d is said t...). Null when unclear. */
export function lastGrapheme(w: RW): string | null {
  const g = w.g[w.g.length - 1];
  if (g === 'e' || g === 'x' || g === 'c' || g === 'q' || g === 'y' || g === 'nk' || g === 'sch') return null;
  return DEVOICE[g] || g;
}
export function firstKey(w: RW): string { const g = firstGrapheme(w); return g ? sKey(g) : '?' + w.w; }
export function lastKey(w: RW): string { const g = lastGrapheme(w); return g ? sKey(g) : '?' + w.w; }

/** Rhyme class: words with the same `rhyme` string rhyme. Spelling variants that sound the same are merged for the "must not rhyme" test. */
export function rhymeKey(w: RW): string { return (w.rhyme || w.w).replace(/ij/g, 'ei').replace(/ou/g, 'au'); }
/** One word ends with the other (pot / theepot): not a real rhyme pair for a child. */
export function sameEnding(a: RW, b: RW): boolean { return a.w.endsWith(b.w) || b.w.endsWith(a.w); }
export function rhymes(a: RW, b: RW): boolean { return a.w !== b.w && a.pic !== b.pic && a.rhyme !== undefined && a.rhyme === b.rhyme && !sameEnding(a, b); }
/** Words that could be confused with the target in a picture task (same picture, synonyms, same word). */
export function altClash(a: RW, b: RW): boolean {
  return a.w === b.w || (!!a.pic && a.pic === b.pic) || (a.alt || []).indexOf(b.w) >= 0 || (b.alt || []).indexOf(a.w) >= 0 || (a.alt || []).indexOf(b.pic) >= 0 || (b.alt || []).indexOf(a.pic) >= 0;
}
/** True when one word is a form of the other (kat / katje / katten): both would fit one picture when written. */
export function related(a: string, b: string): boolean { return a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0; }

let classCache: Map<string, RW[]> | null = null;
/** Pictured words grouped by rhyme string, only classes with 2+ words that make a real rhyme pair. */
export function rhymeClasses(): Map<string, RW[]> {
  if (classCache) return classCache;
  const m = new Map<string, RW[]>();
  for (const w of pictured()) { if (!w.rhyme) continue; const l = m.get(w.rhyme) || []; l.push(w); m.set(w.rhyme, l); }
  const out = new Map<string, RW[]>();
  m.forEach((l, k) => {
    if (l.length < 2) return;
    let ok = false;
    for (const a of l) for (const b of l) if (rhymes(a, b)) ok = true;
    if (ok) out.set(k, l);
  });
  classCache = out;
  return out;
}
export function resetCaches(): void { classCache = null; extraCache = null; audioSet = null; }

/* ------------------------------------------------------------------ choosing items */
/**
 * Pick the target word of a question: the one the trip asks for, else due ones, else never-seen ones, else anything;
 * never the same word twice in one form in a session.
 */
export function chooseWord<T extends RW>(ctx: MakeCtx, p: ProgressView, cands: T[], form: string, skill: string): T {
  const focus = ctx.focus();
  if (focus && focus.indexOf('word:') === 0) { const f = cands.find((w) => w.w === focus.slice(5)); if (f) return f; }
  const items = cands.map((w) => 'word:' + w.w);
  const due = p.due(items, skill);
  let pool = due.length ? cands.filter((w) => due.indexOf('word:' + w.w) >= 0) : [];
  if (!pool.length) { const un = p.unseen(items, skill); pool = un.length ? cands.filter((w) => un.indexOf('word:' + w.w) >= 0) : []; }
  if (!pool.length) pool = cands;
  return ctx.fresh(pool, form, (w) => w.w);
}

/** `v/<base><n>` with n random in 1..count: several phrasings for lines that are heard often. */
export function line(ctx: MakeCtx, base: string, count = 3): string { return 'v/' + base + (1 + ctx.rng.int(count)); }

/** Lowest letter group that is open (0 = Start) also counts in tests with openAll. */
export function groupOpen(p: ProgressView, g: number): boolean { return p.openAll || p.isGroupOpen(g); }

/**
 * Wrong words for a text task (words without pictures allowed): no word with the same sounds, no form of the target (kat / katje),
 * no synonym, none that clash with each other. `look` = looks like the target, `sound` = sounds like it, `random`.
 */
export function pickText(target: RW, pool: readonly RW[], n: number, strat: 'look' | 'sound' | 'random', rng: Rng, filter?: (w: RW) => boolean): RW[] {
  const base = pool.filter((c) => c.w !== target.w && !related(c.w, target.w) && wordSoundKey(c) !== wordSoundKey(target) && !altClash(target, c) && (!filter || filter(c)));
  let list = rng.shuffle(base);
  if (strat !== 'random') {
    const sc = (c: RW): number => (strat === 'look' ? lookScore(target, c) : soundScore(target, c));
    const ranked = list.map((c) => ({ c, s: sc(c) })).sort((a, b) => b.s - a.s).slice(0, Math.max(n * 4, 8));
    list = rng.shuffle(ranked.map((x) => x.c)).concat(list);
  }
  const out: RW[] = [];
  for (const c of list) {
    if (out.length >= n) break;
    if (out.every((x) => x.w !== c.w && wordSoundKey(x) !== wordSoundKey(c) && !related(x.w, c.w))) out.push(c);
  }
  return out;
}
