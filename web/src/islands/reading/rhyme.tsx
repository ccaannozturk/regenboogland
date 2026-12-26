import { useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { conflicts, makeOptions, pickDistractors, strategyForLevel } from '@/core/variety';
import type { GameDef, GameProps } from '@/core/types';
import { ChoiceGrid, GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundApi, RoundItem } from '@/ui';
import { altClash, line, onResetCache, pictured, related, rhymeClasses, rhymeKey, rhymes } from './data';
import type { RW } from './data';
import { Speaker, tapEl, useAuto, useLater } from './common';
import './reading.css';

/** reading.rhyme: which picture rhymes (by sound), do they rhyme yes/no, rhyme pairs, rhyme chain. All by ear, no reading needed. */
export type RQ =
  | { form: 'pick'; target: RW; options: ChoiceOption[] }
  | { form: 'yesno'; a: RW; b: RW; yes: boolean }
  | { form: 'pairs'; cards: { key: string; w: RW; pair: number }[] }
  | { form: 'chain'; start: RW; need: number; opts: { key: string; w: RW; ok: boolean }[] };

const FORMS: Record<number, string[]> = {
  1: ['pick'],
  2: ['pick', 'pick', 'yesno'],
  3: ['pick', 'yesno', 'pairs', 'chain'],
  4: ['pick', 'yesno', 'pairs', 'chain', 'chain'],
};

function pool(): RW[] { return pictured(); }
const okAgainst = (...ws: RW[]) => (c: RW): boolean => ws.every((w) => rhymeKey(c) !== rhymeKey(w) && !altClash(w, c) && !related(c.w, w.w) && !conflicts(w, c));

let rhymersCache: RW[] | null = null;
let chainStartsCache: RW[] | null = null;
onResetCache(() => { rhymersCache = null; chainStartsCache = null; });
/** Words that have at least one rhyming partner. */
function rhymers(): RW[] {
  if (!rhymersCache) {
    const out: RW[] = [];
    rhymeClasses().forEach((l) => { for (const a of l) if (l.some((b) => rhymes(a, b))) out.push(a); });
    rhymersCache = out;
  }
  return rhymersCache;
}
export function partnersOf(a: RW): RW[] {
  const l = rhymeClasses().get(a.rhyme || '') || [];
  return l.filter((b) => rhymes(a, b));
}

function buildPick(ctx: MakeCtx): RQ {
  const target = ctx.fresh(rhymers(), 'rhyme.target', (w) => w.w);
  const right = ctx.rng.pick(partnersOf(target));
  const n = ctx.level <= 1 ? 2 : ctx.level === 2 ? 3 : 4;
  const strat = ctx.level >= 3 ? 'sound' : strategyForLevel(ctx.level, ctx.rng);
  const wrong = pickDistractors(target, pool(), n - 1, strat, ctx.rng, { filter: okAgainst(target, right) });
  const opts = makeOptions(right, wrong, ctx.rng, (w) => w.w);
  return { form: 'pick', target, options: opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, say: 'w/' + o.value.w })) };
}

function buildYesNo(ctx: MakeCtx): RQ {
  const yes = ctx.rng.chance(0.5);
  const a = ctx.fresh(rhymers(), 'rhyme.yn', (w) => w.w);
  if (yes) return { form: 'yesno', a, b: ctx.rng.pick(partnersOf(a)), yes: true };
  const strat = ctx.level >= 3 ? 'sound' : 'random';
  const b = pickDistractors(a, pool(), 1, strat, ctx.rng, { filter: okAgainst(a) })[0];
  return { form: 'yesno', a, b, yes: false };
}

function buildPairs(ctx: MakeCtx): RQ | null {
  for (let tries = 0; tries < 30; tries++) {
    const firsts = ctx.rng.shuffle(rhymers());
    const chosen: { a: RW; b: RW }[] = [];
    for (const a of firsts) {
      if (chosen.length >= 3) break;
      const b = ctx.rng.pick(partnersOf(a));
      const all = chosen.reduce<RW[]>((s, x) => s.concat([x.a, x.b]), []);
      if (all.every((x) => okAgainst(a, b)(x))) chosen.push({ a, b });
    }
    if (chosen.length < 3) continue;
    const cards = ctx.rng.shuffle(chosen.reduce<{ key: string; w: RW; pair: number }[]>((s, x, i) => s.concat([{ key: x.a.w, w: x.a, pair: i }, { key: x.b.w, w: x.b, pair: i }]), []));
    cards.forEach((c, i) => { c.key = c.w.w + i; });
    return { form: 'pairs', cards };
  }
  return null;
}

function buildChain(ctx: MakeCtx): RQ | null {
  if (!chainStartsCache) {
    const s: RW[] = [];
    rhymeClasses().forEach((l) => { for (const a of l) if (partnersOf(a).length >= 3) s.push(a); });
    chainStartsCache = s;
  }
  const starts = chainStartsCache;
  if (!starts.length) return null;
  for (let tries = 0; tries < 20; tries++) {
    const start = ctx.fresh(starts, 'rhyme.chain', (w) => w.w);
    const mates: RW[] = [];
    for (const b of ctx.rng.shuffle(partnersOf(start))) if (mates.length < 3 && mates.every((m) => !(m.w.endsWith(b.w) || b.w.endsWith(m.w)))) mates.push(b);
    if (mates.length < 3) continue;
    const wrong = pickDistractors(start, pool(), 2, ctx.level >= 4 ? 'sound' : 'random', ctx.rng, { filter: okAgainst(start, ...mates) });
    if (wrong.length < 2) continue;
    const opts = ctx.rng.shuffle([...mates.map((w) => ({ w, ok: true })), ...wrong.map((w) => ({ w, ok: false }))]).map((o, i) => ({ key: o.w.w + i, w: o.w, ok: o.ok }));
    return { form: 'chain', start, need: 3, opts };
  }
  return null;
}

/** One question. Exported for the unit tests. */
export function makeRhyme(ctx: MakeCtx): RoundItem<RQ> {
  const forms = FORMS[Math.max(1, Math.min(4, ctx.level))];
  const last = ctx.taken.length ? (ctx.taken[ctx.taken.length - 1].q as RQ).form : '';
  const others = forms.filter((f) => f !== last);
  const form = ctx.rng.pick(others.length ? others : forms);
  let q: RQ | null = null;
  if (form === 'yesno') q = buildYesNo(ctx);
  else if (form === 'pairs') q = buildPairs(ctx);
  else if (form === 'chain') q = buildChain(ctx);
  if (!q) q = buildPick(ctx);
  const item = 'phon:rhyme';
  if (q.form === 'pick') return { item, skill: 'hear', q, say: [line(ctx, 'reading.rhyme.ask'), 'w/' + q.target.w] };
  if (q.form === 'yesno') return { item, skill: 'hear', q, say: [line(ctx, 'reading.rhyme.yn'), 'w/' + q.a.w, 'w/' + q.b.w] };
  if (q.form === 'pairs') return { item, skill: 'hear', q, say: [line(ctx, 'reading.rhyme.pairs')] };
  return { item, skill: 'hear', q, say: [line(ctx, 'reading.rhyme.chain'), 'w/' + q.start.w] };
}

/* ------------------------------------------------------------------ views */
function Note() {
  return <svg class="rd-note" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /><circle cx="6.5" cy="18" r="2.8" fill="currentColor" /><circle cx="17.5" cy="16" r="2.8" fill="currentColor" /></svg>;
}

function YesNo(p: { round: RoundApi<RQ>; q: Extract<RQ, { form: 'yesno' }> }) {
  const { round, q } = p;
  const hear = (w: RW): void => { void audio.play('w/' + w.w); };
  const judge = (yes: boolean): void => { if (round.locked) return; round.answer(yes === q.yes, yes ? 'yes' : 'no'); };
  const st = (yes: boolean): string => (round.glowing(yes ? 'yes' : 'no') ? 'is-glow' : round.wrongKeys.indexOf(yes ? 'yes' : 'no') >= 0 ? 'is-dim' : '');
  round.setRightKey(q.yes ? 'yes' : 'no');
  return (
    <div class="rd-yn">
      <div class="rd-yn-pics">
        <PictureCard pic={q.a.pic} size="l" onTap={() => hear(q.a)} />
        <div class="rd-yn-note"><Note /></div>
        <PictureCard pic={q.b.pic} size="l" onTap={() => hear(q.b)} />
      </div>
      <div class="rd-yn-btns">
        <button type="button" class={'rd-yn-btn rd-yes ' + st(true)} data-answer={q.yes ? 'right' : 'wrong'} aria-label="Ja, ze rijmen" onClick={() => judge(true)}>
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <button type="button" class={'rd-yn-btn rd-no ' + st(false)} data-answer={q.yes ? 'wrong' : 'right'} aria-label="Nee, ze rijmen niet" onClick={() => judge(false)}>
          <svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}

function Pairs(p: { round: RoundApi<RQ>; q: Extract<RQ, { form: 'pairs' }> }) {
  const { round, q } = p;
  const [sel, setSel] = useState<string | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [shake, setShake] = useState<string[]>([]);
  const { later } = useLater();
  const doneRef = done;
  const tap = (key: string): void => {
    if (round.locked) return;
    const c = q.cards.find((x) => x.key === key);
    if (!c || doneRef.indexOf(c.pair) >= 0 || key === sel) return;
    if (sel === null) { void audio.play('w/' + c.w.w); setSel(key); return; }
    const first = q.cards.find((x) => x.key === sel) as { pair: number };
    if (first.pair === c.pair) {
      void audio.play('w/' + c.w.w);
      const nd = done.concat([c.pair]);
      setDone(nd); setSel(null);
      audio.fx('pop');
      if (nd.length >= q.cards.length / 2) later(() => { round.answer(true); }, 350);
    } else {
      setShake([sel, key]); setSel(null);
      later(() => setShake([]), 450);
      round.answer(false, undefined, 'w/' + c.w.w);
    }
  };
  const hint = round.phase === 'reveal' ? q.cards.find((c) => done.indexOf(c.pair) < 0) : undefined;
  const tapAll = async (): Promise<void> => {
    for (let k = 0; k < q.cards.length / 2; k++) {
      const el = document.querySelectorAll('[data-pair="' + k + '"] button:not([disabled])');
      for (let i = 0; i < el.length; i++) { tapEl(el[i]); await wait(env.fast ? 4 : 400); }
    }
  };
  useAuto(tapAll);
  return (
    <div class="rd-pairs">
      {q.cards.map((c) => {
        const isDone = done.indexOf(c.pair) >= 0;
        const glow = hint && hint.pair === c.pair && !isDone;
        return (
          <span key={c.key} class="rd-opt" data-pair={isDone ? 'done' : c.pair}>
            <PictureCard pic={c.w.pic} size="m" disabled={isDone} state={glow ? 'glow' : isDone ? 'right' : 'idle'}
              class={'rd-pair' + (sel === c.key ? ' is-sel' : '') + (shake.indexOf(c.key) >= 0 ? ' is-shake' : '') + (isDone ? ' is-done' : '')}
              onTap={() => tap(c.key)} />
          </span>
        );
      })}
    </div>
  );
}

function Chain(p: { round: RoundApi<RQ>; q: Extract<RQ, { form: 'chain' }> }) {
  const { round, q } = p;
  const [placed, setPlaced] = useState<string[]>([]);
  const { later } = useLater();
  const pick = (o: { key: string; w: RW; ok: boolean }): void => {
    if (round.locked || placed.indexOf(o.key) >= 0) return;
    if (!o.ok) { round.answer(false, o.key, 'w/' + o.w.w); return; }
    void audio.play('w/' + o.w.w);
    const np = placed.concat([o.key]);
    setPlaced(np);
    audio.fx('pop');
    if (np.length >= q.need) later(() => { round.answer(true); }, 450);
  };
  const next = round.phase === 'reveal' ? q.opts.find((o) => o.ok && placed.indexOf(o.key) < 0) : undefined;
  const auto = async (): Promise<void> => {
    for (let k = 0; k < q.need; k++) {
      const el = document.querySelector('[data-chain="right"] button:not([disabled])');
      if (el) tapEl(el);
      await wait(env.fast ? 6 : 500);
    }
  };
  useAuto(auto);
  const slots: (RW | null)[] = [q.start];
  for (let i = 0; i < q.need; i++) { const k = placed[i]; slots.push(k ? (q.opts.find((o) => o.key === k) as { w: RW }).w : null); }
  return (
    <div class="rd-chain">
      <div class="rd-chain-row">
        {slots.map((w, i) => (
          <div key={i} class={'rd-chain-slot' + (w ? ' is-full' : '') + (i === 0 ? ' is-start' : '')}>
            {w ? <div class="rd-chain-in"><PictureCard pic={w.pic} size="s" onTap={() => { void audio.play('w/' + w.w); }} /></div> : <span class="rd-chain-q">?</span>}
            {i < q.need ? <span class="rd-chain-link" /> : null}
          </div>
        ))}
      </div>
      <div class="rd-chain-opts">
        {q.opts.map((o) => {
          const used = placed.indexOf(o.key) >= 0;
          const wrong = round.wrongKeys.indexOf(o.key) >= 0;
          return (
            <span key={o.key} class="rd-opt" data-chain={o.ok && !used ? 'right' : 'x'}>
              <PictureCard pic={o.w.pic} size="s" disabled={used} answer={o.ok ? 'right' : 'wrong'} state={next && next.key === o.key ? 'glow' : wrong ? 'dim' : 'idle'}
                class={used ? 'rd-gone' : ''} onTap={() => pick(o)} />
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Rhyme(props: GameProps) {
  const round = useRound<RQ>({
    gameId: 'reading.rhyme', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.rhyme.intro'],
    make: (ctx) => makeRhyme(ctx),
  });
  const q = round.q;
  const hearTarget = (): void => { if (q.form === 'pick') void audio.play('w/' + q.target.w); };
  return (
    <GameFrame round={round} title="Rijmen" theme="rb-bg-reading">
      {q.form === 'pick' ? (
        <div class="rd-rhyme-pick">
          <div class="rd-target"><PictureCard pic={q.target.pic} size="l" onTap={hearTarget} /><Speaker onTap={hearTarget} /></div>
          <ChoiceGrid round={round as RoundApi<unknown>} options={q.options} />
        </div>
      ) : null}
      {q.form === 'yesno' ? <YesNo round={round} q={q} /> : null}
      {q.form === 'pairs' ? <Pairs round={round} q={q} /> : null}
      {q.form === 'chain' ? <Chain round={round} q={q} /> : null}
    </GameFrame>
  );
}

export const rhyme: GameDef = {
  id: 'reading.rhyme',
  island: 'reading',
  title: 'Rijmen',
  icon: 'trompet',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => ['phon:rhyme'],
  Component: Rhyme,
};
