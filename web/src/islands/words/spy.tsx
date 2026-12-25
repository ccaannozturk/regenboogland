import { audio } from '@/audio';
import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps, Word } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import { SPY_COLOURS } from './data/riddles';
import { allWordItems, genSpy } from './gen';
import type { SpyQ } from './gen';
import './words.css';

/**
 * words.spy: "Ik zie, ik zie wat jij niet ziet" in a scene of 6 (L1), 8 (L2), or 10 (L3) pictures.
 * L1: by first sound; L2: by category or colour; L3: mixed sound, category, and colour.
 */
const SLOTS_6: { x: number; y: number }[] = [
  { x: 1.6, y: 2.0 }, { x: 5.6, y: 1.9 }, { x: 9.6, y: 2.05 },
  { x: 1.8, y: 4.95 }, { x: 5.6, y: 5.1 }, { x: 9.4, y: 4.95 },
];
const SLOTS_8: { x: number; y: number }[] = [
  { x: 0.9, y: 1.95 }, { x: 4.0, y: 1.85 }, { x: 7.1, y: 1.95 }, { x: 10.2, y: 1.85 },
  { x: 1.0, y: 5.05 }, { x: 4.1, y: 5.15 }, { x: 7.2, y: 5.0 }, { x: 10.3, y: 5.1 },
];
const SLOTS_10: { x: number; y: number }[] = [
  { x: 0.5, y: 1.95 }, { x: 2.95, y: 1.85 }, { x: 5.4, y: 1.95 }, { x: 7.85, y: 1.85 }, { x: 10.3, y: 1.95 },
  { x: 0.65, y: 5.05 }, { x: 3.1, y: 5.15 }, { x: 5.55, y: 5.0 }, { x: 8.0, y: 5.15 }, { x: 10.45, y: 5.05 },
];

function slotsFor(n: number): { x: number; y: number }[] {
  if (n <= 6) return SLOTS_6;
  if (n <= 8) return SLOTS_8;
  return SLOTS_10;
}

function colourHex(col: string | null): string {
  if (!col) return '#ffd23f';
  const hit = SPY_COLOURS.find((c) => c.col === col);
  return hit ? hit.hex : '#ffd23f';
}

function Spy(props: GameProps) {
  const prog = getProgress();
  const round = useRound<SpyQ>({
    gameId: 'words.spy',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.spy.intro'],
    make: (ctx) => {
      const q = genSpy(prog, ctx);
      return {
        item: wordItem(q.target),
        skill: 'mean',
        q,
        say: q.say,
        rightKey: q.target.w,
      };
    },
  });
  const q = round.q;
  const slots = slotsFor(q.items.length);

  const tapItem = (w: Word): void => {
    if (round.locked) return;
    void audio.play('w/' + w.w);
    round.answer(w.w === q.target.w, w.w);
  };

  return (
    <GameFrame round={round} title="Ik zie, ik zie..." theme="rb-bg-words">
      <div class={'wo-spy wo-spy-' + q.scene} data-testid="spy-scene">
        <div class="wo-spy-clue">
          <button
            type="button"
            class="wo-badge"
            aria-label="Hint nog eens horen"
            onClick={() => void audio.playAll(q.say)}
          >
            <span class="wo-badge-icon"><Pic id="kijker" /></span>
            {q.kind === 'sound' && q.soundG ? (
              <span class="wo-spy-letter">{q.soundG}</span>
            ) : q.kind === 'col' && q.col ? (
              <span class="wo-spy-swatch" style={{ backgroundColor: colourHex(q.col) }} />
            ) : (
              <span>{q.clueText}</span>
            )}
          </button>
        </div>

        {q.items.map((w, i) => {
          const sl = slots[i % slots.length];
          const isRight = w.w === q.target.w;
          const isWrong = round.wrongKeys.indexOf(w.w) >= 0 && !isRight;
          const isGlow = round.glowing(w.w);
          const isDone = round.phase === 'success' && isRight;
          return (
            <button
              type="button"
              key={w.w}
              data-pic={w.pic}
              data-answer={isRight ? 'right' : 'wrong'}
              disabled={isWrong}
              aria-label={w.w}
              class={'wo-spy-item' + (isWrong ? ' is-dim' : '') + (isGlow ? ' is-glow' : '') + (isDone ? ' is-right' : '')}
              style={{
                left: 'calc(var(--u) * ' + sl.x + ')',
                top: 'calc(var(--u) * ' + sl.y + ')',
                animationDelay: (i * 12) + 'ms',
              }}
              onClick={() => tapItem(w)}
            >
              <Pic id={w.pic} />
            </button>
          );
        })}
      </div>
    </GameFrame>
  );
}

export const spy: GameDef = {
  id: 'words.spy',
  island: 'words',
  title: 'Ik zie, ik zie...',
  icon: 'kijker',
  levels: 3,
  isOpen: () => allWordItems().length >= 12,
  itemsFor: () => allWordItems(),
  Component: Spy,
};
