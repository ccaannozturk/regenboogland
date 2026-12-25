import { registerIslands } from '@/core/gameRegistry';
import type { IslandDef } from '@/core/types';
import { games as letters } from './letters';
import { games as music } from './music';
import { games as numbers } from './numbers';
import { games as reading } from './reading';
import { games as words } from './words';
import { games as writing } from './writing';

/** The six islands. Each island's index.ts exports `games: GameDef[]`. Nothing else to wire up. */
export const islands: IslandDef[] = [
  { id: 'letters', games: letters },
  { id: 'writing', games: writing },
  { id: 'reading', games: reading },
  { id: 'music', games: music },
  { id: 'numbers', games: numbers },
  { id: 'words', games: words },
];
registerIslands(islands);
