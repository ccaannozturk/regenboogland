import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genClock } from './gen';
import type { ClockQ } from './gen';
import { digitalTimeLabel, dutchTimeLabel, normHour, numItem, tapEl, useAuto } from './kit';
import { CastleBackdrop, CastleClock } from './scene';
import './numbers.css';

/**
 * 8. numbers.clock: whole and half hours in Dutch ('half vier' = 3:30).
 * L1-2: read the clock (pure choice game, data-answer + glow).
 * L3-4: set the clock by dragging hands or tapping hour/half buttons (__autoplay registered).
 */
function ClockBoard(p: { round: RoundApi<ClockQ>; q: ClockQ; level: number }) {
  const { round: r, q, level } = p;
  const allowHalf = q.minute === 30 || level >= 4;
  const [curHour, setCurHour] = useState(q.startHour);
  const [curMin, setCurMin] = useState<0 | 30>(q.startMinute);
  const hourRef = useRef(q.startHour);
  const minRef = useRef<0 | 30>(q.startMinute);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    hourRef.current = q.startHour;
    minRef.current = q.startMinute;
    setCurHour(q.startHour);
    setCurMin(q.startMinute);
  }, [r.index]);

  const setClock = (h: number, m: 0 | 30): void => {
    if (r.locked) return;
    const nh = normHour(h);
    const nm: 0 | 30 = allowHalf ? m : 0;
    hourRef.current = nh;
    minRef.current = nm;
    setCurHour(nh);
    setCurMin(nm);
  };

  const stepHour = (delta: number): void => {
    audio.fx('tap');
    setClock(hourRef.current + delta, minRef.current);
  };

  const toggleHalf = (): void => {
    audio.fx('tap');
    setClock(hourRef.current, minRef.current === 30 ? 0 : 30);
  };

  const checkSet = (): void => {
    if (r.locked) return;
    const ok = hourRef.current === q.hour && minRef.current === q.minute;
    r.answer(ok);
  };

  useAuto(
    q.mode === 'set'
      ? async () => {
          const host = rootRef.current;
          if (!host) return;
          let guard = 0;
          while (hourRef.current !== q.hour && guard++ < 14) {
            const btn = host.querySelector('[data-testid="clock-hour-plus"]');
            if (btn) tapEl(btn);
            await wait(env.fast ? 8 : 110);
          }
          if (minRef.current !== q.minute) {
            const halfBtn = host.querySelector('[data-testid="clock-half"]');
            if (halfBtn) tapEl(halfBtn);
            await wait(env.fast ? 8 : 110);
          }
          await wait(env.fast ? 15 : 150);
          const doneBtn = host.querySelector('[data-testid="clock-check"]');
          if (doneBtn) tapEl(doneBtn);
        }
      : null,
  );

  if (q.mode === 'read') {
    const rk = q.options.find((o) => o.right);
    if (rk && r.rightKey !== rk.key) r.setRightKey(rk.key);
    return (
      <div class="nu-stage">
        <CastleBackdrop />
        <div class="nu-clock-layout">
          <div class="nu-clock-wrap">
            <CastleClock hour={q.hour} minute={q.minute} />
          </div>
          <div class="nu-clock-choices" role="group">
            {q.options.map((o) => {
              const wrong = r.wrongKeys.indexOf(o.key) >= 0 && !o.right;
              const cls =
                'nu-clock-opt' +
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
                    void audio.play(o.audioId);
                    r.answer(o.right, o.key);
                  }}
                >
                  <span>{o.label}</span>
                  <span class="nu-clock-opt-dig">{o.digital}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const showHint = r.phase === 'reveal' && (curHour !== q.hour || curMin !== q.minute);

  return (
    <div class="nu-stage" ref={rootRef}>
      <CastleBackdrop />
      <div class="nu-clock-layout">
        <div class="nu-clock-wrap">
          <CastleClock
            hour={curHour}
            minute={curMin}
            interactive
            allowHalf={allowHalf}
            onChange={(h, m) => {
              audio.fx('tap');
              setClock(h, m);
            }}
          />
        </div>
        <div class="nu-clock-set-panel">
          <div class="nu-clock-prompt-card">
            <div class="nu-clock-prompt-label">{q.label}</div>
            {showHint ? (
              <div class="nu-clock-opt-dig" style={{ marginLeft: 0, marginTop: 'calc(var(--u) * 0.08)' }}>
                {'(' + q.digital + ')'}
              </div>
            ) : null}
          </div>

          <div class="nu-clock-nudge-row">
            <button type="button" class="nu-clock-step" onClick={() => stepHour(-1)}>
              -1 uur
            </button>
            <button
              type="button"
              class="nu-clock-step"
              data-testid="clock-hour-plus"
              onClick={() => stepHour(1)}
            >
              +1 uur
            </button>
            {allowHalf ? (
              <button
                type="button"
                class="nu-clock-step"
                data-testid="clock-half"
                onClick={toggleHalf}
              >
                {curMin === 30 ? ':00' : ':30'}
              </button>
            ) : null}
          </div>

          <div class="nu-badge" style={{ marginBottom: 'calc(var(--u) * 0.2)' }}>
            {dutchTimeLabel(curHour, curMin) + ' (' + digitalTimeLabel(curHour, curMin) + ')'}
          </div>

          <button
            type="button"
            class={'rb-btn rb-btn-green nu-action-btn' + (showHint ? ' is-glow' : '')}
            data-testid="clock-check"
            onClick={checkSet}
          >
            <span class="rb-btn-in">Klaar!</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ClockGame(props: GameProps) {
  const round = useRound<ClockQ>({
    gameId: 'numbers.clock',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.clock.intro'],
    make: (ctx) => {
      const q = genClock(ctx);
      return {
        item: q.item,
        skill: q.mode === 'read' ? 'clock_read' : 'clock_set',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="De klok" theme="rb-bg-numbers">
      <ClockBoard round={round} q={round.q} level={props.level} />
    </GameFrame>
  );
}

export const clock: GameDef = {
  id: 'numbers.clock',
  island: 'numbers',
  title: 'De klok',
  icon: 'klok',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => numItem('clock', h)),
  Component: ClockGame,
};
