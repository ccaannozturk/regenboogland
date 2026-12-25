import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { Pic } from '@/ui';
import type { RoundApi } from '@/ui';
import { dragEl, useAuto, useDrag } from './kit';
import './sortboard.css';

/**
 * Drag-or-tap sorting board for Woordentuin (copied from letters pattern, prefix wo-).
 * Supports custom item rendering (e.g. plural multi-pictures and diminutive mini-pictures for de/het).
 */
const P = 'wo';

export interface SortItem {
  id: string;
  bin: string | null;
  pic?: string;
  text?: string;
  say?: string | string[];
  cls?: string;
  ariaLabel?: string;
}

export interface SortBin {
  id: string;
  label?: string;
  say?: string | string[];
  cls?: string;
}

export interface SortBoardProps {
  round: RoundApi<unknown>;
  items: SortItem[];
  bins: SortBin[];
  mode: 'sort' | 'feed' | 'couple';
  cls?: string;
  decorate?: (b: SortBin, placed: SortItem[]) => ComponentChildren;
  renderItem?: (it: SortItem) => ComponentChildren;
  renderMini?: (it: SortItem) => ComponentChildren;
  onPlaced?: (it: SortItem, b: SortBin) => void;
  onWrong?: (it: SortItem, b: SortBin) => void;
}

function playSay(say?: string | string[]): void {
  if (!say) return;
  if (Array.isArray(say)) void audio.playAll(say);
  else void audio.play(say);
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

  const tryPlace = (itemId: string, binId: string): void => {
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
      if (p.onPlaced) p.onPlaced(it, bin);
      force((n) => n + 1);
      if (Object.keys(placed.current).length >= need) r.answer(true);
    } else {
      setSel(null);
      setShake(it.id);
      void wait(500).then(() => setShake((s) => (s === it.id ? null : s)));
      if (p.onWrong) p.onWrong(it, bin);
      r.answer(false, it.id);
    }
  };

  const bind = useDrag({
    canDrag: () => !r.locked,
    onEnd: (id, drop, tap) => {
      const it = itemOf(id);
      if (!it) return;
      if (tap) {
        playSay(it.say);
        if (p.mode === 'feed') { tryPlace(id, p.bins[0].id); return; }
        setSel((s) => (s === id ? null : id));
        return;
      }
      if (drop) tryPlace(id, drop);
    },
  });

  const binTap = (b: SortBin): void => {
    if (sel) { tryPlace(sel, b.id); return; }
    playSay(b.say);
  };

  useAuto(async () => {
    const host = root.current;
    if (!host || r.locked) return;
    for (const it of p.items) {
      if (r.locked || !root.current) return;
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
          <button
            type="button"
            key={it.id}
            data-item={it.id}
            data-answer={p.mode === 'feed' ? (it.bin === null ? 'wrong' : 'right') : undefined}
            class={P + '-sb-item ' + (it.cls || '') + (sel === it.id ? ' is-selected' : '') + (shake === it.id ? ' is-shake' : '') + (it.text !== undefined && !it.pic ? ' is-text' : '')}
            aria-label={it.ariaLabel || it.text || it.pic || it.id}
            {...bind(it.id)}
          >
            <span class={P + '-sb-itemin' + (hint && hint.id === it.id ? ' is-glow' : '')}>
              {p.renderItem ? p.renderItem(it) : it.pic ? <Pic id={it.pic} /> : <span class={P + '-sb-text'}>{it.text}</span>}
            </span>
          </button>
        ))}
      </div>
      <div class={P + '-sb-bins'}>
        {p.bins.map((b) => {
          const inside = p.items.filter((i) => placed.current[i.id] === b.id);
          const glow = !!hint && hint.bin === b.id;
          return (
            <button
              type="button"
              key={b.id}
              data-drop={b.id}
              aria-label={b.label || b.id}
              class={P + '-sb-bin ' + (b.cls || '') + (wiggle === b.id ? ' is-wiggle' : '') + (sel ? ' is-ready' : '')}
              onClick={() => binTap(b)}
            >
              <span class={P + '-sb-binin' + (glow ? ' is-glow' : '')}>
                {p.decorate ? p.decorate(b, inside) : null}
                {b.label !== undefined ? <span class={P + '-sb-label'}>{b.label}</span> : null}
                <span class={P + '-sb-inside'}>
                  {inside.map((i) => (
                    p.renderMini
                      ? <span key={i.id} class={P + '-sb-mini'}>{p.renderMini(i)}</span>
                      : i.pic
                        ? <span key={i.id} class={P + '-sb-mini'}><Pic id={i.pic} /></span>
                        : <span key={i.id} class={P + '-sb-minitext'}>{i.text}</span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
