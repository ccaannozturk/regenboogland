import { refreshOpening } from './curriculum';
import { recordResults } from './mastery';
import { addGems, addStars, addTime, refreshRainbow, refreshStickers } from './rewards';
import { store } from './store';
import type { IslandId, ItemResult } from './types';

/** 3 = at most one item needed help; 2 = at most half of the items needed help; 1 otherwise. Never less than 1. */
export function starsFor(items: ItemResult[]): 1 | 2 | 3 {
  if (!items.length) return 3;
  const helped = items.filter((i) => i.hinted || !i.ok).length;
  if (helped <= 1) return 3;
  if (helped <= items.length / 2) return 2;
  return 1;
}

export interface RoundSummary { stars: 1 | 2 | 3; newGroups: number[]; newStickers: string[]; rainbow: boolean; level: number; levelUp: boolean }

/** Called once by useRound when the last item is done: saves mastery, stars, game level, time, stickers, rainbow. */
export function finishRound(gameId: string, island: IslandId, level: number, levels: number, items: ItemResult[], playedMs: number): RoundSummary {
  const stars = starsFor(items);
  recordResults(items);
  addStars(stars);
  addTime(island, playedMs);
  let levelUp = false;
  let newLevel = level;
  store.update((d) => {
    const g = d.gameState[gameId] || (d.gameState[gameId] = { level: 1, plays: 0, best: 0 });
    g.plays += 1;
    g.best = Math.max(g.best, stars);
    if (stars === 3 && level >= g.level && g.level < levels) { g.level = level + 1; levelUp = true; }
    newLevel = g.level;
  });
  const before = store.data.openedGroups.slice();
  const newGroups = refreshOpening().filter((x) => before.indexOf(x) < 0);
  for (const gId of newGroups) addGems(1, 'group.' + gId);
  const newStickers = refreshStickers();
  const rainbow = refreshRainbow();
  if (rainbow) addGems(1, 'rainbow.' + store.data.rewards.rainbow);
  return { stars, newGroups, newStickers, rainbow, level: newLevel, levelUp };
}
