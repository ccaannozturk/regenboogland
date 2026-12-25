import { glyphItem, line } from './common';
import { TraceGame } from './tracegame';
import type { GameDef, GameProps } from '@/core/types';

const ALL = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const poolFor = (level: number): string[] => (level <= 1 ? ALL.slice(1, 6) : ALL);

function Digits(props: GameProps) {
  return TraceGame({
    gameId: 'writing.digits', title: 'Cijfers schrijven',
    make: (ctx, p) => {
      const pool = poolFor(ctx.level);
      const f = ctx.focus();
      let key: string | undefined;
      if (f && f.indexOf('glyph:digit:') === 0 && pool.indexOf(f.slice(12)) >= 0) key = f.slice(12);
      if (!key) {
        const due = p.due(pool.map(glyphItem), 'write').map((x) => x.slice(12));
        const fresh = p.unseen(pool.map(glyphItem), 'write').map((x) => x.slice(12));
        key = ctx.fresh(due.length ? due : fresh.length ? fresh : pool, 'digits.digit', (x) => x);
      }
      return { item: glyphItem(key), skill: 'write', q: { keys: [key], model: key, showModel: true, save: true }, say: [line('writing.digits.ask', 3, ctx.rng), 'n/' + key] };
    },
  }, props);
}

export const digits: GameDef = {
  id: 'writing.digits',
  island: 'writing',
  title: 'Cijfers schrijven',
  icon: 'tien',
  levels: 4,
  isOpen: () => true,
  itemsFor: () => ALL.map(glyphItem),
  Component: Digits,
};
