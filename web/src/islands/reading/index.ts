import type { GameDef } from '@/core/types';
import { rhyme } from './rhyme';
import { clap } from './clap';
import { firstlast } from './firstlast';
import { blend } from './blend';
import { robot } from './robot';
import { wordpic } from './wordpic';
import { missing } from './missing';
import { ladder } from './ladder';
import { flash } from './flash';
import { sentence } from './sentence';
import { library } from './library';

/** Games of this island (Leesberg). Listening games first, reading games after, books last. */
export const games: GameDef[] = [rhyme, clap, firstlast, robot, blend, wordpic, missing, ladder, flash, sentence, library];
