import { today } from './clock';
import { RAINBOW_AT, UNICORN_AT, UNICORN_COUNT, WARDROBE } from './catalog';
import { graphemeBox } from './curriculum';
import { content } from './content';
import { store } from './store';
import type { IslandId } from './types';

export function addStars(n: number): void {
  if (n <= 0) return;
  store.update((d) => { d.stars += n; d.starsTotal += n; });
}
export function addGems(n: number, milestone?: string): boolean {
  if (milestone && store.data.rewards.milestones.indexOf(milestone) >= 0) return false;
  store.update((d) => { d.gems += n; if (milestone) d.rewards.milestones.push(milestone); });
  return true;
}
export function addTime(island: IslandId | 'trip', ms: number): void {
  if (ms <= 0) return;
  const key = String(today());
  store.update((d) => {
    const day = d.time[key] || (d.time[key] = {});
    day[island] = (day[island] || 0) + Math.min(ms, 20 * 60000);
  });
}
export function timeToday(): number {
  const day = store.data.time[String(today())] || {};
  let n = 0;
  for (const k of Object.keys(day)) if (k !== 'trip') n += (day as Record<string, number>)[k] || 0;
  return n;
}

export function isOwned(id: string): boolean { return store.data.rewards.owned.indexOf(id) >= 0; }
export function buy(id: string): 'ok' | 'owned' | 'poor' | 'unknown' {
  const it = WARDROBE.find((w) => w.id === id);
  if (!it) return 'unknown';
  if (isOwned(id)) return 'owned';
  if (store.data.stars < it.price) return 'poor';
  store.update((d) => { d.stars -= it.price; d.rewards.owned.push(id); });
  return 'ok';
}
/** Wear or take off. Colours are always worn when chosen. */
export function wear(id: string): void {
  const it = WARDROBE.find((w) => w.id === id);
  if (!it || !isOwned(id)) return;
  store.update((d) => {
    if (it.slot === 'colour') { d.rewards.colour = id.split('.')[1]; d.rewards.worn.colour = id; return; }
    if (d.rewards.worn[it.slot] === id) delete d.rewards.worn[it.slot]; else d.rewards.worn[it.slot] = id;
  });
}

/** How many more unicorns could hatch now. */
export function unicornsWaiting(): number {
  const have = store.data.rewards.unicorns.length;
  let can = 0;
  for (let i = 0; i < UNICORN_COUNT; i++) if (store.data.starsTotal >= UNICORN_AT[i]) can = i + 1;
  return Math.max(0, can - have);
}
export function nextUnicornAt(): number {
  const have = store.data.rewards.unicorns.length;
  return have >= UNICORN_COUNT ? -1 : UNICORN_AT[have];
}
export function hatchUnicorn(name: string): string | null {
  if (unicornsWaiting() <= 0) return null;
  const id = 'u' + (store.data.rewards.unicorns.length + 1);
  store.update((d) => { d.rewards.unicorns.push({ id, name: name.trim().slice(0, 14) || 'Eenhoorn', day: today() }); });
  return id;
}

/** Sticker = a letter friend for every grapheme that reached box 3. Never taken away. Returns new ones. */
export function refreshStickers(): string[] {
  const gs: string[] = [];
  for (const g of content.curriculum().groups) gs.push(...g.graphemes);
  const fresh = gs.filter((g) => store.data.rewards.stickers.indexOf(g) < 0 && graphemeBox(g) >= 3);
  if (fresh.length) store.update((d) => { d.rewards.stickers.push(...fresh); });
  return fresh;
}

/** Rainbow colour count (0..7), based on mastered items, never goes down. Returns true when a colour was restored now. */
export function refreshRainbow(): boolean {
  let n = 0;
  const m = store.data.mastery;
  for (const k of Object.keys(m)) if (m[k].box >= 3) n++;
  let c = 0;
  for (let i = 0; i < RAINBOW_AT.length; i++) if (n >= RAINBOW_AT[i]) c = i + 1;
  if (c > store.data.rewards.rainbow) { store.update((d) => { d.rewards.rainbow = c; }); return true; }
  return false;
}
