import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genBaskets, lettersAt } from './gen';
import type { BasketsQ } from './gen';
import { SortBoard } from './sortboard';
import './letters.css';

/**
 * letters.baskets: drag (or tap) each picture to the basket whose letter is the sound the word starts with. Levels 1 to 3: first
 * sound with 2, 3 and 4 baskets; level 4 the last sound; level 5 the vowel in the middle of short words (a, e, i, o, u).
 */
function Baskets(props: GameProps) {
  const prog = getProgress();
  const round = useRound<BasketsQ>({
    gameId: 'letters.baskets', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.baskets.intro'],
    make: (ctx) => {
      const q = genBaskets(prog, ctx);
      return { item: grItem(q.focus), skill: 'hear', q, say: ['v/letters.baskets.' + q.pos + (ctx.index % 2 + 1)] };
    },
  });
  const q = round.q;
  return (
    <GameFrame round={round} title="Mandjes vullen" theme="rb-bg-letters">
      <SortBoard round={round as RoundApi<unknown>} mode="sort" cls={'lt-baskets is-' + q.pos}
        items={q.items.map((i) => ({ id: i.id, bin: i.basket, pic: i.word.pic, say: 'w/' + i.word.w }))}
        bins={q.baskets.map((g) => ({ id: g, label: g, say: 'ph/' + g }))}
        onPlaced={(it, b, last) => { if (!last) void audio.playAll(['w/' + it.id, 'ph/' + b.id]); }} />
    </GameFrame>
  );
}

export const baskets: GameDef = {
  id: 'letters.baskets', island: 'letters', title: 'Mandjes vullen', icon: 'mand', levels: 5,
  isOpen: (p) => lettersAt(p, 'start', 3).length >= 2,
  itemsFor: (p) => lettersAt(p, 'start', 3).map(grItem),
  Component: Baskets,
};
