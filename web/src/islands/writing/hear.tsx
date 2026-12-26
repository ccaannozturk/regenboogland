import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { env, wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { usableWords, grItem, wordItem } from '@/core/lexicon';
import type { GameDef, GameProps, ProgressView, Word } from '@/core/types';
import { BigButton, GameFrame, Pic, useRound } from '@/ui';
import type { MakeCtx, RoundItem } from '@/ui';
import { Board } from './board';
import type { BoardApi } from './board';
import { GalleryButton, line, Speaker, useAuto } from './common';
import type { Pt } from './engine';
import { hasGlyph, layoutText, strokeFile } from './layout';
import type { BoardSpec } from './layout';
import { isRight, rank, segment } from './recognise';

interface HQ { kind: 'letter' | 'grapheme' | 'word'; target: string; letters: string[]; pic?: string; word?: string }

const LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
const writable = (s: string): boolean => s.length > 0 && s.split('').every(hasGlyph);

/** words she can write: regular, pictured, only open graphemes */
export function writableWords(p: ProgressView, maxLen: number, minLen = 2): Word[] {
  return usableWords(p).filter((w) => !(w as Word & { irr?: boolean }).irr && !!w.pic && w.w.length >= minLen && w.w.length <= maxLen && writable(w.w) && w.w === w.g.join(''));
}
export function singleLetters(p: ProgressView): string[] { return p.graphemes().filter((g) => g.length === 1 && hasGlyph(g)); }
export function digraphs(p: ProgressView): string[] { return p.graphemes().filter((g) => g.length >= 2 && writable(g)); }

function freeSpec(letters: string[]): { spec: BoardSpec; dx: number; lay: BoardSpec } {
  const lay = layoutText(letters);
  const w = Math.max(lay.w * 1.7, 170);
  return { spec: { ...lay, strokes: [], owner: [], w, count: 0 }, dx: (w - lay.w) / 2, lay };
}

export function hearPool(p: ProgressView, level: number): { kind: 'letter' | 'grapheme'; pool: string[] } {
  const letters1 = singleLetters(p);
  const di = digraphs(p);
  if (level === 2 && di.length) {
    return { kind: 'grapheme', pool: di.length >= 3 ? di : di.concat(letters1) };
  }
  return { kind: 'letter', pool: letters1.length ? letters1 : ['i', 'k', 'm', 's'] };
}

/** One question. Exported for the unit tests. */
export function makeHear(p: ProgressView, ctx: MakeCtx): RoundItem<HQ> {
  const level = ctx.level;
  const f = ctx.focus();
  if (level >= 3 && writableWords(p, level >= 4 ? 6 : 4).length) {
    const pool = writableWords(p, level >= 4 ? 6 : 4, level >= 4 ? 4 : 3);
    const base = pool.length ? pool : writableWords(p, 6);
    const fw = f && f.indexOf('word:') === 0 ? base.filter((w) => wordItem(w) === f)[0] : undefined;
    const w = fw || ctx.fresh(base, 'hear.word', (x) => x.w);
    return { item: wordItem(w), skill: 'spell', q: { kind: 'word', target: w.w, letters: w.w.split(''), pic: w.pic, word: w.w }, say: [line('writing.hear.askword', 3, ctx.rng), 'w/' + w.w] };
  }
  const { kind, pool } = hearPool(p, level);
  const prev = ctx.taken.length ? ctx.taken[ctx.taken.length - 1].item : '';
  const rawFg = f && f.indexOf('gr:') === 0 && pool.indexOf(f.slice(3)) >= 0 ? f.slice(3) : undefined;
  const fg = rawFg && (grItem(rawFg) !== prev || pool.length <= 1) ? rawFg : undefined;
  const due = p.due(pool.map(grItem), 'write').map((x) => x.slice(3));
  const fresh = p.unseen(pool.map(grItem), 'write').map((x) => x.slice(3));
  const raw = due.length ? due : fresh.length ? fresh : pool;
  const noRepeat = pool.length > 1 ? raw.filter((x) => grItem(x) !== prev) : raw;
  const cands = noRepeat.length ? noRepeat : pool.length > 1 ? pool.filter((x) => grItem(x) !== prev) : pool;
  const g = fg || ctx.fresh(cands, 'hear.' + kind, (x) => x);
  return { item: grItem(g), skill: 'write', q: { kind, target: g, letters: g.split(''), pic: undefined }, say: [line('writing.hear.ask', 3, ctx.rng), 'ph/' + g] };
}

function Hear(props: GameProps) {
  const p = getProgress();
  const api = useRef<BoardApi | null>(null);
  const timer = useRef(0);
  const [traceIdx, setTraceIdx] = useState(-1);
  const round = useRound<HQ>({
    gameId: 'writing.hear', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => makeHear(p, ctx),
  });
  const q = round.q;
  useEffect(() => () => { window.clearTimeout(timer.current); }, [round.index]);
  const mode: 'free' | 'trace' = traceIdx === round.index ? 'trace' : 'free';
  const fs = freeSpec(q.letters);
  const expected = q.letters.reduce((n, k) => n + (strokeFile().glyphs[k]?.strokes.length || 1), 0);

  const check = async (): Promise<void> => {
    window.clearTimeout(timer.current);
    const a = api.current;
    if (!a || round.locked) return;
    const polys = a.strokes();
    if (!polys.length) return;
    const parts = segment(polys, q.letters.length);
    const glyphs = strokeFile().glyphs;
    const ok = parts.length === q.letters.length && parts.every((part, i) => isRight(rank(part, glyphs, LOWER), q.letters[i]));
    if (ok) {
      void audio.fx('star');
      round.answer(true);
      return;
    }
    a.clear();
    const r = round.answer(false);
    if (r === 'reveal') setTraceIdx(round.index);
  };
  const later = (): void => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void check(); }, env.fast ? 5 : 1300);
  };

  useAuto(async () => {
    const a = api.current;
    if (!a) return;
    if (mode === 'trace') { await a.solve(); return; }
    const lay = fs.lay;
    const polys: Pt[][] = lay.strokes.map((s) => (s.p || [s.dot as Pt, s.dot as Pt]).map((pt) => [pt[0] + fs.dx, pt[1]] as Pt));
    await a.solveWith(polys);
    await wait(20);
    await check();
  });

  const traceSpec = layoutText(q.letters);
  return (
    <GameFrame round={round} title="Schrijf wat je hoort" theme="rb-bg-writing">
      <div class="wr-col">
        <div class="wr-head">
          {q.pic && props.level < 4 ? <div class="wr-pic"><Pic id={q.pic} /></div> : null}
          <Speaker onTap={() => round.replay()} />
        </div>
        {mode === 'free' ? (
          <Board key={'f' + round.index} spec={fs.spec} level={4} free locked={round.locked} apiRef={(a) => { api.current = a; }} onStrokeStart={() => { window.clearTimeout(timer.current); }} onInk={(n) => { if (n >= expected) later(); }} />
        ) : (
          <Board key={'t' + round.index} spec={traceSpec} level={1} locked={round.locked} apiRef={(a) => { api.current = a; }}
            onMiss={() => { void audio.fx('nudge'); }} onDone={() => round.answer(true)} />
        )}
        {mode === 'free' ? (
          <div class="wr-bar">
            <BigButton kind="ghost" size="m" label="Wissen" testid="erase" onClick={() => { window.clearTimeout(timer.current); api.current && api.current.clear(); }}>
              <svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 19h14M7 15l8-9 4 4-6 7H8z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" /></svg>
            </BigButton>
            <BigButton kind="green" size="m" label="Klaar" testid="check" onClick={() => { void check(); }}>
              <svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" /></svg>
            </BigButton>
          </div>
        ) : null}
        <GalleryButton />
      </div>
    </GameFrame>
  );
}

export const hear: GameDef = {
  id: 'writing.hear',
  island: 'writing',
  title: 'Schrijf wat je hoort',
  icon: 'oor',
  levels: 4,
  isOpen: (p) => singleLetters(p).length >= 2,
  itemsFor: (p) => singleLetters(p).concat(digraphs(p)).map(grItem),
  Component: Hear,
};
