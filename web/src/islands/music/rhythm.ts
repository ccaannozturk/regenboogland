import type { Rng } from '@/core/rng';

/**
 * Rhythm material and judging for the frog drum (music.rhythm). Pure code.
 * Words: ta = quarter note, titi = two eighths, taa = half note, rust = quarter rest.
 */
export type Word = 'ta' | 'titi' | 'taa' | 'rust';
export interface RItem { beats: number; rest: boolean; syl: string }
export interface Pattern { id: string; words: Word[]; items: RItem[]; beats: number }

const LEN: Record<Word, number> = { ta: 1, titi: 1, taa: 2, rust: 1 };

export function itemsOf(words: Word[]): RItem[] {
  const out: RItem[] = [];
  for (const w of words) {
    if (w === 'ta') out.push({ beats: 1, rest: false, syl: 'ta' });
    else if (w === 'titi') { out.push({ beats: 0.5, rest: false, syl: 'ti' }); out.push({ beats: 0.5, rest: false, syl: 'ti' }); }
    else if (w === 'taa') out.push({ beats: 2, rest: false, syl: 'ta-a' });
    else out.push({ beats: 1, rest: true, syl: 'rust' });
  }
  return out;
}
export function patternOf(words: Word[]): Pattern {
  return { id: words.join('.'), words, items: itemsOf(words), beats: words.reduce((a, w) => a + LEN[w], 0) };
}
/** start time (in beats) of every sounding item */
export function onsets(items: RItem[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const it of items) { if (!it.rest) out.push(t); t += it.beats; }
  return out;
}

export interface LevelRhythm { bpm: number; tol: number; hear: boolean; bars: number }
export function rhythmLevel(level: number): LevelRhythm {
  switch (Math.max(1, Math.min(6, level))) {
    case 1: return { bpm: 72, tol: 0.18, hear: true, bars: 1 };
    case 2: return { bpm: 76, tol: 0.165, hear: true, bars: 1 };
    case 3: return { bpm: 76, tol: 0.155, hear: true, bars: 1 };
    case 4: return { bpm: 66, tol: 0.16, hear: false, bars: 1 };
    case 5: return { bpm: 72, tol: 0.14, hear: false, bars: 1 };
    default: return { bpm: 80, tol: 0.14, hear: false, bars: 2 };
  }
}

function makeBar(L: number, rng: Rng): Word[] {
  let left = 4;
  const bar: Word[] = [];
  while (left > 0) {
    const opts: Word[] = ['ta', 'titi'];
    if (L >= 3 && left >= 2) opts.push('taa');
    if (L >= 5 && bar.length > 0 && bar[bar.length - 1] !== 'rust') opts.push('rust');
    const w = rng.pick(opts);
    bar.push(w); left -= LEN[w];
  }
  return bar;
}

/** random pattern for a level (every level shows what it teaches: titi, taa, rust) */
export function makePattern(level: number, rng: Rng): Pattern {
  const L = Math.max(1, Math.min(6, level));
  if (L === 1) return patternOf(Array.from({ length: rng.range(2, 4) }, () => 'ta' as Word));
  const bars = rhythmLevel(L).bars;
  const need: Word = L === 2 || L === 4 ? 'titi' : L === 3 ? 'taa' : L === 5 ? 'rust' : 'titi';
  for (let attempt = 0; attempt < 80; attempt++) {
    const words: Word[] = [];
    for (let b = 0; b < bars; b++) words.push(...makeBar(L, rng));
    if (words.indexOf(need) >= 0 && !words.every((w) => w === words[0])) return patternOf(words);
  }
  return patternOf(need === 'titi' ? ['ta', 'titi', 'ta', 'ta'] : need === 'taa' ? ['taa', 'ta', 'ta'] : ['ta', 'rust', 'ta', 'ta']);
}

export interface Judged { hit: boolean[]; extra: number; offsets: (number | null)[]; ok: boolean }

/**
 * Match taps to expected times (all in seconds, one clock). Every expected note needs one tap within `tol`; taps that match
 * nothing are extra. Greedy in order, nearest tap first, each tap used once.
 */
export function judgeTaps(expected: number[], taps: number[], tol: number): Judged {
  const used = new Array(taps.length).fill(false);
  const hit: boolean[] = [];
  const offsets: (number | null)[] = [];
  for (const e of expected) {
    let best = -1;
    for (let i = 0; i < taps.length; i++) {
      if (used[i]) continue;
      const d = Math.abs(taps[i] - e);
      if (d <= tol && (best < 0 || d < Math.abs(taps[best] - e))) best = i;
    }
    if (best >= 0) { used[best] = true; hit.push(true); offsets.push(taps[best] - e); } else { hit.push(false); offsets.push(null); }
  }
  const extra = used.filter((u) => !u).length;
  return { hit, extra, offsets, ok: hit.every((h) => h) && extra === 0 };
}

/**
 * Progressive judging for guided tries so a rhythm never repeats forever:
 * - guidedTry <= 0: strict judgeTaps (every onset within `tol`, no extra taps).
 * - guidedTry === 1 (first guided try, after the second miss): right when at least half of the onsets are hit within `tol`.
 * - guidedTry >= 2 (later guided tries): right as soon as there is at least one tap.
 * No tap at all is never right when there is at least one expected onset.
 */
export function judgeAttempt(expected: number[], taps: number[], tol: number, guidedTry: number): Judged {
  const j = judgeTaps(expected, taps, tol);
  if (guidedTry <= 0) return j;
  if (expected.length === 0) return { ...j, ok: true };
  if (taps.length === 0) return { ...j, ok: false };
  if (guidedTry === 1) {
    const hits = j.hit.filter((h) => h).length;
    return { ...j, ok: hits * 2 >= expected.length };
  }
  return { ...j, ok: true };
}

export function wordText(w: Word): string { return w === 'ta' ? 'ta' : w === 'titi' ? 'ti-ti' : w === 'taa' ? 'ta-a' : 'rust'; }
