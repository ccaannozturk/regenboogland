import type { StaffEv } from './staff';
import type { InstrumentId } from './synth';

/** A recorded note: midi, start (ms from the first key), length (ms). */
export interface RecNote { m: number; t: number; d: number }
export interface Tune { id: string; at: number; inst: InstrumentId; bpm: number; notes: RecNote[] }

export const TUNE_KEY = 'music.tunes';
export const MAX_TUNES = 12;
export const TUNE_BPM = 100;

const LEGAL = [4, 3, 2, 1.5, 1, 0.5];

/** split a length in beats into drawable lengths */
export function splitBeats(b: number): number[] {
  const out: number[] = [];
  let left = Math.round(b * 2) / 2;
  while (left >= 0.5) {
    const l = LEGAL.find((x) => x <= left + 1e-9) as number;
    out.push(l); left -= l;
  }
  return out;
}

/** snap to the half beat grid and make a list of notes and rests that can be drawn */
export function quantise(notes: RecNote[], bpm = TUNE_BPM): { events: StaffEv[]; starts: number[] } {
  const spb = 60000 / bpm;
  const sorted = notes.slice().sort((a, b) => a.t - b.t);
  const events: StaffEv[] = [];
  const starts: number[] = [];
  let pos = 0; // beats written so far
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    let start = Math.max(pos, Math.round((n.t / spb) * 2) / 2);
    if (start > pos) { for (const r of splitBeats(start - pos)) { events.push({ rest: true, beats: r }); starts.push(-1); } pos = start; }
    // length: what was played, cut at the next note
    const next = sorted[i + 1];
    let len = Math.max(0.5, Math.round((n.d / spb) * 2) / 2);
    if (next) { const room = Math.round((next.t / spb) * 2) / 2 - start; if (room >= 0.5) len = Math.min(len, room); else len = 0.5; }
    len = Math.min(len, 4);
    const parts = splitBeats(len);
    for (let k = 0; k < parts.length; k++) { events.push({ midi: n.m, beats: parts[k] }); starts.push(k === 0 ? i : -1); }
    pos = start + len;
    start = pos;
  }
  return { events, starts };
}

export function clefOf(notes: RecNote[]): 'treble' | 'bass' | 'grand' {
  if (!notes.length) return 'treble';
  const lo = Math.min(...notes.map((n) => n.m)), hi = Math.max(...notes.map((n) => n.m));
  if (lo >= 60) return 'treble';
  if (hi < 60) return 'bass';
  return 'grand';
}

export function loadTunes(flags: Record<string, number | string | boolean>): Tune[] {
  const raw = flags[TUNE_KEY];
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const a = JSON.parse(raw);
    if (!Array.isArray(a)) return [];
    return a.filter((t) => t && Array.isArray(t.notes)).slice(0, MAX_TUNES) as Tune[];
  } catch { return []; }
}
export function dumpTunes(t: Tune[]): string { return JSON.stringify(t.slice(0, MAX_TUNES)); }
