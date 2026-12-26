import { useEffect, useRef, useState } from 'preact/hooks';
import './music.css';
import { env } from '@/core/env';
import type { Rng } from '@/core/rng';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import { Actor, EarButton, judge, say3, useAfterAsk, withReplay } from './common';
import { playSequence, pureTone, noteOn } from './synth';
import type { InstrumentId, SeqNote } from './synth';
import { pianoInput } from './input';

/**
 * music.listen: high/low, loud/soft, long/short, fast/slow, up/down. A sound plays; two animals; the child taps the one that acts it out.
 * One concept per level (with a share of the earlier ones), animals, instruments and notes vary from question to question.
 */
export type Concept = 'pitch' | 'loud' | 'length' | 'speed' | 'dir';
export const CONCEPTS: Concept[] = ['pitch', 'loud', 'length', 'speed', 'dir'];

export interface ListenOpt { key: string; word: string; pic: string; act: string; right: boolean; say: string }
export type SoundSpec =
  | { kind: 'tone'; midi: number; vel: number; dur: number; inst: InstrumentId }
  | { kind: 'pulse'; midi: number; gap: number; n: number; inst: InstrumentId }
  | { kind: 'scale'; from: number; step: number; n: number; inst: InstrumentId };
export interface ListenQ { concept: Concept; options: ListenOpt[]; sound: SoundSpec; subtle: boolean }

interface Side { word: string; pics: string[]; act: string; say: string }
const SIDES: Record<Concept, [Side, Side]> = {
  pitch: [
    { word: 'hoog', pics: ['vogel', 'vlinder', 'merel', 'duif', 'uil'], act: 'fly', say: 'w/hoog' },
    { word: 'laag', pics: ['mol', 'beer', 'egel', 'nijlpaard', 'os'], act: 'dig', say: 'w/laag' },
  ],
  loud: [
    { word: 'hard', pics: ['olifant', 'nijlpaard', 'leeuw', 'buffel', 'neushoorn'], act: 'stomp', say: 'w/hard' },
    { word: 'zacht', pics: ['muis', 'hamster', 'konijn', 'kuiken', 'egel'], act: 'tiptoe', say: 'w/zacht' },
  ],
  length: [
    { word: 'lang', pics: ['slang', 'trein', 'krokodil', 'sneltrein'], act: 'stretch', say: 'v/music.w.lang' },
    { word: 'kort', pics: ['druppel', 'kever', 'mier', 'mug', 'bij'], act: 'hop', say: 'v/music.w.kort' },
  ],
  speed: [
    { word: 'snel', pics: ['konijn', 'raceauto', 'tijger', 'vliegtuig', 'haai'], act: 'run', say: 'w/snel' },
    { word: 'langzaam', pics: ['schildpad', 'slak', 'luiaard', 'worm', 'panda'], act: 'crawl', say: 'w/langzaam' },
  ],
  dir: [
    { word: 'omhoog', pics: ['raket', 'ballon', 'vlieger', 'vuurpijl', 'helikopter'], act: 'up', say: 'w/omhoog' },
    { word: 'omlaag', pics: ['parachute', 'glijbaan', 'veer', 'sneeuwvlok', 'regen'], act: 'down', say: 'w/omlaag' },
  ],
};
const INSTS: InstrumentId[] = ['piano', 'marimba', 'flute', 'musicbox'];

export function conceptsForLevel(level: number): Concept[] {
  if (level >= 6) return CONCEPTS.slice();
  return [CONCEPTS[Math.max(0, Math.min(4, level - 1))]];
}

/** pure question generator (also used by the tests) */
export function makeListenQ(level: number, rng: Rng, fresh: <T>(c: readonly T[], form: string, id: (t: T) => string) => T): ListenQ {
  let pool = conceptsForLevel(level);
  if (level >= 2 && level <= 5 && rng.chance(0.35)) pool = CONCEPTS.slice(0, level);
  const concept = fresh(pool, 'listen.concept', (c) => c);
  const subtle = level >= 6;
  const sides = SIDES[concept];
  const rightIdx = rng.int(2);
  const inst = rng.pick(INSTS);
  let sound: SoundSpec;
  switch (concept) {
    case 'pitch':
      sound = { kind: 'tone', midi: rightIdx === 0 ? (subtle ? rng.range(74, 79) : rng.range(81, 91)) : (subtle ? rng.range(55, 60) : rng.range(38, 52)), vel: 0.7, dur: 0.9, inst };
      break;
    case 'loud':
      sound = { kind: 'tone', midi: rng.range(60, 72), vel: rightIdx === 0 ? (subtle ? 0.85 : 1) : (subtle ? 0.3 : 0.12), dur: 0.9, inst: inst === 'musicbox' ? 'piano' : inst };
      break;
    case 'length':
      sound = { kind: 'tone', midi: rng.range(60, 76), vel: 0.75, dur: rightIdx === 0 ? (subtle ? 1.6 : 2.2) : (subtle ? 0.35 : 0.2), inst: inst === 'piano' ? 'flute' : inst };
      break;
    case 'speed':
      sound = { kind: 'pulse', midi: rng.range(60, 76), gap: rightIdx === 0 ? (subtle ? 0.2 : 0.13) : (subtle ? 0.6 : 0.85), n: 6, inst: inst === 'flute' ? 'marimba' : inst };
      break;
    default: {
      const up = rightIdx === 0;
      sound = { kind: 'scale', from: up ? rng.range(55, 62) : rng.range(79, 84), step: up ? 2 : -2, n: 5, inst };
    }
  }
  const options: ListenOpt[] = sides.map((s, i) => ({
    key: s.word,
    word: s.word,
    pic: fresh(s.pics, 'listen.pic.' + s.word, (x) => x),
    act: s.act,
    right: i === rightIdx,
    say: s.say,
  }));
  // the card order is random too
  const opts = rng.chance(0.5) ? options : options.slice().reverse();
  return { concept, options: opts, sound, subtle };
}

export function soundNotes(s: SoundSpec): SeqNote[] {
  if (s.kind === 'tone') return [{ midi: s.midi, at: 0, dur: s.dur, vel: s.vel }];
  if (s.kind === 'pulse') return Array.from({ length: s.n }, (_, i) => ({ midi: s.midi, at: i * s.gap, dur: Math.min(0.12, s.gap * 0.8), vel: 0.8 }));
  return Array.from({ length: s.n }, (_, i) => ({ midi: s.from + i * s.step, at: i * 0.38, dur: 0.34, vel: 0.8 }));
}
export function soundInst(s: SoundSpec): InstrumentId { return s.inst; }
export function soundSeconds(s: SoundSpec): number { const n = soundNotes(s); return Math.max(...n.map((x) => x.at + x.dur)); }

const ASK: Record<Concept, string> = { pitch: 'music.listen.ask.pitch', loud: 'music.listen.ask.loud', length: 'music.listen.ask.length', speed: 'music.listen.ask.speed', dir: 'music.listen.ask.dir' };

function Listen(props: GameProps) {
  const round = useRound<ListenQ>({
    gameId: 'music.listen', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      const q = makeListenQ(ctx.level, ctx.rng, ctx.fresh);
      const first = ctx.index === 0 ? ['v/music.listen.intro'] : [];
      const rightOpt = q.options.find((o) => o.right);
      return { item: 'music:' + q.concept, skill: 'hear', q, rightKey: rightOpt ? rightOpt.key : undefined, say: first.concat([say3(ASK[q.concept], ctx.rng)]) };
    },
  });
  const q = round.q;
  const handle = useRef<{ stop(): void } | null>(null);
  const waitTimer = useRef(0);
  const [heard, setHeard] = useState(0);
  const [chosen, setChosen] = useState<string>('');

  useEffect(() => () => {
    if (handle.current) { handle.current.stop(); handle.current = null; }
    window.clearTimeout(waitTimer.current);
  }, []);

  const play = async (): Promise<void> => {
    if (handle.current) handle.current.stop();
    const s = q.sound;
    pianoInput.suppress(soundSeconds(s) * 1000 + 600);
    if (s.kind === 'tone' && s.dur > 1.5 && s.inst !== 'flute') {
      // sampled notes decay by themselves: a long note is a held synth tone
      const v = pureTone(s.midi, s.dur, s.vel);
      void v;
      handle.current = { stop() { v.stop(); } };
    } else if (s.kind === 'tone' && s.vel < 0.5) {
      const v = noteOn(s.inst, s.midi, s.vel);
      const t = window.setTimeout(() => v.stop(0.4), env.fast ? 5 : s.dur * 1000);
      handle.current = { stop() { window.clearTimeout(t); v.stop(0.1); } };
    } else {
      handle.current = playSequence(soundNotes(s), s.inst);
    }
    setHeard((n) => n + 1);
    await new Promise<void>((r) => {
      window.clearTimeout(waitTimer.current);
      waitTimer.current = window.setTimeout(r, env.fast ? 20 : soundSeconds(s) * 1000);
    });
  };
  const ask = useAfterAsk(round, play);

  const tap = (o: ListenOpt): void => {
    if (round.locked) return;
    ask.cancel();
    if (handle.current) { handle.current.stop(); handle.current = null; }
    setChosen(o.key);
    judge(round, o.right, o.key, o.say);
  };

  return (
    <GameFrame round={withReplay(round, ask.replay) as never} title="Luister goed" theme="rb-bg-music">
      <div class="mu-listen" data-concept={q.concept}>
        <div class={'mu-ear-wrap' + (heard % 2 ? ' is-a' : ' is-b')}>
          <EarButton onTap={ask.replay} />
          <div class="mu-waves" aria-hidden="true"><i /><i /><i /></div>
        </div>
        <div class="mu-opts">
          {q.options.map((o) => {
            const wrong = round.wrongKeys.indexOf(o.key) >= 0 && !o.right;
            const glow = round.glowing(o.key);
            const won = round.phase === 'success' && o.right;
            return (
              <button key={o.key} type="button" class={'mu-opt' + (glow ? ' is-glow' : '') + (wrong ? ' is-dim' : '') + (won ? ' is-won' : '')} data-answer={o.right ? 'right' : 'wrong'} data-act={o.act}
                disabled={round.locked && !won} onClick={() => tap(o)} aria-label={o.word}>
                <Actor pic={o.pic} act={won || (chosen === o.key && round.phase !== 'ask') ? o.act : ''} size={2.5} />
                <span class="mu-opt-word">{o.word}</span>
              </button>
            );
          })}
        </div>
      </div>
    </GameFrame>
  );
}

export const listen: GameDef = {
  id: 'music.listen',
  island: 'music',
  title: 'Luister goed',
  icon: 'koptelefoon',
  levels: 6,
  isOpen: () => true,
  itemsFor: () => CONCEPTS.map((c) => 'music:' + c),
  Component: Listen,
};
