import rawDescriptions from './descriptions.json';
import { content } from '@/core/content';
import type { Word } from '@/core/types';

/**
 * Checked Dutch riddles for Woordentuin (words.find L4, words.oddone L3, words.spy colour/category).
 * Backed by the 210 checked items in descriptions.json. Each riddle's spoken text is in content/voice-lines/words.json
 * under id `words.riddle.<w>`.
 */
export interface RiddleItem {
  w: string;
  d: string;
  cat: string;
  col: string[];
  tags: string[];
  claims: string[];
  art?: 'de' | 'het';
}

export const RIDDLES: readonly RiddleItem[] = rawDescriptions as RiddleItem[];

const BY_WORD = new Map<string, RiddleItem>();
for (const r of RIDDLES) BY_WORD.set(r.w, r);

export function riddleFor(w: string): RiddleItem | undefined {
  return BY_WORD.get(w);
}

/** Voice line id for a riddle (without leading 'v/'). */
export function riddleLineId(w: string): string {
  return 'words.riddle.' + w;
}

/** Which content/words.json themes overlap with a description category (used conservatively to reject ambiguous distractors). */
const CAT_THEMES: Record<string, string[]> = {
  eten: ['eten', 'fruit', 'groente', 'drinken'],
  dier: ['dieren', 'boerderij', 'huisdieren', 'vogels', 'insecten', 'zee'],
  voertuig: ['voertuigen', 'zee', 'ruimte'],
  kleding: ['kleding'],
  speelgoed: ['speelgoed', 'sport'],
  gereedschap: ['gereedschap'],
  huis: ['huis', 'drinken'],
  school: ['school'],
  instrument: ['muziek'],
  plant: ['planten', 'natuur'],
  lichaam: ['lichaam'],
  hemel: ['ruimte', 'weer', 'natuur', 'tijd'],
  weer: ['weer', 'natuur', 'tijd'],
  gebouw: ['plaatsen', 'huis', 'sprookjes'],
  mensen: ['mensen', 'beroepen', 'sprookjes'],
};

/**
 * Conservative check: returns true if `candidate` COULD fit `riddle`.
 * - If `candidate` is in RIDDLES, it fits when its `tags` hold EVERY claim of `riddle`.
 * - If `candidate` is NOT in RIDDLES, it is conservatively treated as fitting when its `words.json` themes overlap
 *   the riddle's category AND no non-category colour/trait claim rules it out (actually we simply only pick riddle
 *   distractors from RIDDLES so every single distractor has verified tags!).
 */
export function fitsRiddle(candidate: Word, riddle: RiddleItem): boolean {
  if (candidate.w === riddle.w) return true;
  const r = BY_WORD.get(candidate.w);
  if (r) {
    return riddle.claims.every((c) => r.tags.indexOf(c) >= 0);
  }
  const rel = CAT_THEMES[riddle.cat] || [];
  if (candidate.theme.some((t) => rel.indexOf(t) >= 0)) return true;
  return false;
}

/** Categories from descriptions.json that have clean spoken prompts in words.spy. */
export const SPY_CATS: { cat: string; lineId: string; label: string }[] = [
  { cat: 'dier', lineId: 'words.spy.cat.dier', label: 'een dier' },
  { cat: 'eten', lineId: 'words.spy.cat.eten', label: 'iets om te eten' },
  { cat: 'voertuig', lineId: 'words.spy.cat.voertuig', label: 'een voertuig' },
  { cat: 'kleding', lineId: 'words.spy.cat.kleding', label: 'kleding' },
  { cat: 'speelgoed', lineId: 'words.spy.cat.speelgoed', label: 'speelgoed' },
  { cat: 'instrument', lineId: 'words.spy.cat.instrument', label: 'een instrument' },
  { cat: 'plant', lineId: 'words.spy.cat.plant', label: 'een plant' },
  { cat: 'lichaam', lineId: 'words.spy.cat.lichaam', label: 'van je lichaam' },
  { cat: 'gebouw', lineId: 'words.spy.cat.gebouw', label: 'een gebouw' },
  { cat: 'gereedschap', lineId: 'words.spy.cat.gereedschap', label: 'gereedschap' },
  { cat: 'mensen', lineId: 'words.spy.cat.mensen', label: 'iemand' },
  { cat: 'school', lineId: 'words.spy.cat.school', label: 'van school' },
];

export const SPY_COLOURS: { col: string; lineId: string; hex: string }[] = [
  { col: 'rood', lineId: 'words.spy.col.rood', hex: '#ef5350' },
  { col: 'geel', lineId: 'words.spy.col.geel', hex: '#ffd23f' },
  { col: 'blauw', lineId: 'words.spy.col.blauw', hex: '#35b8ff' },
  { col: 'groen', lineId: 'words.spy.col.groen', hex: '#3ed598' },
  { col: 'oranje', lineId: 'words.spy.col.oranje', hex: '#ff9a3c' },
  { col: 'roze', lineId: 'words.spy.col.roze', hex: '#ff6fa8' },
  { col: 'bruin', lineId: 'words.spy.col.bruin', hex: '#9e6b43' },
  { col: 'zwart', lineId: 'words.spy.col.zwart', hex: '#3a3446' },
  { col: 'wit', lineId: 'words.spy.col.wit', hex: '#f4f4f8' },
  { col: 'grijs', lineId: 'words.spy.col.grijs', hex: '#8e93a2' },
];

/** Returns the Word object for each riddle whose word exists in content.words() with a picture. */
export function availableRiddles(): { riddle: RiddleItem; word: Word }[] {
  const out: { riddle: RiddleItem; word: Word }[] = [];
  for (const r of RIDDLES) {
    const w = content.word(r.w);
    if (w && w.pic) out.push({ riddle: r, word: w });
  }
  return out;
}

/** True when a word belongs to a description category (either directly in RIDDLES or via overlapping words.json themes). */
export function matchesCat(w: Word, cat: string): boolean {
  const r = BY_WORD.get(w.w);
  if (r) return r.cat === cat;
  const rel = CAT_THEMES[cat] || [];
  return w.theme.some((t) => rel.indexOf(t) >= 0);
}

/** True when a word could possibly have the given colour (checked conservatively). */
export function matchesCol(w: Word, col: string): boolean {
  const r = BY_WORD.get(w.w);
  if (!r) return true; // unknown colour: treat as possibly matching so we never pick it as a non-matching distractor
  return r.col.indexOf(col) >= 0;
}

/**
 * Words whose descriptions.json category label is inaccurate as an example for a child
 * (skipped by riddleWordsInCat, kept in matchesCat so they are never used as wrong answers for that group).
 */
const NOT_AN_EXAMPLE: readonly string[] = [
  'paddenstoel', // fungus, not a plant
  'tent',        // fabric shelter, not a building
  'microfoon',   // audio device, not a musical instrument
];

/** Returns words that belong to `cat` and exist with pictures in content.words(). */
export function riddleWordsInCat(cat: string): Word[] {
  const out: Word[] = [];
  for (const r of RIDDLES) {
    if (r.cat !== cat) continue;
    if (NOT_AN_EXAMPLE.indexOf(r.w) >= 0) continue;
    const w = content.word(r.w);
    if (w && w.pic) out.push(w);
  }
  return out;
}
