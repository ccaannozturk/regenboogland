import type { GameDef } from '@/core/types';
import { clock } from './clock';
import { compare } from './compare';
import { count } from './count';
import { feed } from './feed';
import { flash } from './flash';
import { line } from './line';
import { money } from './money';
import { pattern } from './pattern';
import { plusmin } from './plusmin';
import { split } from './split';

/** Games of Telkasteel (numbers island). */
export const games: GameDef[] = [count, flash, feed, line, compare, split, plusmin, clock, money, pattern];
