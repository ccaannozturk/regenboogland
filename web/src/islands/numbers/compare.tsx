import { audio } from '@/audio';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genCompare } from './gen';
import type { CompareAns, CompareQ } from './gen';
import { numItem } from './kit';
import { CastleBackdrop, CrocSign } from './scene';
import './numbers.css';

/**
 * 5. numbers.compare: more / fewer / equal with pictures (L1), numerals (L2),
 * and crocodile sign < = > (L3). Pure choice game with data-answer + glow.
 */
function CompareBoard(p: { round: RoundApi<CompareQ>; q: CompareQ }) {
  const { round: r, q } = p;
  if (r.rightKey !== q.answer) r.setRightKey(q.answer);

  const labelText =
    q.ask === 'more'
      ? 'Meer'
      : q.ask === 'fewer'
        ? 'Minder'
        : q.ask === 'equal'
          ? 'Evenveel?'
          : 'Welk teken?';

  const pick = (ans: CompareAns): void => {
    if (r.locked) return;
    audio.fx('tap');
    r.answer(ans === q.answer, ans);
  };

  const stateCls = (ans: CompareAns): string => {
    const wrong = r.wrongKeys.indexOf(ans) >= 0 && ans !== q.answer;
    if (r.glowing(ans)) return ' is-glow';
    if (r.phase === 'success' && ans === q.answer) return ' is-right';
    if (wrong) return ' is-dim';
    return '';
  };

  const isSign = q.mode === 'sign';

  return (
    <div class="nu-stage">
      <CastleBackdrop />
      <div class="nu-badge">{labelText}</div>

      <div class="nu-cmp-row">
        {isSign ? (
          <div class="nu-cmp-card is-big" aria-label={String(q.left)}>{q.left}</div>
        ) : (
          <button
            type="button"
            class={'nu-cmp-card' + (q.mode === 'numerals' ? ' is-big' : '') + stateCls('left')}
            data-answer={q.answer === 'left' ? 'right' : 'wrong'}
            disabled={r.wrongKeys.indexOf('left') >= 0 && q.answer !== 'left'}
            aria-label={'Links: ' + q.left}
            onClick={() => {
              void audio.play('n/' + q.left);
              pick('left');
            }}
          >
            {q.mode === 'numerals'
              ? q.left
              : Array.from({ length: q.left }, (_, i) => (
                  <span key={i} class="nu-cmp-pic"><Pic id={q.thing.pic} /></span>
                ))}
          </button>
        )}

        <div class="nu-cmp-mid">
          {isSign ? (
            <div class="nu-cmp-sign-slot">
              {r.phase === 'success' ? (
                <CrocSign kind={q.answer === 'left' ? 'gt' : q.answer === 'right' ? 'lt' : 'eq'} />
              ) : (
                '?'
              )}
            </div>
          ) : (
            <div class="nu-line-dir" style={{ marginBottom: 0 }}>of</div>
          )}
        </div>

        {isSign ? (
          <div class="nu-cmp-card is-big" aria-label={String(q.right)}>{q.right}</div>
        ) : (
          <button
            type="button"
            class={'nu-cmp-card' + (q.mode === 'numerals' ? ' is-big' : '') + stateCls('right')}
            data-answer={q.answer === 'right' ? 'right' : 'wrong'}
            disabled={r.wrongKeys.indexOf('right') >= 0 && q.answer !== 'right'}
            aria-label={'Rechts: ' + q.right}
            onClick={() => {
              void audio.play('n/' + q.right);
              pick('right');
            }}
          >
            {q.mode === 'numerals'
              ? q.right
              : Array.from({ length: q.right }, (_, i) => (
                  <span key={i} class="nu-cmp-pic"><Pic id={q.thing.pic} /></span>
                ))}
          </button>
        )}
      </div>

      {isSign ? (
        <div class="nu-row" role="group">
          <button
            type="button"
            class={'nu-cmp-sign-btn' + stateCls('left')}
            data-answer={q.answer === 'left' ? 'right' : 'wrong'}
            disabled={r.wrongKeys.indexOf('left') >= 0 && q.answer !== 'left'}
            aria-label="Groter dan"
            onClick={() => pick('left')}
          >
            <CrocSign kind="gt" />
          </button>
          <button
            type="button"
            class={'nu-cmp-sign-btn' + stateCls('equal')}
            data-answer={q.answer === 'equal' ? 'right' : 'wrong'}
            disabled={r.wrongKeys.indexOf('equal') >= 0 && q.answer !== 'equal'}
            aria-label="Evenveel"
            onClick={() => pick('equal')}
          >
            <CrocSign kind="eq" />
          </button>
          <button
            type="button"
            class={'nu-cmp-sign-btn' + stateCls('right')}
            data-answer={q.answer === 'right' ? 'right' : 'wrong'}
            disabled={r.wrongKeys.indexOf('right') >= 0 && q.answer !== 'right'}
            aria-label="Kleiner dan"
            onClick={() => pick('right')}
          >
            <CrocSign kind="lt" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          class={'nu-cmp-eq-btn' + stateCls('equal')}
          data-answer={q.answer === 'equal' ? 'right' : 'wrong'}
          disabled={r.wrongKeys.indexOf('equal') >= 0 && q.answer !== 'equal'}
          onClick={() => pick('equal')}
        >
          Evenveel (=)
        </button>
      )}
    </div>
  );
}

function CompareGame(props: GameProps) {
  const round = useRound<CompareQ>({
    gameId: 'numbers.compare',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.compare.intro'],
    make: (ctx) => {
      const q = genCompare(ctx);
      return {
        item: q.item,
        skill: 'compare',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Meer of minder" theme="rb-bg-numbers">
      <CompareBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const compare: GameDef = {
  id: 'numbers.compare',
  island: 'numbers',
  title: 'Meer of minder',
  icon: 'kikker',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('compare', n)),
  Component: CompareGame,
};
