import { content } from '@/core/content';
import type { Song, SongNote } from '@/core/types';
import { isBlack, whiteKeys } from './theory';
import type { StaffEv } from './staff';

/**
 * Song data helpers (pure). A song file is the shape in docs/ARCHITECTURE.md plus a few extra fields:
 *   pickup   length in beats of an incomplete first bar (default none)
 *   lines    how many notes each lyric line has (for the karaoke line)
 *   lh       an easy left hand, same note shape (m = 0 is a rest, d in quarter notes)
 *   pic      picture id for the songbook card
 *   verses   the complete text, one string per lyric line (the same as the syllables in `l`)
 *   checked  where melody and words were checked
 */
export interface SongX extends Song {
  pickup?: number;
  lines?: number[];
  lh?: SongNote[];
  pic?: string;
  verses?: string[];
  checked?: string;
  license?: string;
}
export type Hand = 'rh' | 'lh';

export interface TNote { i: number; midi: number; beat: number; beats: number; text: string; rest: boolean }

export function songsAll(): SongX[] {
  return (content.songs() as SongX[]).slice().sort((a, b) => a.level - b.level || a.title.localeCompare(b.title));
}
export function songById(id: string): SongX | undefined { return songsAll().find((s) => s.id === id); }

export function trackOf(s: SongX, hand: Hand): SongNote[] { return hand === 'lh' && s.lh ? s.lh : s.notes; }

export function timeline(notes: SongNote[]): TNote[] {
  const out: TNote[] = [];
  let t = 0;
  notes.forEach((n, i) => { out.push({ i, midi: n.m, beat: t, beats: n.d, text: n.l || '', rest: n.m <= 0 }); t += n.d; });
  return out;
}
export function totalBeats(notes: SongNote[]): number { return notes.reduce((a, n) => a + n.d, 0); }

export function staffEvents(notes: SongNote[]): StaffEv[] {
  return notes.map((n) => (n.m > 0 ? { midi: n.m, beats: n.d, text: n.l || '' } : { rest: true, beats: n.d, text: '' }));
}

/** white-key range (inclusive) that holds all notes, at most 15 white keys */
export function keyRange(notes: SongNote[]): { lo: number; hi: number } {
  const ms = notes.filter((n) => n.m > 0).map((n) => n.m);
  let lo = Math.min(...ms), hi = Math.max(...ms);
  while (isBlack(lo)) lo--;
  while (isBlack(hi)) hi++;
  // start on C or F, end on B or E (the white key before a gap), so that the keyboard looks like a piano
  while (lo % 12 !== 0 && lo % 12 !== 5) lo--;
  while (hi % 12 !== 11 && hi % 12 !== 4) hi++;
  // at least 8 white keys
  while (whiteKeys(lo, hi).length < 8) { hi++; while (isBlack(hi)) hi++; }
  // not more than 15
  while (whiteKeys(lo, hi).length > 15) { hi--; while (isBlack(hi)) hi--; }
  return { lo, hi };
}

/** the lyric line each note belongs to: lines = notes per line */
export function lineIndex(s: SongX, noteIdx: number): { line: number; from: number; to: number } {
  const lines = s.lines && s.lines.length ? s.lines : [s.notes.length];
  let from = 0;
  for (let k = 0; k < lines.length; k++) {
    const to = from + lines[k];
    if (noteIdx < to) return { line: k, from, to };
    from = to;
  }
  return { line: lines.length - 1, from: Math.max(0, from - lines[lines.length - 1]), to: from };
}

/** Problems of a song (empty = fine). Used by the unit tests; content_lint.py checks the same in Python. */
export function songProblems(s: SongX): string[] {
  const out: string[] = [];
  const tracks: [string, SongNote[]][] = [['rh', s.notes]];
  if (s.lh) tracks.push(['lh', s.lh]);
  const LEG = [0.5, 0.75, 1, 1.5, 2, 3, 4];
  for (const [name, notes] of tracks) {
    const bar = s.beats;
    let sum = 0;
    const pick = s.pickup || 0;
    let barNo = 0;
    let target = pick > 0 ? pick : bar;
    notes.forEach((n, i) => {
      if (LEG.indexOf(n.d) < 0) out.push(name + ' note ' + i + ': duration ' + n.d + ' is not drawable');
      sum += n.d;
      if (Math.abs(sum - target) < 1e-6) { barNo++; sum = 0; target = bar; } else if (sum > target + 1e-6) { out.push(name + ' bar ' + (barNo + 1) + ' is too long at note ' + i); sum = 0; barNo++; target = bar; }
    });
    // the last bar may be short only when the song starts with a pickup that makes up for it
    if (sum > 1e-6) {
      if (!(pick > 0 && Math.abs(sum + pick - bar) < 1e-6)) out.push(name + ': last bar has ' + sum + ' beats');
    }
    for (const n of notes) {
      if (n.m > 0) {
        const lo = name === 'rh' ? 60 : 36, hi = name === 'rh' ? 84 : 66;
        if (n.m < lo || n.m > hi) out.push(name + ': note ' + n.m + ' outside range');
      }
    }
  }
  if (s.lh && Math.abs(totalBeats(s.lh) - totalBeats(s.notes)) > 1e-6) out.push('lh and rh differ in length');
  if (s.lines && s.lines.reduce((a, b) => a + b, 0) !== s.notes.length) out.push('lines do not add up to the number of notes');
  return out;
}
