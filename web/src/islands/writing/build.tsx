import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { wordItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { line, Speaker, useAuto } from './common';
import { buildWords, makeBuild } from './buildlogic';
import type { BuildQ } from './buildlogic';

function BuildBoard(props: { q: BuildQ; round: RoundApi<BuildQ>; level: number; autoRef: { current: (() => Promise<void>) | null } }) {
  const { q, round } = props;
  const [placed, setPlaced] = useState<(string | null)[]>(q.slots.map(() => null));
  const [bounce, setBounce] = useState('');
  const placedRef = useRef(placed);
  placedRef.current = placed;
  const slotEls = useRef<(HTMLElement | null)[]>([]);
  const tileEls = useRef<Record<string, HTMLElement | null>>({});
  const drag = useRef<{ key: string; x: number; y: number; on: boolean; id: number } | null>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  const done = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
    if (stopDrag.current) { stopDrag.current(); stopDrag.current = null; }
    drag.current = null;
  }, []);

  const nextEmpty = (): number => placedRef.current.indexOf(null);
  const tileG = (key: string): string => (q.tiles.find((t) => t.key === key) as { g: string }).g;
  // glow the tile that belongs in the next slot after two misses
  const ne = nextEmpty();
  if (ne >= 0) {
    const used = placed.filter((x) => x) as string[];
    const right = q.tiles.find((t) => t.g === q.slots[ne] && used.indexOf(t.key) < 0);
    if (right) round.setRightKey(right.key);
  }

  const place = (key: string, slot: number): void => {
    if (done.current || round.locked || slot < 0) return;
    const cur = placedRef.current;
    if (cur[slot] || cur.indexOf(key) >= 0) return;
    const g = tileG(key);
    if (g === q.slots[slot]) {
      const nx = cur.slice(); nx[slot] = key;
      placedRef.current = nx; setPlaced(nx);
      void audio.fx('tap');
      void audio.play('ph/' + g);
      if (nx.indexOf(null) < 0) {
        done.current = true;
        void (async () => { await wait(350); if (!alive.current) return; round.answer(true, undefined, 'w/' + q.word.w); })();
      }
    } else {
      setBounce(key + ':' + Date.now());
      round.answer(false, key, 'ph/' + g);
    }
  };

  const finishDrag = (e: PointerEvent, cancelled: boolean): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (stopDrag.current) { stopDrag.current(); stopDrag.current = null; }
    const el = tileEls.current[d.key];
    if (el) { el.style.transform = ''; el.style.zIndex = ''; }
    if (cancelled) return;
    if (!d.on) { place(d.key, nextEmpty()); return; }
    // dropped: which slot is under the finger (forgiving: slot box grown by 24 px)
    let best = -1, bd = 1e9;
    slotEls.current.forEach((s, i) => {
      if (!s) return;
      const r = s.getBoundingClientRect();
      const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
      const inside = e.clientX > r.left - 24 && e.clientX < r.right + 24 && e.clientY > r.top - 24 && e.clientY < r.bottom + 24;
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      if (inside && dist < bd) { bd = dist; best = i; }
    });
    if (best >= 0) place(d.key, best);
  };
  const onDown = (key: string) => (e: PointerEvent): void => {
    if (done.current || round.locked || drag.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture && (() => { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic */ } })();
    drag.current = { key, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
    const onWinMove = (ev: PointerEvent): void => onMove(ev);
    const onWinUp = (ev: PointerEvent): void => finishDrag(ev, false);
    const onWinCancel = (ev: PointerEvent): void => finishDrag(ev, true);
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    stopDrag.current = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
    };
  };
  const onMove = (e: PointerEvent): void => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on && Math.hypot(dx, dy) > 10) d.on = true;
    const el = tileEls.current[d.key];
    if (d.on && el) { el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.1)'; el.style.zIndex = '9'; }
  };
  const onUp = (e: PointerEvent): void => finishDrag(e, false);
  const onCancel = (e: PointerEvent): void => finishDrag(e, true);

  props.autoRef.current = async () => {
    for (let guard = 0; guard < 12 && !done.current; guard++) {
      const i = nextEmpty();
      if (i < 0) break;
      const used = placedRef.current.filter((x) => x) as string[];
      const t = q.tiles.find((x) => x.g === q.slots[i] && used.indexOf(x.key) < 0);
      const el = t ? tileEls.current[t.key] : null;
      if (!el) break;
      const r = el.getBoundingClientRect();
      const mk = (type: string): PointerEvent => new PointerEvent(type, { pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true, button: 0 });
      el.dispatchEvent(mk('pointerdown')); el.dispatchEvent(mk('pointerup'));
      await wait(30);
    }
  };

  return (
    <div class="wr-build">
      <div class="wr-head">
        <div class="wr-pic wr-pic-big"><Pic id={q.word.pic} /></div>
        <Speaker onTap={() => round.replay()} />
      </div>
      <div class="wr-slots" data-testid="slots">
        {q.slots.map((g, i) => {
          const k = placed[i];
          return (
            <div key={i} class={'wr-slot' + (k ? ' is-full' : '')} ref={(el) => { slotEls.current[i] = el; }}>
              {k ? <span class={'wr-slot-g' + (g.length >= 3 ? ' is-g3' : g.length === 2 ? ' is-g2' : '')}>{g}</span> : null}
            </div>
          );
        })}
      </div>
      <div class="wr-tiles">
        {q.tiles.map((t) => {
          const isPlaced = placed.indexOf(t.key) >= 0;
          const ne2 = placed.indexOf(null);
          const isRight = ne2 >= 0 && t.g === q.slots[ne2];
          const cls = 'wr-tile' + (t.g.length >= 3 ? ' is-g3' : t.g.length === 2 ? ' is-g2' : '') + (isPlaced ? ' is-placed' : '') + (round.glowing(t.key) && !isPlaced ? ' is-glow' : '') + (bounce.indexOf(t.key + ':') === 0 ? ' is-bounce' : '');
          return (
            <button type="button" key={t.key + (bounce.indexOf(t.key + ':') === 0 ? bounce : '')} class={cls} disabled={isPlaced} data-answer={isPlaced ? undefined : isRight ? 'right' : 'wrong'}
              ref={(el) => { tileEls.current[t.key] = el; }} onPointerDown={onDown(t.key)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
              {t.g}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Build(props: GameProps) {
  const p = getProgress();
  const autoRef = useRef<(() => Promise<void>) | null>(null);
  const round = useRound<BuildQ>({
    gameId: 'writing.build', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    make: (ctx) => {
      let pool = buildWords(p, ctx.level);
      if (!pool.length) pool = buildWords(p, 4);
      const f = ctx.focus();
      const fw = f && f.indexOf('word:') === 0 ? pool.filter((w) => wordItem(w) === f)[0] : undefined;
      const due = p.due(pool.map(wordItem), 'spell');
      const fresh = p.unseen(pool.map(wordItem), 'spell');
      const cands = due.length ? pool.filter((w) => due.indexOf(wordItem(w)) >= 0) : fresh.length > 3 ? pool.filter((w) => fresh.indexOf(wordItem(w)) >= 0) : pool;
      const word = fw || ctx.fresh(cands, 'build.word', (w) => w.w);
      return { item: wordItem(word), skill: 'spell', q: makeBuild(p, word, ctx.level, ctx.rng), say: [line('writing.build.ask', 3, ctx.rng), 'w/' + word.w] };
    },
  });
  useAuto(async () => { if (autoRef.current) await autoRef.current(); });
  return (
    <GameFrame round={round} title="Woorden bouwen" theme="rb-bg-writing">
      <BuildBoard key={round.index} q={round.q} round={round} level={props.level} autoRef={autoRef} />
    </GameFrame>
  );
}

export const build: GameDef = {
  id: 'writing.build',
  island: 'writing',
  title: 'Woorden bouwen',
  icon: 'blok',
  levels: 4,
  isOpen: (p) => buildWords(p, 1).length >= 3,
  itemsFor: (p) => buildWords(p, 4).slice(0, 60).map(wordItem),
  Component: Build,
};
