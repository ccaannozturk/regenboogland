import { useMemo, useRef, useState } from 'preact/hooks';
import './music.css';
import { env } from '@/core/env';
import type { Rng } from '@/core/rng';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import { Actor, ConnectButton, judge, say3, useAfterAsk, useAutoplay, useNotes, withReplay, pressKey, Splash } from './common';
import { Piano } from './keys';
import type { KeyHint } from './keys';
import { layoutStaff, StaffView } from './staff';
import { playSequence } from './synth';
import { allKeys, isBlack, whiteKeys } from './theory';
import type { ClefName, Pref } from './theory';

/**
 * music.catch (Notenvanger): a note lands on the staff in the lake (in a bubble, on a fish, on a turtle); the child plays it on the piano.
 * Six levels: do-sol, do-do, high notes, bass clef, both clefs, sharps and flats. Calm: mistakes only help.
 */
export interface CatchQ {
  midi: number;
  clef: ClefName | 'grand';
  pref: Pref;
  lo: number;
  hi: number;
  coloured: boolean;
  labels: boolean;
  scene: 'fish' | 'bubble' | 'turtle';
  creature: string;
}

interface LevelDef { pool: number[]; clef: ClefName | 'grand'; lo: number; hi: number; coloured: boolean; labels: boolean }

export function catchLevel(level: number): LevelDef {
  const L = Math.max(1, Math.min(6, level));
  switch (L) {
    case 1: return { pool: [60, 62, 64, 65, 67], clef: 'treble', lo: 60, hi: 67, coloured: true, labels: true };
    case 2: return { pool: whiteKeys(60, 72), clef: 'treble', lo: 60, hi: 72, coloured: true, labels: true };
    case 3: return { pool: whiteKeys(72, 84), clef: 'treble', lo: 72, hi: 84, coloured: false, labels: false };
    case 4: return { pool: whiteKeys(43, 60), clef: 'bass', lo: 43, hi: 60, coloured: false, labels: false };
    case 5: return { pool: whiteKeys(48, 72), clef: 'grand', lo: 48, hi: 72, coloured: false, labels: false };
    default: return { pool: allKeys(55, 72), clef: 'grand', lo: 55, hi: 72, coloured: false, labels: false };
  }
}

const CREATURES: Record<CatchQ['scene'], string[]> = {
  fish: ['goudvis', 'vis', 'kogelvis', 'dolfijn', 'inktvis'],
  bubble: ['zeepbel', 'kwal', 'octopus', 'krab'],
  turtle: ['schildpad', 'zeehond', 'eend', 'kikker'],
};

export function makeCatchQ(level: number, rng: Rng, fresh: <T>(c: readonly T[], form: string, id: (t: T) => string) => T, focus?: number): CatchQ {
  const d = catchLevel(level);
  let pool = d.pool;
  if (level >= 6) {
    // sharps and flats: most notes are black keys
    const black = pool.filter((m) => isBlack(m));
    if (rng.chance(0.7)) pool = black;
  }
  const midi = focus !== undefined && pool.indexOf(focus) >= 0 ? focus : fresh(pool, 'catch.note.' + level, (m) => String(m));
  const scene = fresh(['fish', 'bubble', 'turtle'] as CatchQ['scene'][], 'catch.scene', (s) => s);
  return {
    midi, clef: d.clef, pref: isBlack(midi) && rng.chance(0.5) ? 'flat' : 'sharp', lo: d.lo, hi: d.hi, coloured: d.coloured, labels: d.labels,
    scene, creature: fresh(CREATURES[scene], 'catch.creature.' + scene, (s) => s),
  };
}

function Catch(props: GameProps) {
  const round = useRound<CatchQ>({
    gameId: 'music.catch', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      const f = ctx.focus();
      const q = makeCatchQ(ctx.level, ctx.rng, ctx.fresh, f && f.indexOf('note:') === 0 ? Number(f.slice(5)) : undefined);
      const first = ctx.index === 0 ? ['v/music.catch.intro'] : [];
      return { item: 'note:' + q.midi, skill: 'play', q, say: first.concat([say3('music.catch.ask', ctx.rng)]) };
    },
  });
  const q = round.q;
  const [flash, setFlash] = useState<{ midi: number; kind: KeyHint } | null>(null);
  const [landed, setLanded] = useState(0);
  const timer = useRef(0);

  const layout = useMemo(() => layoutStaff([{ events: [{ midi: q.midi, beats: 1, acc: isBlack(q.midi) ? (q.pref === 'flat' ? -1 : 1) : 0 }] }], { clef: q.clef, coloured: q.coloured, tail: 2.2 }), [q.midi, q.clef, q.pref, q.coloured]);
  // after the instruction the note lands (a small sound), after a nudge the note is played as help
  const ask = useAfterAsk(round, () => {
    setLanded((n) => n + 1);
    if (round.misses > 0) playSequence([{ midi: q.midi, at: 0, dur: 0.8 }], 'piano');
  });

  const onNote = (midi: number): void => {
    if (round.locked || round.phase === 'success' || round.phase === 'done') return;
    ask.cancel();
    const ok = midi === q.midi;
    window.clearTimeout(timer.current);
    setFlash({ midi, kind: ok ? 'right' : 'wrong' });
    timer.current = window.setTimeout(() => setFlash(null), 600);
    judge(round, ok, 'k' + midi);
  };
  useNotes((e) => onNote(e.midi));
  useAutoplay(async () => { await pressKey(q.midi, env.fast ? 4 : 30); }, [q.midi, round.index]);

  const hints: Record<number, KeyHint> = {};
  if (round.phase === 'reveal' || round.glowing('k' + q.midi)) hints[q.midi] = 'glow';
  if (flash) hints[flash.midi] = flash.kind;
  const labels = q.labels || round.misses > 0;
  const nWhite = whiteKeys(q.lo, q.hi).length;

  return (
    <GameFrame round={withReplay(round, ask.replay)} title="Vang de noot" theme="rb-bg-music">
      <div class="mu-catch" data-scene={q.scene}>
        <div class={'mu-pond is-' + q.scene}>
          <div class="mu-water" aria-hidden="true"><i /><i /><i /></div>
          <div class="mu-pond-creature" key={'c' + round.index}><Actor pic={q.creature} act={q.scene === 'fish' ? 'swim' : q.scene === 'turtle' ? 'paddle' : 'bob'} size={1.5} /></div>
          <div class={'mu-pond-staff' + (round.phase === 'success' ? ' is-won' : '')} key={'s' + round.index}>
            <StaffView layout={layout} fit="contain" pop={landed ? 0 : undefined} bubbles={q.scene === 'bubble' ? [0] : undefined} label="De noot" testid="catch-staff" />
          </div>
          <Splash on={round.phase === 'success'} />
        </div>
        <div class="mu-keys-wrap" style={{ width: 'min(calc(var(--u) * ' + (nWhite * 1.35).toFixed(2) + '), 100%)' }}>
          <Piano lo={q.lo} hi={q.hi} hints={hints} labels={labels} coloured={q.coloured} pref={q.pref} />
        </div>
        <ConnectButton />
      </div>
    </GameFrame>
  );
}

export const catchGame: GameDef = {
  id: 'music.catch',
  island: 'music',
  title: 'Noten vangen',
  icon: 'goudvis',
  levels: 6,
  isOpen: () => true,
  itemsFor: () => [60, 62, 64, 65, 67].map((m) => 'note:' + m),
  Component: Catch,
};
void env;
