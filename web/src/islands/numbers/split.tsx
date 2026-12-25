import { audio } from '@/audio';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genSplit } from './gen';
import type { SplitQ } from './gen';
import { numItem } from './kit';
import { CastleBackdrop } from './scene';
import './numbers.css';

/**
 * 6. numbers.split: split numbers up to 10 with a two-room castle house or a bead bar.
 * Pure choice game with data-answer + glow.
 */
function SplitBoard(p: { round: RoundApi<SplitQ>; q: SplitQ }) {
  const { round: r, q } = p;
  const rk = q.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);

  const solved = r.phase === 'success';
  const leftVal = q.hideSide === 'left' ? (solved ? q.missing : null) : q.known;
  const rightVal = q.hideSide === 'right' ? (solved ? q.missing : null) : q.known;
  const leftBeads = q.hideSide === 'left' ? q.missing : q.known;

  return (
    <div class="nu-stage">
      <CastleBackdrop />
      {q.scene === 'house' ? (
        <div class="nu-split-house">
          <div class="nu-split-roof" aria-label={'Totaal ' + q.whole}>{q.whole}</div>
          <div class="nu-split-rooms">
            <div class={'nu-split-room' + (leftVal === null ? ' is-blank' : '')}>
              <span>{leftVal === null ? '?' : leftVal}</span>
              {leftVal !== null && leftVal > 0 ? (
                <div class="nu-split-dots-mini" aria-hidden="true">
                  {Array.from({ length: leftVal }, (_, i) => (
                    <span key={i} class="nu-split-dot" />
                  ))}
                </div>
              ) : null}
            </div>
            <div class={'nu-split-room' + (rightVal === null ? ' is-blank' : '')}>
              <span>{rightVal === null ? '?' : rightVal}</span>
              {rightVal !== null && rightVal > 0 ? (
                <div class="nu-split-dots-mini" aria-hidden="true">
                  {Array.from({ length: rightVal }, (_, i) => (
                    <span key={i} class="nu-split-dot is-r" />
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div class="nu-stage" style={{ height: 'auto', flex: '0 0 auto' }}>
          <div class="nu-badge">{q.whole + ' = ' + (leftVal === null ? '?' : leftVal) + ' + ' + (rightVal === null ? '?' : rightVal)}</div>
          <div class="nu-beads-bar" aria-label={q.whole + ' kralen'}>
            <div class="nu-beads-wire" aria-hidden="true" />
            {Array.from({ length: leftBeads }, (_, i) => (
              <span key={'l' + i} class={'nu-bead' + (q.hideSide === 'left' && !solved ? ' is-split' : '')} />
            ))}
            <span class="nu-bead-gap" aria-hidden="true" />
            {Array.from({ length: q.whole - leftBeads }, (_, i) => (
              <span key={'r' + i} class={'nu-bead' + (q.hideSide === 'right' && !solved ? ' is-split' : '')} />
            ))}
          </div>
        </div>
      )}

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

function SplitGame(props: GameProps) {
  const round = useRound<SplitQ>({
    gameId: 'numbers.split',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.split.intro'],
    make: (ctx) => {
      const q = genSplit(ctx);
      return {
        item: q.item,
        skill: 'split',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Splitsen" theme="rb-bg-numbers">
      <SplitBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const split: GameDef = {
  id: 'numbers.split',
  island: 'numbers',
  title: 'Splitsen',
  icon: 'huis',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('split', n)),
  Component: SplitGame,
};
