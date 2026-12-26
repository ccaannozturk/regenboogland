import { useEffect, useState } from 'preact/hooks';
import { appInfo, checkUpdate, onNative, isNative } from './bridge';
import type { UpdateEvent, UpdateState } from './bridge';

export interface UpdateInfo {
  state: UpdateState;
  /** Progress percentage, 0..100 (matches Android UpdateManager and parent/updateState). */
  progress: number;
  versionName: string;
  notes: string;
}
let info: UpdateInfo = { state: 'none', progress: 0, versionName: '', notes: '' };
const subs = new Set<() => void>();
let started = false;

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

/** Listen to native 'update' events once. Called from main.tsx. */
export function startUpdateWatch(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  onNative<UpdateEvent>('update', (e) => {
    const state: UpdateState = e.state || info.state;
    const keepMeta = state !== 'none';
    info = {
      state,
      progress: normalizeProgress(e.progress, state, info.progress),
      versionName: typeof e.versionName === 'string' ? e.versionName : (keepMeta ? info.versionName : ''),
      notes: typeof e.notes === 'string' ? e.notes : (keepMeta ? info.notes : ''),
    };
    subs.forEach((f) => f());
  });
}
export function updateInfo(): UpdateInfo { return info; }
/** Test helper */
export function setUpdateInfo(i: Partial<UpdateInfo>): void { info = { ...info, ...i }; subs.forEach((f) => f()); }
/** Ask the native side now (parent pressed the button) */
export function checkNow(): void { checkUpdate(); }
export function canUpdate(): boolean { return isNative() && appInfo().native; }

/** Hook: current update state; a dot on the gear when state is 'available' or 'ready'. */
export function useUpdate(): UpdateInfo {
  const [, set] = useState(0);
  useEffect(() => { const f = (): void => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return info;
}
