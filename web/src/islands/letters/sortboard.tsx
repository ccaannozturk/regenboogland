import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { Pic } from '@/ui';
import type { RoundApi } from '@/ui';
import { dragEl, useAuto, useDrag } from './kit';
import './sortboard.css';

/**
 * A board where things are dragged (or tapped) into bins: baskets, the hungry monster, the big/small train, the de/het houses.
 * One board = one question of the round. A wrong drop counts as a miss of the question (nudge, then glow); the board is done
 * when every item that has a bin sits in it. Items with `bin: null` are never right (the monster must leave them alone).
 * The Woordentuin keeps an identical copy of this file with the prefix 'wo'.
 */
const P = 'lt';

export interface SortItem { id: string; bin: string | null; pic?: string; text?: string; say?: string; cls?: string }
export interface SortBin { id: string; label?: string; say?: string; cls?: string }
export interface SortBoardProps {
  round: RoundApi<unknown>;
  items: SortItem[];
  bins: SortBin[];
  /** sort: drag or tap-then-tap; feed: tapping an item feeds the (only) bin; couple: like sort, placed items stay next to the bin */
  mode: 'sort' | 'feed' | 'couple';
  cls?: string;
  /** extra decoration inside a bin (e.g. a monster face) */
  decorate?: (b: SortBin, placed: SortItem[]) => ComponentChildren;
  onPlaced?: (it: SortItem, b: SortBin, last?: boolean) => void;
  onWrong?: (it: SortItem, b: SortBin) => void;
}

export function SortBoard(p: SortBoardProps) {
  const r = p.round;
  const [, force] = useState(0);
  const placed = useRef<Record<string, string>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [shake, setShake] = useState<string | null>(null);
  const [wiggle, setWiggle] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const need = p.items.filter((i) => i.bin !== null).length;
  const hint = r.phase === 'reveal' ? p.items.find((i) => i.bin !== null && !placed.current[i.id]) : undefined;
  const itemOf = (id: string): SortItem | undefined => p.items.find((i) => i.id === id);

  const tryPlace = (itemId: string, binId: string, say?: string): void => {
    if (r.locked) return;
    const it = itemOf(itemId);
    const bin = p.bins.find((b) => b.id === binId);
    if (!it || !bin || placed.current[it.id]) return;
    if (it.bin === binId) {
      placed.current[it.id] = binId;
      setSel(null);
      setWiggle(binId);
      void wait(450).then(() => setWiggle((w) => (w === binId ? null : w)));
      audio.fx('pop');
      const isLast = Object.keys(placed.current).length >= need;
      if (p.onPlaced) p.onPlaced(it, bin, isLast);
      force((n) => n + 1);
      if (isLast) r.answer(true, undefined, say || it.say);
      else if (p.mode === 'feed' && say) void audio.play(say);
    } else {
      setSel(null);
      setShake(it.id);
      void wait(500).then(() => setShake((s) => (s === it.id ? null : s)));
      if (p.onWrong) p.onWrong(it, bin);
      r.answer(false, it.id, say);
    }
  };

  const bind = useDrag({
    canDrag: () => !r.locked,
    onEnd: (id, drop, tap) => {
      const it = itemOf(id);
      if (!it) return;
      if (tap) {
        if (p.mode === 'feed') { tryPlace(id, p.bins[0].id, it.say); return; }
        if (it.say) void audio.play(it.say);
        setSel((s) => (s === id ? null : id));
        return;
      }
      if (drop) tryPlace(id, drop);
    },
  });
  const binTap = (b: SortBin): void => {
    if (sel) { tryPlace(sel, b.id); return; }
    if (b.say) void audio.play(b.say);
  };

  useAuto(async () => {
    const host = root.current;
    if (!host) return;
    for (const it of p.items) {
      if (it.bin === null || placed.current[it.id]) continue;
      const el = host.querySelector('[data-item="' + it.id + '"]');
      const bin = host.querySelector('[data-drop="' + it.bin + '"]');
      if (el && bin) await dragEl(el, bin);
    }
  });

  const left = p.items.filter((i) => !placed.current[i.id]);
  return (
    <div class={P + '-sb ' + P + '-sb-' + p.mode + ' ' + (p.cls || '')} ref={root} data-testid="sortboard">
      <div class={P + '-sb-items'}>
        {left.map((it) => (
          <button type="button" key={it.id} data-item={it.id} data-answer={p.mode === 'feed' ? (it.bin === null ? 'wrong' : 'right') : undefined}
            class={P + '-sb-item ' + (it.cls || '') + (sel === it.id ? ' is-selected' : '') + (shake === it.id ? ' is-shake' : '') + (it.text !== undefined && !it.pic ? ' is-text' : '')}
            aria-label={it.text || it.pic || it.id} {...bind(it.id)}>
            <span class={P + '-sb-itemin' + (hint && hint.id === it.id ? ' is-glow' : '')}>
              {it.pic ? <Pic id={it.pic} /> : <span class={P + '-sb-text'}>{it.text}</span>}
            </span>
          </button>
        ))}
      </div>
      <div class={P + '-sb-bins'}>
        {p.bins.map((b) => {
          const inside = p.items.filter((i) => placed.current[i.id] === b.id);
          const glow = !!hint && hint.bin === b.id;
          return (
            <button type="button" key={b.id} data-drop={b.id} aria-label={b.label || b.id}
              class={P + '-sb-bin ' + (b.cls || '') + (wiggle === b.id ? ' is-wiggle' : '') + (sel ? ' is-ready' : '')} onClick={() => binTap(b)}>
              <span class={P + '-sb-binin' + (glow ? ' is-glow' : '')}>
                {p.decorate ? p.decorate(b, inside) : null}
                {b.label !== undefined ? <span class={P + '-sb-label'}>{b.label}</span> : null}
                <span class={P + '-sb-inside'}>
                  {inside.map((i) => (i.pic ? <span key={i.id} class={P + '-sb-mini'}><Pic id={i.pic} /></span> : <span key={i.id} class={P + '-sb-minitext'}>{i.text}</span>))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
