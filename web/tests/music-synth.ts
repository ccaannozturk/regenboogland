import { midiFreq } from '../src/islands/music/theory';

/** piano-like tone: stretched partials with decay, weak fundamental in the bass, hammer noise, slight detuning, room noise */
export function pianoTone(midi: number, sr: number, seconds: number, rnd: () => number, o: { cents?: number; noise?: number; amp?: number } = {}): Float32Array {
  const n = Math.round(sr * seconds);
  const out = new Float32Array(n);
  const f0 = midiFreq(midi) * Math.pow(2, (o.cents ?? 0) / 1200);
  const B = 0.0003 + (midi < 55 ? 0.0004 : 0);
  const partials = Math.min(10, Math.floor((sr / 2 - 200) / f0));
  const weakFund = midi < 55 ? 0.35 : midi < 62 ? 0.7 : 1;
  const amp = o.amp ?? 0.25;
  for (let k = 1; k <= partials; k++) {
    const fk = k * f0 * Math.sqrt(1 + B * k * k);
    let a = Math.pow(k, -0.85) * (k === 1 ? weakFund : 1) * (0.8 + 0.4 * rnd());
    if (k === 2 && midi < 55) a *= 1.4;
    const tau = (1.6 / (0.6 + 0.4 * k)) * (midi > 72 ? 0.5 : 1);
    const ph = rnd() * 6.283, ph2 = rnd() * 6.283;
    const w = (2 * Math.PI * fk) / sr;
    // two strings per note, slightly apart: the sound beats like a real piano
    const w2 = (2 * Math.PI * (fk + 0.35 * Math.sqrt(k))) / sr;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.004);
      // prompt sound (fast decay) plus after sound (slow decay)
      const dec = 0.55 * Math.exp(-t / 0.14) + 0.45 * Math.exp(-t / tau);
      out[i] += a * attack * dec * (Math.sin(w * i + ph) + 0.8 * Math.sin(w2 * i + ph2));
    }
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = amp / (peak || 1);
  const noise = o.noise ?? 0.004;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const hammer = (rnd() * 2 - 1) * 0.12 * amp * Math.exp(-t / 0.012);
    out[i] = out[i] * g + hammer + (rnd() * 2 - 1) * noise;
  }
  return out;
}

