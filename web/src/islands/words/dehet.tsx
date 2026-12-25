import { audio } from '@/audio';
import { wordItem } from '@/core/lexicon';
import { getProgress } from '@/core/progress';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { deHetWordItems, genDeHet } from './gen';
import type { DeHetItem, DeHetQ } from './gen';
import { SortBoard } from './sortboard';
import type { SortBin, SortItem } from './sortboard';
import './words.css';

/**
 * words.dehet: sort pictures into the 'de' house or the 'het' house (drag or tap-then-tap).
 * L1: 4 nouns; L2: 6 nouns; L3: plurals (always 'de', shown with 3 copies) and diminutives (always 'het', shown tiny with sparkles).
 */
function renderCard(meta: DeHetItem) {
  if (meta.kind === 'plural') {
    return (
      <span class="wo-dh-plural">
        <span class="wo-dh-plural-pic"><Pic id={meta.word.pic} /></span>
        <span class="wo-dh-plural-pic"><Pic id={meta.word.pic} /></span>
        <span class="wo-dh-plural-pic"><Pic id={meta.word.pic} /></span>
      </span>
    );
  }
  if (meta.kind === 'dim') {
    return (
      <span class="wo-dh-dim">
        <span class="wo-dh-sparkle is-a" />
        <span class="wo-dh-sparkle is-b" />
        <span class="wo-dh-sparkle is-c" />
        <span class="wo-dh-dim-pic"><Pic id={meta.word.pic} /></span>
      </span>
    );
  }
  return <Pic id={meta.word.pic} />;
}

function DeHet(props: GameProps) {
  const prog = getProgress();
  const round = useRound<DeHetQ>({
    gameId: 'words.dehet',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/words.dehet.intro'],
    make: (ctx) => {
      const q = genDeHet(prog, ctx);
      const say = q.mode === 'rule'
        ? ['v/words.dehet.rule_mix']
        : ['v/words.dehet.ask' + ((ctx.index % 2) + 1)];
      return {
        item: wordItem(q.focus),
        skill: 'mean',
        q,
        say,
      };
    },
  });
  const q = round.q;
  const metaById = new Map<string, DeHetItem>();
  for (const it of q.items) metaById.set(it.id, it);

  const items: SortItem[] = q.items.map((it) => ({
    id: it.id,
    bin: it.art,
    pic: it.word.pic,
    say: it.bareSay,
    ariaLabel: it.displayLabel,
  }));

  const bins: SortBin[] = [
    { id: 'de', label: 'de', say: 'v/words.art.de', cls: 'wo-dh-de' },
    { id: 'het', label: 'het', say: 'v/words.art.het', cls: 'wo-dh-het' },
  ];

  return (
    <GameFrame round={round} title="De of het?" theme="rb-bg-words">
      <div class="wo-dh">
        {q.mode === 'rule' ? (
          <div class="wo-dh-rule">
            <span class="wo-dh-chip is-de">meer = de</span>
            <span class="wo-dh-chip is-het">klein = het</span>
          </div>
        ) : null}
        <SortBoard
          round={round as RoundApi<unknown>}
          mode="sort"
          cls="wo-dh-board"
          items={items}
          bins={bins}
          decorate={() => <span class="wo-dh-roof" />}
          renderItem={(it) => {
            const m = metaById.get(it.id);
            return m ? renderCard(m) : <Pic id={it.pic || ''} />;
          }}
          onPlaced={(it) => {
            const m = metaById.get(it.id);
            if (m) void audio.playAll(m.fullSay);
          }}
        />
      </div>
    </GameFrame>
  );
}

export const dehet: GameDef = {
  id: 'words.dehet',
  island: 'words',
  title: 'De of het?',
  icon: 'huis',
  levels: 3,
  isOpen: () => deHetWordItems().length >= 8,
  itemsFor: () => deHetWordItems(),
  Component: DeHet,
};
