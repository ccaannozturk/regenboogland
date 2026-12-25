import { content } from '@/core/content';
import type { Glyph, Pt, Stroke } from './engine';

export interface BoardSpec {
  strokes: Stroke[];
  /** glyph index per stroke */
  owner: number[];
  /** number of glyphs */
  count: number;
  /** x offset of each glyph and its advance (units) */
  xs: number[];
  w: number;
  /** view: y from `top`, height `h` */
  top: number;
  h: number;
  /** writing lines (letters) or none (paths) */
  lines: { sky: number; grass: number; ground: number } | null;
  keys: string[];
}

export interface StrokeFile { version: number; box: { sky: number; grass: number; ground: number; desc: number }; glyphs: Record<string, Glyph> }
let cached: StrokeFile | null = null;
export function strokeFile(): StrokeFile {
  if (!cached) cached = (content.file('strokes.json') as StrokeFile | undefined) || { version: 0, box: { sky: 16, grass: 50, ground: 100, desc: 150 }, glyphs: {} };
  return cached;
}
export function setStrokeFile(f: StrokeFile | null): void { cached = f; }
export function glyphOf(key: string): Glyph | undefined { return strokeFile().glyphs[key]; }
export function hasGlyph(key: string): boolean { return !!strokeFile().glyphs[key]; }

const shift = (s: Stroke, dx: number): Stroke => (s.dot ? { dot: [s.dot[0] + dx, s.dot[1]] } : { p: (s.p as Pt[]).map((p) => [p[0] + dx, p[1]] as Pt) });

/** Letters, digits or a whole word on one line: glyphs side by side with their advances. */
export function layoutText(keys: string[]): BoardSpec {
  const f = strokeFile();
  const strokes: Stroke[] = [];
  const owner: number[] = [];
  const xs: number[] = [];
  let x = 8;
  const present = keys.filter((k) => f.glyphs[k]);
  present.forEach((k, gi) => {
    const g = f.glyphs[k];
    xs.push(x);
    for (const s of g.strokes) { strokes.push(shift(s, x)); owner.push(gi); }
    x += g.adv - 2;
  });
  return { strokes, owner, count: present.length, xs, w: x + 6, top: 0, h: 152, lines: { sky: f.box.sky, grass: f.box.grass, ground: f.box.ground }, keys: present };
}

/** One free-form path (magic paths): view of 200 x 100 units, no lines. */
export function layoutPath(strokes: Stroke[]): BoardSpec {
  return { strokes, owner: strokes.map(() => 0), count: 1, xs: [0], w: 200, top: 0, h: 100, lines: null, keys: [] };
}
