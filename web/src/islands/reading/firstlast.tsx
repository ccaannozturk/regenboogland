import { audio } from '@/audio';
import { getProgress } from '@/core/progress';
import { makeOptions } from '@/core/variety';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { ChoiceGrid, GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundApi, RoundItem } from '@/ui';
import { altClash, firstGrapheme, firstKey, lastGrapheme, lastKey, line, onResetCache, pictured, related, sKey } from './data';
import type { RW } from './data';
import { Speaker } from './common';
import './reading.css';

/** reading.firstlast: first sound, last sound, which word starts / ends the same, which letter. A hungry monster eats the pictures. */
export type FQ =
  | { form: 'first' | 'last'; g: string; letter?: string; options: ChoiceOption[] }
  | { form: 'same'; pos: 'first' | 'last'; target: RW; options: ChoiceOption[] }
  | { form: 'letter'; pos: 'first' | 'last'; target: RW; options: ChoiceOption[] };

/** Sounds that children confuse: offered together only on the highest level. */
const NEAR: string[][] = [['p', 'b'], ['t', 'd'], ['k', 'g'], ['m', 'n'], ['f', 's'], ['s', 'sch'], ['ie', 'i'], ['oo', 'o'], ['aa', 'a'], ['ee', 'e'], ['uu', 'u'], ['oe', 'u'], ['l', 'r'], ['h', 'j']];
function near(a: string, b: string): boolean { return NEAR.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)); }

const FORMS: Record<number, string[]> = {
  1: ['first'],
  2: ['first', 'last', 'letterfirst'],
  3: ['first', 'last', 'samefirst', 'letterlast', 'letterfirst'],
  4: ['first', 'last', 'samefirst', 'samelast', 'letterlast', 'first', 'last'],
};

let regularCache: RW[] | null = null;
onResetCache(() => { regularCache = null; });
function regular(): RW[] {
  if (!regularCache) regularCache = pictured().filter((w) => !w.irr && !w.sight);
  return regularCache;
}
/** certain first sound / certain last sound */
const hasFirst = (w: RW): boolean => firstGrapheme(w) !== null;
const hasLast = (w: RW): boolean => lastGrapheme(w) !== null;

/** pick n words with different keys, none of them with a key in `forbid`, none clashing with `with`. Level 4 prefers near sounds. */
function pickBy(pool: RW[], n: number, key: (w: RW) => string, forbid: string[], rng: MakeCtx['rng'], level: number, targetKey: string, withWs: RW[]): RW[] {
  const base = rng.shuffle(pool.filter((w) => forbid.indexOf(key(w)) < 0 && withWs.every((t) => !altClash(t, w) && !related(t.w, w.w))));
  const nearFirst = level >= 4 ? base.filter((w) => near(key(w), targetKey)).concat(base.filter((w) => !near(key(w), targetKey))) : base;
  const out: RW[] = [];
  const keys: string[] = [];
  for (const w of nearFirst) {
    if (out.length >= n) break;
    if (keys.indexOf(key(w)) >= 0) continue;
    out.push(w); keys.push(key(w));
  }
  return out;
}

function nOptions(level: number): number { return level <= 1 ? 2 : level <= 3 ? 3 : 4; }

export function makeFirstLast(p: ProgressView, ctx: MakeCtx): RoundItem<FQ> {
  const forms = FORMS[Math.max(1, Math.min(4, ctx.level))];
  const last = ctx.taken.length ? ((ctx.taken[ctx.taken.length - 1].q as FQ).form + ((ctx.taken[ctx.taken.length - 1].q as FQ & { pos?: string }).pos || '')) : '';
  let form = ctx.rng.pick(forms);
  for (let i = 0; i < 3 && form === last; i++) form = ctx.rng.pick(forms);
  const openG = p.graphemes();
  const lettersOpen = openG.length >= 4;
  const item = (pos: string): string => (pos === 'last' ? 'phon:last' : 'phon:first');
  const reg = regular();

  if (form === 'letterfirst' || form === 'letterlast') {
    const pos = form === 'letterfirst' ? 'first' : 'last';
    // only words whose graphemes are open can show their letter as an answer
    const cands = reg.filter((w) => (pos === 'first' ? hasFirst(w) && openG.indexOf(w.g[0]) >= 0 : hasLast(w) && w.g[w.g.length - 1] === lastGrapheme(w) && openG.indexOf(w.g[w.g.length - 1]) >= 0));
    if (lettersOpen && cands.length >= 2) {
      const target = ctx.fresh(cands, 'fl.letter.' + pos, (w) => w.w);
      const g = pos === 'first' ? target.g[0] : target.g[target.g.length - 1];
      const pool = openG.filter((x) => sKey(x) !== sKey(g));
      const wrong = ctx.rng.shuffle(pool).filter((x, i, a) => a.findIndex((y) => sKey(y) === sKey(x)) === i).slice(0, ctx.level >= 4 ? 3 : 2);
      const opts = makeOptions(g, wrong, ctx.rng, (x) => x);
      return { item: item(pos), skill: 'hear', q: { form: 'letter', pos, target, options: opts.map((o) => ({ key: o.key, right: o.right, text: o.value, say: 'ph/' + o.value })) }, say: [line(ctx, 'reading.firstlast.letter' + pos, 2), 'w/' + target.w] };
    }
    form = pos;
  }

  if (form === 'samefirst' || form === 'samelast') {
    const pos = form === 'samefirst' ? 'first' : 'last';
    const key = pos === 'first' ? firstKey : lastKey;
    const ok = pos === 'first' ? hasFirst : hasLast;
    const pool = reg.filter(ok);
    const classes = new Map<string, RW[]>();
    for (const w of pool) { const l = classes.get(key(w)) || []; l.push(w); classes.set(key(w), l); }
    const pairable = pool.filter((w) => (classes.get(key(w)) as RW[]).some((o) => !altClash(w, o) && !related(w.w, o.w)));
    if (pairable.length) {
      const target = ctx.fresh(pairable, 'fl.same.' + pos, (w) => w.w);
      const mates = (classes.get(key(target)) as RW[]).filter((o) => !altClash(target, o) && !related(target.w, o.w));
      const right = ctx.rng.pick(mates);
      const n = nOptions(ctx.level);
      const wrong = pickBy(pool, Math.max(2, n - 1), key, [key(target)], ctx.rng, ctx.level, key(target), [target, right]);
      const opts = makeOptions(right, wrong, ctx.rng, (w) => w.w);
      const options = opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, say: 'w/' + o.value.w }));
      return { item: item(pos), skill: 'hear', q: { form: 'same', pos, target, options }, say: [line(ctx, 'reading.firstlast.same' + pos), 'w/' + target.w] };
    }
    form = pos;
  }

  const pos: 'first' | 'last' = form === 'last' ? 'last' : 'first';
  const key = pos === 'first' ? firstKey : lastKey;
  const ok = pos === 'first' ? hasFirst : hasLast;
  const pool = reg.filter(ok);
  // level 1 prefers the letters she has met
  let cands = pool;
  if (ctx.level <= 1) { const o = pool.filter((w) => openG.indexOf(w.g[0]) >= 0); if (new Set(o.map(firstKey)).size >= 3) cands = o; }
  const right = ctx.fresh(cands, 'fl.' + pos, (w) => w.w);
  const g = (pos === 'first' ? firstGrapheme(right) : lastGrapheme(right)) as string;
  const n = nOptions(ctx.level);
  const wrong = pickBy(pool, n - 1, key, [key(right)], ctx.rng, ctx.level, key(right), [right]);
  const opts = makeOptions(right, wrong, ctx.rng, (w) => w.w);
  const options = opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, say: 'w/' + o.value.w }));
  const letter = pos === 'first' && ctx.level === 1 && openG.indexOf(right.g[0]) >= 0 ? right.g[0] : undefined;
  return { item: item(pos), skill: 'hear', q: { form: pos, g, letter, options }, say: [line(ctx, 'reading.firstlast.' + pos), 'ph/' + g] };
}

function Monster(p: { phase: string }) {
  const chew = p.phase === 'success';
  return (
    <svg viewBox="0 0 200 200" class={'rd-monster' + (chew ? ' is-chew' : '') + (p.phase === 'nudge' || p.phase === 'reveal' ? ' is-think' : '')} aria-hidden="true">
      <ellipse cx="100" cy="186" rx="62" ry="9" fill="#5238d6" opacity=".15" />
      <g class="rd-mon-body">
        <path d="M30 120c0-52 30-86 70-86s70 34 70 86c0 34-22 60-70 60s-70-26-70-60z" fill="#9b7dff" />
        <path d="M44 128c8 30 30 44 56 44s48-14 56-44" fill="#b9a2ff" opacity=".6" />
        <circle cx="62" cy="40" r="9" fill="#ffd23f" /><circle cx="138" cy="40" r="9" fill="#ffd23f" />
        <path d="M66 48l-6-14M134 48l6-14" stroke="#7a5cff" stroke-width="5" stroke-linecap="round" />
        <circle cx="72" cy="82" r="19" fill="#fff" /><circle cx="128" cy="82" r="19" fill="#fff" />
        <circle cx="76" cy="84" r="9" fill="#3a2a6a" class="rd-mon-eye" /><circle cx="124" cy="84" r="9" fill="#3a2a6a" class="rd-mon-eye" />
        <circle cx="79" cy="80" r="3" fill="#fff" /><circle cx="127" cy="80" r="3" fill="#fff" />
        <g class="rd-mon-mouth"><path d="M62 118h76c0 26-16 40-38 40s-38-14-38-40z" fill="#3a2a6a" /><path d="M74 118v10M100 118v12M126 118v10" stroke="#fff" stroke-width="7" stroke-linecap="round" /><ellipse cx="100" cy="150" rx="16" ry="7" fill="#ff6fa8" /></g>
      </g>
    </svg>
  );
}

function FirstLast(props: GameProps) {
  const round = useRound<FQ>({
    gameId: 'reading.firstlast', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.firstlast.intro'],
    make: (ctx) => makeFirstLast(getProgress(), ctx),
  });
  const q = round.q;
  const hear = (): void => { if ('target' in q) void audio.play('w/' + q.target.w); else void audio.play('ph/' + q.g); };
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Eerste en laatste klank" theme="rb-bg-reading">
      <div class="rd-fl">
        <div class="rd-fl-side"><Monster phase={round.phase} /></div>
        <div class="rd-fl-main">
          <div class="rd-fl-ask">
            {'target' in q ? <PictureCard pic={q.target.pic} size={q.options.length >= 4 ? 's' : 'm'} onTap={hear} /> : (q.letter ? <div class="rb-bigletter rd-fl-letter">{q.letter}</div> : null)}
            <Speaker onTap={hear} />
          </div>
          <div class="rd-floaty"><ChoiceGrid round={round as RoundApi<unknown>} options={q.options} colour="purple" size={q.options.length <= 2 ? undefined : q.options.length === 3 ? 'm' : 's'} /></div>
        </div>
      </div>
    </GameFrame>
  );
}

export const firstlast: GameDef = {
  id: 'reading.firstlast',
  island: 'reading',
  title: 'Eerste en laatste klank',
  icon: 'oor',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => ['phon:first', 'phon:last'],
  Component: FirstLast,
};
