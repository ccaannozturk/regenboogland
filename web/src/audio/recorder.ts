import { store } from '@/core/store';
import { invalidate } from './index';
import { downsample, encodeWav, trimSilence } from './wav';

export interface Rec { stop(): Promise<{ blob: Blob; ms: number }>; cancel(): void }

/** Start recording from the microphone (MediaRecorder). stop() returns a trimmed 22 kHz mono WAV. */
export async function startRecording(): Promise<Rec> {
  const md = navigator.mediaDevices;
  if (!md || !md.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('no-mic');
  const stream = await md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mr = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const t0 = Date.now();
  mr.start();
  const release = (): void => stream.getTracks().forEach((t) => t.stop());
  return {
    cancel() { try { mr.stop(); } catch { /* */ } release(); },
    stop: () => new Promise((res, rej) => {
      mr.onstop = async () => {
        release();
        try {
          const raw = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new Ctor();
          const dec = await ctx.decodeAudioData(await raw.arrayBuffer());
          void ctx.close();
          const ch = dec.getChannelData(0);
          const trimmed = downsample(trimSilence(ch, dec.sampleRate), dec.sampleRate, 22050);
          const rate = Math.min(22050, dec.sampleRate);
          res({ blob: encodeWav(trimmed, rate), ms: Math.round((trimmed.length / rate) * 1000) });
        } catch (e) { rej(e); }
      };
      try { mr.stop(); } catch (e) { release(); rej(e); }
      void t0;
    }),
  };
}

/** Save as the replacement for audio id `id` (e.g. 'w/kat'). */
export async function saveRecordingFor(id: string, blob: Blob, ms: number): Promise<void> {
  await store.saveRecording(id, blob, ms);
  invalidate(id);
}
export async function removeRecordingFor(id: string): Promise<void> {
  await store.deleteRecording(id);
  invalidate(id);
}
