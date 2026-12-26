import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './music.css';
import { audio } from '@/audio';
import { env } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import { judge, say3, useAfterAsk, useAutoplay, withReplay } from './common';
import { judgeAttempt, makePattern, onsets, rhythmLevel } from './rhythm';
import type { Pattern } from './rhythm';
import { layoutStaff, StaffView, xOfTime } from './staff';
import type { Mark } from './staff';
import { clock, drumHit, tick, timeScale } from './synth';
import type { Voice } from './synth';
import { pianoInput } from './input';

/**
 * music.rhythm (Kikkertrommel): the frog drums a rhythm, the child taps it back (levels 1-3); later she reads it (ta, titi, ta-a, rust)
 * while a pulse moves along the notes (levels 4-6). Judged in audio-clock time from pointerdown timestamps, latency compensated.
 */
export interface RhythmQ { pattern: Pattern; bpm: number; tol: number; hear: boolean; frog: string }

const FROGS = ['kikker', 'eend', 'konijn', 'uil'];

export function makeRhythmQ(level: number, rng: import('@/core/rng').Rng, fresh: <T>(c: readonly T[], form: string, id: (t: T) => string) => T): RhythmQ {
  const cands: Pattern[] = [];
  for (let i = 0; i < 14; i++) { const p = makePattern(level, rng); if (!cands.some((c) => c.id === p.id)) cands.push(p); }
  const pattern = fresh(cands, 'rhythm.pattern.' + level, (p) => p.id);
  const d = rhythmLevel(level);
  return { pattern, bpm: d.bpm, tol: d.tol, hear: d.hear, frog: fresh(FROGS, 'rhythm.frog', (s) => s) };
}

type Stage = 'idle' | 'demo' | 'countin' | 'play';

function Rhythm(props: GameProps) {
  const round = useRound<RhythmQ>({
    gameId: 'music.rhythm', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      const q = makeRhythmQ(ctx.level, ctx.rng, ctx.fresh);
      const first = ctx.index === 0 ? ['v/music.rhythm.intro'] : [];
      return { item: 'rhythm:' + q.pattern.id, skill: q.hear ? 'hear' : 'read', q, say: first.concat([say3(q.hear ? 'music.rhythm.ask.hear' : 'music.rhythm.ask.read', ctx.rng)]) };
    },
  });
  const q = round.q;
  const P = (60 / q.bpm) * (env.fast ? 0.32 : 1);
  const ons = useMemo(() => onsets(q.pattern.items), [q.pattern]);
  const itemOfOnset = useMemo(() => { const out: number[] = []; q.pattern.items.forEach((it, i) => { if (!it.rest) out.push(i); }); return out; }, [q.pattern]);
  const layout = useMemo(() => layoutStaff([{ events: q.pattern.items.map((it) => ({ midi: 71, beats: it.beats, rest: it.rest, text: it.syl })) }], { clef: 'rhythm', beats: 4, lyrics: true, endBar: true, timeSig: true, tail: 1.2 }), [q.pattern]);

  const [stage, setStage] = useState<Stage>('idle');
  const stageRef = useRef<Stage>('idle');
  const [marks, setMarks] = useState<Record<number, Mark>>({});
  const [pulse, setPulse] = useState(-1);
  const [hop, setHop] = useState(0);
  const [shown, setShown] = useState(false);
  const gen = useRef(0);
  const taps = useRef<number[]>([]);
  const T0 = useRef(0);
  const expectedRef = useRef<number[]>([]);
  const cursor = useRef<SVGLineElement | null>(null);
  const drum = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const ticks = useRef<Voice[]>([]);
  const raf = useRef(0);
  const qRef = useRef(q);
  qRef.current = q;
  const roundRef = useRef(round);
  roundRef.current = round;
  const doneWaiters = useRef<(() => void)[]>([]);

  const setSt = (s: Stage): void => {
    stageRef.current = s; setStage(s);
    if (s === 'idle') { const w = doneWaiters.current; doneWaiters.current = []; w.forEach((f) => f()); }
  };
  const clearAll = (): void => {
    timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [];
    ticks.current.forEach((v) => v.stop()); ticks.current = [];
    cancelAnimationFrame(raf.current);
    if (cursor.current) cursor.current.setAttribute('opacity', '0');
  };
  useEffect(() => () => { gen.current++; clearAll(); }, []);
  const later = (ms: number, fn: () => void): void => { timers.current.push(window.setTimeout(fn, Math.max(0, ms))); };

  /** the frog drums the pattern; notes light up */
  const demo = (my: number): Promise<void> => new Promise((res) => {
    setSt('demo');
    setMarks({});
    const total = qRef.current.pattern.beats * P;
    ons.forEach((b, i) => {
      later(80 + b * P * 1000, () => {
        if (my !== gen.current) return;
        drumHit(undefined, false);
        setHop((n) => n + 1);
        setMarks((m) => { const n2: Record<number, Mark> = {}; for (const k of Object.keys(m)) n2[Number(k)] = m[Number(k)] === 'now' ? 'done' : m[Number(k)]; n2[itemOfOnset[i]] = 'now'; return n2; });
      });
    });
    later(80 + total * 1000 + 350, () => { setMarks({}); res(); });
    pianoInput.suppress(total * 1000 + 800);
  });

  /** count in, then the child plays; ends with the judgement */
  const play = (my: number, guided: boolean): Promise<void> => new Promise((res) => {
    const qq = qRef.current;
    const countIn = 4;
    const t0 = clock.now() + 0.35;
    T0.current = t0;
    taps.current = [];
    const tol = qq.tol * (guided ? 1.8 : 1) * (env.fast ? 1 : 1);
    const expected = ons.map((b) => t0 + (countIn + b) * P);
    expectedRef.current = expected;
    setSt('countin');
    setMarks({});
    if (clock.running()) for (let k = 0; k < countIn; k++) ticks.current.push(tick(t0 + k * P, k === 0));
    pianoInput.suppress((countIn + qq.pattern.beats) * P * 1000 + 1200);
    const lastExp = expected.length ? expected[expected.length - 1] : t0 + countIn * P;
    const endAt = lastExp + tol + 0.3;
    if (guided) ons.forEach((b, i) => { later((t0 + (countIn + b) * P - clock.now()) * 1000, () => { if (my === gen.current) { drumHit(undefined, false); setMarks((m) => ({ ...m, [itemOfOnset[i]]: 'now' })); } }); });
    let lastPulse = -2;
    const loop = (): void => {
      if (my !== gen.current) { res(); return; }
      const now = clock.now();
      const beat = (now - t0) / P;
      const bi = Math.floor(beat);
      if (bi !== lastPulse) { lastPulse = bi; setPulse(bi); if (bi >= countIn && stageRef.current === 'countin') setSt('play'); }
      if (cursor.current) {
        const tb = beat - countIn;
        if (tb > -1.2 && tb < qq.pattern.beats + 0.3) {
          const x = xOfTime(layout, tb);
          cursor.current.setAttribute('x1', String(x)); cursor.current.setAttribute('x2', String(x)); cursor.current.setAttribute('opacity', '0.9');
        } else cursor.current.setAttribute('opacity', '0');
      }
      const allIn = taps.current.length >= expected.length && now > lastExp + tol * 0.5;
      if (now > endAt || (allIn && now > lastExp + Math.min(tol, 0.22))) {
        cancelAnimationFrame(raf.current);
        const guidedTry = guided ? Math.max(1, roundRef.current.misses - 1) : 0;
        const jd = judgeAttempt(expected, taps.current, tol, guidedTry);
        const m: Record<number, Mark> = {};
        jd.hit.forEach((h, i) => { m[itemOfOnset[i]] = h ? 'done' : 'miss'; });
        setMarks(m);
        setShown(true);
        setSt('idle');
        setPulse(-1);
        if (cursor.current) cursor.current.setAttribute('opacity', '0');
        judge(roundRef.current, jd.ok);
        res();
        return;
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  });

  const attempt = async (withDemo: boolean, guided: boolean): Promise<void> => {
    const my = ++gen.current;
    clearAll();
    setShown(false);
    if (withDemo) await demo(my);
    if (my !== gen.current) return;
    await play(my, guided);
  };

  const ask = useAfterAsk(round, () => {
    const redo = roundRef.current.misses > 0;
    const guided = roundRef.current.phase === 'reveal';
    void attempt(qRef.current.hear || redo, guided);
  });
  // second miss (and any failed guided try): the frog drums along and the child joins in
  useEffect(() => {
    if (round.phase !== 'reveal' || (round.speech.kind !== 'reveal' && round.speech.kind !== 'say')) return;
    const s = round.speech;
    let live = true;
    let id = 0;
    void (async () => {
      await s.done;
      if (!live || !s.live()) return;
      id = window.setTimeout(() => {
        if (!live || !s.live()) return;
        void attempt(true, true);
      }, env.fast ? 30 : (round.misses <= 2 ? 1600 : 800));
    })();
    return () => { live = false; window.clearTimeout(id); };
  }, [round.phase, round.misses, round.speech.id]);

  const tap = (e: PointerEvent): void => {
    e.preventDefault();
    drumHit(undefined, false);
    setHop((n) => n + 1);
    if (stageRef.current === 'play' || stageRef.current === 'countin') {
      const t = clock.fromEvent(e.timeStamp || performance.now());
      // only taps near the music count (a tap during the count-in is not part of it)
      if (t > T0.current + 3.4 * P) taps.current.push(t);
    }
  };

  useAutoplay(async () => {
    const t = Date.now();
    while (stageRef.current !== 'play' && stageRef.current !== 'countin' && Date.now() - t < 20000) await new Promise((r) => setTimeout(r, 20));
    while (stageRef.current === 'demo' && Date.now() - t < 20000) await new Promise((r) => setTimeout(r, 20));
    while (stageRef.current === 'idle' && Date.now() - t < 20000) await new Promise((r) => setTimeout(r, 20));
    const el = drum.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const exp = expectedRef.current.slice();
    for (const e of exp) {
      const ms = (e - clock.now()) * 1000;
      if (ms > 0) await new Promise((res) => setTimeout(res, ms));
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    }
    const t2 = Date.now();
    while (stageRef.current !== 'idle' && Date.now() - t2 < 8000) await new Promise((r) => setTimeout(r, 20));
  }, [round.index, round.phase]);

  const showNotes = !q.hear || shown || round.phase === 'reveal' || round.phase === 'success';
  const beatNow = pulse >= 0 ? pulse % 4 : -1;
  const label = stage === 'demo' ? 'Luister' : stage === 'countin' ? 'Wacht' : stage === 'play' ? 'Nu jij!' : '';

  return (
    <GameFrame round={withReplay(round, ask.replay)} title="Kikkertrommel" theme="rb-bg-music">
      <div class={'mu-rhythm is-' + (q.hear ? 'hear' : 'read')} data-stage={stage}>
        <div class={'mu-rh-staff' + (showNotes ? '' : ' is-hidden')}>
          <StaffView layout={layout} fit="contain" marks={marks} cursorRef={cursor} label="Het ritme" testid="rhythm-staff" />
        </div>
        <div class="mu-pads" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <span key={i} class={'mu-pad' + (beatNow === i ? ' is-on' : '') + (stage === 'countin' ? ' is-count' : '')}>{i + 1}</span>)}
        </div>
        <div class="mu-drum-zone">
          <div class={'mu-frog hop-' + (hop % 2)}><Pic id={q.frog} /></div>
          <div ref={drum} class={'mu-drum' + (stage === 'play' ? ' is-go' : '')} role="button" aria-label="Trommel" data-testid="drum" onPointerDown={tap}>
            <svg viewBox="0 0 120 80" aria-hidden="true"><ellipse cx="60" cy="24" rx="52" ry="16" fill="#ffe9a0" stroke="#d98a1a" stroke-width="4" /><path d="M8 24v30c0 9 23 16 52 16s52-7 52-16V24" fill="#ff9a3c" stroke="#d98a1a" stroke-width="4" /><path d="M20 34l14 30M46 40l8 32M74 40l-8 32M100 34L86 64" stroke="#fff3" stroke-width="4" stroke-linecap="round" /></svg>
            <span class="mu-drum-say">{label}</span>
          </div>
        </div>
      </div>
    </GameFrame>
  );
}

export const rhythm: GameDef = {
  id: 'music.rhythm',
  island: 'music',
  title: 'Kikkertrommel',
  icon: 'trommel',
  levels: 6,
  isOpen: () => true,
  itemsFor: () => ['rhythm:ta.ta.ta.ta', 'rhythm:ta.titi.ta.ta', 'rhythm:taa.ta.ta'],
  Component: Rhythm,
};
void audio; void timeScale;
