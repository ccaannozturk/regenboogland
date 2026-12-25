import { useRef } from 'preact/hooks';
import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { makeOptions } from '@/core/variety';
import type { Rng } from '@/core/rng';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { MakeCtx, RoundApi, RoundItem } from '@/ui';
import { hasOdd, line, sKey, textWords } from './data';
import type { RW } from './data';
import { WordChoices } from './common';
import type { WordOpt } from './common';
import './reading.css';

/**
 * reading.ladder: a word ladder. One letter changes on every rung (kat, kam, kom, kim ...). The next word is heard; the child picks the
 * letter that makes it. Ladders are generated from the word lists (words.json and words-extra.json), never typed in.
 */
export interface LQ { ladder: RW[]; step: number; pos: number; options: WordOpt[] }

interface Edge { to: RW; pos: number }
interface Graph { words: RW[]; adj: Map<string, Edge[]> }

const cache = new Map<string, Graph>();
export function ladderGraph(p: ProgressView, level: number): Graph {
  const key = level + '|' + (p.openAll ? 'all' : p.graphemes().join(','));
  const hit = cache.get(key);
  if (hit) return hit;
  const maxLen = level <= 1 ? 3 : level === 2 ? 4 : 5;
  const seen = new Set<string>();
  const words = textWords().filter((w) => {
    if (w.irr || hasOdd(w) || w.syl.length !== 1 || w.g.length < 3 || w.g.length > maxLen || seen.has(w.w) || !p.canUseWord(w)) return false;
    seen.add(w.w);
    return true;
  });
  const idx = new Map<string, RW[]>();
  for (const w of words) for (let i = 0; i < w.g.length; i++) {
    const k = w.g.length + ':' + i + ':' + w.g.map((g, j) => (j === i ? '*' : g)).join('.');
    const l = idx.get(k) || []; l.push(w); idx.set(k, l);
  }
  const adj = new Map<string, Edge[]>();
  idx.forEach((l, k) => {
    const pos = Number(k.split(':')[1]);
    for (const a of l) for (const b of l) {
      if (a === b || sKey(a.g[pos]) === sKey(b.g[pos])) continue;
      const e = adj.get(a.w) || []; e.push({ to: b, pos }); adj.set(a.w, e);
    }
  });
  const g = { words, adj };
  cache.set(key, g);
  return g;
}
export function resetLadderCache(): void { cache.clear(); }
/** true when at least one ladder of 3 words exists with the open letters */
export function hasLadder(p: ProgressView): boolean {
  const g = ladderGraph(p, 3);
  for (const w of g.words) for (const e of g.adj.get(w.w) || []) for (const e2 of g.adj.get(e.to.w) || []) if (e2.to.w !== w.w) return true;
  return false;
}
/** a view that lets everything through, for the rare case that nothing is open yet (the game is closed then, but must not crash) */
function everything(p: ProgressView): ProgressView { return { ...p, openAll: true, canUseWord: () => true, graphemes: () => ['k', 'm', 's', 'p', 't', 'b', 'n', 'r', 'z', 'd', 'l', 'a', 'e', 'i', 'o', 'u'] }; }

/** One ladder of `len` words (len-1 steps), or a shorter one (at least 3 words) when the lists do not allow more; null when none exists. */
export function makeLadder(p: ProgressView, level: number, len: number, rng: Rng): RW[] | null {
  const g = ladderGraph(p, level);
  const starts = g.words.filter((w) => (g.adj.get(w.w) || []).length > 0);
  if (!starts.length) return null;
  let best: RW[] | null = null;
  for (let tries = 0; tries < 60; tries++) {
    const path: RW[] = [rng.pick(starts)];
    const poss: number[] = [];
    while (path.length < len) {
      const cur = path[path.length - 1];
      let es = (g.adj.get(cur.w) || []).filter((e) => path.every((x) => x.w !== e.to.w));
      if (level <= 1) es = es.filter((e) => e.pos === 0 || e.pos === cur.g.length - 1);
      if (!es.length) break;
      // vary the place that changes when we can
      const varied = es.filter((e) => e.pos !== poss[poss.length - 1]);
      const e = rng.pick(varied.length && rng.chance(0.8) ? varied : es);
      path.push(e.to); poss.push(e.pos);
    }
    if (!best || path.length > best.length) best = path;
    if (path.length >= len) break;
  }
  return best && best.length >= 3 ? best : null;
}
export function ladderPos(a: RW, b: RW): number { for (let i = 0; i < a.g.length; i++) if (a.g[i] !== b.g[i]) return i; return -1; }

function letterPool(p: ProgressView): string[] { const l = p.graphemes().filter((g) => ['c', 'q', 'x', 'y'].indexOf(g) < 0); return l.length >= 4 ? l : ['k', 'm', 's', 'p', 't', 'b', 'a', 'e', 'i', 'o']; }

export function makeLadderStep(p: ProgressView, ctx: MakeCtx, state: { ladder: RW[] | null; step: number }): RoundItem<LQ> {
  const want = ctx.level <= 1 ? 4 : ctx.level === 2 ? 5 : 6;
  if (!state.ladder || state.step >= state.ladder.length) {
    state.ladder = makeLadder(p, ctx.level, want, ctx.rng) || makeLadder(p, 3, 4, ctx.rng) || makeLadder(p, 3, 3, ctx.rng) || makeLadder(everything(p), 3, 4, ctx.rng);
    state.step = 1;
  }
  const ladder = state.ladder as RW[];
  const step = state.step;
  const prev = ladder[step - 1], next = ladder[step];
  const pos = ladderPos(prev, next);
  const right = next.g[pos];
  const letters = letterPool(p);
  const wrong = ctx.rng.shuffle(letters.filter((g) => sKey(g) !== sKey(right) && sKey(g) !== sKey(prev.g[pos])))
    .filter((g, i, a) => a.findIndex((y) => sKey(y) === sKey(g)) === i).slice(0, ctx.level <= 1 ? 2 : 3);
  const opts = makeOptions(right, wrong, ctx.rng, (x) => x);
  state.step = step + 1;
  return {
    item: 'word:' + next.w, skill: 'spell',
    q: { ladder, step, pos, options: opts.map((o) => ({ key: o.key, right: o.right, text: o.value, say: 'ph/' + o.value })) },
    say: [line(ctx, 'reading.ladder.ask'), 'w/' + next.w],
  };
}

function Rung(p: { w: RW | null; n: number; now: boolean; done: boolean; top: boolean }) {
  return (
    <div class={'rd-rung' + (p.now ? ' is-now' : '') + (p.done ? ' is-done' : '')}>
      <span class="rd-rung-bar" />
      <span class="rd-rung-word rb-read">{p.w ? p.w.w : p.now ? '?' : ''}</span>
    </div>
  );
}

function Ladder(props: GameProps) {
  const state = useRef({ ladder: null as RW[] | null, step: 1 });
  const round = useRound<LQ>({
    gameId: 'reading.ladder', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.ladder.intro'],
    make: (ctx) => makeLadderStep(getProgress(), ctx, state.current),
  });
  const q = round.q;
  const prev = q.ladder[q.step - 1];
  const next = q.ladder[q.step];
  const filled = round.phase === 'success' || round.phase === 'done';
  const L = q.ladder.length;
  const rungs = [];
  for (let i = L - 1; i >= 0; i--) rungs.push(<Rung key={i} w={i < q.step || (i === q.step && filled) ? q.ladder[i] : null} n={i} now={i === q.step && !filled} done={i < q.step} top={i === L - 1} />);
  const hearPrev = (): void => { void audio.play('w/' + prev.w); };
  const hearNext = (): void => { void audio.play('w/' + next.w); };
  const climbY = (L - 1 - q.step) * 1.2;
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Woordladder" theme="rb-bg-reading">
      <div class="rd-lad">
        <div class="rd-lad-ladder" style={{ height: 'calc(var(--u) * ' + (L * 1.2) + ')' }} data-testid="ladder">
          <span class="rd-rail rd-rail-l" /><span class="rd-rail rd-rail-r" />
          <div class="rd-lad-rungs">{rungs}</div>
          <div class="rd-lad-uni" style={{ top: 'calc(var(--u) * ' + climbY + ')' }}><Pic id="eenhoorn" /></div>
        </div>
        <div class="rd-lad-main">
          <div class="rd-lad-row" style={{ fontSize: 'calc(var(--u) * ' + (prev.g.length <= 3 ? 1.3 : prev.g.length === 4 ? 1.12 : 0.95) + ')' }}>
            <button type="button" class="rd-lad-word rb-read" aria-label={prev.w} onClick={hearPrev}>{prev.g.map((g, i) => <span key={i} class={'rd-lad-g' + (i === q.pos ? ' is-change' : '')}>{g}</span>)}</button>
            <svg class="rd-lad-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <button type="button" class="rd-lad-word is-next rb-read" data-testid="next-word" aria-label="Luister naar het nieuwe woord" onClick={hearNext}>
              {next.g.map((g, i) => (i === q.pos ? <span key={i} class={'rd-lad-g is-gap' + (filled ? ' is-filled' : '')}>{filled ? g : '?'}</span> : <span key={i} class="rd-lad-g">{g}</span>))}
              <svg class="rd-lad-ear" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
            </button>
          </div>
          <WordChoices round={round as RoundApi<unknown>} options={q.options} big />
        </div>
      </div>
    </GameFrame>
  );
}

export const ladder: GameDef = {
  id: 'reading.ladder',
  island: 'reading',
  title: 'Woordladder',
  icon: 'ladder',
  levels: 3,
  isOpen: (p) => hasLadder(p),
  itemsFor: (p) => ladderGraph(p, 3).words.map((w) => 'word:' + w.w),
  Component: Ladder,
};
