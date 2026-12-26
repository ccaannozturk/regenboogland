import rawShapes from './shapes.json';
import { content } from '@/core/content';
import { wordsOfTheme } from '@/core/lexicon';
import type { Word } from '@/core/types';

/**
 * Curated domain data for Woordentuin: themes (with scene styling and overlap families),
 * opposite pairs, plural/diminutive noun forms (for de/het level 3), silhouette shape helpers,
 * and non-overlapping scene slot coordinates for words.explore and words.spy.
 */

/* ======================= themes ======================= */
export interface ThemeMeta {
  id: string;
  label: string;
  scene: 'garden' | 'kitchen' | 'home' | 'meadow' | 'sky' | 'play' | 'town' | 'sea';
  icon: string;
  tier: 1 | 2 | 3;
}

export const THEME_META: Record<string, ThemeMeta> = {
  dieren: { id: 'dieren', label: 'Dieren', scene: 'meadow', icon: 'leeuw', tier: 1 },
  eten: { id: 'eten', label: 'Eten', scene: 'kitchen', icon: 'appel', tier: 1 },
  huis: { id: 'huis', label: 'In huis', scene: 'home', icon: 'huis', tier: 1 },
  kleding: { id: 'kleding', label: 'Kleren', scene: 'home', icon: 'jas', tier: 1 },
  speelgoed: { id: 'speelgoed', label: 'Speelgoed', scene: 'play', icon: 'bal', tier: 1 },
  lichaam: { id: 'lichaam', label: 'Mijn lichaam', scene: 'play', icon: 'hand', tier: 1 },
  voertuigen: { id: 'voertuigen', label: 'Voertuigen', scene: 'town', icon: 'auto', tier: 2 },
  natuur: { id: 'natuur', label: 'Natuur', scene: 'garden', icon: 'boom', tier: 2 },
  school: { id: 'school', label: 'School', scene: 'home', icon: 'boek', tier: 2 },
  boerderij: { id: 'boerderij', label: 'Boerderij', scene: 'meadow', icon: 'koe', tier: 2 },
  vogels: { id: 'vogels', label: 'Vogels', scene: 'sky', icon: 'uil', tier: 2 },
  planten: { id: 'planten', label: 'Planten', scene: 'garden', icon: 'bloem', tier: 2 },
  feest: { id: 'feest', label: 'Feest', scene: 'play', icon: 'taart', tier: 2 },
  weer: { id: 'weer', label: 'Het weer', scene: 'sky', icon: 'regenboog', tier: 2 },
  sport: { id: 'sport', label: 'Sport', scene: 'meadow', icon: 'voetbal', tier: 2 },
  zee: { id: 'zee', label: 'De zee', scene: 'sea', icon: 'vis', tier: 3 },
  fruit: { id: 'fruit', label: 'Fruit', scene: 'kitchen', icon: 'banaan', tier: 3 },
  groente: { id: 'groente', label: 'Groente', scene: 'garden', icon: 'wortel', tier: 3 },
  muziek: { id: 'muziek', label: 'Muziek', scene: 'play', icon: 'gitaar', tier: 3 },
  gereedschap: { id: 'gereedschap', label: 'Gereedschap', scene: 'town', icon: 'hamer', tier: 3 },
  insecten: { id: 'insecten', label: 'Beestjes', scene: 'garden', icon: 'vlinder', tier: 3 },
  drinken: { id: 'drinken', label: 'Drinken', scene: 'kitchen', icon: 'melk', tier: 3 },
  beroepen: { id: 'beroepen', label: 'Beroepen', scene: 'town', icon: 'dokter', tier: 3 },
  mensen: { id: 'mensen', label: 'Mensen', scene: 'town', icon: 'koning', tier: 3 },
  sprookjes: { id: 'sprookjes', label: 'Sprookjes', scene: 'sky', icon: 'kroon', tier: 3 },
  ruimte: { id: 'ruimte', label: 'Ruimte', scene: 'sky', icon: 'raket', tier: 3 },
  kleuren: { id: 'kleuren', label: 'Kleuren', scene: 'play', icon: 'rood', tier: 3 },
  gevoelens: { id: 'gevoelens', label: 'Gevoelens', scene: 'play', icon: 'blij', tier: 3 },
  acties: { id: 'acties', label: 'Doen', scene: 'play', icon: 'dansen', tier: 3 },
  plaatsen: { id: 'plaatsen', label: 'Plekken', scene: 'town', icon: 'kasteel', tier: 3 },
  tijd: { id: 'tijd', label: 'Tijd', scene: 'sky', icon: 'klok', tier: 3 },
  huisdieren: { id: 'huisdieren', label: 'Huisdieren', scene: 'home', icon: 'hond', tier: 3 },
};

export const EXPLORE_THEMES: string[] = Object.keys(THEME_META);

/** Theme families that overlap in meaning: words.oddone never takes the odd one out from the same family. */
export const THEME_FAMILIES: string[][] = [
  ['dieren', 'boerderij', 'huisdieren', 'vogels', 'insecten', 'zee'],
  ['eten', 'fruit', 'groente', 'drinken'],
  ['natuur', 'planten', 'weer', 'ruimte', 'tijd'],
  ['mensen', 'beroepen', 'sprookjes'],
  ['voertuigen', 'zee', 'ruimte'],
  ['speelgoed', 'sport', 'feest'],
  ['huis', 'school', 'gereedschap', 'drinken'],
  ['gevoelens', 'acties'],
];

/** Broad themes suitable for words.oddone L1. */
export const ODD_BROAD_THEMES: string[] = [
  'dieren', 'eten', 'voertuigen', 'kleding', 'huis', 'speelgoed', 'muziek', 'lichaam', 'school', 'gereedschap', 'kleuren', 'ruimte',
];

/** Narrower themes suitable for words.oddone L2. */
export const ODD_NARROW_THEMES: string[] = [
  'fruit', 'groente', 'vogels', 'insecten', 'zee', 'boerderij', 'drinken', 'vormen', 'gevoelens', 'beroepen', 'planten', 'weer', 'sport', 'muziek', 'sprookjes',
];

export function themesRelated(t1: string, t2: string): boolean {
  if (t1 === t2) return true;
  return THEME_FAMILIES.some((f) => f.indexOf(t1) >= 0 && f.indexOf(t2) >= 0);
}

/** True when word w belongs to theme t or any theme semantically overlapping with t. */
export function wordInThemeFamily(w: Word, theme: string): boolean {
  return w.theme.some((t) => themesRelated(t, theme));
}

/**
 * Words loosely linked to a theme in content/words.json that are not true examples of that theme.
 * Excluded by membersOfTheme (explore, memory, odd-one-out "same", and theme size thresholds),
 * while kept in w.theme and wordInThemeFamily so they are never picked as the odd one out of their own theme.
 */
export const THEME_EXCLUDED: Record<string, readonly string[]> = {
  vogels: ['vleermuis', 'nest', 'veer'],
  lichaam: ['zeep', 'bad', 'spons', 'bril', 'tandenborstel', 'toilet', 'zonnebril', 'pleister', 'douche', 'thermometer', 'voetstappen', 'kam'],
  kleding: ['diamant', 'koffer', 'paraplu', 'lint'],
  eten: ['bestek', 'bord', 'pan', 'vork', 'lepel', 'pot', 'blik', 'jampot', 'ijsblokje', 'lekker', 'kastanje'],
  // motor is kept: web/public/assets/img/motor.webp shows a motorbike, not an engine.
  voertuigen: ['spoor', 'straat', 'anker', 'benzinepomp', 'station', 'bushalte', 'helm', 'koffer', 'weg', 'stoplicht', 'tankstation', 'autosleutel', 'wiel', 'parachute', 'winkelwagen'],
  gereedschap: ['batterij', 'stekker', 'baksteen'],
  speelgoed: ['kist'],
  insecten: ['spinnenweb'],
  sport: ['brons', 'goud', 'zilver'],
  beroepen: ['doktersjas'],
  zee: ['goudvis'],
  mensen: ['spook', 'robot'],
  drinken: ['druppel'],
};

/** Members of a theme suitable as examples in games (wordsOfTheme minus THEME_EXCLUDED). */
export function membersOfTheme(theme: string): Word[] {
  const skip = THEME_EXCLUDED[theme];
  const all = wordsOfTheme(theme);
  if (!skip) return all;
  return all.filter((w) => skip.indexOf(w.w) < 0);
}

/* ======================= opposites ======================= */
export type OppPair = readonly [string, string];

/** 20 indisputable, pairwise non-confusable Dutch opposite pairs where both words exist in content/words.json with pictures. */
export const OPPOSITES: readonly OppPair[] = [
  ['groot', 'klein'],
  ['hoog', 'laag'],
  ['snel', 'langzaam'],
  ['blij', 'verdrietig'],
  ['heet', 'koud'],
  ['nat', 'droog'],
  ['open', 'dicht'],
  ['binnen', 'buiten'],
  ['boven', 'onder'],
  ['omhoog', 'omlaag'],
  ['links', 'rechts'],
  ['ja', 'nee'],
  ['start', 'stop'],
  ['plus', 'min'],
  ['sterk', 'zwak'],
  ['goed', 'slecht'],
  ['hard', 'zacht'],
  ['zomer', 'winter'],
  ['huilen', 'lachen'],
  ['zwart', 'wit'],
];

/** Semantic clusters of opposites so related pairs (e.g. blij/verdrietig and huilen/lachen) do not collide as distractors. */
const OPP_CLUSTER: string[][] = [
  ['blij', 'verdrietig', 'huilen', 'lachen', 'boos', 'lief'],
  ['heet', 'koud', 'zomer', 'winter', 'vuur', 'ijs'],
  ['dag', 'nacht', 'ochtend', 'avond', 'zon', 'maan'],
  ['boven', 'onder', 'omhoog', 'omlaag', 'hoog', 'laag'],
  ['man', 'vrouw', 'papa', 'mama', 'opa', 'oma', 'jongen', 'meisje'],
  ['goed', 'slecht', 'ja', 'nee'],
  ['open', 'dicht', 'binnen', 'buiten'],
];

export function oppsTooClose(a: string, b: string): boolean {
  if (a === b) return true;
  return OPP_CLUSTER.some((c) => c.indexOf(a) >= 0 && c.indexOf(b) >= 0);
}

/* ======================= de / het plural & diminutive forms ======================= */
export interface NounForm {
  w: string;
  pl: string;
  dim: string;
}

/** 44 checked countable Dutch nouns with exact plural (always de) and diminutive (always het) forms. */
export const DEHET_FORMS: readonly NounForm[] = [
  { w: 'kat', pl: 'katten', dim: 'katje' },
  { w: 'hond', pl: 'honden', dim: 'hondje' },
  { w: 'vis', pl: 'vissen', dim: 'visje' },
  { w: 'kip', pl: 'kippen', dim: 'kippetje' },
  { w: 'beer', pl: 'beren', dim: 'beertje' },
  { w: 'muis', pl: 'muizen', dim: 'muisje' },
  { w: 'koe', pl: 'koeien', dim: 'koetje' },
  { w: 'kikker', pl: 'kikkers', dim: 'kikkertje' },
  { w: 'vlinder', pl: 'vlinders', dim: 'vlindertje' },
  { w: 'slak', pl: 'slakken', dim: 'slakje' },
  { w: 'boom', pl: 'bomen', dim: 'boompje' },
  { w: 'bloem', pl: 'bloemen', dim: 'bloempje' },
  { w: 'tulp', pl: 'tulpen', dim: 'tulpje' },
  { w: 'huis', pl: 'huizen', dim: 'huisje' },
  { w: 'boot', pl: 'boten', dim: 'bootje' },
  { w: 'boek', pl: 'boeken', dim: 'boekje' },
  { w: 'bal', pl: 'ballen', dim: 'balletje' },
  { w: 'bed', pl: 'bedden', dim: 'bedje' },
  { w: 'stoel', pl: 'stoelen', dim: 'stoeltje' },
  { w: 'deur', pl: 'deuren', dim: 'deurtje' },
  { w: 'raam', pl: 'ramen', dim: 'raampje' },
  { w: 'sok', pl: 'sokken', dim: 'sokje' },
  { w: 'schoen', pl: 'schoenen', dim: 'schoentje' },
  { w: 'muts', pl: 'mutsen', dim: 'mutsje' },
  { w: 'pet', pl: 'petten', dim: 'petje' },
  { w: 'hoed', pl: 'hoeden', dim: 'hoedje' },
  { w: 'fiets', pl: 'fietsen', dim: 'fietsje' },
  { w: 'auto', pl: "auto's", dim: 'autootje' },
  { w: 'trein', pl: 'treinen', dim: 'treintje' },
  { w: 'appel', pl: 'appels', dim: 'appeltje' },
  { w: 'peer', pl: 'peren', dim: 'peertje' },
  { w: 'banaan', pl: 'bananen', dim: 'banaantje' },
  { w: 'ster', pl: 'sterren', dim: 'sterretje' },
  { w: 'wolk', pl: 'wolken', dim: 'wolkje' },
  { w: 'paard', pl: 'paarden', dim: 'paardje' },
  { w: 'varken', pl: 'varkens', dim: 'varkentje' },
  { w: 'schaap', pl: 'schapen', dim: 'schaapje' },
  { w: 'konijn', pl: 'konijnen', dim: 'konijntje' },
  { w: 'eend', pl: 'eenden', dim: 'eendje' },
  { w: 'taart', pl: 'taarten', dim: 'taartje' },
  { w: 'klok', pl: 'klokken', dim: 'klokje' },
  { w: 'lamp', pl: 'lampen', dim: 'lampje' },
  { w: 'pan', pl: 'pannen', dim: 'pannetje' },
  { w: 'kroon', pl: 'kronen', dim: 'kroontje' },
];

export function formLineId(kind: 'pl' | 'dim' | 'bare_pl' | 'bare_dim', w: string): string {
  return 'words.form.' + kind + '.' + w;
}

/* ======================= shapes (silhouettes + zoom focus) ======================= */
export interface ShapeInfo {
  m: string;
  b: number;
  f: number[] | null;
  lb: number | null;
}

const SHAPES: Record<string, ShapeInfo> = rawShapes;
const POP4 = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

export function shapeOf(pic: string): ShapeInfo | undefined {
  return SHAPES[pic];
}

export function hasZoomFocus(pic: string): boolean {
  const s = SHAPES[pic];
  return !!s && s.f !== null;
}

export function zoomFocus(pic: string): [number, number] {
  const s = SHAPES[pic];
  return s && s.f && s.f.length >= 2 ? [s.f[0], s.f[1]] : [50, 50];
}

export function localBin(pic: string): number | null {
  const s = SHAPES[pic];
  return s ? s.lb : null;
}

/** Intersection-over-Union (0..1) of two 16x16 silhouette masks. Returns 1 when either mask is missing. */
export function maskIoU(picA: string, picB: string): number {
  const a = SHAPES[picA], b = SHAPES[picB];
  if (!a || !b || a.m.length !== 64 || b.m.length !== 64) return 1;
  let inter = 0;
  let union = 0;
  for (let i = 0; i < 64; i++) {
    const na = parseInt(a.m[i], 16);
    const nb = parseInt(b.m[i], 16);
    inter += POP4[na & nb];
    union += POP4[na | nb];
  }
  return union === 0 ? 1 : inter / union;
}

/** Count opaque bits of a shape mask (used to skip full-square emojis as shadows). */
export function maskFillRatio(pic: string): number {
  const a = SHAPES[pic];
  if (!a || a.m.length !== 64) return 1;
  let ones = 0;
  for (let i = 0; i < 64; i++) ones += POP4[parseInt(a.m[i], 16)];
  return ones / 256;
}

/** True when two pictures share at least one colour bin. */
export function colourBinsOverlap(picA: string, picB: string): boolean {
  const a = SHAPES[picA], b = SHAPES[picB];
  if (!a || !b) return true;
  return (a.b & b.b) !== 0;
}

/** All pictured nouns (plus extra clear visual words) usable for Woordentuin. */
export function picturedWords(): Word[] {
  return content.words().filter((w) => !!w.pic);
}

/**
 * Pictured words whose article is accepted as both 'de' and 'het' in Dutch
 * (Woordenlijst: m/o, v/o or m/v/o). Never used in words.dehet: either answer would be right.
 */
export const DEHET_EXCLUDED: readonly string[] = [
  'boeket', 'circus', 'doek', 'gum', 'knoflook', 'liniaal', 'luipaard', 'popcorn', 'schilderij', 'shirt', 'snoep',
];

/** Nouns that carry one article ('de' or 'het') and a picture; dual-article words are left out. */
export function articleWords(art?: 'de' | 'het'): Word[] {
  return content.words().filter((w) => !!w.pic && DEHET_EXCLUDED.indexOf(w.w) < 0 && (art ? w.art === art : w.art === 'de' || w.art === 'het'));
}

/* ======================= non-overlapping scene slots (left %, top % inside 12.8u x 7.5u body) ======================= */
export interface SceneSlot { x: number; y: number }

export const EXPLORE_SLOTS: SceneSlot[] = [
  { x: 10, y: 18 }, { x: 30, y: 12 }, { x: 52, y: 16 }, { x: 74, y: 14 },
  { x: 18, y: 54 }, { x: 40, y: 52 }, { x: 62, y: 56 }, { x: 84, y: 50 },
];

export const SURPRISE_SLOTS: SceneSlot[] = [
  { x: 89, y: 20 }, { x: 5, y: 68 }, { x: 46, y: 77 }, { x: 90, y: 74 },
];

export const SPY_SLOTS_6: SceneSlot[] = [
  { x: 15, y: 24 }, { x: 48, y: 20 }, { x: 80, y: 25 },
  { x: 20, y: 64 }, { x: 52, y: 66 }, { x: 82, y: 64 },
];

export const SPY_SLOTS_8: SceneSlot[] = [
  { x: 13, y: 22 }, { x: 37, y: 19 }, { x: 62, y: 22 }, { x: 86, y: 20 },
  { x: 16, y: 64 }, { x: 40, y: 66 }, { x: 65, y: 64 }, { x: 87, y: 66 },
];

export const SPY_SLOTS_10: SceneSlot[] = [
  { x: 11, y: 22 }, { x: 30, y: 19 }, { x: 50, y: 22 }, { x: 70, y: 19 }, { x: 89, y: 22 },
  { x: 12, y: 65 }, { x: 31, y: 67 }, { x: 51, y: 64 }, { x: 71, y: 67 }, { x: 89, y: 65 },
];
