import { content } from '@/core/content';
import { env } from '@/core/env';
import { store } from '@/core/store';
import * as native from '@/native/bridge';
import { BufferCache } from './cache';
import { getBuses, installUnlock, unlock } from './context';
import { fx as playFx } from './fx';
import type { FxName } from './fx';

export { installUnlock, unlock };
export type { FxName };

const cache = new BufferCache();
const inflight = new Map<string, Promise<AudioBuffer | null>>();
const probed = new Map<string, boolean>();
let token = 0;
let current: { src: AudioBufferSourceNode; end: () => void }[] = [];

function logMissing(id: string): void {
  const w = window as Window;
  const list = (w.__missingAudio = w.__missingAudio || []);
  if (list.indexOf(id) < 0) list.push(id);
}
export function missingAudio(): string[] { return (window.__missingAudio || []).slice(); }

/** URL of a bundled clip. */
export function clipUrl(id: string): string {
  return new URL('assets/audio/' + id + '.mp3', document.baseURI).toString();
}

async function fetchClip(id: string): Promise<ArrayBuffer | null> {
  try {
    const r = await fetch(clipUrl(id));
    const ct = r.headers.get('content-type') || '';
    if (!r.ok || ct.indexOf('text/html') >= 0) return null;
    return await r.arrayBuffer();
  } catch { return null; }
}

async function decode(data: ArrayBuffer): Promise<AudioBuffer | null> {
  const b = getBuses();
  if (!b) return null;
  try { return await b.ctx.decodeAudioData(data); } catch { return null; }
}

/** Parent recording (if any) else bundled mp3. null = nothing available. */
async function loadBuffer(id: string): Promise<AudioBuffer | null> {
  const recKey = 'rec:' + id;
  if (store.hasRecording(id)) {
    const hit = cache.get(recKey);
    if (hit) return hit;
    const blob = await store.getRecording(id);
    if (blob) {
      const buf = await decode(await blob.arrayBuffer());
      if (buf) { cache.set(recKey, buf); return buf; }
    }
  }
  const hit = cache.get(id);
  if (hit) return hit;
  let p = inflight.get(id);
  if (!p) {
    p = (async () => {
      const data = await fetchClip(id);
      if (!data) { logMissing(id); return null; }
      const buf = await decode(data);
      if (buf) cache.set(id, buf); else logMissing(id);
      return buf;
    })();
    inflight.set(id, p);
    void p.then(() => inflight.delete(id));
  }
  return p;
}

/** Forget a decoded recording (call after the parent records again or deletes). */
export function invalidate(id: string): void { cache.clear(); void id; }

/** Text for the system voice when no clip exists. `ph/` has none on purpose (a letter sound can not be spelled out). */
export function speechText(id: string): string | undefined {
  const i = id.indexOf('/');
  if (i < 0) return undefined;
  const kind = id.slice(0, i), rest = id.slice(i + 1);
  switch (kind) {
    case 'ph': return undefined;
    case 'w': return rest.replace(/_slow$/, '');
    case 'v': return content.line(rest)?.text;
    case 's': return content.sentences().find((s) => s.id === rest)?.t;
    case 'n': return rest;
    case 'l': return rest;
    case 'b': {
      const [bid, page] = rest.split('/');
      const b = content.books().find((x) => x.id === bid);
      return b && b.pages[Number(page)] ? b.pages[Number(page)].t : undefined;
    }
    default: return undefined;
  }
}

function startBuffer(buf: AudioBuffer, rate: number): Promise<void> {
  const b = getBuses();
  if (!b) return Promise.resolve();
  return new Promise((res) => {
    const src = b.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    src.connect(b.voice);
    const rec = { src, end: () => { try { src.stop(); } catch { /* already */ } } };
    current.push(rec);
    src.onended = () => { current = current.filter((c) => c !== rec); res(); };
    src.start(0);
  });
}

async function playOne(id: string, tok: number, rate = 1): Promise<void> {
  if (id === '@name') return sayNameInner(tok);
  if (env.mute) {
    // silent mode (tests): still prove that the clip exists
    if (!probed.has(id)) {
      const ok = store.hasRecording(id) || !!(await fetchClip(id));
      probed.set(id, ok);
      if (!ok) logMissing(id);
    }
    return;
  }
  unlock();
  const buf = await loadBuffer(id);
  if (tok !== token) return;
  if (buf) { await startBuffer(buf, rate); return; }
  const text = speechText(id);
  if (text) await native.speak(text);
}

async function sayNameInner(tok: number): Promise<void> {
  const name = store.data.profile.name;
  if (env.mute) return;
  unlock();
  const buf = store.hasRecording('name/self') ? await loadBuffer('name/self') : null; // only exists when a parent recorded it
  if (tok !== token) return;
  if (buf) { await startBuffer(buf, 1); return; }
  await native.speak(name);
}

/** Stop the current voice (and any queued playAll). */
export function stop(): void {
  token++;
  for (const c of current.slice()) c.end();
  current = [];
  native.stopSpeak();
}

/** Play one clip by id (e.g. 'w/kat', 'ph/aa', 'v/letters.soundhunt.intro'). Resolves when it ends or is stopped. Never rejects. */
export function play(id: string, opts: { rate?: number } = {}): Promise<void> {
  stop();
  const tok = token;
  return playOne(id, tok, opts.rate).catch(() => undefined);
}

/** Play several clips one after another. A new play/playAll/stop cancels the rest. '@name' = the child's name. */
export async function playAll(ids: string[], gapMs = 80): Promise<void> {
  stop();
  const tok = token;
  for (let k = 0; k < ids.length; k++) {
    if (tok !== token) return;
    try { await playOne(ids[k], tok); } catch { /* keep going */ }
    if (gapMs && k < ids.length - 1 && !env.fast) await new Promise((r) => setTimeout(r, gapMs));
  }
}

/** Decode clips ahead of time so the next question starts without a gap. */
export function prefetch(ids: string[]): void {
  if (env.mute) return;
  for (const id of ids) { if (id !== '@name' && !cache.has(id)) void loadBuffer(id); }
}

export function fx(name: FxName): void {
  if (env.mute) return;
  playFx(name);
}

export function cacheStats(): { clips: number; mb: number } { return { clips: cache.count, mb: cache.bytes / 1048576 }; }
export function setCacheBudgetMb(mb: number): void { cache.budget = mb * 1048576; }

if (typeof window !== 'undefined') {
  native.onNative('pause', () => { stop(); });
}

export const audio = { play, playAll, stop, prefetch, fx, unlock, speechText, missing: missingAudio, invalidate, clipUrl };
export default audio;
