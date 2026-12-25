import type { GameDef } from '@/core/types';
import { paths } from './pathsgame';
import { trace } from './trace';
import { digits } from './digits';
import { name } from './name';
import { hear } from './hear';
import { build } from './build';
import { colouring } from './colouring';

/** Games of this island. */
export const games: GameDef[] = [paths, trace, digits, name, hear, build, colouring];
