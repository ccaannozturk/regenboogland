import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import type { RoundApi } from '@/ui';
import { tapEl, useAuto } from './kit';
import './memboard.css';

/**
 * A flip-the-cards memory board. One board = one question. A normal mismatch is not a mistake; after four mismatches in a row
 * the question counts a hint (the board nudges), after eight the right pair glows (reveal). Done when every pair is found.
 * The Woordentuin keeps an identical copy of this file with the prefix 'wo'.
 */
const P = 'lt';

export interface MemCardView { id: string; pair: string; face: ComponentChildren; say?: string; cls?: string; label?: string }
export interface MemBoardProps { round: RoundApi<unknown>; cards: MemCardView[]; cls?: string }

function gridFor(n: number): { cols: number; rows: number } {
  if (n <= 6) return { cols: 3, rows: 2 };
  if (n <= 8) return { cols: 4, rows: 2 };
  if (n <= 10) return { cols: 5, rows: 2 };
  if (n <= 12) return { cols: 4, rows: 3 };
  if (n <= 15) return { cols: 5, rows: 3 };
  return { cols: 4, rows: 4 };
}

export function MemBoard(p: MemBoardProps) {
  const r = p.round;
  const [open, setOpen] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const st = useRef({ open: [] as string[], done: [] as string[], busy: false, fails: 0, alive: true });
  const root = useRef<HTMLDivElement>(null);
  const lastTap = useRef(0);
  const { cols, rows } = gridFor(p.cards.length);
  const size = Math.min(2.5, (7.7 - rows * 0.32) / rows, (12.2 - cols * 0.32) / cols);
  const pairs = p.cards.length / 2;
  const hintPair = r.phase === 'reveal' ? (p.cards.find((c) => st.current.done.indexOf(c.pair) < 0) || { pair: '' }).pair : '';

  const tap = (c: MemCardView): void => {
    const s = st.current;
    if (r.locked || s.busy || s.done.indexOf(c.pair) >= 0 || s.open.indexOf(c.id) >= 0) return;
    if (c.say) void audio.play(c.say);
    else audio.fx('tap');
    s.open = s.open.concat(c.id);
    setOpen(s.open);
    if (s.open.length < 2) return;
    s.busy = true;
    const [a, b] = s.open.map((id) => p.cards.find((x) => x.id === id) as MemCardView);
    void (async () => {
      await wait(a.pair === b.pair ? 450 : 1100);
      if (!r || !root.current) return;
      if (a.pair === b.pair) {
        s.done = s.done.concat(a.pair);
        s.fails = 0;
        setDone(s.done);
        audio.fx('star');
        s.open = [];
        setOpen([]);
        s.busy = false;
        if (s.done.length >= pairs) r.answer(true);
      } else {
        s.fails += 1;
        s.open = [];
        setOpen([]);
        s.busy = false;
        if (s.fails === 4 || s.fails === 8) r.answer(false);
      }
    })();
  };

  useAuto(async () => {
    const host = root.current;
    if (!host) return;
    const waitFree = async (): Promise<void> => { for (let i = 0; i < 400 && st.current.busy && root.current; i++) await wait(5); };
    for (const pair of Array.from(new Set(p.cards.map((c) => c.pair)))) {
      if (!root.current) return;
      if (st.current.done.indexOf(pair) >= 0) continue;
      await waitFree();
      for (const c of p.cards.filter((x) => x.pair === pair)) {
        const el = host.querySelector('[data-card="' + c.id + '"]');
        if (el) tapEl(el);
        await wait(12);
      }
      await waitFree();
    }
  });

  const w = 'calc(var(--u) * ' + size.toFixed(2) + ')';
  return (
    <div class={P + '-mb ' + (p.cls || '')} ref={root} data-testid="memboard">
      <div class={P + '-mb-grid'} style={{ maxWidth: 'calc(var(--u) * ' + (cols * (size + 0.3) + 0.4).toFixed(2) + ')' }}>
        {p.cards.map((c) => {
          const isOpen = open.indexOf(c.id) >= 0 || done.indexOf(c.pair) >= 0;
          const found = done.indexOf(c.pair) >= 0;
          return (
            <button type="button" key={c.id} data-card={c.id} data-pair={c.pair} aria-label={c.label || 'kaart'}
              class={P + '-mb-card' + (isOpen ? ' is-open' : '') + (found ? ' is-found' : '') + (hintPair && hintPair === c.pair ? ' is-glow' : '') + ' ' + (c.cls || '')} style={{ width: w, height: w }}
              onPointerDown={(e: PointerEvent) => { if (e.button !== undefined && e.button > 0) return; e.preventDefault(); lastTap.current = Date.now(); tap(c); }}
              onClick={() => { if (Date.now() - lastTap.current > 700) tap(c); }}>
              <span class={P + '-mb-flip'}>
                <span class={P + '-mb-back'}><span class={P + '-mb-star'} /></span>
                <span class={P + '-mb-front'}>{c.face}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
