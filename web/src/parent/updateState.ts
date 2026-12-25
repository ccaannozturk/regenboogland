import { useEffect, useState } from 'preact/hooks';
import { today } from '@/core/clock';
import { store } from '@/core/store';
import { appInfo, checkUpdate, isNative, onNative } from '@/native/bridge';
import type { UpdateEvent, UpdateState } from '@/native/bridge';

export interface FullUpdateInfo {
  state: UpdateState;
  /** Progress percentage, 0..100. */
  progress: number;
  versionName: string;
  versionCode: number;
  notes: string;
  /** APK size in bytes, 0 when unknown. */
  size: number;
  currentVersionName: string;
  currentVersionCode: number;
  canInstall: boolean | null;
  message: string;
  code: string;
  needsPermission: boolean;
  /** True once at least one native 'update' event has been received. */
  checked: boolean;
}

const EMPTY: FullUpdateInfo = {
  state: 'none',
  progress: 0,
  versionName: '',
  versionCode: 0,
  notes: '',
  size: 0,
  currentVersionName: '',
  currentVersionCode: 0,
  canInstall: null,
  message: '',
  code: '',
  needsPermission: false,
  checked: false,
};

let info: FullUpdateInfo = { ...EMPTY };
const subs = new Set<() => void>();
let started = false;
let autoChecked = false;

/** Accept both native 0..100 percentages and fractional 0..1 progress values. */
export function normalizeProgress(raw: unknown, state: UpdateState, fallback = 0): number {
  if (state === 'ready') return 100;
  if (state === 'none') return 0;
  if (raw === undefined || raw === null) return fallback;
  const n = Number(raw);
  if (!isFinite(n)) return fallback;
  if (n > 0 && n < 1) return Math.round(n * 100);
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function formatBytes(bytes: number): string {
  if (!bytes || !isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
}

export function shouldCheckToday(lastDay: number, currentDay: number): boolean {
  return !isFinite(lastDay) || lastDay < currentDay;
}

export function needsAutoBlockerHint(u: Pick<FullUpdateInfo, 'state' | 'code' | 'needsPermission' | 'canInstall'>): boolean {
  if (u.needsPermission) return true;
  if (u.code === 'install_permission' || u.code === 'install_blocked' || u.code === 'install_aborted' || u.code === 'install_failed') return true;
  return u.state === 'ready' && u.canInstall === false;
}

export function errorCodeFallback(code: string): string {
  switch (code) {
    case 'network': return 'Geen verbinding met de updateserver. Controleer het internet en probeer het later opnieuw.';
    case 'hash': return 'De controle (SHA-256) van de download klopte niet. Download de update opnieuw.';
    case 'size': return 'De download is niet compleet. Download de update opnieuw.';
    case 'signature': return 'De digitale handtekening van deze update klopt niet. De bestaande app blijft veilig staan.';
    case 'install_permission': return 'Zet eerst "Onbekende apps installeren" aan voor Regenboogland en ga daarna terug.';
    case 'install_blocked': return 'De tablet heeft de installatie geblokkeerd.';
    case 'install_aborted': return 'De installatie is gestopt voordat deze klaar was.';
    case 'install_invalid': return 'Het updatebestand is niet geldig. Download de update opnieuw.';
    case 'install_conflict': return 'Deze update past niet bij de app op de tablet (andere sleutel). De bestaande app blijft staan.';
    case 'install_storage': return 'Er is te weinig opslagruimte vrij. Maak wat ruimte vrij en probeer opnieuw.';
    case 'install_incompatible': return 'Deze update past niet bij deze Android-versie.';
    case 'install_timeout': return 'De installatie duurde te lang. Probeer het opnieuw.';
    case 'install_confirm': return 'Tik nog een keer op Installeren om de update te bevestigen.';
    case 'not_ready': return 'De update is nog niet klaar om te installeren. Download de update eerst opnieuw.';
    case 'install_failed': return 'De installatie is niet gelukt. Probeer het opnieuw.';
    default: return 'Het updaten is niet gelukt. Controleer het internet en probeer het later nog eens.';
  }
}

export function canRetryInstall(u: FullUpdateInfo): boolean {
  if (u.state !== 'error' || !u.versionName) return false;
  return u.code === 'install_permission'
    || u.code === 'install_blocked'
    || u.code === 'install_aborted'
    || u.code === 'install_failed'
    || u.code === 'install_confirm'
    || u.code === 'install_timeout'
    || u.code === 'install_storage';
}

export function canRetryDownload(u: FullUpdateInfo): boolean {
  if (u.state !== 'error' || !u.versionName) return false;
  if (canRetryInstall(u)) return false;
  return u.code !== 'install_conflict' && u.code !== 'install_incompatible' && u.code !== 'signature';
}

export function hasWaitingUpdate(fullState: UpdateState, legacyState?: UpdateState): boolean {
  return fullState === 'available' || fullState === 'ready' || legacyState === 'available' || legacyState === 'ready';
}

function emit(): void {
  subs.forEach((f) => f());
}

/** Apply a single native 'update' event to the tracked state. */
export function applyUpdateEvent(e: UpdateEvent): FullUpdateInfo {
  const nextState: UpdateState = e.state || info.state;
  const keepMeta = nextState !== 'none';
  info = {
    state: nextState,
    progress: normalizeProgress(e.progress, nextState, info.progress),
    versionName: typeof e.versionName === 'string' ? e.versionName : (keepMeta ? info.versionName : ''),
    versionCode: typeof e.versionCode === 'number' && isFinite(e.versionCode) ? e.versionCode : (keepMeta ? info.versionCode : 0),
    notes: typeof e.notes === 'string' ? e.notes : (keepMeta ? info.notes : ''),
    size: typeof e.size === 'number' && isFinite(e.size) ? e.size : (keepMeta ? info.size : 0),
    currentVersionName: typeof e.currentVersionName === 'string' ? e.currentVersionName : info.currentVersionName,
    currentVersionCode: typeof e.currentVersionCode === 'number' && isFinite(e.currentVersionCode) ? e.currentVersionCode : info.currentVersionCode,
    canInstall: typeof e.canInstall === 'boolean' ? e.canInstall : info.canInstall,
    message: typeof e.message === 'string' ? e.message : '',
    code: typeof e.code === 'string' ? e.code : '',
    needsPermission: e.needsPermission === true,
    checked: true,
  };
  if (nextState === 'none' || nextState === 'available' || nextState === 'ready') {
    const d = today();
    if (Number(store.data.flags.updateCheckDay ?? -1) < d) {
      store.update((x) => { x.flags.updateCheckDay = d; });
      void store.flush();
    }
  }
  emit();
  return info;
}

export function startFullUpdateWatch(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  onNative<UpdateEvent>('update', (e) => { applyUpdateEvent(e); });
}

/** Check once a day on the real Android shell (never spams a plain browser or repeats in one session). */
export function maybeDailyUpdateCheck(): void {
  startFullUpdateWatch();
  if (autoChecked || typeof window === 'undefined') return;
  if (!isNative() || !appInfo().native) return;
  const lastDay = Number(store.data.flags.updateCheckDay ?? -1);
  if (!shouldCheckToday(lastDay, today())) {
    autoChecked = true;
    return;
  }
  autoChecked = true;
  checkUpdate();
}

export function manualCheckUpdate(): void {
  startFullUpdateWatch();
  autoChecked = true;
  checkUpdate();
}

export function fullUpdateInfo(): FullUpdateInfo {
  return info;
}

export function resetFullUpdateForTest(): void {
  info = { ...EMPTY };
  autoChecked = false;
  emit();
}

export function useFullUpdate(): FullUpdateInfo {
  const [, set] = useState(0);
  useEffect(() => {
    startFullUpdateWatch();
    const f = (): void => set((n) => n + 1);
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);
  return info;
}
