import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { makeOptions, pickDistractors, strategyForLevel } from '@/core/variety';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { ChoiceGrid, GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundApi, RoundItem } from '@/ui';
import { altClash, chooseWord, extras, line, openView, pickText, pictured, readablePics, readableV, related } from './data';
import type { RW } from './data';
import { Speaker, WordChoices } from './common';
import type { WordOpt } from './common';
import './reading.css';

/** reading.wordpic: read the word (it is not spoken until after the answer, or on demand) and pick the picture; later the reverse. */
export type WQ =
  | { form: 'read'; w: RW; options: ChoiceOption[] }
  | { form: 'pic'; w: RW; options: WordOpt[] };

function pool(p: ProgressView, level: number): RW[] {
  const v = openView(p);
  let all = pictured().filter((w) => readableV(v, w));
  if (!all.length) all = pictured().filter((w) => !w.irr);
  const max = level <= 1 ? 3 : level === 2 ? 4 : 7;
  const l = all.filter((w) => w.g.length <= max);
  return l.length >= 6 ? l : all;
}

export function makeWordpic(p: ProgressView, ctx: MakeCtx): RoundItem<WQ> {
  const cands = pool(p, ctx.level);
  const reverse = ctx.level >= 3 && ctx.rng.chance(ctx.level >= 4 ? 0.6 : 0.4);
  const w = chooseWord(ctx, p, cands, reverse ? 'wordpic.pic' : 'wordpic.read', 'read');
  const n = ctx.level <= 1 ? 2 : ctx.level === 2 ? 3 : 4;
  const item = 'word:' + w.w;
  if (!reverse) {
    const strat = ctx.level <= 1 ? 'random' : strategyForLevel(ctx.level, ctx.rng);
    const wrong = pickDistractors(w, pictured(), n - 1, strat, ctx.rng, { filter: (c) => !altClash(w, c) && !related(c.w, w.w) });
    const opts = makeOptions(w, wrong, ctx.rng, (x) => x.w);
    return { item, skill: 'read', q: { form: 'read', w, options: opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, say: 'w/' + o.value.w })) }, say: [line(ctx, 'reading.wordpic.ask')] };
  }
  // text options: look-alike words that are readable, from pictured and unpictured words
  const v = openView(p);
  const textPool: RW[] = pictured().concat(extras()).filter((c) => readableV(v, c) || !cands.length);
  const wrong = pickText(w, textPool, n - 1, ctx.level >= 4 ? 'look' : ctx.rng.pick(['look', 'random'] as const), ctx.rng);
  const opts = makeOptions(w, wrong, ctx.rng, (x) => x.w);
  return { item, skill: 'read', q: { form: 'pic', w, options: opts.map((o) => ({ key: o.key, right: o.right, text: o.value.w })) }, say: [line(ctx, 'reading.wordpic.pic')] };
}

function Wordpic(props: GameProps) {
  const round = useRound<WQ>({
    gameId: 'reading.wordpic', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.wordpic.intro'],
    make: (ctx) => makeWordpic(getProgress(), ctx),
  });
  const q = round.q;
  const hear = (): void => { void audio.play('w/' + q.w.w); };
  const after = (right: boolean): void => { if (right) void audio.play('w/' + q.w.w); };
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Lezen" theme="rb-bg-reading">
      <div class="rd-wp">
        {q.form === 'read' ? (
          <div class="rd-wp-top">
            <div class="rd-wordcard rb-read" data-testid="word">{q.w.w}</div>
            <Speaker onTap={hear} label="Luister naar het woord" />
          </div>
        ) : (
          <div class="rd-wp-top"><PictureCard pic={q.w.pic} size="l" onTap={hear} /><Speaker onTap={hear} /></div>
        )}
        {q.form === 'read'
          ? <ChoiceGrid round={round as RoundApi<unknown>} options={q.options} onPick={(o) => after(o.right)} />
          : <WordChoices round={round as RoundApi<unknown>} options={q.options} onPick={(o) => after(o.right)} />}
      </div>
    </GameFrame>
  );
}

export const wordpic: GameDef = {
  id: 'reading.wordpic',
  island: 'reading',
  title: 'Lees en kies',
  icon: 'kijker',
  levels: 4,
  isOpen: (p) => readablePics(p).length >= 6,
  itemsFor: (p) => readablePics(p).map((w) => 'word:' + w.w),
  Component: Wordpic,
};
