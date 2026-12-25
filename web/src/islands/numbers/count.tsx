import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genCount } from './gen';
import type { CountQ } from './gen';
import { numItem, tapEl, useAuto, useLater } from './kit';
import { CastleBackdrop } from './scene';
import './numbers.css';

/**
 * 1. numbers.count: tap items so they hop into the basket while counting aloud (n/1..n/N),
 * then choose the matching numeral. Levels: 1-5, 1-10, 1-20.
 */
function CountBoard(p: { round: RoundApi<CountQ>; q: CountQ }) {
  const { round: r, q } = p;
  const [counted, setCounted] = useState<number[]>([]);
  const [hopping, setHopping] = useState<number | null>(null);
  const [bump, setBump] = useState(false);
  const countedRef = useRef<number[]>([]);
  const phaseRef = useRef(r.phase);
  phaseRef.current = r.phase;
  const { later } = useLater();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    countedRef.current = [];
    setCounted([]);
    setHopping(null);
    setBump(false);
  }, [r.index]);

  const allCounted = counted.length >= q.target;

  const tapThing = (idx: number): void => {
    if (r.locked || countedRef.current.indexOf(idx) >= 0) return;
    const nextCount = countedRef.current.length + 1;
    countedRef.current = countedRef.current.concat(idx);
    setHopping(idx);
    setBump(true);
    audio.fx('pop');
    void audio.play('n/' + nextCount);
    setCounted(countedRef.current);
    later(() => {
      setHopping((h) => (h === idx ? null : h));
      setBump(false);
    }, 260);
    if (nextCount >= q.target && !env.fast) {
      later(() => {
        if (phaseRef.current === 'ask') void audio.play('v/numbers.count.pick');
      }, 450);
    }
  };

  useAuto(async () => {
    const host = rootRef.current;
    if (!host) return;
    for (let i = 0; i < q.target; i++) {
      if (countedRef.current.indexOf(i) >= 0) continue;
      const el = host.querySelector('[data-count-idx="' + i + '"]');
      if (el) tapEl(el);
      await wait(env.fast ? 10 : 90);
    }
    await wait(env.fast ? 15 : 150);
    const rightBtn = host.querySelector('[data-answer="right"]');
    if (rightBtn) tapEl(rightBtn);
  });

  const rk = q.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);
  const dense = q.target > 10;

  return (
    <div class="nu-stage" ref={rootRef}>
      <CastleBackdrop />
      <div class="nu-count-area">
        <div class="nu-count-field">
          {Array.from({ length: q.target }, (_, idx) => {
            const done = counted.indexOf(idx) >= 0;
            const isHop = hopping === idx;
            return (
              <button
                type="button"
                key={idx}
                data-count-idx={idx}
                class={'nu-count-item' + (dense ? ' is-dense' : '') + (done ? ' is-done' : '') + (isHop ? ' is-hopping' : '')}
                aria-label={q.thing.label + ' ' + (idx + 1)}
                disabled={done}
                onClick={() => tapThing(idx)}
              >
                <Pic id={q.thing.pic} />
              </button>
            );
          })}
        </div>
        <div class={'nu-count-basket' + (bump ? ' is-bump' : '')} aria-label="Mand">
          <Pic id="mand" />
          <div class="nu-count-tally" data-testid="count-tally">{counted.length}</div>
        </div>
      </div>

      {allCounted ? (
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
      ) : (
        <div class="nu-badge" style={{ marginTop: 'calc(var(--u) * 0.3)', marginBottom: 0 }}>
          {counted.length + ' / ' + q.target}
        </div>
      )}
    </div>
  );
}

function CountGame(props: GameProps) {
  const round = useRound<CountQ>({
    gameId: 'numbers.count',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.count.intro'],
    make: (ctx) => {
      const q = genCount(ctx);
      return {
        item: q.item,
        skill: 'count',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Tel mee" theme="rb-bg-numbers">
      <CountBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const count: GameDef = {
  id: 'numbers.count',
  island: 'numbers',
  title: 'Tel mee',
  icon: 'mand',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('count', n)),
  Component: CountGame,
};
