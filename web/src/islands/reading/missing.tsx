import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { content } from '@/core/content';
import { makeOptions, pickGraphemeDistractors, strategyForLevel } from '@/core/variety';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { GameFrame, PictureCard, useRound } from '@/ui';
import type { MakeCtx, RoundApi, RoundItem } from '@/ui';
import { chooseWord, line, pictured, readablePics, sKey } from './data';
import type { RW } from './data';
import { Speaker, WordChoices } from './common';
import type { WordOpt } from './common';
import './reading.css';

/** reading.missing: one grapheme is missing from the word; there is a picture and the voice says the word. Pick the letter. */
export interface MQ { w: RW; slot: number; options: WordOpt[] }

const VOW = ['a', 'e', 'i', 'o', 'u', 'aa', 'ee', 'oo', 'uu', 'oe', 'eu', 'ie', 'ou', 'au', 'ui', 'ij', 'ei'];

function allGraphemes(p: ProgressView): string[] {
  const o = p.graphemes();
  return o.length >= 4 ? o : content.curriculum().groups.reduce<string[]>((s, g) => s.concat(g.graphemes), []);
}

export function makeMissing(p: ProgressView, ctx: MakeCtx): RoundItem<MQ> {
  let all = readablePics(p);
  if (!all.length) all = pictured().filter((w) => !w.irr);
  const max = ctx.level <= 1 ? 4 : ctx.level === 2 ? 5 : 7;
  // only words whose letters are all open (the game is closed to a beginner with nothing open)
  const openG = p.graphemes();
  const openOk = (w: RW): boolean => p.openAll || w.g.every((x) => openG.indexOf(x) >= 0);
  const fits = (w: RW): boolean => w.g.length >= 3 && w.g.length <= max && !w.g.some((g) => ['c', 'q', 'x', 'y'].indexOf(g) >= 0);
  let cands = all.filter((w) => openOk(w) && fits(w));
  if (cands.length < 4) {
    const wide = all.filter((w) => openOk(w) && w.g.length >= 2);
    cands = wide.length ? wide : all.filter((w) => w.g.length >= 2);
  }
  const w = chooseWord(ctx, p, cands, 'missing.word', 'spell');
  // which slot
  const last = w.g.length - 1;
  const vowels = w.g.map((g, i) => (VOW.indexOf(g) >= 0 ? i : -1)).filter((i) => i >= 0);
  let slot: number;
  if (ctx.level <= 1) slot = ctx.rng.pick([0, last]);
  else if (ctx.level === 2) slot = vowels.length ? ctx.rng.pick(vowels) : ctx.rng.int(w.g.length);
  else slot = ctx.rng.int(w.g.length);
  const g = w.g[slot];
  const n = ctx.level <= 1 ? 3 : ctx.level === 2 ? 3 : 4;
  const strat = ctx.level <= 1 ? 'random' : strategyForLevel(ctx.level + 1, ctx.rng);
  const allG = allGraphemes(p);
  const gk = sKey(g);
  const pool = allG.filter((x) => sKey(x) !== gk && (ctx.level < 2 || (VOW.indexOf(x) >= 0) === (VOW.indexOf(g) >= 0) || strat === 'random'));
  const seen = new Set<string>([gk]);
  const wrong: string[] = [];
  const take = (list: string[]): void => {
    for (const x of list) {
      if (wrong.length >= n - 1) return;
      const k = sKey(x);
      if (!seen.has(k)) { seen.add(k); wrong.push(x); }
    }
  };
  take(pickGraphemeDistractors(g, pool, n - 1, strat, ctx.rng, true));
  if (wrong.length < n - 1) take(pickGraphemeDistractors(g, allG, n - 1, 'random', ctx.rng, true));
  if (wrong.length < n - 1) take(ctx.rng.shuffle(allG));
  const opts = makeOptions(g, wrong, ctx.rng, (x) => x);
  return {
    item: 'word:' + w.w, skill: 'spell',
    q: { w, slot, options: opts.map((o) => ({ key: o.key, right: o.right, text: o.value, say: 'ph/' + o.value })) },
    say: [line(ctx, 'reading.missing.ask'), 'w/' + w.w],
  };
}

function Missing(props: GameProps) {
  const round = useRound<MQ>({
    gameId: 'reading.missing', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.missing.intro'],
    make: (ctx) => makeMissing(getProgress(), ctx),
  });
  const q = round.q;
  const filled = round.phase === 'success' || round.phase === 'done';
  const hear = (): void => { void audio.play('w/' + q.w.w); };
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Welke letter?" theme="rb-bg-reading">
      <div class="rd-miss">
        <div class="rd-miss-top">
          <PictureCard pic={q.w.pic} size="m" onTap={hear} />
          <Speaker onTap={hear} />
        </div>
        <div class="rd-miss-word rb-read" data-testid="word">
          {q.w.g.map((g, i) => (i === q.slot
            ? <span key={i} class={'rd-gap' + (filled ? ' is-filled' : '')}>{filled ? g : '?'}</span>
            : <span key={i} class="rd-glyph">{g}</span>))}
        </div>
        <WordChoices round={round as RoundApi<unknown>} options={q.options} big />
      </div>
    </GameFrame>
  );
}

export const missing: GameDef = {
  id: 'reading.missing',
  island: 'reading',
  title: 'Welke letter?',
  icon: 'puzzel',
  levels: 3,
  isOpen: (p) => readablePics(p).length >= 6,
  itemsFor: (p) => readablePics(p).map((w) => 'word:' + w.w),
  Component: Missing,
};
