import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { allWordItems, genWordMemory } from './gen';
import type { WordMemoryQ } from './gen';
import { MemBoard } from './memboard';
import type { MemCardView } from './memboard';
import './words.css';

/**
 * words.memory: flip cards to find matching word pairs.
 * L1–L2: picture–picture (3 or 4 pairs); L3–L4: picture–spoken word (4 or 6 pairs).
 */
function SpeakerSvg() {
  return (
    <svg viewBox="0 0 24 24" class="wo-mb-speaker">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  );
}

function viewOf(q: WordMemoryQ): MemCardView[] {
  return q.cards.map((c) => ({
    id: c.id,
    pair: c.pair,
    say: c.say,
    label: c.kind === 'pic' ? c.word.w : 'luisterkaart',
    face: c.kind === 'pic'
      ? <Pic id={c.word.pic} />
      : <span class="wo-mb-sound"><SpeakerSvg /></span>,
  }));
}

function Memory(props: GameProps) {
  const prog = getProgress();
  const round = useRound<WordMemoryQ>({
    gameId: 'words.memory',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.memory.intro'],
    make: (ctx) => {
      const q = genWordMemory(prog, ctx);
      return {
        item: wordItem(q.focus),
        skill: 'mean',
        q,
        say: [q.mode === 'picpic' ? 'v/words.memory.ask1' : 'v/words.memory.ask2'],
      };
    },
  });
  return (
    <GameFrame round={round} title="Woorden-memory" theme="rb-bg-words">
      <MemBoard round={round as RoundApi<unknown>} cards={viewOf(round.q)} />
    </GameFrame>
  );
}

export const memory: GameDef = {
  id: 'words.memory',
  island: 'words',
  title: 'Woorden-memory',
  icon: 'puzzel',
  levels: 4,
  isOpen: () => allWordItems().length >= 8,
  itemsFor: () => allWordItems(),
  Component: Memory,
};
