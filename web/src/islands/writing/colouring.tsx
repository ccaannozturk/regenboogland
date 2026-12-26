import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { Rng } from '@/core/rng';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import { soundKey } from '@/core/variety';
import { GameFrame, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { line, useAuto } from './common';
import { singleLetters } from './hear';
import { areasOf, PICTURES, roomForLabel } from './pictures';
import type { Picture } from './pictures';

export type Mode = 'letter' | 'capital' | 'numeral' | 'dots';
export interface Page { idx: number; pic: Picture; labels: string[]; order: number[]; asked: number; filled: boolean[]; mode: Mode }
interface CQ { page: Page; colour: number }

export const modeFor = (level: number): Mode => (level <= 1 ? 'letter' : level === 2 ? 'capital' : level === 3 ? 'numeral' : 'dots');

/** four labels for one page: letters (distinct sounds) or numbers */
export function pickLabels(p: ProgressView, mode: Mode, rng: Rng, fresh: <T>(c: readonly T[], f: string, id: (t: T) => string) => T): string[] {
  if (mode === 'numeral' || mode === 'dots') {
    const max = mode === 'numeral' ? 5 : 10;
    const out: string[] = [];
    const all = Array.from({ length: max }, (_, i) => String(i + 1));
    while (out.length < 4) { const n = fresh(all.filter((x) => out.indexOf(x) < 0), 'colour.num', (x) => x); out.push(n); }
    return out;
  }
  const rawPool: string[] = [];
  for (const g of p.graphemes().concat(singleLetters(p))) if (rawPool.indexOf(g) < 0) rawPool.push(g);
  const pool = rawPool.length >= 4 ? rawPool : ['i', 'k', 'm', 's'];
  const out: string[] = [];
  const due = p.due(pool.map(grItem), 'hear').map((x) => x.slice(3));
  const nonDue = pool.filter((g) => due.indexOf(g) < 0);
  let dueCount = 0;
  for (let guard = 0; out.length < 4 && guard < 40; guard++) {
    const wantDue = guard < 8 && dueCount < 2 && due.length > 0;
    const src = wantDue ? due : nonDue.length > 0 ? nonDue : pool;
    const cands = src.filter((g) => out.indexOf(g) < 0 && out.every((o) => soundKey(o) !== soundKey(g)));
    if (!cands.length) continue;
    const picked = fresh(cands, 'colour.letter', (x) => x);
    out.push(picked);
    if (due.indexOf(picked) >= 0) dueCount++;
  }
  for (const g of pool) { if (out.length >= 4) break; if (out.indexOf(g) < 0 && out.every((o) => soundKey(o) !== soundKey(g))) out.push(g); }
  return out.slice(0, 4);
}

export function makePage(idx: number, p: ProgressView, mode: Mode, rng: Rng, rounds: number, fresh: <T>(c: readonly T[], f: string, id: (t: T) => string) => T): Page {
  const pic = fresh(PICTURES, 'colour.pic', (x) => x.id);
  const labels = pickLabels(p, mode, rng, fresh);
  const order = rng.shuffle([0, 1, 2, 3]);
  const asked = Math.max(1, Math.min(4, rounds - idx * 4));
  return { idx, pic, labels, order, asked, filled: pic.shapes.map(() => false), mode };
}

const labelOf = (page: Page, c: number): string => page.labels[c];
export const shown = (mode: Mode, label: string): string => (mode === 'capital' ? label.toUpperCase() : label);
const DOTS: Record<number, number[][]> = {
  1: [[0, 0]], 2: [[-1, 0], [1, 0]], 3: [[-1.2, 0.8], [0, -0.9], [1.2, 0.8]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]], 7: [[-1, -1], [0, -1], [1, -1], [0, 0], [-1, 1], [0, 1], [1, 1]], 8: [[-1.2, -1], [-0.4, -1], [0.4, -1], [1.2, -1], [-1.2, 1], [-0.4, 1], [0.4, 1], [1.2, 1]],
  9: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]], 10: [[-1.2, -1], [-0.4, -1], [0.4, -1], [1.2, -1], [-1.2, 0], [1.2, 0], [-1.2, 1], [-0.4, 1], [0.4, 1], [1.2, 1]],
};

function Label(p: { mode: Mode; label: string; x: number; y: number }) {
  if (p.mode === 'dots') {
    const pts = DOTS[Number(p.label)] || [];
    return <g pointer-events="none">{pts.map((d, i) => <circle key={i} cx={p.x + d[0] * 6.2} cy={p.y + d[1] * 6.2} r={2.7} fill="#3a2a6a" />)}</g>;
  }
  return <text x={p.x} y={p.y + 6} text-anchor="middle" font-size={p.label.length > 1 ? 15 : 19} font-weight="700" fill="#3a2a6a" font-family="Andika, sans-serif" pointer-events="none">{shown(p.mode, p.label)}</text>;
}

function Board(props: { q: CQ; round: RoundApi<CQ>; autoRef: { current: (() => Promise<void>) | null } }) {
  const { q, round } = props;
  const page = q.page;
  const areas = areasOf(page.pic);
  const asked = page.order.slice(0, page.asked);
  const [sel, setSel] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [shake, setShake] = useState(-1);
  const selRef = useRef<number | null>(null);
  const els = useRef<Record<string, Element | null>>({});
  const doneRef = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const cur = q.colour;
  round.setRightKey(sel === null ? 'pot' + cur : 'area');

  const finishPage = async (): Promise<void> => {
    // the hidden picture appears: every remaining area is coloured in
    page.pic.shapes.forEach((s, i) => { if (s.c >= 0) page.filled[i] = true; });
    page.asked = -1;
    tick((n) => n + 1);
    await wait(450);
  };
  const tapPot = (c: number): void => {
    if (round.locked || doneRef.current) return;
    const potSay = page.mode === 'numeral' || page.mode === 'dots' ? 'n/' + page.labels[c] : 'ph/' + page.labels[c];
    if (c === cur) { void audio.play(potSay); selRef.current = c; setSel(c); } else round.answer(false, 'pot' + c, potSay);
  };
  const tapArea = (i: number, c: number): void => {
    if (round.locked || doneRef.current || page.filled[i]) return;
    if (selRef.current === null) { round.replay(); return; }
    if (c !== cur) { setShake(i); round.answer(false, 'area' + i); return; }
    page.filled[i] = true;
    void audio.fx('pop');
    tick((n) => n + 1);
    const left = areas.filter((a) => a.c === cur && !page.filled[a.i]).length;
    if (left === 0) {
      doneRef.current = true;
      void (async () => {
        const lastOfPage = asked.indexOf(cur) === asked.length - 1;
        if (lastOfPage) await finishPage();
        if (!alive.current) return;
        round.answer(true, undefined, lastOfPage ? 'w/' + page.pic.word : undefined);
      })();
    }
  };

  props.autoRef.current = async () => {
    const potEl = els.current['pot' + cur] as HTMLElement | null;
    if (potEl && selRef.current === null) { potEl.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await wait(30); }
    for (const a of areas) {
      if (a.c !== cur || page.filled[a.i]) continue;
      const el = els.current['area' + a.i] as Element | null;
      if (el) { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await wait(30); }
    }
  };

  const fillOf = (a: { i: number; c: number }): string => (page.filled[a.i] ? page.pic.palette[a.c] : '#f6f2ff');
  const mk = (a: ReturnType<typeof areasOf>[number]) => {
    const s = a.shape;
    const common = {
      key: a.i, ref: (el: Element | null) => { els.current['area' + a.i] = el; },
      fill: fillOf(a), stroke: '#6c5d9b', 'stroke-width': 2, 'stroke-linejoin': 'round' as const,
      class: 'wr-area' + (page.filled[a.i] ? ' is-filled' : '') + (shake === a.i ? ' is-shake' : '') + (round.glowing('area') && a.c === cur && !page.filled[a.i] ? ' is-glow' : ''),
      onClick: () => tapArea(a.i, a.c),
      'data-area': a.c === cur ? 'right' : 'wrong',
    };
    if (s.t === 'c') return <circle {...common} cx={s.x} cy={s.y} r={s.r} />;
    if (s.t === 'e') return <ellipse {...common} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} />;
    if (s.t === 'r') return <rect {...common} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx || 0} />;
    if (s.t === 'p') return <polygon {...common} points={s.pts.map((p) => p.join(',')).join(' ')} />;
    return <path {...common} d={s.d} />;
  };
  const fixed = page.pic.shapes.filter((s) => s.c < 0);
  const showLabel = (a: ReturnType<typeof areasOf>[number]): boolean => asked.indexOf(a.c) >= 0 && !page.filled[a.i] && roomForLabel(a);

  return (
    <div class="wr-colour">
      <div class="wr-colour-pic">
        <svg viewBox="0 0 200 200" class="wr-svg" data-testid="picture">
          {areas.map(mk)}
          {fixed.map((s, i) => {
            if (s.t === 'c') return <circle key={'f' + i} cx={s.x} cy={s.y} r={s.r} fill="#3a2a6a" pointer-events="none" />;
            if (s.t === 'e') return <ellipse key={'f' + i} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill="#7a4a1a" pointer-events="none" />;
            if (s.t === 'r') return <rect key={'f' + i} x={s.x} y={s.y} width={s.w} height={s.h} fill="#7a4a1a" pointer-events="none" />;
            if (s.t === 'p') return <polygon key={'f' + i} points={s.pts.map((p) => p.join(',')).join(' ')} fill="#c0392b" pointer-events="none" />;
            return null;
          })}
          {areas.filter(showLabel).map((a) => <Label key={'l' + a.i} mode={page.mode} label={labelOf(page, a.c)} x={a.lx} y={a.ly} />)}
        </svg>
      </div>
      <div class="wr-pots">
        {asked.concat([0, 1, 2, 3].filter((c) => asked.indexOf(c) < 0)).sort((a, b) => a - b).map((c) => (
          <button type="button" key={c} class={'wr-pot' + (sel === c ? ' is-sel' : '') + (round.glowing('pot' + c) ? ' is-glow' : '')} style={{ background: page.pic.palette[c] }}
            data-answer={c === cur ? 'right' : 'wrong'} ref={(el) => { els.current['pot' + c] = el; }} onClick={() => tapPot(c)}>
            {page.mode === 'dots' ? <span class="wr-pot-n">{page.labels[c]}</span> : <span class="wr-pot-t">{page.labels[c]}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Colouring(props: GameProps) {
  const p = getProgress();
  const pages = useRef<Page[]>([]);
  const autoRef = useRef<(() => Promise<void>) | null>(null);
  const mode = modeFor(props.level);
  const round = useRound<CQ>({
    gameId: 'writing.colouring', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      const pi = Math.floor(ctx.index / 4);
      if (!pages.current[pi]) pages.current[pi] = makePage(pi, p, mode, ctx.rng, props.rounds, ctx.fresh);
      const page = pages.current[pi];
      const colour = page.order[ctx.index % 4];
      const label = page.labels[colour];
      const isNum = mode === 'numeral' || mode === 'dots';
      return {
        item: isNum ? 'num:colour:' + label : grItem(label), skill: isNum ? 'see' : 'hear', q: { page, colour },
        say: isNum ? [line('writing.colour.asknum', 3, ctx.rng), 'n/' + label] : [line('writing.colour.ask', 3, ctx.rng), 'ph/' + label],
      };
    },
  });
  useAuto(async () => { if (autoRef.current) await autoRef.current(); });
  return (
    <GameFrame round={round} title="Kleurplaat" theme="rb-bg-writing">
      <Board key={round.index} q={round.q} round={round} autoRef={autoRef} />
    </GameFrame>
  );
}

export const colouring: GameDef = {
  id: 'writing.colouring',
  island: 'writing',
  title: 'Kleurplaat',
  icon: 'kleurplaat',
  levels: 4,
  isOpen: (p) => p.graphemes().length >= 1,
  itemsFor: (p) => p.graphemes().map(grItem),
  Component: Colouring,
};
