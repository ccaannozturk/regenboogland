import type { GameDef } from '@/core/types';
import { listen } from './listen';
import { catchGame } from './catch';
import { nameGame } from './name';
import { echo } from './echo';
import { rhythm } from './rhythmgame';
import { songs } from './songs';
import { free } from './free';

/** Games of Muziekmeer. */
export const games: GameDef[] = [listen, catchGame, nameGame, echo, rhythm, songs, free];
