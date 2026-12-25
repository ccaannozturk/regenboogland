import { useState } from 'preact/hooks';
import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genMonster, lettersAt } from './gen';
import type { MonsterQ } from './gen';
import { SortBoard } from './sortboard';
import './letters.css';

/**
 * letters.monster: a friendly monster is hungry for pictures that begin with its sound (level 1), end with it (2) or have it
 * somewhere inside (3). Tap a picture or drag it into the mouth to feed; leave the others alone. Done when all it likes are eaten.
 */
function Board(p: { round: RoundApi<MonsterQ>; q: MonsterQ }) {
  const { round, q } = p;
  const [yuck, setYuck] = useState(0);
  return (
    <div class={'lt-mon-wrap lt-mon-c' + q.colour + (yuck ? ' is-yuck' + (yuck % 2) : '')}>
      <SortBoard round={round as RoundApi<unknown>} mode="feed" cls="lt-mon"
        items={q.items.map((i) => ({ id: i.id, bin: i.eat ? 'mouth' : null, pic: i.word.pic, say: 'w/' + i.word.w }))}
        bins={[{ id: 'mouth', label: undefined }]}
        decorate={() => (
          <span class="lt-mon-face">
            <span class="lt-mon-horn" /><span class="lt-mon-horn is-r" />
            <span class="lt-mon-eyes"><span class="lt-mon-eye" /><span class="lt-mon-eye" /></span>
            <span class="lt-mon-mouth"><span class="lt-mon-tongue" /></span>
          </span>
        )}
        onPlaced={() => { void audio.fx('whoosh'); }}
        onWrong={() => setYuck((n) => n + 1)} />
    </div>
  );
}

function Monster(props: GameProps) {
  const prog = getProgress();
  const round = useRound<MonsterQ>({
    gameId: 'letters.monster', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.monster.intro'],
    make: (ctx) => {
      const q = genMonster(prog, ctx);
      return { item: grItem(q.g), skill: 'hear', q, say: ['v/letters.monster.' + q.mode + (ctx.index % 2 + 1), 'ph/' + q.g] };
    },
  });
  return (
    <GameFrame round={round} title="Het hongerige monster" theme="rb-bg-letters">
      <Board round={round} q={round.q} />
    </GameFrame>
  );
}

export const monster: GameDef = {
  id: 'letters.monster', island: 'letters', title: 'Het hongerige monster', icon: 'trol', levels: 3,
  isOpen: (p) => lettersAt(p, 'start', 3).length >= 1,
  itemsFor: (p) => lettersAt(p, 'start', 3).map(grItem),
  Component: Monster,
};
