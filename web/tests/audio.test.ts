import { describe, expect, it } from 'vitest';
import { BufferCache } from '../src/audio/cache';
import { SAMPLES, noteName } from '../src/audio/piano';
import { speechText } from '../src/audio';
import { setContent } from '../src/core/content';

const fake = (len: number, ch = 1): AudioBuffer => ({ length: len, numberOfChannels: ch } as unknown as AudioBuffer);

describe('audio cache', () => {
  it('evicts least recently used buffers over the byte budget', () => {
    const c = new BufferCache(1000);
    c.set('a', fake(100)); c.set('b', fake(100)); // 400 + 400
    c.get('a');
    c.set('c', fake(100)); // 1200 > 1000: drop b (least recent)
    expect(c.has('b')).toBe(false);
    expect(c.has('a')).toBe(true);
    expect(c.has('c')).toBe(true);
    expect(c.bytes).toBeLessThanOrEqual(1000);
  });
  it('always keeps the newest item even if it alone is over budget', () => {
    const c = new BufferCache(100);
    c.set('big', fake(1000));
    expect(c.has('big')).toBe(true);
  });
  it('re-setting a key does not double count', () => {
    const c = new BufferCache(10000);
    c.set('a', fake(100)); c.set('a', fake(100));
    expect(c.bytes).toBe(400);
  });
});

describe('piano samples', () => {
  it('covers C2..C7 with A, C, D#, F#', () => {
    expect(SAMPLES.length).toBe(21);
    expect(SAMPLES[0]).toEqual({ midi: 36, file: 'C2' });
    expect(SAMPLES[SAMPLES.length - 1]).toEqual({ midi: 96, file: 'C7' });
    for (let m = 36; m <= 96; m++) {
      const near = SAMPLES.reduce((b, s) => (Math.abs(s.midi - m) < Math.abs(b.midi - m) ? s : b));
      expect(Math.abs(near.midi - m)).toBeLessThanOrEqual(2);
    }
  });
  it('names notes', () => { expect(noteName(60, 'abc')).toBe('C'); expect(noteName(62, 'doremi')).toBe('re'); expect(noteName(70, 'abc')).toBe('A#'); });
});

describe('speech fallback text', () => {
  it('has text for words, lines and numbers but never for letter sounds', () => {
    setContent({ lines: [{ id: 'x.y', text: 'Hallo' }], sentences: [{ id: 's1', t: 'De kat.', group: 1 }] });
    expect(speechText('w/kat')).toBe('kat');
    expect(speechText('w/kat_slow')).toBe('kat');
    expect(speechText('v/x.y')).toBe('Hallo');
    expect(speechText('s/s1')).toBe('De kat.');
    expect(speechText('n/7')).toBe('7');
    expect(speechText('ph/aa')).toBeUndefined();
    expect(speechText('v/unknown')).toBeUndefined();
  });
});
