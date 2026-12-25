/** Pure helpers for the recording studio (unit tested). */

/** Cut silence from both ends (keeps `padSec` around the sound). Returns the same array when nothing is silent. */
export function trimSilence(samples: Float32Array, rate: number, threshold = 0.02, padSec = 0.12): Float32Array {
  let a = 0, b = samples.length - 1;
  const win = Math.max(1, Math.floor(rate * 0.01));
  const loud = (i: number): boolean => {
    let m = 0;
    for (let k = i; k < Math.min(samples.length, i + win); k++) m = Math.max(m, Math.abs(samples[k]));
    return m > threshold;
  };
  while (a < samples.length && !loud(a)) a += win;
  while (b > a && !loud(Math.max(0, b - win))) b -= win;
  if (a >= samples.length) return samples.slice(0, Math.min(samples.length, Math.floor(rate * 0.1)));
  const pad = Math.floor(rate * padSec);
  const from = Math.max(0, a - pad), to = Math.min(samples.length, b + pad);
  return samples.slice(from, to);
}

/** Average down to a lower sample rate (voice does not need 48 kHz). */
export function downsample(samples: Float32Array, from: number, to: number): Float32Array {
  if (to >= from) return samples;
  const ratio = from / to;
  const n = Math.round((samples.length * to) / from);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = Math.floor(i * ratio), e = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let k = s; k < e; k++) sum += samples[k];
    out[i] = sum / Math.max(1, e - s);
  }
  return out;
}

/** 16-bit mono WAV file. */
export function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string): void => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([buf], { type: 'audio/wav' });
}
