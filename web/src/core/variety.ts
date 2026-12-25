import { content } from './content';
import type { Rng } from './rng';
import type { Word } from './types';

export type Strategy = 'sound' | 'look' | 'theme' | 'random';

/* ---------- session memory: "the same word must not come back in the same form within a session" ---------- */
export class SessionMemory {
  private used = new Map<string, number>();
  mark(form: string, item: string): void { const k = form + '|' + item; this.used.set(k, (this.used.get(k) || 0) + 1); }
  count(form: string, item: string): number { return this.used.get(form + '|' + item) || 0; }
  reset(): void { this.used.clear(); }
}
export const session = new SessionMemory();
export function resetSession(): void { session.reset(); }

/**
 * Pick one candidate that has not been used in this form this session. When every candidate was used, the least used wins.
 * The pick is marked as used. `id` names the item (word, letter, number...).
 */
export function pickFresh<T>(cands: readonly T[], form: string, id: (t: T) => string, rng: Rng, mem: SessionMemory = session): T {
  if (!cands.length) throw new Error('pickFresh: no candidates');
  let min = Infinity;
  for (const c of cands) min = Math.min(min, mem.count(form, id(c)));
  const pool = cands.filter((c) => mem.count(form, id(c)) === min);
  const r = rng.pick(pool);
  mem.mark(form, id(r));
  return r;
}

/** Cycles through a shuffled copy; never gives the same value twice in a row, also across reshuffles. */
export function nonRepeating<T>(items: readonly T[], rng: Rng): () => T {
  let bag: T[] = [];
  let last: T | undefined;
  return () => {
    if (!bag.length) {
      bag = rng.shuffle(items);
      if (items.length > 1 && bag[bag.length - 1] === last) { const t = bag[0]; bag[0] = bag[bag.length - 1]; bag[bag.length - 1] = t; }
    }
    last = bag.pop() as T;
    return last;
  };
}

/* ---------- sound / look similarity ---------- */
/** Graphemes that sound the same (or too close for a 6 year old to tell apart): never offer them side by side in hear-tasks. */
const SOUND_KEY: Record<string, string> = { ij: 'ei', ei: 'ei', au: 'au', ou: 'au', ch: 'g', g: 'g', c: 'k', q: 'k', k: 'k', y: 'j', x: 'ks' };
export function soundKey(g: string): string { return SOUND_KEY[g] || g; }
export function wordSoundKey(w: Word): string { return w.g.map(soundKey).join('.'); }
/** Same letter-sound families as pairs, for graphemes (e.g. ei/ij, au/ou) */
export function soundAlike(a: string, b: string): boolean { return a !== b && soundKey(a) === soundKey(b); }

/** True when the two words must not be offered together (same picture, same word, or same sound). */
export function conflicts(a: Word, b: Word): boolean {
  return a.w === b.w || a.pic === b.pic || wordSoundKey(a) === wordSoundKey(b);
}

function editDistance(a: string[], b: string[]): number {
  const m = a.length, n = b.length;
  let prev: number[] = [];
  for (let j = 0; j <= n; j++) prev.push(j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    prev = cur;
  }
  return prev[n];
}

/** Higher = sounds more like the target (shared start, end, rhyme). */
export function soundScore(t: Word, c: Word): number {
  let s = 0;
  if (t.g[0] === c.g[0]) s += 3;
  if (t.g[t.g.length - 1] === c.g[c.g.length - 1]) s += 2;
  if (t.rhyme && t.rhyme === c.rhyme) s += 4;
  s += Math.max(0, 3 - editDistance(t.g, c.g));
  return s;
}
/** Higher = looks more like the target when written. */
export function lookScore(t: Word, c: Word): number {
  const la = content.curriculum().lookAlike || [];
  let s = Math.max(0, 4 - editDistance(t.w.split(''), c.w.split('')));
  const n = Math.min(t.w.length, c.w.length);
  for (let i = 0; i < n; i++) {
    const x = t.w[i], y = c.w[i];
    if (x !== y && la.some((p) => (p[0] === x && p[1] === y) || (p[0] === y && p[1] === x))) s += 2;
  }
  if (t.w.length === c.w.length) s += 1;
  return s;
}
export function themeScore(t: Word, c: Word): number {
  return t.theme.filter((x) => c.theme.indexOf(x) >= 0).length * 3 + (t.art && t.art === c.art ? 1 : 0);
}

/** Level 1 random, then sound/theme, then look-alike. Used when a game has no stronger idea. */
export function strategyForLevel(level: number, rng: Rng): Strategy {
  if (level <= 1) return rng.pick<Strategy>(['random', 'theme']);
  if (level === 2) return rng.pick<Strategy>(['theme', 'sound', 'random']);
  if (level === 3) return rng.pick<Strategy>(['sound', 'look', 'theme']);
  return rng.pick<Strategy>(['sound', 'look']);
}

export interface DistractorOpts {
  /** words that must not appear (e.g. already used this round) */
  exclude?: string[];
  /** extra filter, e.g. (w) => p.canUseWord(w) */
  filter?: (w: Word) => boolean;
}

/**
 * Pick `n` wrong words for `target` from `pool` with the given strategy. Never returns a word that conflicts with the target
 * or with another pick (same picture, same sound: ei/ij, au/ou...). Falls back to theme, then random, when the strategy
 * cannot supply enough; returns fewer than n only when the pool is too small.
 */
export function pickDistractors(target: Word, pool: readonly Word[], n: number, strategy: Strategy, rng: Rng, opts: DistractorOpts = {}): Word[] {
  const ex = opts.exclude || [];
  const base = pool.filter((c) => !conflicts(target, c) && ex.indexOf(c.w) < 0 && (!opts.filter || opts.filter(c)));
  const chosen: Word[] = [];
  const take = (list: Word[]): void => {
    for (const c of list) {
      if (chosen.length >= n) return;
      if (chosen.every((x) => !conflicts(x, c))) chosen.push(c);
    }
  };
  const ranked = (score: (c: Word) => number, min: number): Word[] => {
    // shuffle first so equal scores vary, then stable sort by score
    const sh = rng.shuffle(base).map((c) => ({ c, s: score(c) })).filter((x) => x.s >= min);
    sh.sort((a, b) => b.s - a.s);
    // do not always take the very best: sample from the best third of what is there
    const top = sh.slice(0, Math.max(n * 3, 6));
    return rng.shuffle(top).map((x) => x.c);
  };
  if (strategy === 'sound') take(ranked((c) => soundScore(target, c), 3));
  else if (strategy === 'look') take(ranked((c) => lookScore(target, c), 4));
  else if (strategy === 'theme') take(ranked((c) => themeScore(target, c), 3));
  if (chosen.length < n && strategy !== 'theme') take(ranked((c) => themeScore(target, c), 3));
  if (chosen.length < n) take(rng.shuffle(base));
  return chosen;
}

/** Grapheme distractors. 'look' uses the lookAlike pairs of the curriculum, 'sound' is any grapheme of the same kind (vowel/consonant). */
export function pickGraphemeDistractors(target: string, pool: readonly string[], n: number, strategy: Strategy, rng: Rng, hearTask = true): string[] {
  const la = content.curriculum().lookAlike || [];
  const base = pool.filter((g) => g !== target && (!hearTask || !soundAlike(g, target)) && soundKey(g) !== soundKey(target));
  const chosen: string[] = [];
  const take = (list: string[]): void => {
    for (const g of list) {
      if (chosen.length >= n) return;
      if (chosen.indexOf(g) < 0 && chosen.every((x) => soundKey(x) !== soundKey(g))) chosen.push(g);
    }
  };
  if (strategy === 'look') {
    const near: string[] = [];
    for (const p of la) { if (p[0] === target) near.push(p[1]); else if (p[1] === target) near.push(p[0]); }
    take(rng.shuffle(near.filter((g) => base.indexOf(g) >= 0)));
    take(rng.shuffle(base.filter((g) => g.length === target.length)));
  } else if (strategy === 'sound') {
    const vowel = (g: string): boolean => /^[aeiouy]/.test(g) || g === 'ij' || g === 'ui';
    take(rng.shuffle(base.filter((g) => vowel(g) === vowel(target))));
  }
  take(rng.shuffle(base));
  return chosen;
}

export interface Option<T> { key: string; value: T; right: boolean }
/** Right + wrong values as a shuffled option list. The first option is never always the right one. */
export function makeOptions<T>(right: T, wrongs: T[], rng: Rng, key: (t: T) => string): Option<T>[] {
  const all: Option<T>[] = [{ key: key(right), value: right, right: true }, ...wrongs.map((w) => ({ key: key(w), value: w, right: false }))];
  return rng.shuffle(all);
}
