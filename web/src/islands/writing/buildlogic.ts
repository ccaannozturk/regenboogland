import { content } from '@/core/content';
import type { Rng } from '@/core/rng';
import type { ProgressView, Word } from '@/core/types';
import { pickGraphemeDistractors, soundKey } from '@/core/variety';
import { usableWords } from '@/core/lexicon';

export interface Tile { key: string; g: string }
export interface BuildQ { word: Word; slots: string[]; tiles: Tile[] }

const irregular = (w: Word): boolean => !!(w as Word & { irr?: boolean }).irr;
const regular = (w: Word): boolean => !irregular(w) && !!w.pic && w.g.join('') === w.w && w.g.length >= 2;

/** Candidate words for a level: regular, pictured, only open graphemes; longer and with double-letter sounds as the level goes up. */
export function buildWords(p: ProgressView, level: number): Word[] {
  const max = [0, 3, 4, 5, 6][Math.max(1, Math.min(4, level))];
  const all = usableWords(p).filter((w) => regular(w) && w.g.length <= max);
  if (level >= 4) {
    const multi = all.filter((w) => w.g.some((g) => g.length > 1));
    if (multi.length >= 6) return multi;
  }
  if (level >= 2) { const longer = all.filter((w) => w.g.length >= Math.min(max, 3)); if (longer.length >= 6) return longer; }
  return all;
}

/** Extra tiles: never a grapheme the word needs, never a grapheme that sounds like one of the word's. */
function extras(p: ProgressView, word: Word, level: number, rng: Rng): string[] {
  const open = p.graphemes();
  const need = word.g;
  const needSound = need.map(soundKey);
  const ok = (g: string): boolean => need.indexOf(g) < 0 && needSound.indexOf(soundKey(g)) < 0;
  const out: string[] = [];
  const add = (g: string): void => { if (ok(g) && out.indexOf(g) < 0 && out.every((x) => soundKey(x) !== soundKey(g)) && p.isGraphemeOpen(g)) out.push(g); };
  if (level === 2) for (const g of rng.shuffle(open)) { if (out.length >= 2) break; add(g); }
  if (level >= 3) {
    for (const t of rng.shuffle(need)) for (const g of pickGraphemeDistractors(t, open, 2, 'look', rng, true)) { if (out.length < 3) add(g); }
    for (const g of rng.shuffle(open)) { if (out.length >= 3) break; add(g); }
  }
  if (level >= 4) {
    // the letters of a double-letter sound as separate tiles: only the one tile "aa" is right
    for (const t of need) if (t.length > 1) for (const ch of t.split('')) add(ch);
  }
  return out.slice(0, level >= 4 ? 4 : 3);
}

export function makeBuild(p: ProgressView, word: Word, level: number, rng: Rng): BuildQ {
  const tiles: Tile[] = word.g.map((g, i) => ({ key: 't' + i, g }));
  extras(p, word, level, rng).forEach((g, i) => tiles.push({ key: 'x' + i, g }));
  let order = rng.shuffle(tiles);
  if (level === 1 && word.g.length > 1) {
    for (let k = 0; k < 6 && order.every((t, i) => t.g === word.g[i]); k++) order = rng.shuffle(tiles);
  }
  return { word, slots: word.g.slice(), tiles: order };
}

export const wordBank = (): Word[] => content.words();
