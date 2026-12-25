import { hasGlyph } from './layout';
import { glyphItem, knownCapitals, line, openLetters } from './common';
import { TraceGame } from './tracegame';
import type { GameDef, GameProps, ProgressView } from '@/core/types';

function letterPool(p: ProgressView, level: number, ctxRng: { chance(x: number): boolean }): string[] {
  const lower = openLetters(p);
  const caps = level >= 2 ? knownCapitals(p) : [];
  return lower.concat(ctxRng.chance(0.3) ? caps : []);
}

function Trace(props: GameProps) {
  return TraceGame({
    gameId: 'writing.trace', title: 'Letters schrijven',
    make: (ctx, p) => {
      let pool = letterPool(p, ctx.level, ctx.rng);
      if (!pool.length) pool = ['i', 'k', 'm', 's'].filter(hasGlyph);
      // the trip's focus letter, else due first, then unseen, then anything
      const f = ctx.focus();
      let key: string | undefined;
      if (f && f.indexOf('glyph:') === 0) { const k = f.slice(f.lastIndexOf(':') + 1); if (pool.indexOf(k) >= 0) key = k; }
      if (!key) {
        const due = p.due(pool.map(glyphItem), 'write').map((x) => x.slice(x.lastIndexOf(':') + 1));
        const fresh = p.unseen(pool.map(glyphItem), 'write').map((x) => x.slice(x.lastIndexOf(':') + 1));
        const c = due.length ? due : fresh.length ? fresh : pool;
        key = ctx.fresh(c, 'trace.letter', (x) => x);
      }
      const cap = key !== key.toLowerCase();
      const say = [cap ? line('writing.trace.askcap', 3, ctx.rng) : line('writing.trace.ask', 3, ctx.rng), 'ph/' + key.toLowerCase()];
      if (ctx.level === 4) say.splice(1, 0, 'v/writing.trace.look');
      return { item: glyphItem(key), skill: 'write', q: { keys: [key], model: key, showModel: true, save: true }, say };
    },
  }, props);
}

export const trace: GameDef = {
  id: 'writing.trace',
  island: 'writing',
  title: 'Letters schrijven',
  icon: 'potlood',
  levels: 4,
  isOpen: () => true,
  itemsFor: (p) => openLetters(p).concat(knownCapitals(p)).map(glyphItem),
  Component: Trace,
};
