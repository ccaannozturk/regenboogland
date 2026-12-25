import { line } from './common';
import { hasGlyph } from './layout';
import { TraceGame } from './tracegame';
import type { GameDef, GameProps, ProgressView } from '@/core/types';

const FAMILY = ['mama', 'papa', 'oma', 'opa'];

/** her name as letters: first letter capital, only letters we have strokes for */
export function nameKeys(p: ProgressView): string[] {
  const raw = (p.name || 'Mila').replace(/[^A-Za-z]/g, '');
  const n = raw.length ? raw : 'Mila';
  return (n[0].toUpperCase() + n.slice(1).toLowerCase()).split('').filter(hasGlyph);
}
const itemOf = (w: string): string => 'name:' + w.toLowerCase();

function Name(props: GameProps) {
  return TraceGame({
    gameId: 'writing.name', title: 'Mijn naam schrijven',
    make: (ctx, p) => {
      const nm = nameKeys(p).join('');
      const words = [nm].concat(FAMILY);
      // level 1-2 start with her name; later more family words
      const pool = ctx.level <= 1 ? [nm, nm, 'mama', 'papa'] : words;
      const f = ctx.focus();
      let w: string;
      if (f && f.indexOf('name:') === 0 && words.some((x) => itemOf(x) === f)) w = words.filter((x) => itemOf(x) === f)[0];
      else w = ctx.fresh(Array.from(new Set(pool)), 'name.word', (x) => x);
      const isName = w === nm;
      const say = isName ? [line('writing.name.ask', 3, ctx.rng), '@name'] : [line('writing.name.askword', 3, ctx.rng), 'w/' + w];
      return { item: itemOf(w), skill: 'write', q: { keys: w.split(''), model: w, showModel: true, save: false }, say };
    },
  }, props);
}

export const name: GameDef = {
  id: 'writing.name',
  island: 'writing',
  title: 'Mijn naam',
  icon: 'mama',
  levels: 4,
  isOpen: () => true,
  itemsFor: (p) => [nameKeys(p).join(''), ...FAMILY].map(itemOf),
  Component: Name,
};
