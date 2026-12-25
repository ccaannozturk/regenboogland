import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/rng';
import { echoLevel, makeEchoQ } from '../src/islands/music/echo';
import { clefOf, dumpTunes, loadTunes, MAX_TUNES, quantise, TUNE_KEY } from '../src/islands/music/freelogic';
import { songProblems, totalBeats } from '../src/islands/music/songlogic';
import type { SongX } from '../src/islands/music/songlogic';

const SONGS_DIR = path.resolve(__dirname, '../../content/songs');

function readSongs(): SongX[] {
  const files = fs.readdirSync(SONGS_DIR).filter((f) => f.endsWith('.json')).sort();
  return files.map((f) => JSON.parse(fs.readFileSync(path.join(SONGS_DIR, f), 'utf8')) as SongX);
}

describe('music songs', () => {
  const songs = readSongs();

  it('ships at least 20 unique public-domain or own practice songs', () => {
    expect(songs.length).toBeGreaterThanOrEqual(20);
    const ids = new Set<string>();
    for (const s of songs) {
      expect(typeof s.id).toBe('string');
      expect(s.id.length).toBeGreaterThan(0);
      expect(ids.has(s.id)).toBe(false);
      ids.add(s.id);
      expect(typeof s.title).toBe('string');
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.bpm).toBeGreaterThan(40);
      expect([2, 3, 4]).toContain(s.beats);
      expect(s.level).toBeGreaterThanOrEqual(1);
      expect(['C', 'F', 'G']).toContain(s.key);
      expect(typeof s.source).toBe('string');
      expect(s.source.length).toBeGreaterThan(0);
      expect(Array.isArray(s.notes)).toBe(true);
      expect(s.notes.length).toBeGreaterThan(0);
    }
  });

  it('every song passes songProblems (bars add up, durations legal, midi in range, lines match)', () => {
    for (const s of songs) {
      expect(songProblems(s), s.id).toEqual([]);
      expect(totalBeats(s.notes), s.id).toBeGreaterThan(0);
      for (const n of s.notes) {
        if (n.m > 0) {
          expect(n.m, s.id).toBeGreaterThanOrEqual(60);
          expect(n.m, s.id).toBeLessThanOrEqual(84);
        }
      }
    }
  });

  it('every song has lyric syllables on its melody notes', () => {
    for (const s of songs) {
      const sounding = s.notes.filter((n) => n.m > 0);
      const withLyrics = sounding.filter((n) => typeof n.l === 'string' && n.l.trim().length > 0);
      expect(withLyrics.length, s.id + ' lyric count').toBeGreaterThan(0);
      expect(withLyrics.length / sounding.length, s.id + ' lyric coverage').toBeGreaterThan(0.7);
      if (s.verses) {
        expect(s.verses.length, s.id + ' verses count').toBe(s.lines ? s.lines.length : s.verses.length);
      }
    }
  });
});

describe('music echo & free logic', () => {
  it('echo grows from 1 to 5 notes across levels 1..5', () => {
    const rng = makeRng(42);
    const fresh = <T,>(c: readonly T[]) => rng.pick(c);
    for (let level = 1; level <= 5; level++) {
      expect(echoLevel(level).count).toBe(level);
      for (let i = 0; i < 30; i++) {
        const q = makeEchoQ(level, rng, fresh);
        expect(q.notes.length).toBe(level);
        for (const m of q.notes) {
          expect(m).toBeGreaterThanOrEqual(q.lo);
          expect(m).toBeLessThanOrEqual(q.hi);
        }
      }
    }
  });

  it('freelogic quantises notes, picks clef and caps saved tunes at 12', () => {
    const rec = [
      { m: 60, t: 0, d: 550 },
      { m: 64, t: 600, d: 550 },
      { m: 67, t: 1200, d: 550 },
    ];
    const q = quantise(rec, 100);
    expect(q.events.length).toBeGreaterThanOrEqual(3);
    expect(clefOf(rec)).toBe('treble');
    expect(clefOf([{ m: 48, t: 0, d: 500 }])).toBe('bass');
    expect(clefOf([{ m: 48, t: 0, d: 500 }, { m: 72, t: 600, d: 500 }])).toBe('grand');

    const many = Array.from({ length: MAX_TUNES + 5 }, (_, i) => ({
      id: 't' + i, at: i, inst: 'piano' as const, bpm: 100, notes: rec,
    }));
    const loaded = loadTunes({ [TUNE_KEY]: dumpTunes(many) });
    expect(loaded.length).toBe(MAX_TUNES);
  });
});
