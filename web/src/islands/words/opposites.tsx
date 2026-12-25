import { audio } from '@/audio';
import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps } from '@/core/types';
import { ChoiceGrid, GameFrame, Pic, useRound } from '@/ui';
import type { ChoiceOption, RoundApi } from '@/ui';
import { genOpposites, oppositeWordItems } from './gen';
import type { OppositesQ } from './gen';
import './words.css';

/**
 * words.opposites: hear a word (and see its picture on levels 1–2), then pick its opposite from 2, 3, or 4 pictures.
 */
function ArrowsSvg() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M4 8h14m0 0-3.5-3.5M18 8l-3.5 3.5M20 16H6m0 0 3.5-3.5M6 16l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

function Opposites(props: GameProps) {
  const prog = getProgress();
  const round = useRound<OppositesQ>({
    gameId: 'words.opposites',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.opposites.intro'],
    make: (ctx) => {
      const q = genOpposites(prog, ctx);
      return {
        item: wordItem(q.target),
        skill: 'mean',
        q,
        say: ['v/words.opposites.ask' + ((ctx.index % 3) + 1), 'w/' + q.target.w],
      };
    },
  });
  const q = round.q;
  const showPic = q.showPromptPic || round.misses >= 1;
  const opts: ChoiceOption[] = q.options.map((o) => ({
    key: o.key,
    right: o.right,
    pic: o.value.pic,
    text: o.value.w,
    say: 'w/' + o.value.w,
  }));

  return (
    <GameFrame round={round} title="Tegenstellingen" theme="rb-bg-words">
      <div class="wo-opp">
        <div class="wo-opp-pair">
          <button
            type="button"
            class="wo-opp-card"
            aria-label={q.target.w}
            onClick={() => void audio.play('w/' + q.target.w)}
          >
            {showPic ? <Pic id={q.target.pic} /> : <span class="wo-speaker-btn"><svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg></span>}
          </button>
          <div class="wo-opp-arrows" aria-hidden="true"><ArrowsSvg /></div>
          <div class="wo-opp-card is-q" aria-hidden="true">?</div>
        </div>
        <ChoiceGrid round={round as RoundApi<unknown>} options={opts} size={opts.length <= 2 ? 'l' : opts.length === 3 ? 'l' : 'm'} showLabels={false} />
      </div>
    </GameFrame>
  );
}

export const opposites: GameDef = {
  id: 'words.opposites',
  island: 'words',
  title: 'Tegenstellingen',
  icon: 'bal',
  levels: 3,
  isOpen: () => oppositeWordItems().length >= 6,
  itemsFor: () => oppositeWordItems(),
  Component: Opposites,
};
