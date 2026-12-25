/**
 * Monophonic pitch detection for the "real piano" mode (microphone), own implementation of the McLeod pitch method (MPM):
 * normalised square difference function, first strong peak, parabolic interpolation. NoteTracker turns a stream of
 * samples into note onsets (noise gate, stable-pitch rule, re-strike detection, no octave flips, debounce).
 * Pure code: no DOM, no Web Audio. Range C3 (130.8 Hz) to C6 (1046.5 Hz).
 */
export interface PitchResult { freq: number; clarity: number }

/** MPM on one window. Returns null when nothing periodic is found. */
export function detectPitch(x: Float32Array | number[], sampleRate: number, minHz = 100, maxHz = 1500, k = 0.88): PitchResult | null {
  const n = x.length;
  const maxTau = Math.min(n - 2, Math.ceil(sampleRate / minHz));
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  const nsdf = new Float64Array(maxTau + 2);
  // m'(tau) recursion: sum of squares of both ends
  let m0 = 0;
  for (let i = 0; i < n; i++) m0 += x[i] * x[i];
  if (m0 < 1e-9) return null;
  let m = 2 * m0;
  for (let tau = 0; tau <= maxTau + 1; tau++) {
    if (tau > 0) {
      m -= x[tau - 1] * x[tau - 1] + x[n - tau] * x[n - tau];
    }
    let r = 0;
    const lim = n - tau;
    for (let i = 0; i < lim; i++) r += x[i] * x[i + tau];
    nsdf[tau] = m > 1e-12 ? (2 * r) / m : 0;
  }
  // key maxima: highest point between a positive-going and the next negative-going zero crossing
  const peaks: number[] = [];
  let tau = 1;
  while (tau < maxTau && nsdf[tau] > 0) tau++; // skip the first lobe (tau ~ 0)
  while (tau < maxTau) {
    while (tau < maxTau && nsdf[tau] <= 0) tau++;
    let best = -1;
    while (tau < maxTau && nsdf[tau] > 0) {
      if (tau >= minTau && (best < 0 || nsdf[tau] > nsdf[best])) best = tau;
      tau++;
    }
    if (best > 0 && nsdf[best] > nsdf[best - 1] && nsdf[best] >= nsdf[best + 1]) peaks.push(best);
  }
  if (!peaks.length) return null;
  let hi = 0;
  for (const p of peaks) if (nsdf[p] > hi) hi = nsdf[p];
  if (hi < 0.5) return null;
  let pick = peaks[0];
  for (const p of peaks) { if (nsdf[p] >= k * hi) { pick = p; break; } }
  // parabolic interpolation
  const a = nsdf[pick - 1], b = nsdf[pick], c = nsdf[pick + 1];
  const den = a - 2 * b + c;
  const shift = Math.abs(den) > 1e-12 ? 0.5 * (a - c) / den : 0;
  const lag = pick + Math.max(-1, Math.min(1, shift));
  const clarity = b - 0.25 * (a - c) * shift;
  return { freq: sampleRate / lag, clarity };
}

export function freqToMidiFloat(f: number): number { return 69 + 12 * Math.log(f / 440) / Math.LN2; }

export interface Onset { midi: number; time: number; rms: number }

export interface TrackerOpts {
  minMidi?: number;
  maxMidi?: number;
  /** analysis window in seconds */
  window?: number;
  /** hop in seconds */
  hop?: number;
  /** fixed noise gate (rms of the raw signal); the adaptive floor can only raise it */
  gate?: number;
  /** minimum seconds between two onsets of the same note */
  debounce?: number;
}

export class NoteTracker {
  private sr: number;
  private dec: number;
  private win: number;
  private hop: number;
  private buf: Float32Array;
  private ring: Float32Array;
  private wpos = 0;
  private fill = 0;
  private since = 0;
  private opts: Required<TrackerOpts>;
  private floor = 0.004;
  private quiet = 0;
  private cand = -1;
  private candN = 0;
  private cur = -1;
  private lastOnset = -10;
  private lastOnsetNote = -1;
  private strikeAt = -10;
  /** optional trace for tests */
  debug?: string[];
  private rmsHist: number[] = [];
  private ignoreUntil = 0;
  private clock = 0;
  private dbuf: Float32Array;

  constructor(sampleRate: number, o: TrackerOpts = {}) {
    this.sr = sampleRate;
    this.opts = { minMidi: o.minMidi ?? 47, maxMidi: o.maxMidi ?? 85, window: o.window ?? 0.046, hop: o.hop ?? 0.0116, gate: o.gate ?? 0.006, debounce: o.debounce ?? 0.14 };
    // decimate so the analysis works at about 16-24 kHz
    this.dec = Math.max(1, Math.round(sampleRate / 20000));
    this.win = Math.round(sampleRate * this.opts.window);
    this.hop = Math.max(64, Math.round(sampleRate * this.opts.hop));
    this.buf = new Float32Array(this.win);
    this.ring = new Float32Array(this.win);
    this.dbuf = new Float32Array(Math.floor(this.win / this.dec));
  }

  /** a sudden rise of energy within the last ~16 ms (8 ms chunks) = a new key was struck */
  private chunkStrike(gate: number): boolean {
    const c = Math.max(64, Math.round(this.sr * 0.0085));
    const nc = 5;
    const e: number[] = [];
    for (let k = 0; k < nc; k++) {
      let a = 0;
      const end = this.win - (nc - 1 - k) * c;
      for (let i = end - c; i < end; i++) a += this.buf[i] * this.buf[i];
      e.push(Math.sqrt(a / c));
    }
    for (let j = nc - 2; j < nc; j++) {
      const before = Math.max(e[j - 1], e[j - 2], e[j - 3]);
      if (e[j] > gate * 2 && e[j] > before * 1.4) return true;
    }
    // the hammer / key noise: energy of the first difference (high frequencies) jumps even when the loudness hardly changes
    const dEn: number[] = [];
    for (let k = 0; k < nc; k++) {
      let a = 0;
      const end = this.win - (nc - 1 - k) * c;
      for (let i = end - c + 1; i < end; i++) { const d = this.buf[i] - this.buf[i - 1]; a += d * d; }
      dEn.push(Math.sqrt(a / c));
    }
    for (let j = nc - 2; j < nc; j++) {
      const before = Math.max(dEn[j - 1], dEn[j - 2], dEn[j - 3]);
      if (dEn[j] > gate * 0.45 && dEn[j] > before * 1.7) return true;
    }
    return false;
  }

  /** do not report anything until `seconds` of signal have passed (own playback) */
  suppress(seconds: number): void { this.ignoreUntil = Math.max(this.ignoreUntil, this.clock + seconds); this.cand = -1; this.candN = 0; }
  reset(): void { this.fill = 0; this.wpos = 0; this.since = 0; this.cur = -1; this.cand = -1; this.candN = 0; this.quiet = 0; this.rmsHist = []; }

  /** feed samples; returns the onsets found in this chunk */
  push(samples: Float32Array): Onset[] {
    const out: Onset[] = [];
    for (let i = 0; i < samples.length; i++) {
      this.ring[this.wpos] = samples[i];
      this.wpos = this.wpos + 1 === this.win ? 0 : this.wpos + 1;
      if (this.fill < this.win) this.fill++;
      this.clock += 1 / this.sr;
      this.since++;
      if (this.fill >= this.win && this.since >= this.hop) {
        this.since = 0;
        const o = this.frame();
        if (o) out.push(o);
      }
    }
    return out;
  }

  private frame(): Onset | null {
    const n = this.win;
    // linearise the ring buffer: oldest sample first
    this.buf.set(this.ring.subarray(this.wpos), 0);
    this.buf.set(this.ring.subarray(0, this.wpos), this.win - this.wpos);
    // rms over the newest quarter (fast) and over the window
    let s = 0;
    const q = Math.floor(n / 3);
    for (let i = n - q; i < n; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / q);
    let so = 0;
    for (let i = 0; i < n - q; i++) so += this.buf[i] * this.buf[i];
    const rmsOld = Math.sqrt(so / (n - q));
    // noise floor: follows quiet moments down quickly, up slowly
    if (rms < this.floor) this.floor = rms * 0.5 + this.floor * 0.5; else this.floor = Math.min(0.008, this.floor * 1.0004 + 1e-6, rms);
    const gate = Math.max(this.opts.gate, this.floor * 3.2);
    this.rmsHist.push(rms);
    if (this.rmsHist.length > 12) this.rmsHist.shift();
    const quietNow = rms < (this.cur >= 0 ? gate * 0.55 : gate);
    if (quietNow) {
      this.quiet++;
      if (this.quiet >= 3) { this.cur = -1; this.cand = -1; this.candN = 0; }
      return null;
    }
    this.quiet = 0;
    if (this.clock < this.ignoreUntil) return null;
    // energy jump compared with the quietest recent frame = a new strike (remembered until the pitch is stable again)
    const prev = this.rmsHist.length > 4 ? Math.min(...this.rmsHist.slice(-6, -1)) : rms;
    if (this.debug) this.debug.push(this.clock.toFixed(3) + ' rms=' + rms.toFixed(4) + ' gate=' + gate.toFixed(4) + ' cur=' + this.cur);
    const strikeNow = rms > gate * 2 && (rms > prev * 1.28 || rms > rmsOld * 1.5 || this.chunkStrike(gate));
    if (strikeNow && this.clock - this.lastOnset > this.opts.debounce) this.strikeAt = this.clock;
    // decimate (average) and detect
    const d = this.dec;
    const dn = this.dbuf.length;
    for (let i = 0; i < dn; i++) { let a = 0; for (let j = 0; j < d; j++) a += this.buf[i * d + j]; this.dbuf[i] = a / d; }
    const r = detectPitch(this.dbuf, this.sr / d, 100, 1400);
    if (!r || r.clarity < 0.82) return null;
    const mf = freqToMidiFloat(r.freq);
    const m = Math.round(mf);
    if (this.debug) this.debug.push('   pitch ' + mf.toFixed(2) + ' clarity ' + r.clarity.toFixed(2) + ' strikeAt ' + this.strikeAt.toFixed(3));
    if (Math.abs(mf - m) > 0.38 || m < this.opts.minMidi || m > this.opts.maxMidi) { this.candN = 0; return null; }
    if (m === this.cand) this.candN++; else { this.cand = m; this.candN = 1; }
    const since = this.clock - this.lastOnset;
    const age = this.clock - this.strikeAt;
    const struck = this.strikeAt > this.lastOnset && age >= 0.034 && age < 0.2;
    // octave flip of the note that just started is a detector artefact, not a new note
    const flip = this.cur >= 0 && Math.abs(m - this.cur) === 12 && since < 0.6 && !(this.strikeAt > this.lastOnset);
    if (flip) return null;
    if (m !== this.cur && this.candN >= 3 && !(since < 0.09)) {
      this.cur = m; this.lastOnset = this.clock; this.lastOnsetNote = m;
      return { midi: m, time: this.clock, rms };
    }
    if (m === this.cur && struck && since > this.opts.debounce && this.candN >= 2) {
      this.lastOnset = this.clock;
      return { midi: m, time: this.clock, rms };
    }
    return null;
  }
}

/** the AudioWorklet processor source: batches the microphone samples and posts them to the page (analysis is NoteTracker) */
export const WORKLET_SOURCE = `
class RbMicProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(512); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { const out = this.buf; this.port.postMessage(out, [out.buffer]); this.buf = new Float32Array(512); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('rb-mic', RbMicProcessor);
`;
