import { content } from './content';
import type { ProgressView, Word } from './types';

/** Words whose graphemes are all open (PLAN rule 2: only known sounds). */
export function usableWords(p: ProgressView): Word[] {
  return content.words().filter((w) => p.canUseWord(w));
}
/** Usable words whose first grapheme is g (each has a picture). */
export function wordsStartingWith(g: string, p: ProgressView): Word[] {
  return usableWords(p).filter((w) => w.g[0] === g);
}
export function wordsContaining(g: string, p: ProgressView): Word[] {
  return usableWords(p).filter((w) => w.g.indexOf(g) >= 0);
}
export function wordsEndingWith(g: string, p: ProgressView): Word[] {
  return usableWords(p).filter((w) => w.g[w.g.length - 1] === g);
}
/** Words for one grapheme with the grapheme at any position, first-position ones first. */
export function wordsFor(g: string, p: ProgressView): Word[] {
  const a = wordsStartingWith(g, p);
  const b = wordsContaining(g, p).filter((w) => w.g[0] !== g);
  return a.concat(b);
}
export function wordsOfTheme(theme: string): Word[] {
  return content.words().filter((w) => w.theme.indexOf(theme) >= 0);
}
export function themes(): string[] {
  const s = new Set<string>();
  for (const w of content.words()) for (const t of w.theme) s.add(t);
  return Array.from(s).sort();
}
export function wordItem(w: Word | string): string { return 'word:' + (typeof w === 'string' ? w : w.w); }
export function grItem(g: string): string { return 'gr:' + g; }
