import { useEffect, useRef } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import type { RoundApi } from '@/ui';

/** Round speaker button (72 px at least): hear it again. */
export function Speaker(p: { onTap: () => void; label?: string; class?: string; testid?: string }) {
  return (
    <button type="button" class={'rb-icon-btn rd-speaker ' + (p.class || '')} aria-label={p.label || 'Luister'} data-testid={p.testid} onClick={p.onTap}>
      <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
    </button>
  );
}

/** Registers `window.__autoplay` for the current question (see docs/API.md) and removes it again. */
export function useAuto(fn: (() => Promise<void>) | null): void {
  const ref = useRef(fn);
  ref.current = fn;
  const on = fn !== null;
  useEffect(() => {
    if (!on) return undefined;
    const f = (): Promise<void> => (ref.current ? ref.current() : Promise.resolve());
    window.__autoplay = f;
    return () => { if (window.__autoplay === f) delete window.__autoplay; };
  }, [on]);
}

/** Timers that die with the component. `later(fn, ms)` uses the shared test-friendly wait. */
export function useLater(): { later: (fn: () => void, ms: number) => void; alive: () => boolean } {
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  const later = (fn: () => void, ms: number): void => { void wait(ms).then(() => { if (live.current) fn(); }); };
  return { later, alive: () => live.current };
}

/** Clicks an element the way a finger does (pointer down/up, then click). Used by the automatic player. */
export function tapEl(el: Element): void {
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, pointerType: 'touch', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  el.dispatchEvent(new PointerEvent('pointerup', o));
  (el as HTMLElement).click();
}

export function pause(ms: number): Promise<void> { return wait(ms); }

/** Play a list of audio ids one after another, calling `onStep(i)` when clip i starts. Stops when `stop()` returns true. */
export async function playSteps(ids: string[], onStep: (i: number) => void, stop: () => boolean, gap = 120): Promise<void> {
  for (let i = 0; i < ids.length; i++) {
    if (stop()) return;
    onStep(i);
    await audio.play(ids[i]);
    if (stop()) return;
    if (gap && !env.fast) await new Promise((r) => setTimeout(r, gap));
  }
}

export function clamp(n: number, a: number, b: number): number { return Math.max(a, Math.min(b, n)); }

export interface WordOpt { key: string; text: string; right: boolean; say?: string }
/** Answer buttons that show a word (wider than the square tiles). Judged through the round like ChoiceGrid. */
export function WordChoices(p: { round: RoundApi<unknown>; options: WordOpt[]; onPick?: (o: WordOpt) => void; big?: boolean }) {
  const r = p.round;
  const rk = p.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);
  return (
    <div class={'rd-wchoices n-' + p.options.length + (p.big ? ' is-big' : '')} role="group">
      {p.options.map((o) => {
        const wrong = r.wrongKeys.indexOf(o.key) >= 0 && !o.right;
        const state = r.glowing(o.key) ? 'glow' : r.phase === 'success' && o.right ? 'right' : wrong ? 'dim' : 'idle';
        return (
          <button key={o.key} type="button" class={'rd-wtile rb-read is-' + state} data-answer={o.right ? 'right' : 'wrong'} disabled={state === 'dim'}
            onClick={() => { if (r.locked) return; if (o.say) void audio.play(o.say); r.answer(o.right, o.key); if (p.onPick) p.onPick(o); }}>
            {o.text}
          </button>
        );
      })}
    </div>
  );
}
