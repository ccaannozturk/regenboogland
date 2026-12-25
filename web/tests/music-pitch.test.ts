import { describe, expect, it } from 'vitest';
import { detectPitch, freqToMidiFloat, NoteTracker } from '../src/islands/music/pitch';
import { makeRng } from '../src/core/rng';
import { pianoTone } from './music-synth';

function noiseOnly(sr: number, seconds: number, rnd: () => number, level: number): Float32Array {
  const o = new Float32Array(Math.round(sr * seconds));
  let lp = 0;
  for (let i = 0; i < o.length; i++) { lp = lp * 0.9 + (rnd() * 2 - 1) * 0.1; o[i] = (rnd() * 2 - 1) * level * 0.5 + lp * level * 2; }
  return o;
}

function feed(tr: NoteTracker, x: Float32Array): number[] {
  const got: number[] = [];
  for (let i = 0; i < x.length; i += 441) for (const o of tr.push(x.subarray(i, Math.min(x.length, i + 441)))) got.push(o.midi);
  return got;
}

describe('pitch detection', () => {
  it('finds the frequency of clean tones within a few cents', () => {
    const rnd = makeRng(3);
    for (const sr of [22050, 44100]) {
      for (let m = 48; m <= 84; m += 3) {
        const x = pianoTone(m, sr, 0.12, rnd.next, { noise: 0.0005 }).subarray(0, 1024);
        const r = detectPitch(x, sr, 100, 1400);
        expect(r).not.toBeNull();
        expect(Math.abs(freqToMidiFloat((r as { freq: number }).freq) - m)).toBeLessThan(m < 55 ? 0.4 : 0.2);
      }
    }
  });

  it('single notes C3-C6 at 44.1 and 48 kHz: at least 97 percent exactly right, no extra notes', { timeout: 60000 }, () => {
    const rnd = makeRng(11);
    let right = 0, total = 0;
    const bad: string[] = [];
    for (const sr of [44100, 48000]) {
      for (let m = 48; m <= 84; m++) {
        for (let rep = 0; rep < 2; rep++) {
          const tr = new NoteTracker(sr);
          const cents = (rnd.next() - 0.5) * 30;
          const sil = noiseOnly(sr, 0.35, rnd.next, 0.003);
          const tone = pianoTone(m, sr, 0.9, rnd.next, { cents, noise: 0.003 + rnd.next() * 0.004, amp: 0.05 + rnd.next() * 0.4 });
          const tail = noiseOnly(sr, 0.3, rnd.next, 0.003);
          const all = new Float32Array(sil.length + tone.length + tail.length);
          all.set(sil, 0); all.set(tone, sil.length); all.set(tail, sil.length + tone.length);
          const got = feed(tr, all);
          total++;
          if (got.length === 1 && got[0] === m) right++; else bad.push(sr + ':' + m + '->' + got.join(','));
        }
      }
    }
    const rate = right / total;
    if (rate < 0.97) console.log('misses', bad.join(' | '));
    expect(rate).toBeGreaterThanOrEqual(0.97);
  });

  it('a melody with repeated notes and fast changes is followed', () => {
    const rnd = makeRng(5);
    const sr = 44100;
    const melody = [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60, 72, 71, 72, 55, 55, 50];
    const parts: Float32Array[] = [noiseOnly(sr, 0.3, rnd.next, 0.003)];
    for (const m of melody) { parts.push(pianoTone(m, sr, 0.42, rnd.next, { cents: (rnd.next() - 0.5) * 20, amp: 0.24 })); }
    parts.push(noiseOnly(sr, 0.3, rnd.next, 0.003));
    const len = parts.reduce((a, b) => a + b.length, 0);
    const all = new Float32Array(len);
    let p = 0; for (const x of parts) { all.set(x, p); p += x.length; }
    const got = feed(new NoteTracker(sr), all);
    let hits = 0;
    let gi = 0;
    for (const m of melody) { while (gi < got.length && got[gi] !== m) gi++; if (gi < got.length) { hits++; gi++; } }
    expect(hits / melody.length).toBeGreaterThanOrEqual(0.95);
    expect(got.length).toBeLessThanOrEqual(melody.length + 1);
  });

  it('the same key struck twice (similar strength) is heard twice: 95 percent or better', { timeout: 60000 }, () => {
    const rnd = makeRng(8);
    const sr = 44100;
    let ok = 0;
    const N = 120;
    for (let trial = 0; trial < N; trial++) {
      const m = 48 + Math.floor(rnd.next() * 37);
      const dur = 0.3 + rnd.next() * 0.4;
      const a1 = 0.15 + rnd.next() * 0.2;
      const tr = new NoteTracker(sr);
      const got: number[] = [];
      const sil = noiseOnly(sr, 0.3, rnd.next, 0.003);
      for (const x of [sil, pianoTone(m, sr, dur, rnd.next, { amp: a1 }), pianoTone(m, sr, dur, rnd.next, { amp: a1 * (0.85 + rnd.next() * 0.4) }), sil]) got.push(...feed(tr, x));
      if (got.length === 2 && got[0] === m && got[1] === m) ok++;
    }
    expect(ok / N).toBeGreaterThanOrEqual(0.95);
  });

  it('silence and room noise produce nothing; suppress() hides the app own playback', () => {
    const rnd = makeRng(9);
    const sr = 44100;
    const tr = new NoteTracker(sr);
    expect(feed(tr, noiseOnly(sr, 2, rnd.next, 0.004))).toEqual([]);
    const t2 = new NoteTracker(sr);
    t2.suppress(1.2);
    expect(feed(t2, pianoTone(64, sr, 0.8, rnd.next))).toEqual([]);
    expect(feed(t2, noiseOnly(sr, 0.6, rnd.next, 0.003)).length).toBe(0);
    expect(feed(t2, pianoTone(64, sr, 0.6, rnd.next))).toEqual([64]);
  });
});
