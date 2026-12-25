import { useEffect, useState } from 'preact/hooks';
import { appInfo, checkUpdate, onNative, isNative } from './bridge';
import type { UpdateEvent, UpdateState } from './bridge';

export interface UpdateInfo { state: UpdateState; progress: number; versionName: string; notes: string }
let info: UpdateInfo = { state: 'none', progress: 0, versionName: '', notes: '' };
const subs = new Set<() => void>();
let started = false;

/** Listen to native 'update' events once. Called from main.tsx. */
export function startUpdateWatch(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  onNative<UpdateEvent>('update', (e) => {
    info = { state: e.state, progress: Math.max(0, Math.min(1, Number(e.progress ?? info.progress ?? 0))), versionName: e.versionName || info.versionName, notes: e.notes || info.notes };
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
