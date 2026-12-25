import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genMemory, knownLetters } from './gen';
import type { MemoryQ } from './gen';
import { MemBoard } from './memboard';
import type { MemCardView } from './memboard';
import './letters.css';

/**
 * letters.memory: flip cards and find the pairs. Level 1 the same letter twice, 2 capital with small letter, 3 letter with the
 * picture that starts with its sound, 4 and 5 all kinds mixed with look-alike letters (more pairs). 3 to 8 pairs.
 * Flipped letters say their sound, flipped pictures say their word.
 */
const ASK: Record<string, string> = { letters: 'v/letters.memory.ask1', bigsmall: 'v/letters.memory.ask2', pictures: 'v/letters.memory.ask3', mixed: 'v/letters.memory.ask4' };

function viewOf(q: MemoryQ): MemCardView[] {
  return q.cards.map((c) => ({
    id: c.id, pair: c.pair, say: c.say, label: c.kind === 'pic' ? 'plaatje' : 'letter ' + (c.text || ''),
    face: c.kind === 'pic' ? <Pic id={c.pic as string} /> : <span class={'lt-mb-letter' + (c.kind === 'cap' ? ' is-cap' : '')}>{c.text}</span>,
  }));
}

function Memory(props: GameProps) {
  const prog = getProgress();
  const round = useRound<MemoryQ>({
    gameId: 'letters.memory', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.memory.intro'],
    make: (ctx) => {
      const q = genMemory(prog, ctx);
      return { item: q.item, skill: q.mode === 'pictures' || q.mode === 'mixed' ? 'hear' : 'see', q, say: [ASK[q.mode]] };
    },
  });
  return (
    <GameFrame round={round} title="Letter-memory" theme="rb-bg-letters">
      <MemBoard round={round as RoundApi<unknown>} cards={viewOf(round.q)} />
    </GameFrame>
  );
}
void audio;

export const memory: GameDef = {
  id: 'letters.memory', island: 'letters', title: 'Letter-memory', icon: 'puzzel', levels: 5,
  isOpen: (p) => p.graphemes().length >= 4,
  itemsFor: (p) => { const k = knownLetters(p); return (k.length ? k : p.graphemes()).map(grItem); },
  Component: Memory,
};
