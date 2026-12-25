import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { audio } from '@/audio';
import { env } from '@/core/env';
import { useStore } from '@/core/store';
import type { Rng } from '@/core/rng';
import type { RoundApi } from '@/ui';
import { Pic } from '@/ui';
import { pianoInput } from './input';
import type { NoteEvent } from './input';

/** pick one of several phrasings of a line that is heard often */
export function say3(base: string, rng: Rng): string {
  return 'v/' + base + '.' + (1 + rng.int(3));
}

/** subscribe to every played note (touch, MIDI, microphone) for the lifetime of a component; the latest handler is always used */
export function useNotes(fn: (e: NoteEvent) => void): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => pianoInput.on((e) => { if (e.on) ref.current(e); }), []);
}

/** report an answer. The app plays feedback sounds, so the microphone must not hear them as notes. */
export function judge(round: RoundApi<unknown>, ok: boolean, key?: string): string {
  pianoInput.suppress(ok ? 2200 : 1600);
  return round.answer(ok, key);
}

/**
 * Run `fn` once for every question (and again after a nudge), after the spoken instruction ended. Returns a cancel
 * function. Used for "listen to this sound" parts: the instruction plays first, then the sound, then the child answers.
 */
export function useAfterAsk(round: RoundApi<unknown>, run: () => Promise<void> | void, deps: unknown[] = []): { replay(): void; cancel(): void } {
  const gen = useRef(0);
  const alive = useRef(true);
  const runRef = useRef(run);
  runRef.current = run;
  const go = (lead: string[]): void => {
    const my = ++gen.current;
    void (async () => {
      const ids = lead.concat(round.cur.say || []);
      const t0 = Date.now();
      if (ids.length) {
        const p = audio.playAll(ids);
        pianoInput.suppressWhile(p);
        await p;
      }
      // a tap or a new question cancelled the voice: do not play on top of that
      if (my !== gen.current || !alive.current) return;
      if (!env.fast && Date.now() - t0 < 120 && ids.length && !env.mute) return;
      await runRef.current();
    })();
  };
  useEffect(() => { alive.current = true; go([]); return () => { alive.current = false; gen.current++; }; }, [round.index]);
  // after a nudge the voice repeats the instruction: play the sound again as well
  useEffect(() => { if (round.misses > 0 && round.phase !== 'reveal') go(['v/coach.nudge']); }, [round.misses]);
  void deps;
  return { replay: () => go([]), cancel: () => { gen.current++; } };
}

/** a RoundApi whose replay button also plays the sound of the question */
export function withReplay<Q>(round: RoundApi<Q>, replay: () => void): RoundApi<Q> {
  return { ...round, replay };
}

/** big ear button: plays the question sound again */
export function EarButton(p: { onTap(): void; label?: string }) {
  return (
    <button type="button" class="mu-ear" aria-label={p.label || 'Luister'} data-testid="ear" onClick={p.onTap}>
      <svg viewBox="0 0 48 48"><path d="M12 30c0-9 5-17 13-17s12 6 12 12c0 5-3 7-5 9-2 2-2 4-3 6-1 3-4 4-7 3" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" /><path d="M20 28c0-4 2-7 5-7s5 2 5 5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" /></svg>
    </button>
  );
}

/** Settings flag: real-piano mode. The button needs a tap, then MIDI or the microphone is asked for. */
export function ConnectButton() {
  const d = useStore();
  const [, force] = useState(0);
  useEffect(() => pianoInput.onStatus(() => force((n) => n + 1)), []);
  if (!d.settings.midi) return null;
  const link = pianoInput.link;
  const text = link === 'midi' ? 'Piano is verbonden' : link === 'mic' ? 'Ik luister mee' : link === 'denied' ? 'Niet gelukt' : 'Sluit piano aan';
  return (
    <button type="button" class={'mu-connect' + (link === 'midi' || link === 'mic' ? ' is-on' : '')} data-testid="connect" aria-label="Sluit piano aan"
      onClick={() => { void pianoInput.connect(); }}>
      <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="12" width="34" height="20" rx="3" fill="#fff" stroke="currentColor" stroke-width="2.5" /><path d="M11 12v12M19 12v12M27 12v12M7 32V20M15 32V20M23 32V20M31 32V20" stroke="currentColor" stroke-width="2.2" /><circle cx="33" cy="8" r="3" fill={link === 'none' || link === 'denied' ? '#ff9a3c' : '#3ed598'} /></svg>
      <span>{text}</span>
    </button>
  );
}

/** a picture that acts: classes like act-fly, act-dig, act-stomp ... are defined in music.css */
export function Actor(p: { pic: string; act?: string; size?: number; flip?: boolean; class?: string }) {
  return (
    <div class={'mu-actor ' + (p.act ? 'act-' + p.act : '') + (p.class ? ' ' + p.class : '')} style={{ width: 'calc(var(--u) * ' + (p.size || 1.6) + ')', height: 'calc(var(--u) * ' + (p.size || 1.6) + ')' }}>
      <div class={p.flip ? 'mu-flip' : ''}><Pic id={p.pic} /></div>
    </div>
  );
}

/** a short splash of bubbles over a spot (CSS only); key it to replay */
export function Splash(p: { on: boolean; children?: ComponentChildren }) {
  return <div class={'mu-splash' + (p.on ? ' is-on' : '')} aria-hidden="true">{p.children}<i /><i /><i /><i /><i /></div>;
}

/** re-render every time the clock ticks (used rarely: prefer direct DOM updates) */
export function useRaf(active: boolean, fn: (t: number) => void): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const loop = (t: number): void => { ref.current(t); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}

/** shuffle-free helper: n distinct picks from a list */
export function takeN<T>(rng: Rng, list: readonly T[], n: number): T[] {
  return rng.shuffle(list).slice(0, n);
}

/** Registers `window.__autoplay` for the current question (see docs/API.md) and removes it again. */
export function useAutoplay(fn: () => Promise<void> | void, deps: unknown[]): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const f = (): Promise<void> | void => ref.current();
    window.__autoplay = f;
    return () => { if (window.__autoplay === f) delete window.__autoplay; };
  }, deps);
}

/** Press and release a key of the on-screen piano with real pointer events, the way a finger does. */
export async function pressKey(midi: number, holdMs = 40, pid = 1, root?: Element | null): Promise<boolean> {
  const piano = root || document.querySelector('[data-testid="piano"]');
  const key = piano && piano.querySelector('[data-m="' + midi + '"]');
  if (!piano || !key) return false;
  const r = key.getBoundingClientRect();
  const black = key.getAttribute('data-black') === '1';
  const x = r.left + r.width / 2, y = r.top + r.height * (black ? 0.3 : 0.8);
  const init = { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y } as PointerEventInit;
  piano.dispatchEvent(new PointerEvent('pointerdown', init));
  await new Promise<void>((res) => setTimeout(res, holdMs));
  piano.dispatchEvent(new PointerEvent('pointerup', init));
  return true;
}
