import { audio } from '@/audio';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genPlusMin } from './gen';
import type { PlusMinQ } from './gen';
import { numItem } from './kit';
import { CastleBackdrop } from './scene';
import './numbers.css';

/**
 * 7. numbers.plusmin: plus and minus with moving/crossed-out pictures (L1-2),
 * then pure numerals to 10 (L3) and 20 (L4). Pure choice game with data-answer + glow.
 */
function PlusMinBoard(p: { round: RoundApi<PlusMinQ>; q: PlusMinQ }) {
  const { round: r, q } = p;
  const rk = q.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);

  const solved = r.phase === 'success';

  return (
    <div class="nu-stage">
      <CastleBackdrop />
      <div class="nu-pm-eq" aria-label={q.a + ' ' + (q.op === '+' ? 'plus' : 'min') + ' ' + q.b}>
        <span>{q.a}</span>
        <span class="nu-pm-op">{q.op === '+' ? '+' : '−'}</span>
        <span>{q.b}</span>
        <span class="nu-pm-op">=</span>
        <span class="nu-pm-q">{solved ? q.result : '?'}</span>
      </div>

      {q.showThings ? (
        <div class="nu-pm-visual">
          {q.op === '+' ? (
            <>
              <div class="nu-pm-group">
                {Array.from({ length: q.a }, (_, i) => (
                  <span key={'a' + i} class="nu-pm-pic"><Pic id={q.thing.pic} /></span>
                ))}
              </div>
              <span class="nu-pm-mid-op">+</span>
              <div class="nu-pm-group">
                {Array.from({ length: q.b }, (_, i) => (
                  <span key={'b' + i} class="nu-pm-pic"><Pic id={q.thing.pic} /></span>
                ))}
              </div>
            </>
          ) : (
            <div class="nu-pm-group" style={{ maxWidth: 'calc(var(--u) * 10)' }}>
              {Array.from({ length: q.a }, (_, i) => {
                const crossed = i >= q.a - q.b;
                return (
                  <span key={'m' + i} class={'nu-pm-pic' + (crossed ? ' is-crossed' : '')}>
                    <Pic id={q.thing.pic} />
                  </span>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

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

function PlusMinGame(props: GameProps) {
  const round = useRound<PlusMinQ>({
    gameId: 'numbers.plusmin',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.plusmin.intro'],
    make: (ctx) => {
      const q = genPlusMin(ctx);
      return {
        item: q.item,
        skill: q.op === '+' ? 'plus' : 'minus',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Plus en min" theme="rb-bg-numbers">
      <PlusMinBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const plusmin: GameDef = {
  id: 'numbers.plusmin',
  island: 'numbers',
  title: 'Plus en min',
  icon: 'ster',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('plus', n)),
  Component: PlusMinGame,
};
