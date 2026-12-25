import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps } from '@/core/types';
import { ChoiceGrid, GameFrame, useRound } from '@/ui';
import type { ChoiceOption, RoundApi } from '@/ui';
import { allWordItems, genOddOne } from './gen';
import type { OddOneQ } from './gen';
import './words.css';

/**
 * words.oddone: pick the one picture that does not belong.
 * L1: broad themes; L2: narrower sub-themes; L3: colour/property groups.
 */
function OddOne(props: GameProps) {
  const prog = getProgress();
  const round = useRound<OddOneQ>({
    gameId: 'words.oddone',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.oddone.intro'],
    make: (ctx) => {
      const q = genOddOne(prog, ctx);
      return {
        item: wordItem(q.odd),
        skill: 'mean',
        q,
        say: ['v/words.oddone.ask' + ((ctx.index % 3) + 1)],
      };
    },
  });
  const q = round.q;
  const opts: ChoiceOption[] = q.options.map((o) => ({
    key: o.key,
    right: o.right,
    pic: o.value.pic,
    text: o.value.w,
    say: 'w/' + o.value.w,
  }));

  return (
    <GameFrame round={round} title="Hoort er niet bij" theme="rb-bg-words">
      <div class="wo-odd">
        <div class="wo-odd-dots" aria-hidden="true">
          <span class="wo-odd-dot" />
          <span class="wo-odd-dot" />
          <span class="wo-odd-dot" />
          <span class="wo-odd-dot is-diff" />
        </div>
        <ChoiceGrid round={round as RoundApi<unknown>} options={opts} size="m" showLabels={false} />
      </div>
    </GameFrame>
  );
}

export const oddone: GameDef = {
  id: 'words.oddone',
  island: 'words',
  title: 'Hoort er niet bij',
  icon: 'ster',
  levels: 3,
  isOpen: () => allWordItems().length >= 8,
  itemsFor: () => allWordItems(),
  Component: OddOne,
};
