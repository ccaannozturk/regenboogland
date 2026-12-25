import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './music.css';
import { env, wait } from '@/core/env';
import type { Rng } from '@/core/rng';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import { Actor, ConnectButton, EarButton, judge, pressKey, say3, Splash, useAfterAsk, useAutoplay, useNotes, withReplay } from './common';
import { Piano } from './keys';
import type { KeyHint } from './keys';
import { pianoInput } from './input';
import { layoutStaff, StaffView } from './staff';
import type { Mark } from './staff';
import { playSequence } from './synth';
import type { SeqHandle } from './synth';
import { noteColour, whiteKeys } from './theory';

/**
 * music.echo (Speel maar na): the lake plays 1 to 5 notes; the child listens and plays them back on the piano
 * (or a real MIDI / microphone piano). Levels 1 to 5 grow from 1 note to 5 notes.
 */
export interface EchoQ {
  notes: number[];
  lo: number;
  hi: number;
  coloured: boolean;
  labels: boolean;
  buddy: string;
}

interface EchoDef { count: number; pool: number[]; lo: number; hi: number; coloured: boolean; labels: boolean; maxStep: number }

export function echoLevel(level: number): EchoDef {
  const L = Math.max(1, Math.min(5, level));
  switch (L) {
    case 1: return { count: 1, pool: [60, 62, 64, 65, 67], lo: 60, hi: 67, coloured: true, labels: true, maxStep: 0 };
    case 2: return { count: 2, pool: [60, 62, 64, 65, 67], lo: 60, hi: 67, coloured: true, labels: true, maxStep: 2 };
    case 3: return { count: 3, pool: whiteKeys(60, 72), lo: 60, hi: 72, coloured: true, labels: true, maxStep: 3 };
    case 4: return { count: 4, pool: whiteKeys(60, 72), lo: 60, hi: 72, coloured: false, labels: true, maxStep: 3 };
    default: return { count: 5, pool: whiteKeys(60, 72), lo: 60, hi: 72, coloured: false, labels: false, maxStep: 4 };
  }
}

const BUDDIES = ['dolfijn', 'walvis', 'kikker', 'vogel', 'eend', 'zeehond'];

export function makeEchoQ(
  level: number,
  rng: Rng,
  fresh: <T>(c: readonly T[], form: string, id: (t: T) => string) => T,
  focus?: number,
): EchoQ {
  const d = echoLevel(level);
  const first = focus !== undefined && d.pool.indexOf(focus) >= 0
    ? focus
    : fresh(d.pool, 'echo.first.' + level, (m) => String(m));
  const notes: number[] = [first];
  let idx = d.pool.indexOf(first);
  while (notes.length < d.count) {
    const loIdx = Math.max(0, idx - d.maxStep);
    const hiIdx = Math.min(d.pool.length - 1, idx + d.maxStep);
    const cands: number[] = [];
    for (let k = loIdx; k <= hiIdx; k++) {
      if (k !== idx || d.pool.length === 1) cands.push(k);
    }
    // allow an occasional repeat from 3 notes up, keep short melodies distinct
    const pickFrom = notes.length >= 2 && rng.chance(0.2) ? [idx] : cands;
    idx = rng.pick(pickFrom.length ? pickFrom : [idx]);
    notes.push(d.pool[idx]);
  }
  const buddy = fresh(BUDDIES, 'echo.buddy', (s) => s);
  return { notes, lo: d.lo, hi: d.hi, coloured: d.coloured, labels: d.labels, buddy };
}

function Echo(props: GameProps) {
  const round = useRound<EchoQ>({
    gameId: 'music.echo',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    make: (ctx) => {
      const f = ctx.focus();
      const q = makeEchoQ(
        ctx.level,
        ctx.rng,
        ctx.fresh,
        f && f.indexOf('note:') === 0 ? Number(f.slice(5)) : undefined,
      );
      const first = ctx.index === 0 ? ['v/music.echo.intro'] : [];
      return {
        item: 'note:' + q.notes[0],
        skill: 'echo',
        q,
        say: first.concat([say3('music.echo.ask', ctx.rng)]),
      };
    },
  });
  const q = round.q;
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);
  const [demoIdx, setDemoIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [flash, setFlash] = useState<{ midi: number; kind: KeyHint } | null>(null);
  const seqRef = useRef<SeqHandle | null>(null);
  const flashTimer = useRef(0);
  const alive = useRef(true);
  const roundRef = useRef(round);
  roundRef.current = round;
  const roundIdxRef = useRef(round.index);
  roundIdxRef.current = round.index;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(flashTimer.current);
      if (seqRef.current) seqRef.current.stop();
    };
  }, []);

  useEffect(() => {
    posRef.current = 0;
    setPos(0);
    setDemoIdx(-1);
    setFlash(null);
    setPlaying(false);
  }, [round.index]);

  const layout = useMemo(
    () => layoutStaff([{ events: q.notes.map((m) => ({ midi: m, beats: 1 })) }], { clef: 'treble', coloured: q.coloured, tail: 1.4 }),
    [q.notes, q.coloured],
  );

  const playDemo = async (): Promise<void> => {
    if (seqRef.current) seqRef.current.stop();
    setPlaying(true);
    setDemoIdx(-1);
    const seqNotes = q.notes.map((m, i) => ({ midi: m, at: i * 0.62, dur: 0.48, vel: 0.8 }));
    pianoInput.suppress(q.notes.length * 620 + 600);
    const h = playSequence(seqNotes, 'piano', {
      lead: 140,
      onNote: (i) => { if (alive.current) setDemoIdx(i); },
      onEnd: () => { if (alive.current) setDemoIdx(-1); },
    });
    seqRef.current = h;
    await h.done;
    if (alive.current) {
      setDemoIdx(-1);
      setPlaying(false);
    }
  };

  const ask = useAfterAsk(round, playDemo);

  const showFlash = (midi: number, kind: KeyHint): void => {
    window.clearTimeout(flashTimer.current);
    setFlash({ midi, kind });
    flashTimer.current = window.setTimeout(() => { if (alive.current) setFlash(null); }, 450);
  };

  const onNote = (midi: number): void => {
    if (round.locked || round.phase === 'success' || round.phase === 'done') return;
    ask.cancel();
    if (seqRef.current) { seqRef.current.stop(); setDemoIdx(-1); setPlaying(false); }
    const curPos = posRef.current;
    const expected = q.notes[curPos];
    if (midi === expected) {
      showFlash(midi, 'right');
      const next = curPos + 1;
      posRef.current = next;
      setPos(next);
      if (next >= q.notes.length) {
        judge(round, true, 'e' + curPos);
      }
    } else {
      showFlash(midi, 'wrong');
      judge(round, false, 'w' + midi);
    }
  };
  useNotes((e) => onNote(e.midi));

  useAutoplay(async () => {
    const myIdx = round.index;
    const notes = q.notes.slice();
    await wait(60);
    const deadline = Date.now() + 8000;
    let pressTries = 0;
    const maxPressTries = notes.length * 3 + 4;
    while (alive.current && roundIdxRef.current === myIdx && posRef.current < notes.length && pressTries < maxPressTries && Date.now() < deadline) {
      const r = roundRef.current;
      if (r.phase === 'success' || r.phase === 'done') break;
      if (r.locked) {
        await wait(25);
        continue;
      }
      const m = notes[posRef.current];
      if (m === undefined) break;
      pressTries++;
      await pressKey(m, env.fast ? 4 : 25);
      if (!alive.current || roundIdxRef.current !== myIdx) break;
      if (posRef.current >= notes.length) break;
      await wait(25);
    }
  }, [round.index, q.notes]);

  const hints: Record<number, KeyHint> = {};
  if (demoIdx >= 0 && q.notes[demoIdx] !== undefined && (props.level <= 2 || round.misses > 0)) {
    hints[q.notes[demoIdx]] = 'hint';
  }
  if (round.phase === 'reveal' && pos < q.notes.length) {
    hints[q.notes[pos]] = 'glow';
  }
  if (flash) hints[flash.midi] = flash.kind;

  const showStaff = round.phase === 'reveal' || round.phase === 'success' || props.level <= 2;
  const marks: Record<number, Mark> = {};
  for (let i = 0; i < q.notes.length; i++) {
    if (i < pos) marks[i] = 'done';
    else if (i === demoIdx) marks[i] = 'now';
    else if (round.phase === 'reveal' && i === pos) marks[i] = 'next';
  }

  const nWhite = whiteKeys(q.lo, q.hi).length;
  const labels = q.labels || round.misses > 0;

  return (
    <GameFrame round={withReplay(round, ask.replay)} title="Speel maar na" theme="rb-bg-music">
      <div class="mu-echo" data-count={q.notes.length} data-pos={pos} data-playing={playing ? '1' : '0'}>
        <div class="mu-echo-top">
          <EarButton onTap={ask.replay} />
          <div class="mu-echo-buddy" key={'b' + round.index}>
            <Actor pic={q.buddy} act={demoIdx >= 0 ? 'bob' : round.phase === 'success' ? 'hop' : ''} size={1.45} />
          </div>
          <div class="mu-echo-stage">
            {showStaff ? (
              <div class="mu-echo-staff">
                <StaffView layout={layout} fit="contain" marks={marks} label="De noten" testid="echo-staff" />
              </div>
            ) : null}
            <div class="mu-echo-dots" aria-label={pos + ' van ' + q.notes.length}>
              {q.notes.map((m, i) => {
                const isDone = i < pos;
                const isNow = i === demoIdx;
                const isNext = !isDone && !isNow && i === pos && round.phase === 'reveal';
                const col = q.coloured || isDone || isNow || round.phase === 'reveal' ? noteColour(m) : '#d8ccf7';
                return (
                  <span
                    key={i}
                    class={'mu-echo-dot' + (isDone ? ' is-done' : '') + (isNow ? ' is-now' : '') + (isNext ? ' is-next' : '')}
                    style={{ background: isDone ? '#3ed598' : col }}
                  />
                );
              })}
            </div>
            <Splash on={round.phase === 'success'} />
          </div>
        </div>
        <div class="mu-keys-wrap" style={{ width: 'min(calc(var(--u) * ' + (nWhite * 1.45).toFixed(2) + '), 100%)' }}>
          <Piano lo={q.lo} hi={q.hi} hints={hints} labels={labels} coloured={q.coloured} />
        </div>
        <ConnectButton />
      </div>
    </GameFrame>
  );
}

export const echo: GameDef = {
  id: 'music.echo',
  island: 'music',
  title: 'Speel maar na',
  icon: 'piano',
  levels: 5,
  isOpen: () => true,
  itemsFor: () => [60, 62, 64, 65, 67].map((m) => 'note:' + m),
  Component: Echo,
};
