import { audio } from '@/audio';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genPattern } from './gen';
import type { PatternCell, PatternQ } from './gen';
import { numItem } from './kit';
import { CastleBackdrop } from './scene';
import './numbers.css';

/**
 * 10. numbers.pattern: continue visual castle/nature patterns (AB, AAB, ABB, ABC, AABB)
 * and numeric skip patterns (+1, +2, +3, +5) at level 3. Pure choice game with data-answer + glow.
 */
function renderCell(cell: PatternCell) {
  if (cell.kind === 'pic') return <Pic id={cell.thing.pic} />;
  return <span>{cell.val}</span>;
}

function PatternBoard(p: { round: RoundApi<PatternQ>; q: PatternQ }) {
  const { round: r, q } = p;
  const rk = q.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);
  const solved = r.phase === 'success';

  return (
    <div class="nu-stage">
      <CastleBackdrop />
      <div class="nu-pat-strip" aria-label="Patroon">
        {q.seq.map((cell, i) => (
          <div key={i} class="nu-pat-cell">
            {renderCell(cell)}
          </div>
        ))}
        <div class={'nu-pat-cell' + (solved ? '' : ' is-q')}>
          {solved ? renderCell(q.answer) : '?'}
        </div>
      </div>

      <div class="nu-num-choices" role="group">
        {q.options.map((o) => {
          const wrong = r.wrongKeys.indexOf(o.key) >= 0 && !o.right;
          const cls =
            'nu-pat-opt' +
            (r.glowing(o.key) ? ' is-glow' : r.phase === 'success' && o.right ? ' is-right' : wrong ? ' is-dim' : '');
          return (
            <button
              type="button"
              key={o.key}
              class={cls}
              data-answer={o.right ? 'right' : 'wrong'}
              disabled={wrong}
              aria-label={o.cell.kind === 'pic' ? o.cell.thing.label : String(o.cell.val)}
              onClick={() => {
                if (r.locked) return;
                if (o.cell.kind === 'num') {
                  r.answer(o.right, o.key, 'n/' + o.cell.val);
                } else {
                  audio.fx('tap');
                  r.answer(o.right, o.key);
                }
              }}
            >
              {renderCell(o.cell)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PatternGame(props: GameProps) {
  const round = useRound<PatternQ>({
    gameId: 'numbers.pattern',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.pattern.intro'],
    make: (ctx) => {
      const q = genPattern(ctx);
      return {
        item: q.item,
        skill: 'pattern',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Wat komt er?" theme="rb-bg-numbers">
      <PatternBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const pattern: GameDef = {
  id: 'numbers.pattern',
  island: 'numbers',
  title: 'Wat komt er?',
  icon: 'diamant',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [1, 2, 3, 4, 5].map((n) => numItem('pattern', n)),
  Component: PatternGame,
};
