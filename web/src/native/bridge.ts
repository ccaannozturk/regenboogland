/**
 * Typed wrapper around window.RegenboogNative (Android). In a plain browser every call has a harmless fallback, so the
 * whole app runs in Chrome. Tests install a mock with installMockNative().
 */
export interface AppInfo { native: boolean; versionName: string; versionCode: number; sdk?: number }
export type UpdateState = 'none' | 'available' | 'downloading' | 'ready' | 'error';
export interface UpdateEvent { type: 'update'; state: UpdateState; progress?: number; versionName?: string; notes?: string; [k: string]: unknown }
export interface NativeEvent { type: string; [k: string]: unknown }

interface RawBridge {
  appInfo(): string;
  speak(text: string): void;
  stopSpeak(): void;
  checkUpdate(): void;
  downloadUpdate(): void;
  installUpdate(): void;
  requestMic(): void;
  saveFile(name: string, base64: string): void;
  openFile(): void;
  keepAwake(on: boolean): void;
  haptic(ms: number): void;
}
declare global {
  interface Window { RegenboogNative?: Partial<RawBridge>; __missingAudio?: string[]; __missingAssets?: string[]; __autoplay?: () => Promise<void> | void }
}

function raw(): Partial<RawBridge> | undefined { return typeof window === 'undefined' ? undefined : window.RegenboogNative; }
function emit(detail: NativeEvent): void {
  window.dispatchEvent(new CustomEvent('native', { detail }));
}

export function isNative(): boolean { return !!raw(); }

export function appInfo(): AppInfo {
  const r = raw();
  if (r && r.appInfo) {
    try { const o = JSON.parse(r.appInfo()); return { native: true, versionName: String(o.versionName || '?'), versionCode: Number(o.versionCode || 0), sdk: o.sdk }; } catch { /* fall through */ }
  }
  return { native: false, versionName: 'web', versionCode: 0 };
}

/** Speak Dutch text with the system voice. Resolves after an estimated duration (the bridge has no "done" event). */
export function speak(text: string): Promise<void> {
  const est = 500 + text.length * 70;
  const r = raw();
  if (r && r.speak) { r.speak(text); return new Promise((res) => setTimeout(res, est)); }
  try {
    const s = window.speechSynthesis;
    if (s && typeof SpeechSynthesisUtterance !== 'undefined') {
      return new Promise((res) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'nl-NL';
        u.rate = 0.9;
        u.onend = () => res();
        u.onerror = () => res();
        s.speak(u);
        setTimeout(res, est + 3000);
      });
    }
  } catch { /* none */ }
  return new Promise((res) => setTimeout(res, 50));
}
export function stopSpeak(): void {
  const r = raw();
  if (r && r.stopSpeak) r.stopSpeak();
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* none */ }
}

export function checkUpdate(): void {
  const r = raw();
  if (r && r.checkUpdate) r.checkUpdate(); else emit({ type: 'update', state: 'none' });
}
export function downloadUpdate(): void { const r = raw(); if (r && r.downloadUpdate) r.downloadUpdate(); }
export function installUpdate(): void { const r = raw(); if (r && r.installUpdate) r.installUpdate(); }

export function requestMic(): void {
  const r = raw();
  if (r && r.requestMic) { r.requestMic(); return; }
  const md = navigator.mediaDevices;
  if (!md || !md.getUserMedia) { emit({ type: 'mic', granted: false }); return; }
  md.getUserMedia({ audio: true }).then((s) => { s.getTracks().forEach((t) => t.stop()); emit({ type: 'mic', granted: true }); }, () => emit({ type: 'mic', granted: false }));
}

/** Save a file for the parent (backup). Native shows a save dialog; the browser downloads it. */
export function saveFile(name: string, base64: string, mime = 'application/json'): void {
  const r = raw();
  if (r && r.saveFile) { r.saveFile(name, base64); return; }
  try {
    const bin = atob(base64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    emit({ type: 'saved', name, ok: true });
  } catch { emit({ type: 'saved', name, ok: false }); }
}
/** Ask the parent to pick a file. Result arrives as native event 'file' { name, base64 }. */
export function openFile(): void {
  const r = raw();
  if (r && r.openFile) { r.openFile(); return; }
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => { const s = String(fr.result); emit({ type: 'file', name: f.name, base64: s.slice(s.indexOf(',') + 1) }); };
    fr.readAsDataURL(f);
  };
  inp.click();
}
export function keepAwake(on: boolean): void { const r = raw(); if (r && r.keepAwake) r.keepAwake(on); }
export function haptic(ms = 15): void {
  const r = raw();
  if (r && r.haptic) r.haptic(ms);
  else { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* none */ } }
}

/** Listen to native events of one type (or '*'). Returns an unsubscribe function. */
export function onNative<T extends NativeEvent = NativeEvent>(type: string, fn: (e: T) => void): () => void {
  const h = ((ev: CustomEvent) => { const d = ev.detail as NativeEvent; if (d && (type === '*' || d.type === type)) fn(d as T); }) as EventListener;
  window.addEventListener('native', h);
  return () => window.removeEventListener('native', h);
}

/* ---------- hardware back ---------- */
const backStack: (() => void)[] = [];
/** Register a back handler while a screen is shown. Returns remove(). The last registered one wins. */
export function pushBack(fn: () => void): () => void {
  backStack.push(fn);
  return () => { const i = backStack.lastIndexOf(fn); if (i >= 0) backStack.splice(i, 1); };
}
export function triggerBack(): void {
  const f = backStack[backStack.length - 1];
  if (f) f();
}
let backHooked = false;
export function installBack(): void {
  if (backHooked || typeof window === 'undefined') return;
  backHooked = true;
  onNative('back', () => triggerBack());
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') triggerBack(); });
}

/* ---------- mock for tests ---------- */
export interface MockNative {
  calls: { fn: string; args: unknown[] }[];
  info: AppInfo;
  emit(e: NativeEvent): void;
  remove(): void;
}
export function installMockNative(info: Partial<AppInfo> = {}): MockNative {
  const calls: { fn: string; args: unknown[] }[] = [];
  const rec = (fn: string) => (...args: unknown[]): void => { calls.push({ fn, args }); };
  const full: AppInfo = { native: true, versionName: '1.0.0', versionCode: 1, ...info };
  window.RegenboogNative = {
    appInfo: () => JSON.stringify(full),
    speak: rec('speak'), stopSpeak: rec('stopSpeak'), checkUpdate: rec('checkUpdate'), downloadUpdate: rec('downloadUpdate'),
    installUpdate: rec('installUpdate'), requestMic: rec('requestMic'), saveFile: rec('saveFile'), openFile: rec('openFile'),
    keepAwake: rec('keepAwake'), haptic: rec('haptic'),
  };
  return { calls, info: full, emit, remove: () => { delete window.RegenboogNative; } };
}
