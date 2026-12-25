import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, Sparky, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genFeed } from './gen';
import type { FeedQ } from './gen';
import { numItem, tapEl, useAuto, useDrag } from './kit';
import { CastleBackdrop } from './scene';
import './numbers.css';

/**
 * 3. numbers.feed: give Sparky the unicorn exactly N carrots.
 * Tap or drag +1 (or +5 bundle on level 3), undo button, check button ("Klaar!").
 */
function FeedBoard(p: { round: RoundApi<FeedQ>; q: FeedQ }) {
  const { round: r, q } = p;
  const [given, setGiven] = useState(0);
  const [chomp, setChomp] = useState(false);
  const givenRef = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    givenRef.current = 0;
    setGiven(0);
    setChomp(false);
  }, [r.index]);

  const add = (delta: number): void => {
    if (r.locked) return;
    const next = Math.min(25, givenRef.current + delta);
    if (next === givenRef.current) return;
    givenRef.current = next;
    setGiven(next);
    setChomp(true);
    audio.fx('pop');
    void audio.play('n/' + next);
    void wait(280).then(() => setChomp(false));
  };

  const undo = (): void => {
    if (r.locked || givenRef.current <= 0) return;
    const next = givenRef.current - 1;
    givenRef.current = next;
    setGiven(next);
    audio.fx('tap');
    if (next > 0) void audio.play('n/' + next);
  };

  const check = (): void => {
    if (r.locked) return;
    const ok = givenRef.current === q.target;
    r.answer(ok);
  };

  const bindDrag = useDrag({
    canDrag: () => !r.locked,
    onEnd: (id, drop, tap) => {
      if (!tap && drop !== 'plate') return;
      add(id === 'add5' ? 5 : 1);
    },
  });

  useAuto(async () => {
    const host = rootRef.current;
    if (!host) return;
    let guard = 0;
    while (givenRef.current < q.target && guard++ < 30) {
      const need = q.target - givenRef.current;
      const btn = q.bundleFive && need >= 5
        ? host.querySelector('[data-feed-add="5"]')
        : host.querySelector('[data-feed-add="1"]');
      if (btn) tapEl(btn);
      await wait(env.fast ? 8 : 110);
    }
    while (givenRef.current > q.target && guard++ < 50) {
      const undoBtn = host.querySelector('[data-testid="feed-undo"]');
      if (undoBtn) tapEl(undoBtn);
      await wait(env.fast ? 8 : 90);
    }
    await wait(env.fast ? 15 : 120);
    const doneBtn = host.querySelector('[data-testid="feed-check"]');
    if (doneBtn) tapEl(doneBtn);
  });

  const mood = r.phase === 'success' || chomp ? 'happy' : r.phase === 'nudge' || r.phase === 'reveal' ? 'think' : 'idle';
  const showHint = r.phase === 'reveal' && given !== q.target;

  return (
    <div class="nu-stage" ref={rootRef}>
      <CastleBackdrop />
      <div class="nu-feed-top">
        <div class="nu-feed-target" aria-label={q.target + ' wortels'}>
          <span class="nu-feed-target-num">{q.target}</span>
          <span class="nu-feed-target-pic"><Pic id="wortel" /></span>
        </div>
        <div class={'nu-feed-sparky' + (chomp ? ' is-chomp' : '')}>
          <Sparky mood={mood} />
        </div>
        <div class="nu-feed-plate" data-drop="plate" aria-label={'Bord met ' + given + ' wortels'}>
          {given === 0 ? (
            <span class="nu-feed-plate-hint">Sleep of tik wortels</span>
          ) : (
            Array.from({ length: given }, (_, i) => (
              <span key={i} class="nu-feed-carrot-mini">
                <Pic id="wortel" />
              </span>
            ))
          )}
        </div>
      </div>

      <div class="nu-feed-controls">
        <button
          type="button"
          class="nu-feed-give-btn"
          data-feed-add="1"
          aria-label="Geef 1 wortel"
          {...bindDrag('add1')}
        >
          <Pic id="wortel" />
          <span>+1</span>
        </button>
        {q.bundleFive ? (
          <button
            type="button"
            class="nu-feed-give-btn"
            data-feed-add="5"
            aria-label="Geef 5 wortels"
            {...bindDrag('add5')}
          >
            <Pic id="wortel" />
            <span>+5</span>
          </button>
        ) : null}
        <div class="nu-feed-count-pill" data-testid="feed-count">{given}</div>
        <button
          type="button"
          class="rb-btn rb-btn-secondary nu-action-btn"
          data-testid="feed-undo"
          aria-label="Haal 1 wortel weg"
          disabled={given <= 0}
          onClick={undo}
        >
          <span class="rb-btn-in">-1</span>
        </button>
        <button
          type="button"
          class={'rb-btn rb-btn-green nu-action-btn' + (showHint ? ' is-glow' : '')}
          data-testid="feed-check"
          onClick={check}
        >
          <span class="rb-btn-in">Klaar!</span>
        </button>
      </div>
    </div>
  );
}

function FeedGame(props: GameProps) {
  const round = useRound<FeedQ>({
    gameId: 'numbers.feed',
    island: 'numbers',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/numbers.feed.intro'],
    make: (ctx) => {
      const q = genFeed(ctx);
      return {
        item: q.item,
        skill: 'quantity',
        q,
        say: q.say,
      };
    },
  });
  return (
    <GameFrame round={round} title="Wortels voeren" theme="rb-bg-numbers">
      <FeedBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const feed: GameDef = {
  id: 'numbers.feed',
  island: 'numbers',
  title: 'Wortels voeren',
  icon: 'wortel',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => numItem('feed', n)),
  Component: FeedGame,
};
