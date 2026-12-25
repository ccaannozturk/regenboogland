import type { GameDef } from '@/core/types';
import { soundhunt } from './soundhunt';
import { meet } from './meet';
import { balloons } from './balloons';
import { memory } from './memory';
import { baskets } from './baskets';
import { inword } from './inword';
import { bigsmall } from './bigsmall';
import { monster } from './monster';

/** Games of this island. Add one import per game file and list it here (keep the reference game 'letters.soundhunt'). */
export const games: GameDef[] = [meet, soundhunt, balloons, memory, baskets, inword, bigsmall, monster];
