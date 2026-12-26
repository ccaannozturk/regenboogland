import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genBigSmall, knownLetters } from './gen';
import type { BigSmallQ } from './gen';
import { capital } from './kit';
import { SortBoard } from './sortboard';
import './letters.css';

/**
 * letters.bigsmall: a capital letter on every wagon (or lock); drag the small letter to its capital to couple it (or tap the
 * small letter, then the capital). Only letters the child already knows. Level 1: 3 pairs, 2: 4 with look-alikes, 3: 5 pairs.
 */
function BigSmall(props: GameProps) {
  const prog = getProgress();
  const round = useRound<BigSmallQ>({
    gameId: 'letters.bigsmall', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.bigsmall.intro'],
    make: (ctx) => {
      const q = genBigSmall(prog, ctx);
      return { item: grItem(q.pairs[0].g), skill: 'see', q, say: ['v/letters.bigsmall.' + q.variant + (ctx.index % 2 + 1)] };
    },
  });
  const q = round.q;
  return (
    <GameFrame round={round} title="Groot en klein" theme="rb-bg-letters">
      <SortBoard round={round as RoundApi<unknown>} mode="couple" cls={'lt-bs lt-bs-' + q.variant}
        items={q.pairs.map((x) => ({ id: x.g, bin: x.g, text: x.g, say: 'ph/' + x.g }))}
        bins={q.pairs.map((x) => ({ id: x.g, label: x.cap, say: 'ph/' + x.g }))}
        onPlaced={(it, _b, last) => { if (!last) void audio.play('ph/' + it.id); }} />
    </GameFrame>
  );
}

export const bigsmall: GameDef = {
  id: 'letters.bigsmall', island: 'letters', title: 'Groot en klein', icon: 'trein', levels: 3,
  isOpen: (p) => knownLetters(p).filter((g) => capital(g)).length >= 3,
  itemsFor: (p) => knownLetters(p).filter((g) => capital(g)).map(grItem),
  Component: BigSmall,
};
