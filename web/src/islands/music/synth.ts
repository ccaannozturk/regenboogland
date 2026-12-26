import { getBuses } from '@/audio/context';
import { piano } from '@/audio/piano';
import { env } from '@/core/env';
import { midiFreq } from './theory';

/**
 * Sound for the music island: three synthesised instruments next to the sampled piano, a drum and click for the rhythm game,
 * an audio clock with output-latency compensation, and a small sequencer that plays a note list and tells the screen about it.
 */
export type InstrumentId = 'piano' | 'musicbox' | 'marimba' | 'flute';
export const INSTRUMENTS: { id: InstrumentId; name: string; pic: string }[] = [
  { id: 'piano', name: 'Piano', pic: 'piano' },
  { id: 'musicbox', name: 'Speeldoos', pic: 'ster' },
  { id: 'marimba', name: 'Marimba', pic: 'xylofoon' },
  { id: 'flute', name: 'Fluit', pic: 'fluit' },
];

export interface Voice { stop(rel?: number): void }
const NONE: Voice = { stop() { /* silent */ } };

/** time compression for automated tests (fast mode) */
export function timeScale(): number { return env.fast ? 0.12 : 1; }

/* ---------- clock ---------- */
export const clock = {
  running(): boolean { const b = getBuses(); return !!b && b.ctx.state === 'running' && !env.mute; },
  /** current time in seconds in the "heard" domain (audio context time when it runs, else performance time) */
  now(): number { const b = getBuses(); return b && this.running() ? b.ctx.currentTime : performance.now() / 1000; },
  latency(): number {
    const b = getBuses();
    if (!b) return 0;
    const c = b.ctx as AudioContext & { outputLatency?: number };
    const o = typeof c.outputLatency === 'number' && isFinite(c.outputLatency) ? c.outputLatency : 0;
    return o > 0 ? o : (c.baseLatency || 0);
  },
  /**
   * Convert an event timestamp (performance.now domain, e.g. pointerdown.timeStamp) to the time the child heard the sound she tapped to:
   * the click that is heard at clock time X was scheduled at X - latency and is output when getOutputTimestamp reaches X.
   */
  fromEvent(timeStamp: number): number {
    const b = getBuses();
    if (!b || !this.running()) return timeStamp / 1000;
    const c = b.ctx;
    const ts = typeof c.getOutputTimestamp === 'function' ? c.getOutputTimestamp() : null;
    if (ts && ts.performanceTime && ts.performanceTime > 0 && isFinite(ts.contextTime || 0) && (ts.contextTime || 0) > 0) {
      return (ts.contextTime as number) + (timeStamp - (ts.performanceTime as number)) / 1000;
    }
    // no output timestamp: assume what plays now is heard `latency` later
    return c.currentTime - (performance.now() - timeStamp) / 1000 - this.latency();
  },
};

/* ---------- instruments ---------- */
function envNode(ctx: AudioContext, dest: AudioNode, t0: number, peak: number, atk: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + decay);
  g.connect(dest);
  return g;
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  return b;
}
let noise: AudioBuffer | null = null;

/** Start a synthesised note. `dur` (seconds) is for notes with a known length; held notes use stop(). */
export function synthOn(inst: Exclude<InstrumentId, 'piano'>, midi: number, vel = 0.8, when?: number): Voice {
  const b = getBuses();
  if (!b || env.mute) return NONE;
  const { ctx, music } = b;
  if (ctx.state !== 'running') void ctx.resume();
  const t0 = when !== undefined ? when : ctx.currentTime + 0.005;
  const f = midiFreq(midi);
  const oscs: OscillatorNode[] = [];
  const gains: GainNode[] = [];
  const mk = (type: OscillatorType, freq: number, peak: number, atk: number, decay: number): void => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    const g = envNode(ctx, music, t0, peak * vel, atk, decay);
    o.connect(g); o.start(t0); o.stop(t0 + atk + decay + 0.1);
    oscs.push(o); gains.push(g);
  };
  if (inst === 'musicbox') {
    mk('sine', f * 2, 0.34, 0.004, 1.5);
    mk('sine', f * 5.4, 0.1, 0.002, 0.35);
    mk('triangle', f * 4, 0.08, 0.002, 0.6);
  } else if (inst === 'marimba') {
    mk('sine', f, 0.5, 0.003, 0.7);
    mk('sine', f * 3.97, 0.14, 0.002, 0.13);
    mk('triangle', f * 10, 0.03, 0.001, 0.05);
  } else {
    // flute: slow attack, a little breath, steady while held
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const lg = ctx.createGain(); lg.gain.value = f * 0.004;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.4 * vel, t0 + 0.06);
    g.connect(music);
    const g2 = ctx.createGain(); g2.gain.value = 0.18; o2.connect(g2); g2.connect(g);
    o.connect(g);
    if (!noise) noise = noiseBuffer(ctx);
    const ns = ctx.createBufferSource(); ns.buffer = noise; ns.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2;
    const ng = ctx.createGain(); ng.gain.value = 0.05 * vel;
    ns.connect(bp); bp.connect(ng); ng.connect(g);
    o.start(t0); o2.start(t0); lfo.start(t0); ns.start(t0);
    return {
      stop(rel = 0.18) {
        const t = Math.max(ctx.currentTime, t0);
        try {
          g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value || 0.3, t); g.gain.linearRampToValueAtTime(0.0001, t + rel);
          const e = t + rel + 0.05; o.stop(e); o2.stop(e); lfo.stop(e); ns.stop(e);
        } catch { /* done */ }
      },
    };
  }
  const decayTotal = inst === 'musicbox' ? 1.6 : 0.8;
  return {
    stop(rel = 0.25) {
      const t = ctx.currentTime;
      for (const g of gains) { try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, rel / 3); } catch { /* done */ } }
      for (const o of oscs) { try { o.stop(t + Math.min(rel + 0.1, decayTotal)); } catch { /* done */ } }
    },
  };
}

/** Start a note on any instrument right now (call it from the touch handler). */
export function noteOn(inst: InstrumentId, midi: number, vel = 0.8): Voice {
  if (inst === 'piano') return piano.noteOn(midi, vel);
  return synthOn(inst, midi, vel);
}

export function drumHit(when?: number, accent = false): void {
  const b = getBuses();
  if (!b || env.mute) return;
  const { ctx, fx } = b;
  if (ctx.state !== 'running') void ctx.resume();
  const t0 = when !== undefined ? when : ctx.currentTime + 0.003;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(accent ? 230 : 190, t0);
  o.frequency.exponentialRampToValueAtTime(70, t0 + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.85, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
  o.connect(g); g.connect(fx); o.start(t0); o.stop(t0 + 0.32);
  // a little skin: short noise burst
  if (!noise) noise = noiseBuffer(ctx);
  const ns = ctx.createBufferSource(); ns.buffer = noise;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(0.18, t0); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
  ns.connect(hp); hp.connect(ng); ng.connect(fx); ns.start(t0); ns.stop(t0 + 0.08);
}

/** a soft wooden tick for the count-in and the pulse */
export function tick(when?: number, strong = false): Voice {
  const b = getBuses();
  if (!b || env.mute) return NONE;
  const { ctx, fx } = b;
  if (ctx.state !== 'running') void ctx.resume();
  const t0 = when !== undefined ? when : ctx.currentTime + 0.003;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = strong ? 1250 : 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.28, t0 + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
  o.connect(g); g.connect(fx); o.start(t0); o.stop(t0 + 0.08);
  return {
    stop() {
      try {
        g.gain.cancelScheduledValues(0);
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.disconnect();
        o.stop(ctx.currentTime);
      } catch { /* already stopped or ended */ }
    },
  };
}

/** high bell-like blink for "listen" examples: pitch tones in the first game */
export function pureTone(midi: number, seconds: number, vel = 0.7, when?: number): Voice {
  const b = getBuses();
  if (!b || env.mute) return NONE;
  const { ctx, music } = b;
  if (ctx.state !== 'running') void ctx.resume();
  const t0 = when !== undefined ? when : ctx.currentTime + 0.005;
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midiFreq(midi);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = midiFreq(midi) * 2;
  const g = ctx.createGain();
  const peak = 0.5 * vel;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + 0.02);
  g.gain.setValueAtTime(peak, t0 + Math.max(0.03, seconds - 0.08));
  g.gain.linearRampToValueAtTime(0.0001, t0 + seconds);
  const g2 = ctx.createGain(); g2.gain.value = 0.25;
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(music);
  o.start(t0); o2.start(t0); o.stop(t0 + seconds + 0.05); o2.stop(t0 + seconds + 0.05);
  return { stop() { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); } catch { /* done */ } } };
}

/* ---------- sequencer ---------- */
export interface SeqNote { midi: number; at: number; dur: number; vel?: number; rest?: boolean }
export interface SeqHandle { stop(): void; done: Promise<void> }

/**
 * Play notes (times in seconds from the start, divided by `speed`) on an instrument. onNote(i) fires when note i starts,
 * onEnd(i) when it ends. Timer based (about 8 ms), so it keeps working when the audio context is not running (tests).
 */
export function playSequence(notes: SeqNote[], inst: InstrumentId, o: { speed?: number; onNote?: (i: number) => void; onEnd?: (i: number) => void; lead?: number } = {}): SeqHandle {
  const sc = timeScale() / (o.speed || 1);
  const t0 = performance.now() + (o.lead ?? 60);
  let stopped = false;
  let next = 0;
  const open: { i: number; end: number; v: Voice }[] = [];
  let resolve: () => void = () => undefined;
  const done = new Promise<void>((r) => { resolve = r; });
  const finish = (): void => { if (timer) clearInterval(timer); for (const x of open) x.v.stop(0.12); open.length = 0; resolve(); };
  const lastEnd = notes.length ? Math.max(...notes.map((n) => n.at + n.dur)) : 0;
  const timer: ReturnType<typeof setInterval> | null = setInterval(() => {
    if (stopped) { finish(); return; }
    const t = (performance.now() - t0) / 1000;
    while (next < notes.length && notes[next].at * sc <= t) {
      const n = notes[next];
      let v: Voice = NONE;
      if (!n.rest && n.midi > 0) v = noteOn(inst, n.midi, n.vel ?? 0.8);
      if (o.onNote) o.onNote(next);
      open.push({ i: next, end: (n.at + n.dur) * sc, v });
      next++;
    }
    for (let k = open.length - 1; k >= 0; k--) {
      if (open[k].end <= t) { const x = open.splice(k, 1)[0]; x.v.stop(inst === 'flute' ? 0.12 : 0.3); if (o.onEnd) o.onEnd(x.i); }
    }
    if (next >= notes.length && open.length === 0 && t >= lastEnd * sc) finish();
  }, 8);
  return { stop() { stopped = true; }, done };
}

export function wait(ms: number): Promise<void> { return new Promise((r) => setTimeout(r, env.fast ? Math.min(ms, 12) : ms)); }
