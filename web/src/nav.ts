import { useEffect, useState } from 'preact/hooks';
import type { IslandId } from '@/core/types';

export type Screen =
  | { name: 'welcome' }
  | { name: 'map' }
  | { name: 'island'; id: IslandId }
  | { name: 'game'; id: string; level?: number; focus?: string[]; rounds?: number; trip?: boolean }
  | { name: 'trip' }
  | { name: 'ritual' }
  | { name: 'wardrobe' }
  | { name: 'unicorns' }
  | { name: 'garden' }
  | { name: 'stickers' }
  | { name: 'parent' };

let stack: Screen[] = [{ name: 'map' }];
const subs = new Set<() => void>();
function emit(): void { subs.forEach((f) => f()); }

export const nav = {
  top(): Screen { return stack[stack.length - 1]; },
  depth(): number { return stack.length; },
  go(s: Screen): void { stack = stack.concat([s]); emit(); },
  replace(s: Screen): void { stack = stack.slice(0, -1).concat([s]); emit(); },
  /** leave the current screen; from the map nothing happens */
  back(): void { if (stack.length > 1) { stack = stack.slice(0, -1); emit(); } },
  /** go to the map and clear everything above it */
  home(): void { stack = [{ name: 'map' }]; emit(); },
  reset(s: Screen): void { stack = [s]; emit(); },
};

export function useScreen(): Screen {
  const [, set] = useState(0);
  useEffect(() => { const f = (): void => set((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return nav.top();
}
