import { env } from '@/core/env';
import { getBuses } from './context';
import { tone } from './fx';

const NAMES = ['C', 'Ds', 'Fs', 'A'];
const OFFS = [0, 3, 6, 9];
/** sample midi -> file name. C2 = 36 ... C7 = 96 */
export const SAMPLES: { midi: number; file: string }[] = (() => {
  const out: { midi: number; file: string }[] = [];
  for (let o = 2; o <= 6; o++) for (let i = 0; i < 4; i++) out.push({ midi: 12 * (o + 1) + OFFS[i], file: NAMES[i] + o });
  out.push({ midi: 96, file: 'C7' });
  return out;
})();

const bufs = new Map<number, AudioBuffer>();
const loading = new Map<number, Promise<void>>();

function nearest(midi: number): { midi: number; file: string } {
  let best = SAMPLES[0];
  for (const s of SAMPLES) if (Math.abs(s.midi - midi) < Math.abs(best.midi - midi)) best = s;
  return best;
}

function toMono(ctx: AudioContext, b: AudioBuffer): AudioBuffer {
  if (b.numberOfChannels === 1) return b;
  const m = ctx.createBuffer(1, b.length, b.sampleRate);
  const o = m.getChannelData(0), l = b.getChannelData(0), r = b.getChannelData(1);
  for (let i = 0; i < o.length; i++) o[i] = (l[i] + r[i]) * 0.5;
  return m;
}

function loadSample(s: { midi: number; file: string }): Promise<void> {
  const have = bufs.get(s.midi);
  if (have) return Promise.resolve();
  let p = loading.get(s.midi);
  if (!p) {
    const bus = getBuses();
    if (!bus) return Promise.resolve();
    p = fetch(new URL('assets/piano/' + s.file + '.mp3', document.baseURI).toString())
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('missing'))))
      .then((d) => bus.ctx.decodeAudioData(d))
      .then((b) => { bufs.set(s.midi, toMono(bus.ctx, b)); })
      .catch(() => { (window.__missingAudio = window.__missingAudio || []).push('piano/' + s.file); })
      .then(() => { loading.delete(s.midi); });
    loading.set(s.midi, p);
  }
  return p;
}

/** Decode samples for a note range ahead of time (default: the whole range, ~1 s on a tablet). Call when a music game opens. */
export function preload(lo = 36, hi = 96): Promise<void> {
  if (env.mute) return Promise.resolve();
  const todo = SAMPLES.filter((s) => s.midi >= lo - 3 && s.midi <= hi + 3);
  return Promise.all(todo.map(loadSample)).then(() => undefined);
}
/** Free the decoded piano (about 15 MB) when leaving the music island. */
export function release(): void { bufs.clear(); }
export function isReady(): boolean { return bufs.size >= SAMPLES.length - 2; }

export interface Note { stop(releaseSec?: number): void }

/**
 * Start a note now (call from the touch handler). Uses the nearest sampled piano note, pitch shifted by at most 2 semitones.
 * While samples are still loading it falls back to a soft synth tone so a press is never silent.
 */
export function noteOn(midi: number, velocity = 0.8): Note {
  const none: Note = { stop() { /* silent */ } };
  if (env.mute) return none;
  const bus = getBuses();
  if (!bus) return none;
  if (bus.ctx.state !== 'running') void bus.ctx.resume();
  const s = nearest(midi);
  const buf = bufs.get(s.midi);
  if (!buf) { void loadSample(s); tone(midi, 0.7, 0.25 * velocity); return none; }
  const src = bus.ctx.createBufferSource();
  const g = bus.ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = Math.pow(2, (midi - s.midi) / 12);
  g.gain.value = Math.max(0.05, Math.min(1, velocity));
  src.connect(g); g.connect(bus.music);
  src.start(0);
  return {
    stop(rel = 0.35) {
      const t = bus.ctx.currentTime;
      try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + rel); src.stop(t + rel + 0.02); } catch { /* done */ }
    },
  };
}

/** Play a note for a given length (seconds) and return when it is over. */
export function playNote(midi: number, seconds = 0.6, velocity = 0.8): Promise<void> {
  const n = noteOn(midi, velocity);
  return new Promise((res) => setTimeout(() => { n.stop(); res(); }, env.fast ? 5 : seconds * 1000));
}

/** Note name for display: abc = C D E ..., doremi = do re mi. Octave not included. */
export function noteName(midi: number, style: 'abc' | 'doremi'): string {
  const abc = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const dm = ['do', 'do#', 're', 're#', 'mi', 'fa', 'fa#', 'sol', 'sol#', 'la', 'la#', 'si'];
  return (style === 'abc' ? abc : dm)[((midi % 12) + 12) % 12];
}
export function midiToFreq(m: number): number { return 440 * Math.pow(2, (m - 69) / 12); }

export const piano = { preload, release, noteOn, playNote, noteName, isReady, SAMPLES };
