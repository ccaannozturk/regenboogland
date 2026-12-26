import { hasGlyph } from './layout';
import { glyphItem, knownCapitals, line, openLetters, pickLetter } from './common';
import { TraceGame } from './tracegame';
import type { TraceQ } from './tracegame';
import type { GameDef, GameProps, ProgressView } from '@/core/types';
import type { MakeCtx, RoundItem } from '@/ui';

function letterPool(p: ProgressView, level: number, ctxRng: { chance(x: number): boolean }): string[] {
  const lower = openLetters(p);
  const caps = level >= 2 ? knownCapitals(p) : [];
  return lower.concat(ctxRng.chance(0.3) ? caps : []);
}

/** One question. Exported for the unit tests. */
export function makeTrace(p: ProgressView, ctx: MakeCtx): RoundItem<TraceQ> {
  let pool = letterPool(p, ctx.level, ctx.rng);
  if (!pool.length) pool = ['i', 'k', 'm', 's'].filter(hasGlyph);
  const key = pickLetter(p, ctx, pool, glyphItem, 'write', 'trace.letter');
  const cap = key !== key.toLowerCase();
  const say = [cap ? line('writing.trace.askcap', 3, ctx.rng) : line('writing.trace.ask', 3, ctx.rng), 'ph/' + key.toLowerCase()];
  if (ctx.level === 4) say.splice(1, 0, 'v/writing.trace.look');
  return { item: glyphItem(key), skill: 'write', q: { keys: [key], model: key, showModel: true, save: true }, say };
}

function Trace(props: GameProps) {
  return TraceGame({
    gameId: 'writing.trace', title: 'Letters schrijven',
    make: (ctx, p) => makeTrace(p, ctx),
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
