import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genFlash } from './gen';
import type { FlashQ } from './gen';
import { numItem } from './kit';
import { CastleBackdrop, DiceFace, DotCluster, FingerShow, TenFrame } from './scene';
import './numbers.css';

/**
 * 2. numbers.flash: dots, dice, fingers or ten-frame shown briefly, then hidden.
 * Child can press "Nog een keer" to peek again. Pure choice game with data-answer + glow.
 */
function FlashBoard(p: { round: RoundApi<FlashQ>; q: FlashQ }) {
  const { round: r, q } = p;
  const [visible, setVisible] = useState(true);
  const flashId = useRef(0);

  const showFlash = (): void => {
    const id = ++flashId.current;
    setVisible(true);
    const ms = env.fast ? 12 : q.showMs;
    void wait(ms).then(() => {
      if (flashId.current === id) setVisible(false);
    });
  };

  useEffect(() => {
    showFlash();
    return () => {
      flashId.current++;
    };
  }, [r.index]);

  const rk = q.options.find((o) => o.right);
  if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);

  const reveal = r.phase === 'success' || r.phase === 'reveal';

  return (
    <div class="nu-stage">
      <CastleBackdrop />
      <div class="nu-flash-box">
        <div class={'nu-flash-content' + (visible || reveal ? '' : ' is-hidden')}>
          {q.kind === 'dice' ? (
            <DiceFace value={q.target} />
          ) : q.kind === 'fingers' ? (
            <FingerShow value={q.target} />
          ) : q.kind === 'tenframe' ? (
            <TenFrame value={q.target} />
          ) : (
            <DotCluster value={q.target} />
          )}
        </div>
        {!visible && !reveal ? <div class="nu-flash-curtain" aria-hidden="true">?</div> : null}
      </div>

      <button
        type="button"
        class="nu-flash-again"
        onClick={() => {
          audio.fx('tap');
          showFlash();
        }}
      >
        Nog een keer zien
      </button>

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

function FlashGame(props: GameProps) {
  const round = useRound<FlashQ>({
    gameId: 'numbers.flash',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.flash.intro'],
    make: (ctx) => {
      const q = genFlash(ctx);
      return {
        item: q.item,
        skill: 'subitize',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Flitstellen" theme="rb-bg-numbers">
      <FlashBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const flash: GameDef = {
  id: 'numbers.flash',
  island: 'numbers',
  title: 'Flitstellen',
  icon: 'dobbelsteen',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('flash', n)),
  Component: FlashGame,
};
