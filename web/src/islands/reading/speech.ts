import { audio } from '@/audio';
import { env } from '@/core/env';
import { norm } from './data';

/** Running text split into words that can be tapped: `t` as written, `w` normalised for the audio lookup. */
export interface Tok { t: string; w: string }
export function tokensOf(text: string): Tok[] {
  return text.split(/\s+/).filter((x) => x.length > 0).map((t) => ({ t, w: norm(t) }));
}

/** Rough speaking time for text read by the voice, in ms. */
export function estimateMs(text: string): number { return 450 + text.length * 68; }

const durations = new Map<string, number>();
/** Length of a bundled clip in ms (read from the file header). Falls back to an estimate when it cannot be read. */
export function clipDuration(id: string, text: string): Promise<number> {
  const hit = durations.get(id);
  if (hit) return Promise.resolve(hit);
  if (env.mute || typeof Audio === 'undefined') return Promise.resolve(estimateMs(text));
  return new Promise((res) => {
    let done = false;
    const finish = (ms: number): void => { if (done) return; done = true; if (ms > 0 && isFinite(ms)) durations.set(id, ms); res(ms > 0 && isFinite(ms) ? ms : estimateMs(text)); };
    try {
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => finish(a.duration * 1000);
      a.onerror = () => finish(0);
      setTimeout(() => finish(0), 1500);
      a.src = audio.clipUrl(id);
    } catch { finish(0); }
  });
}

/**
 * How the reading time is shared out over the words: longer words take longer, a comma gives a short pause, a full stop a longer one.
 * Returns the start time (ms from the start of the clip) of each word.
 */
export function wordStarts(toks: Tok[], durMs: number): number[] {
  const lead = Math.min(140, durMs * 0.06), tail = Math.min(220, durMs * 0.08);
  const weights = toks.map((k) => Math.max(2, k.w.length + 1.6) + (/[.!?]$/.test(k.t) ? 2.2 : /[,:;]$/.test(k.t) ? 1.1 : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(100, durMs - lead - tail);
  const starts: number[] = [];
  let acc = 0;
  for (let i = 0; i < toks.length; i++) { starts.push(lead + (acc / total) * span); acc += weights[i]; }
  return starts;
}

/**
 * Play a clip (`b/<book>/<page>`, `s/<sentence>`) and call `onWord(i)` as the voice reaches word i. `onWord(-1)` at the end.
 * `stopped()` aborts the highlighting (page turned, component gone). Resolves when the clip has ended.
 */
export async function playHighlighted(id: string, text: string, onWord: (i: number) => void, stopped: () => boolean): Promise<void> {
  const toks = tokensOf(text);
  const dur = await clipDuration(id, text);
  if (stopped()) return;
  const starts = wordStarts(toks, dur);
  const timers: ReturnType<typeof setTimeout>[] = [];
  const speed = env.fast ? 0.01 : 1;
  starts.forEach((s, i) => { timers.push(setTimeout(() => { if (!stopped()) onWord(i); }, s * speed)); });
  try { await audio.play(id); } finally { /* keep the timers honest below */ }
  if (!env.fast) {
    // the clip ended: if it ended earlier than estimated, show the remaining words quickly
    for (const t of timers) clearTimeout(t);
  } else { for (const t of timers) clearTimeout(t); }
  if (!stopped()) onWord(-1);
}
