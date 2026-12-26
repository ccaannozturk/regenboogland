import { useEffect, useRef } from 'preact/hooks';
import { env, wait } from '@/core/env';
import type { Rng } from '@/core/rng';

/** Shared helpers for Telkasteel (numbers island). No Math.random or setTimeout in game flow. */

export type Fresh = <T>(cands: readonly T[], form: string, id: (t: T) => string) => T;

export interface GenCtx {
  rng: Rng;
  level: number;
  index: number;
  total: number;
  fresh: Fresh;
  focus(i?: number): string | undefined;
}

/** Verified picture ids present in web/public/assets/img (all checked). */
export interface ThingDef {
  id: string;
  pic: string;
  label: string;
  plural: string;
}

export const COUNT_THINGS: readonly ThingDef[] = [
  { id: 'appel', pic: 'appel', label: 'appel', plural: 'appels' },
  { id: 'aardbei', pic: 'aardbei', label: 'aardbei', plural: 'aardbeien' },
  { id: 'ster', pic: 'ster', label: 'ster', plural: 'sterren' },
  { id: 'bloem', pic: 'bloem', label: 'bloem', plural: 'bloemen' },
  { id: 'vlinder', pic: 'vlinder', label: 'vlinder', plural: 'vlinders' },
  { id: 'eend', pic: 'eend', label: 'eend', plural: 'eenden' },
  { id: 'ballon', pic: 'ballon', label: 'ballon', plural: 'ballonnen' },
  { id: 'hart', pic: 'hart', label: 'hart', plural: 'hartjes' },
  { id: 'kroon', pic: 'kroon', label: 'kroon', plural: 'kronen' },
  { id: 'diamant', pic: 'diamant', label: 'diamant', plural: 'diamanten' },
  { id: 'schelp', pic: 'schelp', label: 'schelp', plural: 'schelpen' },
  { id: 'koekje', pic: 'koekje', label: 'koekje', plural: 'koekjes' },
  { id: 'cupcake', pic: 'cupcake', label: 'cupcake', plural: 'cupcakes' },
  { id: 'kers', pic: 'kers', label: 'kers', plural: 'kersen' },
  { id: 'peer', pic: 'peer', label: 'peer', plural: 'peren' },
  { id: 'kikker', pic: 'kikker', label: 'kikker', plural: 'kikkers' },
  { id: 'vis', pic: 'vis', label: 'vis', plural: 'vissen' },
  { id: 'lieveheersbeestje', pic: 'lieveheersbeestje', label: 'lieveheersbeestje', plural: 'lieveheersbeestjes' },
  { id: 'bij', pic: 'bij', label: 'bij', plural: 'bijen' },
  { id: 'kuiken', pic: 'kuiken', label: 'kuiken', plural: 'kuikens' },
  { id: 'slak', pic: 'slak', label: 'slak', plural: 'slakken' },
  { id: 'donut', pic: 'donut', label: 'donut', plural: 'donuts' },
  { id: 'tulp', pic: 'tulp', label: 'tulp', plural: 'tulpen' },
  { id: 'zonnebloem', pic: 'zonnebloem', label: 'zonnebloem', plural: 'zonnebloemen' },
];

export const PATTERN_THINGS: readonly ThingDef[] = [
  { id: 'appel', pic: 'appel', label: 'appel', plural: 'appels' },
  { id: 'ster', pic: 'ster', label: 'ster', plural: 'sterren' },
  { id: 'bloem', pic: 'bloem', label: 'bloem', plural: 'bloemen' },
  { id: 'vlinder', pic: 'vlinder', label: 'vlinder', plural: 'vlinders' },
  { id: 'hart', pic: 'hart', label: 'hart', plural: 'hartjes' },
  { id: 'kroon', pic: 'kroon', label: 'kroon', plural: 'kronen' },
  { id: 'eend', pic: 'eend', label: 'eend', plural: 'eenden' },
  { id: 'ballon', pic: 'ballon', label: 'ballon', plural: 'ballonnen' },
  { id: 'diamant', pic: 'diamant', label: 'diamant', plural: 'diamanten' },
  { id: 'schelp', pic: 'schelp', label: 'schelp', plural: 'schelpen' },
  { id: 'zon', pic: 'zon', label: 'zon', plural: 'zonnen' },
  { id: 'maan', pic: 'maan', label: 'maan', plural: 'manen' },
];

/** Euro denominations used in Telkasteel (simple generic drawings). */
export type Denom = 1 | 2 | 5 | 10;
export const DENOMS_ALL: readonly Denom[] = [1, 2, 5, 10];

export function isNote(d: Denom): boolean {
  return d >= 5;
}

/** Dutch number words 1..12 used for clock reading. */
const DUTCH_HOUR_WORDS: Record<number, string> = {
  1: 'één',
  2: 'twee',
  3: 'drie',
  4: 'vier',
  5: 'vijf',
  6: 'zes',
  7: 'zeven',
  8: 'acht',
  9: 'negen',
  10: 'tien',
  11: 'elf',
  12: 'twaalf',
};

/** Normalize any hour integer to 1..12. */
export function normHour(h: number): number {
  const m = ((h % 12) + 12) % 12;
  return m === 0 ? 12 : m;
}

/**
 * Dutch clock wording for whole and half hours.
 * CRITICAL Dutch rule: "half vier" = 3:30 (halfway TOWARDS 4), NOT 4:30.
 * Examples:
 * - 3:00 -> "drie uur"
 * - 3:30 -> "half vier"
 * - 12:30 -> "half één"
 * - 11:30 -> "half twaalf"
 */
export function dutchTimeLabel(hour: number, minute: 0 | 30): string {
  const h = normHour(hour);
  if (minute === 0) return DUTCH_HOUR_WORDS[h] + ' uur';
  const next = normHour(h + 1);
  return 'half ' + DUTCH_HOUR_WORDS[next];
}

/** Voice-line id matching content/voice-lines/numbers.json for a whole or half hour. */
export function dutchTimeAudioId(hour: number, minute: 0 | 30): string {
  const h = normHour(hour);
  return 'v/numbers.clock.t_' + h + '_' + (minute === 30 ? '30' : '0');
}

/** Digital clock text like "3:00" or "3:30" (12-hour friendly for ages 5-7). */
export function digitalTimeLabel(hour: number, minute: 0 | 30): string {
  const h = normHour(hour);
  return h + ':' + (minute === 30 ? '30' : '00');
}

/** Mastery id helper matching ARCHITECTURE.md: num:<kind>:<n>. */
export function numItem(kind: string, n: number): string {
  return 'num:' + kind + ':' + n;
}

/** Parse a focus item like "num:count:7" if it matches the given kind. */
export function focusNum(focus: string | undefined, kind: string, min: number, max: number): number | undefined {
  if (!focus) return undefined;
  const prefix = 'num:' + kind + ':';
  if (focus.indexOf(prefix) !== 0) return undefined;
  const val = Number(focus.slice(prefix.length));
  if (!Number.isInteger(val) || val < min || val > max) return undefined;
  return val;
}

/** Build `count` unique numeric distractors near `target` inside [min, max]. */
export function pickNumDistractors(target: number, min: number, max: number, count: number, rng: Rng): number[] {
  const near: number[] = [];
  const far: number[] = [];
  for (let v = min; v <= max; v++) {
    if (v === target) continue;
    if (Math.abs(v - target) <= 3) near.push(v);
    else far.push(v);
  }
  const ordered = rng.shuffle(near).concat(rng.shuffle(far));
  return ordered.slice(0, count);
}

/** Check whether `amount` can be formed from `denoms` (always true if 1 is included). */
export function canMakeAmount(amount: number, denoms: readonly Denom[]): boolean {
  if (amount < 0) return false;
  if (amount === 0) return true;
  const dp: boolean[] = [];
  for (let i = 0; i <= amount; i++) dp.push(false);
  dp[0] = true;
  for (let i = 1; i <= amount; i++) {
    for (let j = 0; j < denoms.length; j++) {
      const d = denoms[j];
      if (i >= d && dp[i - d]) { dp[i] = true; break; }
    }
  }
  return dp[amount];
}

/** Greedy decomposition of `amount` into available denominations (descending). */
export function decomposeAmount(amount: number, denoms: readonly Denom[]): Denom[] {
  const sorted = denoms.slice().sort((a, b) => b - a);
  const out: Denom[] = [];
  let rem = amount;
  for (let i = 0; i < sorted.length; i++) {
    const d = sorted[i];
    while (rem >= d) {
      out.push(d);
      rem -= d;
    }
  }
  return out;
}

/* ======================= automatic player / timers / pointer helpers ======================= */

export function useAuto(fn: (() => Promise<void>) | null): void {
  const ref = useRef(fn);
  ref.current = fn;
  const on = fn !== null;
  useEffect(() => {
    if (!on) return undefined;
    const f = (): Promise<void> => (ref.current ? ref.current() : Promise.resolve());
    window.__autoplay = f;
    return () => {
      if (window.__autoplay === f) delete window.__autoplay;
    };
  }, [on]);
}

export function useLater(): { later: (fn: () => void, ms: number) => void; alive: () => boolean } {
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  return {
    later: (fn, ms) => {
      void wait(ms).then(() => {
        if (live.current) fn();
      });
    },
    alive: () => live.current,
  };
}

export function tapEl(el: Element): void {
  const r = el.getBoundingClientRect();
  const o = {
    bubbles: true,
    cancelable: true,
    clientX: r.left + r.width / 2,
    clientY: r.top + r.height / 2,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  el.dispatchEvent(new PointerEvent('pointerup', o));
  if (el instanceof HTMLElement) el.click();
}

export async function dragPoints(
  el: Element,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  steps = 6,
): Promise<void> {
  const base = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x0, clientY: y0 }));
  for (let s = 1; s <= steps; s++) {
    el.dispatchEvent(new PointerEvent('pointermove', {
      ...base,
      clientX: x0 + ((x1 - x0) * s) / steps,
      clientY: y0 + ((y1 - y0) * s) / steps,
    }));
    await wait(env.fast ? 4 : 16);
  }
  el.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x1, clientY: y1 }));
  await wait(env.fast ? 20 : 200);
}

/** Pointer-drag hook with forgiving tap fallback. Cleans up listeners on unmount. */
export interface DragOpts {
  canDrag(id: string): boolean;
  onEnd(id: string, drop: string | null, tap: boolean): void;
}

function dropZones(): HTMLElement[] {
  return Array.prototype.slice.call(document.querySelectorAll('[data-drop]')) as HTMLElement[];
}

export function nearestDrop(x: number, y: number, pad: number): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bd = Infinity;
  const zones = dropZones();
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const r = z.getBoundingClientRect();
    if (!r.width) continue;
    const inside = x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    if (!inside) continue;
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bd) { bd = d; best = z; }
  }
  return best;
}

export function useDrag(
  opts: DragOpts,
): (id: string) => { onPointerDown: (e: PointerEvent) => void; onClick: () => void } {
  const o = useRef(opts);
  o.current = opts;
  const stop = useRef<(() => void) | null>(null);
  const lastUp = useRef(0);
  useEffect(() => () => { if (stop.current) stop.current(); }, []);

  return (id: string) => ({
    onPointerDown: (e: PointerEvent) => {
      if (!o.current.canDrag(id) || (e.button !== undefined && e.button > 0)) return;
      const el = e.currentTarget as HTMLElement;
      const sx = e.clientX;
      const sy = e.clientY;
      const pid = e.pointerId;
      const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 60;
      let moved = false;
      let hot: HTMLElement | null = null;
      try { el.setPointerCapture(pid); } catch { /* synthetic pointer */ }
      const setHot = (z: HTMLElement | null): void => {
        if (z === hot) return;
        if (hot) hot.classList.remove('is-hot');
        hot = z;
        if (hot) hot.classList.add('is-hot');
      };
      const move = (ev: PointerEvent): void => {
        if (ev.pointerId !== pid) return;
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) > u * 0.18) {
          moved = true;
          el.classList.add('is-dragging');
        }
        if (moved) {
          el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.1)';
          setHot(nearestDrop(ev.clientX, ev.clientY, u * 0.6));
        }
      };
      const finish = (ev: PointerEvent, cancelled: boolean): void => {
        if (ev.pointerId !== pid) return;
        stop.current = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        const z = moved && !cancelled ? nearestDrop(ev.clientX, ev.clientY, u * 0.6) : null;
        setHot(null);
        el.classList.remove('is-dragging');
        el.style.transform = '';
        lastUp.current = Date.now();
        if (cancelled) return;
        o.current.onEnd(id, moved ? (z ? z.getAttribute('data-drop') : null) : null, !moved);
      };
      const up = (ev: PointerEvent): void => finish(ev, false);
      const cancel = (ev: PointerEvent): void => finish(ev, true);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      stop.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        setHot(null);
      };
    },
    onClick: () => {
      if (Date.now() - lastUp.current > 700 && o.current.canDrag(id)) {
        o.current.onEnd(id, null, true);
      }
    },
  });
}
