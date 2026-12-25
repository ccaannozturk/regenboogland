import type { GameDef, IslandDef, IslandId } from './types';

let islands: IslandDef[] = [];
/** Called once by islands/registry.ts. */
export function registerIslands(list: IslandDef[]): void { islands = list; }
export function allIslands(): IslandDef[] { return islands; }
export function allGames(): GameDef[] { const out: GameDef[] = []; for (const i of islands) out.push(...i.games); return out; }
export function findGame(id: string): GameDef | undefined { return allGames().find((g) => g.id === id); }
export function gamesOf(island: IslandId): GameDef[] { return islands.find((i) => i.id === island)?.games || []; }
