import { makeRng } from '@/core/rng';

/** Where a picture sits on a book page, in percent of the page. (x, y) is the bottom centre of the picture. */
export interface Spot { pic: string; x: number; y: number; w: number; air: boolean; shadow: boolean }

export const SCENES = ['bos', 'zee', 'strand', 'huis', 'tuin', 'kamer', 'keuken', 'school', 'straat', 'lucht', 'nacht', 'sneeuw', 'wei', 'kasteel'];

const AIR = new Set(['bij', 'ballon', 'duif', 'maan', 'ster', 'vlieg', 'vlinder', 'vogel', 'wolk', 'zon', 'raket', 'veer', 'regen', 'wind', 'vlieger', 'vleermuis', 'vliegtuig', 'komeet', 'bliksem', 'sneeuwvlok', 'regenboog']);
const WATER = new Set(['vis', 'zwaan', 'boot', 'schip', 'goudvis', 'walvis', 'dolfijn', 'kwal', 'haai', 'octopus', 'inktvis', 'schildpad', 'zeehond', 'kreeft', 'krab', 'eend', 'kogelvis', 'garnaal', 'zeilboot', 'veerboot']);

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Natural placing: flying things in the sky, animals and objects on the ground, boats and fish on the water. Same page, same arrangement. */
export function placePics(scene: string, pics: string[], seed: number): Spot[] {
  const rng = makeRng(seed);
  const zones: Record<string, string[]> = { air: [], water: [], ground: [], wide: [] };
  for (const p of pics) {
    let z = 'ground';
    if (scene === 'lucht') z = 'wide';
    else if (AIR.has(p)) z = 'air';
    else if ((scene === 'zee' || scene === 'strand') && WATER.has(p)) z = 'water';
    zones[z].push(p);
  }
  const out: Spot[] = [];
  const spread = (list: string[], x0: number, x1: number, ys: number[], w: number, air: boolean, shadow: boolean): void => {
    const order = rng.shuffle(list);
    const n = order.length;
    // equal slots across the zone, centred in each slot, so neighbours stay apart even when they share a height
    const xs = rng.shuffle(order.map((_, i) => x0 + ((i + 0.5) / n) * (x1 - x0)));
    order.forEach((p, i) => {
      const y = ys[(i + rng.int(2)) % ys.length];
      const y0 = Math.min(...ys), y1 = Math.max(...ys);
      const depth = air ? 1 : 0.9 + ((y - y0) / Math.max(1, y1 - y0)) * 0.2;
      out.push({ pic: p, x: Math.round(xs[i] * 10) / 10, y, w: Math.round(w * depth * 10) / 10, air, shadow });
    });
  };
  const total = pics.length;
  const base = total <= 1 ? 33 : total === 2 ? 29 : 25;
  if (zones.air.length) spread(zones.air, 18, 82, [34, 41, 37], Math.min(24, base * 0.8), true, false);
  if (zones.wide.length) spread(zones.wide, 14, 86, [52, 62, 46, 70], base, true, false);
  if (zones.water.length) {
    if (scene === 'zee') spread(zones.water, 16, 84, [70, 76, 84], base, false, false);
    else spread(zones.water, 16, 84, [54, 58], base * 0.9, false, false);
  }
  if (zones.ground.length) {
    if (scene === 'zee') spread(zones.ground, 14, 86, [56, 60], base, false, false);
    else if (scene === 'kamer' || scene === 'keuken' || scene === 'school') spread(zones.ground, 14, 86, [86, 91], base, false, true);
    else if (scene === 'strand') spread(zones.ground, 14, 86, [80, 87, 92], base, false, true);
    else spread(zones.ground, 14, 86, [80, 87, 92], base, false, true);
  }
  return out;
}
