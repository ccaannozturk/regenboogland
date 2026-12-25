import type { GameDef } from '@/core/types';
import { explore } from './explore';
import { find } from './find';
import { memory } from './memory';
import { oddone } from './oddone';
import { opposites } from './opposites';
import { dehet } from './dehet';
import { spy } from './spy';
import { shadow } from './shadow';

/** Games of Woordentuin (words island). */
export const games: GameDef[] = [explore, find, memory, oddone, opposites, dehet, spy, shadow];
