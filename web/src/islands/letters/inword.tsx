import { useRef, useState } from 'preact/hooks';
import { audio } from '@/audio';
import { wait } from '@/core/env';
import { getProgress } from '@/core/progress';
import { grItem } from '@/core/lexicon';
import type { GameDef, GameProps } from '@/core/types';
import { GameFrame, Pic, useRound } from '@/ui';
import type { RoundApi } from '@/ui';
import { genInword, inwordPool } from './gen';
import type { InwordQ } from './gen';
import { tapEl, useAuto } from './kit';
import './letters.css';

/**
 * letters.inword: a word with its picture; find the letter on the screen in the word and tap every place where it sits.
 * Levels: 1 short words, one place (dots show how many); 2 more places; 3 and 4 longer words that also hold a look-alike
 * letter (b/d/p, m/n, u/n, ie/ei) and no dots.
 */
function Board(p: { round: RoundApi<InwordQ>; q: InwordQ; level: number }) {
  const { round: r, q } = p;
  const [found, setFound] = useState<string[]>([]);
  const [wobble, setWobble] = useState<string | null>(null);
  const done = useRef<string[]>([]);
  const last = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const total = q.tiles.filter((t) => t.right).length;
  const hint = r.phase === 'reveal' ? q.tiles.find((t) => t.right && done.current.indexOf(t.key) < 0) : undefined;
  const n = q.tiles.length;
  const wTile = Math.max(1.2, Math.min(1.7, 12.2 / n - 0.14));

  const tap = (key: string): void => {
    if (r.locked || done.current.indexOf(key) >= 0) return;
    const t = q.tiles.find((x) => x.key === key);
    if (!t) return;
    if (t.right) {
      done.current = done.current.concat(key);
      setFound(done.current);
      audio.fx('pop');
      if (done.current.length >= total) r.answer(true, undefined, 'ph/' + t.g);
      else void audio.play('ph/' + t.g);
    } else {
      setWobble(key);
      void wait(450).then(() => setWobble((w) => (w === key ? null : w)));
      r.answer(false, key, 'ph/' + t.g);
    }
  };
  useAuto(async () => {
    const host = root.current;
    if (!host) return;
    for (const t of q.tiles) {
      if (!t.right || done.current.indexOf(t.key) >= 0) continue;
      const el = host.querySelector('[data-tile="' + t.key + '"]');
      if (el) tapEl(el);
      await new Promise((res) => setTimeout(res, 15));
    }
  });

  return (
    <div class="lt-iw" ref={root} data-testid="inword">
      <div class="lt-iw-top">
        <div class="lt-iw-pic"><Pic id={q.word.pic} /></div>
        <button type="button" class="lt-iw-find" aria-label="Zoek deze letter" onClick={() => void audio.play('ph/' + q.target)}>
          <span class="lt-iw-findletter">{q.target}</span>
        </button>
        {p.level <= 2 ? (
          <div class="lt-iw-dots" data-small-ok>{Array.from({ length: total }).map((_, i) => <span key={i} class={'lt-iw-dot' + (i < found.length ? ' is-on' : '')} />)}</div>
        ) : null}
      </div>
      <div class="lt-iw-word">
        {q.tiles.map((t) => {
          const isFound = found.indexOf(t.key) >= 0;
          return (
            <button type="button" key={t.key} data-tile={t.key} data-answer={t.right ? 'right' : 'wrong'} disabled={isFound} aria-label={'Letter ' + t.g}
              class={'lt-iw-tile' + (isFound ? ' is-found' : '') + (wobble === t.key ? ' is-wobble' : '') + (hint && hint.key === t.key ? ' is-glow' : '')}
              style={{ width: 'calc(var(--u) * ' + wTile.toFixed(2) + ')' }}
              onPointerDown={(e: PointerEvent) => { e.preventDefault(); last.current = Date.now(); tap(t.key); }} onClick={() => { if (Date.now() - last.current > 700) tap(t.key); }}>
              {t.g}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Inword(props: GameProps) {
  const prog = getProgress();
  const round = useRound<InwordQ>({
    gameId: 'letters.inword', rounds: props.rounds, level: props.level, focusItems: props.focusItems, onDone: props.onDone, onExit: props.onExit,
    intro: ['v/letters.inword.intro'],
    make: (ctx) => {
      const q = genInword(prog, ctx);
      return { item: grItem(q.target), skill: 'see', q, say: ['v/letters.inword.ask' + (ctx.index % 3 + 1), 'ph/' + q.target, 'w/' + q.word.w] };
    },
  });
  return (
    <GameFrame round={round} title="Letter zoeken" theme="rb-bg-letters">
      <Board round={round} q={round.q} level={props.level} />
    </GameFrame>
  );
}

export const inword: GameDef = {
  id: 'letters.inword', island: 'letters', title: 'Letter zoeken', icon: 'loep', levels: 4,
  isOpen: (p) => inwordPool(p).length >= 2,
  itemsFor: (p) => inwordPool(p).map(grItem),
  Component: Inword,
};
