import { audio } from '@/audio';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genLine } from './gen';
import type { LineQ } from './gen';
import { numItem } from './kit';
import { CastleBackdrop } from './scene';
import './numbers.css';

/**
 * 4. numbers.line: number line with next, before, missing number, and counting backwards.
 * Pure choice game with data-answer + glow.
 */
function LineBoard(p: { round: RoundApi<LineQ>; q: LineQ }) {
  const { round: r, q } = p;
  const rk = q.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);

  const dirText =
    q.task === 'back'
      ? 'Tel terug'
      : q.task === 'before'
        ? 'Wat komt ervoor?'
        : q.task === 'next'
          ? 'Wat komt erna?'
          : 'Welk getal mist?';

  return (
    <div class="nu-stage">
      <CastleBackdrop />
      <div class="nu-line-dir">{dirText}</div>
      <div class="nu-line-track" aria-label="Getallenlijn">
        <div class="nu-line-rail" aria-hidden="true" />
        {q.numbers.map((num, idx) => {
          const isBlank = idx === q.hiddenIndex;
          const filled = isBlank && r.phase === 'success';
          return (
            <div
              key={idx}
              class={'nu-line-stop' + (isBlank && !filled ? ' is-blank' : '') + (filled ? ' is-filled' : '')}
            >
              {isBlank && !filled ? '?' : num}
            </div>
          );
        })}
      </div>

      <div class="nu-num-choices" role="group">
        {q.options.map((o) => {
          const wrong = r.wrongKeys.indexOf(o.key) >= 0 && !o.right;
          const cls =
            'nu-num-tile' +
            (r.glowing(o.key) ? ' is-glow' : r.phase === 'success' && o.right ? ' is-right' : wrong ? ' is-dim' : '');
          return (
            <button
              type="button"
              key={o.key}
              class={cls}
              data-answer={o.right ? 'right' : 'wrong'}
              disabled={wrong}
              onClick={() => {
                if (r.locked) return;
                void audio.play('n/' + o.value);
                r.answer(o.right, o.key);
              }}
            >
              {o.value}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LineGame(props: GameProps) {
  const round = useRound<LineQ>({
    gameId: 'numbers.line',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.line.intro'],
    make: (ctx) => {
      const q = genLine(ctx);
      return {
        item: q.item,
        skill: 'line',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Getallenlijn" theme="rb-bg-numbers">
      <LineBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const line: GameDef = {
  id: 'numbers.line',
  island: 'numbers',
  title: 'Getallenlijn',
  icon: 'trein',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('line', n)),
  Component: LineGame,
};
