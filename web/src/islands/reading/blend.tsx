import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { makeOptions, pickDistractors, strategyForLevel } from '@/core/variety';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { ChoiceGrid, GameFrame, useRound } from '@/ui';
import type { MakeCtx, RoundApi, RoundItem, ChoiceOption } from '@/ui';
import { altClash, blendLevel, line, onResetCache, openView, pictured, readableV, related } from './data';
import type { RW } from './data';
import { useAuto, useLater } from './common';
import './reading.css';

/**
 * reading.blend: slide a finger (or tap) along the letters: each sound is heard, then the word melts together, then the child
 * picks the picture. Levels: 1 CVC, 2 CVC with long vowel (CVVC), 3 CCVC, 4 CVCC, 5 two syllables. Regular words with open graphemes only.
 */
export interface BQ { w: RW; options: ChoiceOption[]; groups: number[] }

interface Blended { w: RW; l: number }
let blendedCache: Blended[] | null = null;
onResetCache(() => { blendedCache = null; });
function blendedOnce(): Blended[] {
  if (!blendedCache) {
    const out: Blended[] = [];
    for (const w of pictured()) { const l = blendLevel(w); if (l > 0) out.push({ w, l }); }
    blendedCache = out;
  }
  return blendedCache;
}
function levelWords(p: ProgressView, level: number): RW[] {
  const v = openView(p);
  const all = blendedOnce().filter((x) => x.l > 0 && readableV(v, x.w));
  const at = (xs: Blended[]): RW[] => xs.map((x) => x.w);
  let l = at(all.filter((x) => x.l === level));
  if (l.length < 4) l = at(all.filter((x) => x.l > 0 && x.l <= level));
  if (l.length < 3) l = at(all);
  if (!l.length) l = blendedOnce().slice(0, 12).map((x) => x.w);
  return l;
}
export function blendable(p: ProgressView): RW[] {
  const v = openView(p);
  return blendedOnce().filter((x) => x.l > 0 && readableV(v, x.w)).map((x) => x.w);
}

/** syllable group index for each grapheme (for a little gap between the pieces of a two-syllable word) */
export function syllableGroups(w: RW): number[] {
  const out: number[] = [];
  let si = 0, acc = 0;
  for (const g of w.g) {
    out.push(si);
    acc += g.length;
    if (w.syl[si] && acc >= w.syl[si].length && si < w.syl.length - 1) { si++; acc = 0; }
  }
  return out;
}

export function makeBlend(p: ProgressView, ctx: MakeCtx): RoundItem<BQ> {
  const pool = levelWords(p, ctx.level);
  const focus = ctx.focus();
  let w: RW | undefined;
  if (focus && focus.indexOf('word:') === 0) w = pool.find((x) => x.w === focus.slice(5));
  if (!w) {
    // every second question new words before due ones, on the others due before new
    const items = pool.map((x) => 'word:' + x.w);
    const due = p.due(items, 'read');
    const un = p.unseen(items, 'read');
    const withIds = (ids: string[]): RW[] => ids.length ? pool.filter((x) => ids.indexOf('word:' + x.w) >= 0) : [];
    const freshFirst = ctx.index % 2 === 1;
    let sub = freshFirst ? withIds(un) : withIds(due);
    if (!sub.length) sub = freshFirst ? withIds(due) : withIds(un);
    if (!sub.length) sub = pool;
    w = ctx.fresh(sub, 'blend.word', (x) => x.w);
  }
  const target = w;
  const n = ctx.level <= 2 ? 3 : 4;
  const strat = ctx.level <= 1 ? strategyForLevel(2, ctx.rng) : strategyForLevel(ctx.level, ctx.rng);
  const wrong = pickDistractors(target, pictured(), n - 1, strat, ctx.rng, { filter: (c) => !altClash(target, c) && !related(c.w, target.w) });
  const opts = makeOptions(target, wrong, ctx.rng, (x) => x.w);
  return {
    item: 'word:' + target.w, skill: 'read',
    q: { w: target, groups: syllableGroups(target), options: opts.map((o) => ({ key: o.key, right: o.right, pic: o.value.pic, say: 'w/' + o.value.w })) },
    say: [line(ctx, 'reading.blend.ask')],
  };
}

const TINT = ['#ffd6e7', '#ffe7c2', '#fff2a8', '#c9f5de', '#cdeeff', '#e3d9ff'];

function BlendBoard(p: { round: RoundApi<BQ>; q: BQ }) {
  const { round, q } = p;
  const g = q.w.g;
  const [heard, setHeard] = useState(0);        // sounds played so far
  const [lit, setLit] = useState(-1);
  const [melted, setMelted] = useState(false);
  const st = useRef({ queue: [] as number[], running: false, heard: 0, down: false, ptrId: null as number | null, last: -1, melted: false });
  const phaseRef = useRef(round.phase);
  phaseRef.current = round.phase;
  const tiles = useRef<(HTMLElement | null)[]>([]);
  const { later, alive } = useLater();

  const melt = async (): Promise<void> => {
    await wait(env.fast ? 4 : 350);
    if (!alive()) return;
    st.current.melted = true;
    setMelted(true);
    audio.fx('whoosh');
    await wait(env.fast ? 4 : 600);
    if (!alive() || phaseRef.current !== 'ask') return;
    if (!env.fast) await audio.playAll(['w/' + q.w.w, line2()]);
  };
  const line2 = (): string => 'v/reading.blend.which' + (1 + (q.w.w.length % 3));
  const run = async (): Promise<void> => {
    const s = st.current;
    if (s.running) return;
    s.running = true;
    while (s.queue.length && alive()) {
      const i = s.queue.shift() as number;
      setLit(i);
      audio.fx('tap');
      if (!env.fast) await audio.play('ph/' + g[i]); else await wait(3);
      if (i + 1 > s.heard) { s.heard = i + 1; setHeard(s.heard); }
    }
    s.running = false;
    setLit(-1);
    if (s.heard >= g.length && alive() && !s.melted) void melt();
  };
  const go = (i: number): void => {
    const s = st.current;
    if (i < 0 || i >= g.length) return;
    if (i < s.heard) { if (s.queue.length === 0 && !s.running) { s.queue.push(i); void run(); } return; } // replay one sound
    const from = s.queue.length ? s.queue[s.queue.length - 1] + 1 : s.heard;
    for (let k = Math.max(from, s.heard); k <= i; k++) s.queue.push(k);
    void run();
  };
  const indexAt = (x: number): number => {
    let idx = 0;
    for (let k = 0; k < tiles.current.length; k++) { const t = tiles.current[k]; if (t && t.getBoundingClientRect().left <= x) idx = k; }
    return idx;
  };
  const stopPtr = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    if (stopPtr.current) { stopPtr.current(); stopPtr.current = null; }
    st.current.down = false;
    st.current.ptrId = null;
  }, []);
  const up = (e: PointerEvent): void => {
    if (e.pointerId !== st.current.ptrId) return;
    st.current.down = false;
    st.current.ptrId = null;
    if (stopPtr.current) { stopPtr.current(); stopPtr.current = null; }
  };
  const down = (e: PointerEvent): void => {
    if (melted || st.current.down) return;
    st.current.down = true;
    st.current.ptrId = e.pointerId;
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const onWinUp = (ev: PointerEvent): void => up(ev);
    const onWinCancel = (ev: PointerEvent): void => up(ev);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    stopPtr.current = () => {
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
    };
    const i = indexAt(e.clientX);
    st.current.last = i;
    go(i);
  };
  const move = (e: PointerEvent): void => {
    const s = st.current;
    if (!s.down || s.ptrId !== e.pointerId || melted) return;
    const i = indexAt(e.clientX);
    if (i > s.last) { s.last = i; go(i); }
  };
  const next = (): void => { const s = st.current; if (!melted) go(s.queue.length ? s.queue[s.queue.length - 1] + 1 : s.heard); };
  const auto = async (): Promise<void> => {
    const row = document.querySelector('.rd-blend-row') as HTMLElement;
    const ts = row.querySelectorAll('.rd-letter');
    const first = ts[0].getBoundingClientRect();
    const y = first.top + first.height / 2;
    const mk = (type: string, x: number): PointerEvent => new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true });
    row.dispatchEvent(mk('pointerdown', first.left + 4));
    for (let k = 1; k < ts.length; k++) { await wait(env.fast ? 4 : 250); row.dispatchEvent(mk('pointermove', ts[k].getBoundingClientRect().left + 6)); }
    row.dispatchEvent(mk('pointerup', first.left));
    for (let t = 0; t < 400; t++) {
      const r = document.querySelector('[data-answer="right"]');
      if (r) { (r as HTMLElement).click(); return; }
      await wait(env.fast ? 8 : 100);
    }
  };
  useAuto(auto);
  void later;
  const mid = (g.length - 1) / 2;
  const gapsBefore = (i: number): number => { let c = 0; for (let k = 1; k <= i; k++) if (q.groups[k] !== q.groups[k - 1]) c++; return c; };
  const totalGaps = gapsBefore(g.length - 1);
  const nextIdx = heard < g.length ? heard : -1;
  const hint = round.phase === 'reveal' && !melted;
  return (
    <div class="rd-blend">
      <div class={'rd-blend-stage n-' + Math.min(g.length, 7) + (melted ? ' is-melt' : '')}>
        <div class="rd-blend-row" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="blend-row">
          <span class="rd-blend-pill" />
          {g.map((x, i) => (
            <span key={i} ref={(el) => { tiles.current[i] = el; }} class={'rd-letter' + (i === lit ? ' is-lit' : '') + (i < heard ? ' is-heard' : '') + (i === nextIdx && !melted ? ' is-next' : '') + (i > 0 && q.groups[i] !== q.groups[i - 1] ? ' is-syl' : '')}
              style={{ background: i < heard || i === lit ? TINT[i % 6] : undefined, '--i': i, '--mid': mid, '--g': gapsBefore(i), '--tg': totalGaps } as Record<string, string | number>}>{x}</span>
          ))}
        </div>
        {!melted ? (
          <button type="button" class={'rb-btn rd-blend-next' + (hint ? ' is-glow' : '')} aria-label="Volgende klank" data-testid="blend-next" onClick={next}>
            <span class="rb-btn-in"><svg viewBox="0 0 24 24" class="rd-ico"><path d="M8 5l9 7-9 7z" fill="#fff" /></svg></span>
          </button>
        ) : null}
      </div>
      <div class={'rd-blend-opts' + (melted ? ' is-in' : '')}>
        {melted ? <ChoiceGrid round={round as RoundApi<unknown>} options={q.options} /> : null}
      </div>
    </div>
  );
}

function Blend(props: GameProps) {
  const round = useRound<BQ>({
    gameId: 'reading.blend', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/reading.blend.intro'],
    make: (ctx) => makeBlend(getProgress(), ctx),
  });
  return (
    <GameFrame round={round as RoundApi<unknown>} title="Plakken" theme="rb-bg-reading">
      <BlendBoard round={round} q={round.q} />
    </GameFrame>
  );
}

export const blend: GameDef = {
  id: 'reading.blend',
  island: 'reading',
  title: 'Klanken plakken',
  icon: 'slak',
  levels: 5,
  isOpen: (p) => blendable(p).length >= 4,
  itemsFor: (p) => blendable(p).map((w) => 'word:' + w.w),
  Component: Blend,
};
