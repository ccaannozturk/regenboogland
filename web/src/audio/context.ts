import { env } from '@/core/env';
import { store } from '@/core/store';

export interface Buses { ctx: AudioContext; voice: GainNode; music: GainNode; fx: GainNode }
let buses: Buses | null = null;
let failed = false;

export function ctxAvailable(): boolean {
  return typeof window !== 'undefined' && !failed && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
}

export function getBuses(): Buses | null {
  if (buses) return buses;
  if (!ctxAvailable()) return null;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    const mk = (): GainNode => { const g = ctx.createGain(); g.connect(ctx.destination); return g; };
    buses = { ctx, voice: mk(), music: mk(), fx: mk() };
    applyVolumes();
    return buses;
  } catch { failed = true; return null; }
}
export function applyVolumes(): void {
  if (!buses) return;
  const s = store.data.settings;
  const m = env.mute ? 0 : 1;
  buses.voice.gain.value = clamp(s.voiceVol) * m;
  buses.music.gain.value = clamp(s.musicVol) * m;
  buses.fx.gain.value = clamp(s.effectsVol) * m;
}
function clamp(v: number): number { return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; }
store.subscribe(applyVolumes);

/** Resume the context. Must run inside a user gesture the first time. */
export function unlock(): void {
  const b = getBuses();
  if (!b) return;
  if (b.ctx.state !== 'running') void b.ctx.resume();
  try {
    const src = b.ctx.createBufferSource();
    src.buffer = b.ctx.createBuffer(1, 1, 22050);
    src.connect(b.ctx.destination);
    src.start(0);
  } catch { /* ignore */ }
}
let hooked = false;
export function installUnlock(): void {
  if (hooked || typeof document === 'undefined') return;
  hooked = true;
  const h = (): void => { unlock(); };
  document.addEventListener('pointerdown', h, { capture: true, passive: true });
  document.addEventListener('touchend', h, { capture: true, passive: true });
  document.addEventListener('keydown', h, { capture: true, passive: true });
}
