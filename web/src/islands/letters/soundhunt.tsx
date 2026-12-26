import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { grItem, usableWords } from '@/core/lexicon';
import { makeOptions, pickDistractors, pickGraphemeDistractors, strategyForLevel } from '@/core/variety';
import type { GameDef, GameProps, ProgressView, Word } from '@/core/types';
import { ChoiceGrid, GameFrame, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundItem } from '@/ui';
import { confusable, fam, startKey, startOk, wordsAt } from './kit';

/**
 * letters.soundhunt: hear a letter sound, tap the picture whose word starts with it.
 * This file is the reference for island builders (see docs/API.md): item choice, variety, options, audio ids, one useRound.
 */
interface Q { g: string; options: ChoiceOption[]; showLetter: boolean }

function usableAtStart(p: ProgressView, g: string): Word[] {
  return wordsAt(g, 'start').filter((w) => p.canUseWord(w));
}

/** graphemes with at least `n` usable words that start with them */
function huntable(p: ProgressView, n: number): string[] {
  return p.graphemes().filter((g) => usableAtStart(p, g).length >= n);
}

/** One question. Exported for the unit tests. */
export function makeSoundhunt(p: ProgressView, ctx: MakeCtx): RoundItem<Q> {
  const words = usableWords(p).filter((w) => startOk(w));
  const withPics = huntable(p, 1);
  // which letter: the one the trip asks for; on every second question new ones before due ones, on the others due ones first; then anything open
  const focus = ctx.focus();
  let pool = withPics;
  if (!pool.length) pool = p.graphemes();
  let g: string;
  if (focus && focus.indexOf('gr:') === 0 && pool.indexOf(focus.slice(3)) >= 0) g = focus.slice(3);
  else {
    const due = p.due(pool.map(grItem), 'hear').map((x) => x.slice(3));
    const fresh = p.unseen(pool.map(grItem), 'hear').map((x) => x.slice(3));
    const cands = ctx.index % 2 === 1
      ? (fresh.length ? fresh : due.length ? due : pool)
      : (due.length ? due : fresh.length ? fresh : pool);
    g = ctx.fresh(cands, 'soundhunt.letter', (x) => x);
  }
  const nOpt = Math.min(5, 2 + ctx.level);
  const strat = strategyForLevel(ctx.level, ctx.rng);
  const starts = usableAtStart(p, g);
  let options: ChoiceOption[];
  if (starts.length && words.length > nOpt) {
    const target: Word = ctx.fresh(starts, 'soundhunt.word', (w) => w.w);
    const gFam = fam(g, 'start');
    let cands = words.filter((w) => startKey(w) !== gFam && !confusable(target, w));
    const wrong: Word[] = [];
    while (wrong.length < nOpt - 1 && cands.length) {
      const [w] = pickDistractors(target, cands, 1, strat, ctx.rng);
      if (!w) break;
      wrong.push(w);
      cands = cands.filter((c) => c !== w && !confusable(c, w));
    }
    const opts = makeOptions(target, wrong, ctx.rng, (w) => w.w);
    options = opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, text: o.value.w, say: 'w/' + o.value.w }));
  } else {
    // no pictured words yet (content missing): fall back to letter tiles so the game still works
    const wrong = pickGraphemeDistractors(g, p.graphemes(), nOpt - 1, strat, ctx.rng, true);
    const opts = makeOptions(g, wrong, ctx.rng, (x) => x);
    options = opts.map((o) => ({ key: o.key, right: o.right, text: o.value }));
  }
  return {
    item: grItem(g), skill: 'hear',
    q: { g, options, showLetter: ctx.level === 1 },
    say: [options[0].pic ? 'v/letters.soundhunt.ask' : 'v/letters.soundhunt.askletter', 'ph/' + g],
  };
}

function Soundhunt(props: GameProps) {
  const p = getProgress();
  const round = useRound<Q>({
    gameId: 'letters.soundhunt',
    rounds: props.rounds,
    level: props.level,
    focusItems: props.focusItems,
    onDone: props.onDone,
    onExit: props.onExit,
    intro: ['v/letters.soundhunt.intro'],
    make: (ctx) => makeSoundhunt(p, ctx),
  });
  const q = round.q;
  return (
    <GameFrame round={round} title="Klankenjacht" theme="rb-bg-letters">
      {q.showLetter ? <div class="rb-bigletter" data-testid="letter">{q.g}</div> : (
        <button type="button" class="rb-icon-btn lh-speaker" aria-label="Luister" onClick={() => void audio.playAll(['ph/' + q.g])}>
          <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
        </button>
      )}
      <ChoiceGrid round={round} options={q.options} showLabels={props.level === 1} />
    </GameFrame>
  );
}

export const soundhunt: GameDef = {
  id: 'letters.soundhunt',
  island: 'letters',
  title: 'Klankenjacht',
  icon: 'kat',
  levels: 3,
  isOpen: (p) => p.graphemes().length > 0,
  itemsFor: (p) => { const h = huntable(p, 1); return (h.length ? h : p.graphemes()).map(grItem); },
  Component: Soundhunt,
};
