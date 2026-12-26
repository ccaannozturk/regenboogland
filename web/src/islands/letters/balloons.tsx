import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genBalloons } from './gen';
import type { BalloonsQ } from './gen';
import { useAuto, tapEl } from './kit';
import './letters.css';

/**
 * letters.balloons: balloons drift up; pop the ones with the letter you hear (3 or 4 of them). A wrong balloon wobbles and
 * says its own sound; balloons that nobody pops simply float on and come back from below.
 */
const COLOURS = ['#ff6fa8', '#35b8ff', '#ffd23f', '#3ed598', '#a98bff', '#ff9a3c'];

function Field(p: { round: RoundApi<BalloonsQ>; q: BalloonsQ }) {
  const { round: r, q } = p;
  const [popped, setPopped] = useState<string[]>([]);
  const [wobble, setWobble] = useState<string | null>(null);
  const done = useRef<string[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const rights = q.balloons.filter((b) => b.right);
  const n = q.balloons.length;
  const hint = r.phase === 'reveal' ? rights.find((b) => done.current.indexOf(b.key) < 0) : undefined;

  const tap = (key: string): void => {
    if (r.locked || done.current.indexOf(key) >= 0) return;
    const b = q.balloons.find((x) => x.key === key);
    if (!b) return;
    if (b.right) {
      done.current = done.current.concat(key);
      setPopped(done.current);
      audio.fx('pop');
      if (done.current.length >= rights.length) r.answer(true, undefined, 'ph/' + b.g);
      else void audio.play('ph/' + b.g);
    } else {
      setWobble(key);
      void wait(500).then(() => setWobble((w) => (w === key ? null : w)));
      r.answer(false, key, 'ph/' + b.g);
    }
  };

  useAuto(async () => {
    const host = root.current;
    if (!host) return;
    for (const b of rights) {
      if (done.current.indexOf(b.key) >= 0) continue;
      const el = host.querySelector('[data-bal="' + b.key + '"]');
      if (el) tapEl(el);
      await new Promise((res) => setTimeout(res, 15));
    }
  });

  return (
    <div class="lt-bal" ref={root} data-testid="balloons">
      {q.balloons.map((b, i) => {
        const isPopped = popped.indexOf(b.key) >= 0;
        const slot = (i + 0.5) / n;
        const dur = 8 + ((i * 7) % 5);
        const style = { left: 'calc(' + (slot * 100).toFixed(1) + '% - var(--u) * 0.85)', animationDuration: dur + 's', animationDelay: '-' + ((i * 3.1) % dur).toFixed(1) + 's' };
        return (
          <div key={b.key} class={'lt-bal-wrap' + (isPopped ? ' is-popped' : '')} style={style}>
            <button type="button" data-bal={b.key} data-answer={b.right ? 'right' : 'wrong'} disabled={isPopped} aria-label={'Ballon ' + b.text}
              class={'lt-bal-b' + (wobble === b.key ? ' is-wobble' : '') + (isPopped ? ' is-pop' : '') + (hint && hint.key === b.key ? ' is-glow' : '')}
              style={{ background: COLOURS[(i * 5 + b.g.length) % COLOURS.length] }}
              onPointerDown={(e: PointerEvent) => { e.preventDefault(); last.current = Date.now(); tap(b.key); }} onClick={() => { if (Date.now() - last.current > 700) tap(b.key); }}>
              <span class="lt-bal-letter">{b.text}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Balloons(props: GameProps) {
  const prog = getProgress();
  const round = useRound<BalloonsQ>({
    gameId: 'letters.balloons', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.balloons.intro'],
    make: (ctx) => {
      const q = genBalloons(prog, ctx);
      return { item: grItem(q.g), skill: 'hear', q, say: ['v/letters.balloons.ask' + (ctx.index % 3 + 1), 'ph/' + q.g] };
    },
  });
  return (
    <GameFrame round={round} title="Ballonnen knallen" theme="rb-bg-letters">
      <Field round={round} q={round.q} />
    </GameFrame>
  );
}

export const balloons: GameDef = {
  id: 'letters.balloons', island: 'letters', title: 'Ballonnen knallen', icon: 'ballon', levels: 3,
  isOpen: (p) => p.graphemes().length >= 3,
  itemsFor: (p) => p.graphemes().map(grItem),
  Component: Balloons,
};
