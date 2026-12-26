import { useEffect, useState } from 'preact/hooks';
import { now } from './clock';
import type { SaveData } from './types';

export const SAVE_VERSION = 1;
const DB_NAME = 'regenboogland';
const LS_KEY = 'rbl.progress';
const LS_BAK = 'rbl.progress.bak';

export function freshData(): SaveData {
  return {
    v: SAVE_VERSION,
    savedAt: 0,
    profile: { name: 'Mila', welcomed: false, birthday: '' },
    settings: {
      sessionMin: 20, letterOrder: 'class', openAll: false, noteNames: 'doremi',
      musicVol: 0.7, voiceVol: 1, effectsVol: 0.8, reducedMotion: false, leftHanded: false, recording: false, midi: false,
    },
    openedGroups: [0],
    mastery: {},
    time: {},
    stars: 0,
    starsTotal: 0,
    gems: 0,
    gameState: {},
    rewards: { owned: ['colour.white'], worn: {}, colour: 'white', unicorns: [], garden: [], stickers: [], rainbow: 0, pendingUnicorn: false, milestones: [] },
    trip: { day: -1, stop: 0, done: false, stops: [] },
    flags: { notesDoremi: true },
  };
}

/** Bring any older / partial object up to the current shape. Never throws; returns null if it is not save data at all. */
export function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<SaveData>;
  if (typeof o.v !== 'number' || o.v > SAVE_VERSION) return null;
  const f = freshData();
  const d: SaveData = {
    ...f,
    ...o,
    profile: { ...f.profile, ...(o.profile || {}) },
    settings: { ...f.settings, ...(o.settings || {}) },
    rewards: { ...f.rewards, ...(o.rewards || {}) },
    trip: { ...f.trip, ...(o.trip || {}) },
    mastery: o.mastery && typeof o.mastery === 'object' ? o.mastery : {},
    time: o.time && typeof o.time === 'object' ? o.time : {},
    gameState: o.gameState && typeof o.gameState === 'object' ? o.gameState : {},
    flags: o.flags && typeof o.flags === 'object' ? o.flags : {},
    openedGroups: Array.isArray(o.openedGroups) && o.openedGroups.length ? o.openedGroups : [0],
    v: SAVE_VERSION,
  };
  if (!d.flags.notesDoremi) {
    d.settings.noteNames = 'doremi';
    d.flags.notesDoremi = true;
  }
  if (typeof d.profile.name !== 'string' || !d.profile.name) d.profile.name = 'Mila';
  if (!isFinite(d.stars)) d.stars = 0;
  return d;
}

/* ---------- IndexedDB (tiny promise wrapper) ---------- */
type Stores = 'kv' | 'recordings' | 'gallery';
let dbp: Promise<IDBDatabase | null> | null = null;
function openDb(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('recordings')) db.createObjectStore('recordings');
        if (!db.objectStoreNames.contains('gallery')) db.createObjectStore('gallery');
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}
export function resetDbHandle(): void { dbp = null; }

async function idbGet<T>(s: Stores, key: string): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return undefined;
  return new Promise((res) => {
    try {
      const rq = db.transaction(s, 'readonly').objectStore(s).get(key);
      rq.onsuccess = () => res(rq.result as T);
      rq.onerror = () => res(undefined);
    } catch { res(undefined); }
  });
}
async function idbPut(s: Stores, key: string, val: unknown): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((res) => {
    try {
      const tx = db.transaction(s, 'readwrite');
      tx.objectStore(s).put(val, key);
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
      tx.onabort = () => res(false);
    } catch { res(false); }
  });
}
async function idbDel(s: Stores, key: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((res) => {
    try {
      const tx = db.transaction(s, 'readwrite');
      tx.objectStore(s).delete(key);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    } catch { res(); }
  });
}
async function idbAll<T>(s: Stores): Promise<{ key: string; val: T }[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((res) => {
    try {
      const out: { key: string; val: T }[] = [];
      const rq = db.transaction(s, 'readonly').objectStore(s).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (c) { out.push({ key: String(c.key), val: c.value as T }); c.continue(); } else res(out);
      };
      rq.onerror = () => res(out);
    } catch { res([]); }
  });
}

/* ---------- main store ---------- */
type Listener = () => void;
export interface RecordingMeta { id: string; ms: number; bytes: number; at: number }
export interface GalleryItem { id: string; kind: string; label: string; png: string; at: number }

class Store {
  data: SaveData = freshData();
  private listeners = new Set<Listener>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();
  ready = false;
  /** set when loading found damaged data */
  recovered: 'none' | 'backup' | 'fresh' = 'none';
  recordings = new Map<string, RecordingMeta>();
  gallery: GalleryItem[] = [];
  private blobs = new Map<string, Blob>();
  debounceMs = 800;

  /** Load from IndexedDB / localStorage. Call once at start (or in tests). */
  async init(): Promise<void> {
    this.recovered = 'none';
    const cands: { d: SaveData; src: string }[] = [];
    let corrupt = false;
    const consider = (txt: unknown, src: string): void => {
      if (txt === undefined || txt === null) return;
      try {
        const d = migrate(typeof txt === 'string' ? JSON.parse(txt) : txt);
        if (d) cands.push({ d, src }); else corrupt = true;
      } catch { corrupt = true; }
    };
    consider(await idbGet<string>('kv', 'progress'), 'idb');
    consider(await idbGet<string>('kv', 'progress.bak'), 'idb.bak');
    try { consider(localStorage.getItem(LS_KEY), 'ls'); consider(localStorage.getItem(LS_BAK), 'ls.bak'); } catch { /* no storage */ }
    // newest valid copy wins; primary copies are preferred when equally new
    cands.sort((a, b) => b.d.savedAt - a.d.savedAt);
    if (cands.length) {
      this.data = cands[0].d;
      if (corrupt || cands[0].src.indexOf('bak') >= 0) this.recovered = 'backup';
    } else {
      this.data = freshData();
      if (corrupt) this.recovered = 'fresh';
    }
    const recs = await idbAll<{ blob: Blob; ms: number; at: number }>('recordings');
    this.recordings.clear();
    for (const r of recs) this.recordings.set(r.key, { id: r.key, ms: r.val.ms, bytes: r.val.blob ? r.val.blob.size : 0, at: r.val.at });
    const gal = await idbAll<GalleryItem>('gallery');
    this.gallery = gal.map((g) => g.val).sort((a, b) => b.at - a.at);
    this.ready = true;
    this.emit();
  }

  /** Mutate the save data. Writes are debounced. */
  update(fn: (d: SaveData) => void): void {
    fn(this.data);
    this.dirty = true;
    this.emit();
    if (this.timer === null) this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, this.debounceMs);
  }

  subscribe(fn: Listener): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(): void {
    syncDomPrefs(this.data);
    this.listeners.forEach((l) => { try { l(); } catch { /* ignore */ } });
  }

  /** Write now. Safe to call often. Synchronous localStorage copy first (survives a hard exit), then IndexedDB. */
  flush(): Promise<void> {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
    if (!this.dirty) return this.writing;
    this.dirty = false;
    this.data.savedAt = now();
    const txt = JSON.stringify(this.data);
    try {
      const prev = localStorage.getItem(LS_KEY);
      if (prev) localStorage.setItem(LS_BAK, prev);
      localStorage.setItem(LS_KEY, txt);
    } catch { /* storage full or missing: IndexedDB still tries */ }
    this.writing = this.writing.then(async () => {
      const prev = await idbGet<string>('kv', 'progress');
      if (prev) await idbPut('kv', 'progress.bak', prev);
      await idbPut('kv', 'progress', txt);
    });
    return this.writing;
  }

  /** Forget everything (parent: reset). Recordings are kept unless asked. */
  async reset(keepRecordings = true): Promise<void> {
    const name = this.data.profile.name;
    this.data = freshData();
    this.data.profile.name = name;
    this.dirty = true;
    if (!keepRecordings) await this.clearRecordings();
    await this.flush();
    this.emit();
  }

  /* ----- recordings ----- */
  async saveRecording(id: string, blob: Blob, ms: number): Promise<void> {
    this.blobs.set(id, blob);
    const meta = { id, ms, bytes: blob.size, at: now() };
    this.recordings.set(id, meta);
    await idbPut('recordings', id, { blob, ms, at: meta.at });
    this.emit();
  }
  async getRecording(id: string): Promise<Blob | null> {
    if (!this.recordings.has(id)) return null;
    const c = this.blobs.get(id);
    if (c) return c;
    const r = await idbGet<{ blob: Blob }>('recordings', id);
    if (r && r.blob) { this.blobs.set(id, r.blob); return r.blob; }
    return null;
  }
  hasRecording(id: string): boolean { return this.recordings.has(id); }
  async deleteRecording(id: string): Promise<void> {
    this.recordings.delete(id);
    this.blobs.delete(id);
    await idbDel('recordings', id);
    this.emit();
  }
  async clearRecordings(): Promise<void> {
    for (const id of Array.from(this.recordings.keys())) await this.deleteRecording(id);
  }

  /* ----- gallery (best letters, drawings) ----- */
  async addGallery(item: GalleryItem, keep = 60): Promise<void> {
    this.gallery = [item, ...this.gallery.filter((g) => g.id !== item.id)];
    await idbPut('gallery', item.id, item);
    while (this.gallery.length > keep) {
      const old = this.gallery.pop();
      if (old) await idbDel('gallery', old.id);
    }
    this.emit();
  }

  /* ----- export / import ----- */
  async exportJson(withRecordings = true): Promise<string> {
    await this.flush();
    const recs: Record<string, { ms: number; at: number; mime: string; b64: string }> = {};
    if (withRecordings) {
      for (const id of Array.from(this.recordings.keys())) {
        const b = await this.getRecording(id);
        const m = this.recordings.get(id);
        if (b && m) recs[id] = { ms: m.ms, at: m.at, mime: b.type, b64: await blobToBase64(b) };
      }
    }
    return JSON.stringify({ app: 'regenboogland', format: 1, exportedAt: now(), data: this.data, recordings: recs, gallery: this.gallery });
  }

  /** Replace everything with an exported file. Returns an error text, or '' when fine. Nothing is touched when it fails. */
  async importJson(text: string): Promise<string> {
    let o: { app?: unknown; data?: unknown; recordings?: unknown; gallery?: unknown };
    try { o = JSON.parse(text); } catch { return 'Dit is geen geldig bestand.'; }
    if (!o || typeof o !== 'object' || o.app !== 'regenboogland') return 'Dit bestand hoort niet bij Regenboogland.';
    const d = migrate(o.data);
    if (!d) return 'De voortgang in dit bestand is niet te lezen.';

    const decodedRecs: { id: string; blob: Blob; ms: number }[] = [];
    if (o.recordings !== undefined && o.recordings !== null) {
      if (typeof o.recordings !== 'object' || Array.isArray(o.recordings)) {
        return 'De opnames in dit bestand zijn niet te lezen.';
      }
      const recs = o.recordings as Record<string, unknown>;
      for (const id of Object.keys(recs)) {
        const r = recs[id] as { ms?: unknown; mime?: unknown; b64?: unknown } | null;
        if (!r || typeof r !== 'object' || typeof r.b64 !== 'string' || typeof r.ms !== 'number' || !isFinite(r.ms) || r.ms < 0) {
          return 'De opnames in dit bestand zijn niet te lezen.';
        }
        if (r.mime !== undefined && typeof r.mime !== 'string') {
          return 'De opnames in dit bestand zijn niet te lezen.';
        }
        let blob: Blob;
        try {
          blob = base64ToBlob(r.b64, r.mime || '');
        } catch {
          return 'De opnames in dit bestand zijn beschadigd.';
        }
        decodedRecs.push({ id, blob, ms: r.ms });
      }
    }

    const decodedGallery: GalleryItem[] = [];
    if (o.gallery !== undefined && o.gallery !== null) {
      if (!Array.isArray(o.gallery)) {
        return 'De galerij in dit bestand is niet te lezen.';
      }
      for (const item of o.gallery) {
        const g = item as Partial<GalleryItem> | null;
        if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !g.id || typeof g.kind !== 'string' || typeof g.label !== 'string' || typeof g.png !== 'string' || typeof g.at !== 'number' || !isFinite(g.at)) {
          return 'De galerij in dit bestand is niet te lezen.';
        }
        decodedGallery.push({ id: g.id, kind: g.kind, label: g.label, png: g.png, at: g.at });
      }
    }

    this.data = d;
    this.dirty = true;
    await this.clearRecordings();
    for (const r of decodedRecs) {
      await this.saveRecording(r.id, r.blob, r.ms);
    }
    if (o.gallery !== undefined && o.gallery !== null) {
      for (const old of this.gallery) await idbDel('gallery', old.id);
      this.gallery = [];
      for (let i = decodedGallery.length - 1; i >= 0; i--) await this.addGallery(decodedGallery[i]);
    }
    await this.flush();
    this.emit();
    return '';
  }
}

export function blobToBase64(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); res(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}
export function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: mime || 'audio/webm' });
}

function syncDomPrefs(d: SaveData): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  try {
    document.documentElement.classList.toggle('rb-reduced', !!d.settings.reducedMotion);
    document.documentElement.classList.toggle('rb-lefty', !!d.settings.leftHanded);
  } catch { /* ignore */ }
}

export const store = new Store();

/** Hook: re-render when the save data changes. Returns the (mutable) data object; never mutate it directly, use store.update. */
export function useStore(): SaveData {
  const [, set] = useState(0);
  useEffect(() => store.subscribe(() => set((n) => n + 1)), []);
  return store.data;
}

let hooked = false;
/** Flush when the page goes away. Called once from main.tsx. */
export function installFlushHooks(): void {
  if (hooked || typeof window === 'undefined') return;
  hooked = true;
  const f = (): void => { void store.flush(); };
  window.addEventListener('pagehide', f);
  window.addEventListener('beforeunload', f);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') f(); });
  window.addEventListener('native', ((e: CustomEvent) => {
    const t = e.detail && e.detail.type;
    if (t === 'pause') f();
  }) as EventListener);
}
