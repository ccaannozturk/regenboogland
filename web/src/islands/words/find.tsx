import { audio } from '@/audio';
import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps } from '@/core/types';
import { ChoiceGrid, GameFrame, useRound } from '@/ui';
import type { ChoiceOption, RoundApi } from '@/ui';
import { allWordItems, genFind } from './gen';
import type { FindQ } from './gen';
import { articleSay } from './kit';
import './words.css';

/**
 * words.find: hear a word (or riddle at level 4), pick the matching picture from 2 to 6 choices.
 * L1: other theme (2–3 choices); L2: same theme (4 choices); L3: sound-alikes (5–6 choices); L4: riddles (4 choices).
 */
function SpeakerSvg() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  );
}

function Find(props: GameProps) {
  const prog = getProgress();
  const round = useRound<FindQ>({
    gameId: 'words.find',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.find.intro'],
    make: (ctx) => {
      const q = genFind(prog, ctx);
      return {
        item: wordItem(q.target),
        skill: 'mean',
        q,
        say: q.say,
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
  const replay = (): void => { void audio.playAll(q.mode === 'riddle' ? q.say : articleSay(q.target)); };

  return (
    <GameFrame round={round} title="Zoek het plaatje" theme="rb-bg-words">
      <div class="wo-find">
        <div class="wo-clue-row">
          {q.mode === 'riddle' ? (
            <button type="button" class="wo-riddle-card" aria-label="Raadsel opnieuw horen" onClick={replay}>
              <span class="wo-riddle-q">?</span>
              <span class="wo-speaker-btn"><SpeakerSvg /></span>
            </button>
          ) : (
            <button type="button" class="wo-speaker-btn" aria-label="Luister" onClick={replay}>
              <SpeakerSvg />
            </button>
          )}
        </div>
        <ChoiceGrid round={round as RoundApi<unknown>} options={opts} showLabels={false} />
      </div>
    </GameFrame>
  );
}

export const find: GameDef = {
  id: 'words.find',
  island: 'words',
  title: 'Zoek het plaatje',
  icon: 'loep',
  levels: 4,
  isOpen: () => allWordItems().length >= 6,
  itemsFor: () => allWordItems(),
  Component: Find,
};
