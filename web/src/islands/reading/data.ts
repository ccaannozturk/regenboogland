import { content } from '@/core/content';
import { speak } from '@/native/bridge';
import { audio } from '@/audio';
import type { MakeCtx } from '@/ui';
import type { ProgressView, Word } from '@/core/types';
import { soundKey, soundScore, wordSoundKey } from '@/core/variety';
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

/** Snapshot of the open graphemes and sight words, so a pool of words can be filtered without asking progress per word. */
export interface OpenView { open: Set<string>; sight: Set<string> }
export function openView(p: ProgressView): OpenView {
  return { open: new Set(p.graphemes()), sight: new Set(content.curriculum().sight || []) };
}
/** Words that may appear in reading tasks: the curriculum sight words and regular words whose graphemes are all open. */
export function readableV(v: OpenView, w: RW): boolean {
  if (v.sight.has(w.w)) return true;
  return !w.irr && w.g.every((g) => v.open.has(g));
}
export function readable(p: ProgressView, w: RW): boolean { return readableV(openView(p), w); }
export function readablePicsV(v: OpenView): RW[] { return pictured().filter((w) => readableV(v, w)); }
export function readablePics(p: ProgressView): RW[] { return readablePicsV(openView(p)); }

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
  if (g === 'n' && w.g[w.g.length - 2] === 'e' && w.syl.length > 1) return null; // unstressed -en: silent n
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
const resetters: (() => void)[] = [];
/** Games register their own module caches here so resetCaches() in the tests clears them too. */
export function onResetCache(fn: () => void): void { resetters.push(fn); }
const soundCache = new Map<string, string>();
let lookSet: Set<number> | null = null;
const editA = new Int32Array(64);
const editB = new Int32Array(64);

export function resetCaches(): void {
  classCache = null; extraCache = null; audioSet = null; soundCache.clear(); foldCache.clear(); lookSet = null;
  for (const fn of resetters) fn();
}

/* ------------------------------------------------------------------ cached sound / look helpers */
/** Cached wordSoundKey: same key as the core helper, without rebuilding the map for every comparison. */
export function wSound(w: Word): string {
  let k = soundCache.get(w.w);
  if (k === undefined) { k = wordSoundKey(w); soundCache.set(w.w, k); }
  return k;
}
const foldCache = new Map<string, string>();
/** Word sound key with the same folds as sKey, so two words that sound the same to a child never sit side by side. */
export function foldKey(w: RW): string {
  let k = foldCache.get(w.w);
  if (k === undefined) { k = w.g.map(sKey).join('.'); foldCache.set(w.w, k); }
  return k;
}
function lookPairs(): Set<number> {
  if (!lookSet) {
    lookSet = new Set<number>();
    for (const p of (content.curriculum().lookAlike || [])) {
      const a = p[0].charCodeAt(0), b = p[1].charCodeAt(0);
      lookSet.add(a * 128 + b); lookSet.add(b * 128 + a);
    }
  }
  return lookSet;
}
function editDist(a: string, b: string): number {
  const m = Math.min(a.length, 63), n = Math.min(b.length, 63);
  let prev = editA, cur = editB;
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const c1 = prev[j] + 1, c2 = cur[j - 1] + 1, c3 = prev[j - 1] + (ca === b.charCodeAt(j - 1) ? 0 : 1);
      cur[j] = c1 < c2 ? (c1 < c3 ? c1 : c3) : (c2 < c3 ? c2 : c3);
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
/** Same score as core lookScore, on plain strings and without allocating character arrays. */
function fastLook(t: string, c: string): number {
  const set = lookPairs();
  let s = Math.max(0, 4 - editDist(t, c));
  const n = Math.min(t.length, c.length);
  for (let i = 0; i < n; i++) {
    const x = t.charCodeAt(i), y = c.charCodeAt(i);
    if (x !== y && set.has(x * 128 + y)) s += 2;
  }
  if (t.length === c.length) s += 1;
  return s;
}
/**
 * Pick the target word of a question: the one the trip asks for; on every second question never-seen ones before due
 * ones, on the others due ones before never-seen ones; else anything; never the same word twice in one form in a session.
 */
export function chooseWord<T extends RW>(ctx: MakeCtx, p: ProgressView, cands: T[], form: string, skill: string): T {
  const focus = ctx.focus();
  if (focus && focus.indexOf('word:') === 0) { const f = cands.find((w) => w.w === focus.slice(5)); if (f) return f; }
  const items = cands.map((w) => 'word:' + w.w);
  const due = p.due(items, skill);
  const un = p.unseen(items, skill);
  const withIds = (ids: string[]): T[] => ids.length ? cands.filter((w) => ids.indexOf('word:' + w.w) >= 0) : [];
  const freshFirst = ctx.index % 2 === 1;
  let pool = freshFirst ? withIds(un) : withIds(due);
  if (!pool.length) pool = freshFirst ? withIds(due) : withIds(un);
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
  const tk = wSound(target), tf = foldKey(target);
  const base = pool.filter((c) => c.w !== target.w && !related(c.w, target.w) && wSound(c) !== tk && foldKey(c) !== tf && !altClash(target, c) && (!filter || filter(c)));
  let list = rng.shuffle(base);
  if (strat !== 'random') {
    const useLook = strat === 'look';
    const tw = target.w;
    const scored = list.map((c) => ({ c, s: useLook ? fastLook(tw, c.w) : soundScore(target, c) }));
    scored.sort((a, b) => b.s - a.s);
    const top = scored.slice(0, Math.max(n * 4, 8)).map((x) => x.c);
    list = rng.shuffle(top).concat(list);
  }
  const out: RW[] = [];
  for (const c of list) {
    if (out.length >= n) break;
    if (out.every((x) => x.w !== c.w && wSound(x) !== wSound(c) && foldKey(x) !== foldKey(c) && !related(x.w, c.w))) out.push(c);
  }
  return out;
}
