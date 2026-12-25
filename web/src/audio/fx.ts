import { getBuses } from './context';

export type FxName = 'pop' | 'success' | 'nudge' | 'fanfare' | 'star' | 'tap' | 'whoosh' | 'page';

interface Tone { f: number; t: number; d: number; type?: OscillatorType; v?: number; slide?: number }

function play(tones: Tone[]): void {
  const b = getBuses();
  if (!b) return;
  const { ctx, fx } = b;
  if (ctx.state !== 'running') void ctx.resume();
  const t0 = ctx.currentTime + 0.01;
  for (const t of tones) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = t.type || 'sine';
    o.frequency.setValueAtTime(t.f, t0 + t.t);
    if (t.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, t.f * t.slide), t0 + t.t + t.d);
    const v = t.v ?? 0.3;
    g.gain.setValueAtTime(0.0001, t0 + t.t);
    g.gain.exponentialRampToValueAtTime(v, t0 + t.t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t.t + t.d);
    o.connect(g); g.connect(fx);
    o.start(t0 + t.t);
    o.stop(t0 + t.t + t.d + 0.05);
  }
}

const N = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

const SOUNDS: Record<FxName, Tone[]> = {
  pop: [{ f: 520, t: 0, d: 0.12, slide: 1.9, v: 0.35 }],
  tap: [{ f: 700, t: 0, d: 0.06, type: 'triangle', v: 0.18 }],
  success: [{ f: N(72), t: 0, d: 0.18, type: 'triangle' }, { f: N(76), t: 0.1, d: 0.18, type: 'triangle' }, { f: N(79), t: 0.2, d: 0.35, type: 'triangle' }],
  star: [{ f: N(84), t: 0, d: 0.25, v: 0.25 }, { f: N(91), t: 0.08, d: 0.35, v: 0.2 }, { f: N(96), t: 0.16, d: 0.4, v: 0.12 }],
  // soft, low, friendly "oops": never a buzzer
  nudge: [{ f: N(62), t: 0, d: 0.22, type: 'triangle', v: 0.22, slide: 0.85 }, { f: N(59), t: 0.16, d: 0.3, type: 'triangle', v: 0.18, slide: 0.9 }],
  fanfare: [
    { f: N(67), t: 0, d: 0.16, type: 'triangle' }, { f: N(67), t: 0.16, d: 0.16, type: 'triangle' }, { f: N(72), t: 0.32, d: 0.2, type: 'triangle' },
    { f: N(76), t: 0.5, d: 0.2, type: 'triangle' }, { f: N(79), t: 0.7, d: 0.6, type: 'triangle', v: 0.35 }, { f: N(84), t: 0.7, d: 0.7, type: 'sine', v: 0.2 },
  ],
  whoosh: [{ f: 300, t: 0, d: 0.3, slide: 3, v: 0.12, type: 'sawtooth' }],
  page: [{ f: 900, t: 0, d: 0.05, type: 'triangle', v: 0.1 }, { f: 600, t: 0.05, d: 0.08, type: 'triangle', v: 0.1 }],
};

/** Synthesised UI sounds (no files). */
export function fx(name: FxName): void {
  play(SOUNDS[name]);
}
/** Play a note name-less tone (used as piano fallback while samples load). */
export function tone(midi: number, dur = 0.6, v = 0.3): void { play([{ f: N(midi), t: 0, d: dur, type: 'triangle', v }]); }
