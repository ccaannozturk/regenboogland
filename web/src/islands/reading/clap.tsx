import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { haptic } from '@/native/bridge';
import { makeOptions } from '@/core/variety';
import type { GameDef, GameProps } from '@/core/types';
import { ChoiceGrid, GameFrame, PictureCard, useRound } from '@/ui';
import type { ChoiceOption, MakeCtx, RoundApi, RoundItem } from '@/ui';
import { line, onResetCache, pictured } from './data';
import type { RW } from './data';
import { Speaker, tapEl, useAuto, useLater } from './common';
import './reading.css';

/** reading.clap: clap the syllables on a drum (tap once per syllable), later choose the number. */
export type CQ = { form: 'clap'; w: RW } | { form: 'count'; w: RW; options: ChoiceOption[] };

const wordCaches = new Map<number, RW[]>();
onResetCache(() => { wordCaches.clear(); });
function wordsFor(level: number): RW[] {
  const hit = wordCaches.get(level);
  if (hit) return hit;
  const max = level <= 1 ? 2 : level === 2 ? 3 : 4;
  const list = pictured().filter((w) => w.syl.length >= 1 && w.syl.length <= max && !/[ -]/.test(w.w));
  wordCaches.set(level, list);
  return list;
}

export function makeClap(ctx: MakeCtx): RoundItem<CQ> {
  const all = wordsFor(ctx.level);
  // spread over the syllable counts so that "1" is not always the answer
  const want = ctx.fresh(ctx.level <= 1 ? [1, 2, 2] : ctx.level === 2 ? [1, 2, 3, 2] : [2, 3, 3, 4, 1], 'clap.n' + ctx.index, (n) => String(n));
  const pool = all.filter((w) => w.syl.length === want);
  const w = ctx.fresh(pool.length ? pool : all, 'clap.word', (x) => x.w);
  const count = ctx.level >= 3 || (ctx.level === 2 && ctx.rng.chance(0.35));
  const item = 'phon:syllable';
  if (count) {
    const n = w.syl.length;
    const nums = [n];
    for (const d of ctx.rng.shuffle([-1, 1, 2, -2])) { const m = n + d; if (m >= 1 && m <= 5 && nums.length < 3) nums.push(m); }
    const opts = makeOptions(n, nums.slice(1), ctx.rng, (x) => String(x));
    const options: ChoiceOption[] = opts.map((o) => ({ key: o.key, right: o.right, text: String(o.value), say: 'n/' + o.value }));
    return { item, skill: 'hear', q: { form: 'count', w, options }, say: [line(ctx, 'reading.clap.count'), 'w/' + w.w] };
  }
  return { item, skill: 'hear', q: { form: 'clap', w }, say: [line(ctx, 'reading.clap.ask'), 'w/' + w.w] };
}

function DrumArt() {
  return (
    <svg viewBox="0 0 220 200" class="rd-drum-art" aria-hidden="true">
      <ellipse cx="110" cy="164" rx="88" ry="22" fill="#c93c78" />
      <path d="M22 78h176v86c0 12-39 22-88 22s-88-10-88-22z" fill="#ff6fa8" />
      <clipPath id="drumBody"><path d="M22 78h176v86c0 12-39 22-88 22s-88-10-88-22z" /></clipPath>
      <polyline clip-path="url(#drumBody)" points="22,80 44,176 66,80 88,176 110,80 132,176 154,80 176,176 198,80" fill="none" stroke="#ffd23f" stroke-width="7" stroke-linejoin="round" opacity=".9" />
      <ellipse cx="110" cy="78" rx="88" ry="26" fill="#fffdf8" stroke="#d9c8f7" stroke-width="5" />
      <ellipse cx="110" cy="78" rx="70" ry="19" fill="#f4eeff" />
      <g class="rd-stick rd-stick-l"><rect x="50" y="6" width="9" height="62" rx="4.5" fill="#d9a066" transform="rotate(-22 54 68)" /><circle cx="62" cy="10" r="9" fill="#ffd23f" /></g>
      <g class="rd-stick rd-stick-r"><rect x="160" y="6" width="9" height="62" rx="4.5" fill="#d9a066" transform="rotate(22 164 68)" /><circle cx="156" cy="10" r="9" fill="#ffd23f" /></g>
    </svg>
  );
}

const BEAD = ['#ff6fa8', '#ff9a3c', '#ffd23f', '#3ed598', '#35b8ff'];

function Beads(p: { n: number; lit: number }) {
  const out = [];
  for (let i = 0; i < Math.max(p.n, 1); i++) out.push(<span key={i} class={'rd-bead' + (i < p.lit ? ' is-on' : '')} style={{ background: i < p.lit ? BEAD[i % 5] : undefined }} />);
  return <div class="rd-beads" aria-hidden="true">{out}</div>;
}

function Clap(p: { round: RoundApi<CQ>; q: Extract<CQ, { form: 'clap' }> }) {
  const { round, q } = p;
  const need = q.w.syl.length;
  const [n, setN] = useState(0);
  const [hit, setHit] = useState(0);
  const [demo, setDemo] = useState(-1);
  const busy = useRef(false);
  const { alive } = useLater();
  const tap = (): void => {
    if (busy.current || round.locked) return;
    setN((x) => (x >= 9 ? x : x + 1)); setHit((h) => h + 1);
    audio.fx('pop'); haptic(10);
  };
  /** the app claps the word in pieces and counts it */
  const showWord = async (): Promise<void> => {
    busy.current = true;
    for (let i = 0; i < need; i++) {
      if (!alive()) return;
      setDemo(i); setHit((h) => h + 1);
      audio.fx('pop');
      await wait(env.fast ? 4 : 420);
    }
    setDemo(-1);
    if (alive() && !env.fast) await audio.play('w/' + q.w.w);
    busy.current = false;
  };
  const done = async (): Promise<void> => {
    if (busy.current || round.locked || n === 0) return;
    if (n === need) {
      busy.current = true;
      for (let i = 0; i < need; i++) {
        if (!alive()) return;
        setDemo(i);
        if (!env.fast) await audio.play('n/' + (i + 1));
      }
      setDemo(-1);
      if (!alive()) return;
      busy.current = false;
      round.answer(true, undefined, env.fast ? undefined : 'w/' + q.w.w);
    } else {
      setN(0);
      busy.current = true;
      await wait(250);
      await showWord();
      if (!alive()) return;
      round.answer(false);
    }
  };
  const reset = (): void => { if (!busy.current && !round.locked) setN(0); };
  const auto = async (): Promise<void> => {
    const d = document.querySelector('.rd-drum') as Element;
    for (let i = 0; i < need; i++) { tapEl(d); await wait(env.fast ? 6 : 350); }
    const k = document.querySelector('.rd-clap-done') as Element;
    tapEl(k);
    await wait(env.fast ? 20 : 600);
  };
  useAuto(auto);
  const lit = demo >= 0 ? demo + 1 : n;
  const glowDrum = round.phase === 'reveal' && n < need;
  const glowDone = round.phase === 'reveal' && n === need;
  return (
    <div class="rd-clap">
      <div class="rd-clap-pic"><PictureCard pic={q.w.pic} size="l" onTap={() => { void audio.play('w/' + q.w.w); }} /><Speaker onTap={() => { void audio.play('w/' + q.w.w); }} /></div>
      <div class="rd-clap-stage">
        <button type="button" class={'rd-drum' + (hit % 2 ? ' is-hit-a' : ' is-hit-b') + (glowDrum ? ' is-glow' : '')} aria-label="Trommel" data-testid="drum" onPointerDown={tap}><DrumArt /></button>
        <Beads n={Math.max(need, n)} lit={lit} />
      </div>
      <div class="rd-clap-btns">
        <button type="button" class="rb-icon-btn rd-undo" aria-label="Opnieuw" onClick={reset}>
          <svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <button type="button" class={'rb-btn rb-btn-green rd-clap-done' + (glowDone ? ' is-glow' : '')} aria-label="Klaar" disabled={n === 0} onClick={() => { void done(); }}>
          <span class="rb-btn-in"><svg viewBox="0 0 24 24" class="rd-ico"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
        </button>
      </div>
    </div>
  );
}

function Clapper(props: GameProps) {
  const round = useRound<CQ>({
    gameId: 'reading.clap', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.clap.intro'],
    make: (ctx) => makeClap(ctx),
  });
  const q = round.q;
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Klappen" theme="rb-bg-reading">
      {q.form === 'clap' ? <Clap round={round} q={q} /> : (
        <div class="rd-clap-count">
          <div class="rd-target"><PictureCard pic={q.w.pic} size="l" onTap={() => { void audio.play('w/' + q.w.w); }} /><Speaker onTap={() => { void audio.play('w/' + q.w.w); }} /></div>
          <ChoiceGrid round={round as RoundApi<unknown>} options={q.options} colour="orange" size="m" />
        </div>
      )}
    </GameFrame>
  );
}

export const clap: GameDef = {
  id: 'reading.clap',
  island: 'reading',
  title: 'Klappen',
  icon: 'trommel',
  levels: 3,
  isOpen: () => true,
  itemsFor: () => ['phon:syllable'],
  Component: Clapper,
};
