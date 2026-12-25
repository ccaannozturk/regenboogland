import type { Rng } from './rng';
import { today } from './clock';
import type { GameDef, IslandId, ProgressView, TripStop } from './types';

/**
 * Daily trip: easy start, something new, reviews, writing, reading, music or numbers, reward.
 * Pure function of (open games, progress, rng, day): easy to test. Stops are never repeated games when avoidable.
 */
export function composeTrip(games: GameDef[], p: ProgressView, rng: Rng, day: number = today()): TripStop[] {
  const open = games.filter((g) => {
    try { return g.isOpen(p); } catch { return false; }
  });
  const items = new Map<string, string[]>();
  for (const g of open) { try { items.set(g.id, g.itemsFor(p)); } catch { items.set(g.id, []); } }
  const used = new Set<string>();
  const lvl = (g: GameDef, down = 0): number => Math.max(1, Math.min(g.levels, p.levelOf(g.id) - down));
  const free = (list: GameDef[]): GameDef[] => { const f = list.filter((g) => !used.has(g.id)); return f.length ? f : list; };
  const stop = (kind: TripStop['kind'], g: GameDef, focus: string[], rounds: number, down = 0): TripStop => {
    used.add(g.id);
    return { kind, gameId: g.id, level: lvl(g, down), focusItems: focus.slice(0, 6), rounds };
  };
  const stops: TripStop[] = [];
  const onIsland = (i: IslandId): GameDef[] => open.filter((g) => g.island === i);

  // 1 easy: a game with things she already knows, one level lower than she is on
  const knownCount = (g: GameDef): number => (items.get(g.id) || []).filter((it) => p.isKnown(it)).length;
  const easyPool = open.filter((g) => g.island === 'letters' || g.island === 'words' || g.island === 'numbers');
  if (easyPool.length) {
    const best = easyPool.slice().sort((a, b) => knownCount(b) - knownCount(a));
    const g = rng.pick(best.slice(0, Math.min(3, best.length)));
    const known = (items.get(g.id) || []).filter((it) => p.isKnown(it));
    stops.push(stop('easy', g, rng.shuffle(known), 5, 1));
  }
  // 2 new: items never seen
  let bestNew: { g: GameDef; fresh: string[] } | null = null;
  for (const g of free(open)) {
    const fresh = p.unseen(items.get(g.id) || []);
    if (fresh.length && (!bestNew || fresh.length > bestNew.fresh.length)) bestNew = { g, fresh };
  }
  if (bestNew) stops.push(stop('new', bestNew.g, bestNew.fresh, 6));
  // 3 review: the game with most due items
  let bestDue: { g: GameDef; due: string[] } | null = null;
  for (const g of free(open)) {
    const due = p.due(items.get(g.id) || []);
    if (due.length && (!bestDue || due.length > bestDue.due.length)) bestDue = { g, due };
  }
  if (bestDue) stops.push(stop('review', bestDue.g, bestDue.due, 6));
  // 4 write, 5 read
  const w = onIsland('writing');
  if (w.length) { const g = rng.pick(free(w)); stops.push(stop('write', g, p.due(items.get(g.id) || []).concat(items.get(g.id) || []), 6)); }
  const r = onIsland('reading');
  if (r.length) { const g = rng.pick(free(r)); stops.push(stop('read', g, p.due(items.get(g.id) || []).concat(items.get(g.id) || []), 6)); }
  // 6 music or numbers (alternate by day)
  const order: IslandId[] = day % 2 === 0 ? ['music', 'numbers'] : ['numbers', 'music'];
  for (const i of order) {
    const l = onIsland(i);
    if (l.length) { stops.push(stop('play', rng.pick(free(l)), [], 6)); break; }
  }
  // Pad up to five stops with other open games (words island etc.)
  while (stops.length < 5) {
    const rest = open.filter((g) => !used.has(g.id));
    if (!rest.length) break;
    const g = rng.pick(rest);
    stops.push(stop('review', g, p.due(items.get(g.id) || []), 6));
  }
  stops.push({ kind: 'reward', gameId: '', level: 1, focusItems: [], rounds: 0 });
  return stops;
}
