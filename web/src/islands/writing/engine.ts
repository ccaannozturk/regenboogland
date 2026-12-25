/**
 * Tracing engine: pure, no DOM. A "glyph" is an ordered list of strokes (polylines, or one dot). The tracer follows the finger along the
 * current stroke: ordered progress, start zone, direction, tolerance by level, lifting allowed (continue where you stopped), small slips
 * forgiven, scribbles refused. All numbers are glyph units (x-height 50, ground line 100).
 */
export type Pt = [number, number];
export interface Stroke { p?: Pt[]; dot?: Pt }
export interface Glyph { adv: number; strokes: Stroke[] }

export interface TraceCfg {
  /** distance from the path that counts as on the path */
  tol: number;
  /** distance from the first point that counts as a start */
  startTol: number;
  /** share of the stroke that must be covered when the pen is lifted */
  complete: number;
  /** length the finger may stay off the path before it counts as a slip too far */
  slip: number;
  /** scribble limit: drawn length / stroke length */
  maxDraw: number;
}

export function cfgForLevel(level: number, scale = 1): TraceCfg {
  const l = Math.max(1, Math.min(4, Math.round(level)));
  const tol = [0, 21, 18, 16, 16][l] * scale;
  return { tol, startTol: tol * 1.35, complete: 0.85, slip: tol * 1.5, maxDraw: 2.6 };
}

export interface Prep {
  pts: Pt[];
  cum: number[];
  len: number;
  dot: boolean;
  start: Pt;
  end: Pt;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** resample every stroke to about `step` unit spacing */
export function prepare(strokes: Stroke[], step = 2): Prep[] {
  return strokes.map((s) => {
    if (s.dot || !s.p) {
      const d = s.dot || [0, 0];
      return { pts: [d], cum: [0], len: 0, dot: true, start: d, end: d };
    }
    const src = s.p;
    const pts: Pt[] = [src[0]];
    const cum: number[] = [0];
    let acc = 0;
    for (let i = 1; i < src.length; i++) {
      const a = src[i - 1], b = src[i];
      const seg = dist(a, b);
      const n = Math.max(1, Math.ceil(seg / step));
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const q: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        acc += dist(pts[pts.length - 1], q);
        pts.push(q); cum.push(acc);
      }
    }
    return { pts, cum, len: acc, dot: false, start: pts[0], end: pts[pts.length - 1] };
  });
}

export type Ev =
  | { t: 'none' }
  | { t: 'progress'; stroke: number; frac: number }
  | { t: 'lift'; stroke: number; frac: number }
  | { t: 'stroke'; stroke: number; done: boolean }
  /** soft: the touch started somewhere that is not the start of the current stroke */
  | { t: 'badstart'; stroke: number }
  | { t: 'wrongorder'; stroke: number; want: number }
  /** misses */
  | { t: 'off'; stroke: number }
  | { t: 'reversed'; stroke: number }
  | { t: 'scribble'; stroke: number };

export const MISS_EVENTS = ['off', 'reversed', 'scribble'];
export function isMiss(e: Ev): boolean { return MISS_EVENTS.indexOf(e.t) >= 0; }

export class Tracer {
  readonly prep: Prep[];
  cur = 0;
  /** arc length matched on the current stroke */
  cursor = 0;
  active = false;
  done = false;
  private drawn = 0;
  private off = 0;
  private last: Pt | null = null;
  private consumed = false;
  /** finger positions of the current stroke (thinned), used to check that the whole path was covered */
  private trail: Pt[] = [];

  constructor(strokes: Stroke[], readonly cfg: TraceCfg) {
    this.prep = prepare(strokes);
  }

  get frac(): number {
    const s = this.prep[this.cur];
    return s && s.len > 0 ? Math.min(1, this.cursor / s.len) : 0;
  }
  get strokeCount(): number { return this.prep.length; }

  /** nearest point on stroke between arc lengths lo..hi: returns [distance, arc length] */
  private nearest(s: Prep, p: Pt, lo: number, hi: number): [number, number] {
    let best = 1e9, bs = 0;
    // binary search for first index with cum >= lo
    let a = 0, b = s.cum.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (s.cum[m] < lo) a = m + 1; else b = m; }
    for (let i = a; i < s.pts.length && s.cum[i] <= hi; i++) {
      const d = dist(s.pts[i], p);
      if (d < best) { best = d; bs = s.cum[i]; }
    }
    return [best, bs];
  }

  private resetStroke(): void { this.trail = []; this.cursor = 0; this.active = false; this.drawn = 0; this.off = 0; this.last = null; }

  private fail(t: 'off' | 'reversed' | 'scribble'): Ev {
    const stroke = this.cur;
    this.resetStroke();
    this.consumed = true;
    return { t, stroke } as Ev;
  }

  /** share of the stroke's points that the finger passed near: refuses a different shape that only starts and ends alike */
  private coverage(s: Prep): number {
    const t = this.trail;
    if (t.length < 2 || s.len === 0) return 1;
    const lim = this.cfg.tol * 1.3;
    let hit = 0, n = 0;
    for (let i = 0; i < s.pts.length; i += 2) {
      n++;
      const q = s.pts[i];
      let ok = false;
      for (let j = 1; j < t.length && !ok; j++) {
        const a = t[j - 1], b = t[j];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const l2 = dx * dx + dy * dy;
        let u = l2 > 0 ? ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2 : 0;
        u = Math.max(0, Math.min(1, u));
        if (Math.hypot(q[0] - (a[0] + dx * u), q[1] - (a[1] + dy * u)) <= lim) ok = true;
      }
      if (ok) hit++;
    }
    // and the other way round: the finger must stay near the path (a bigger shape that happens to cover the path is a different letter)
    let near = 0;
    const lim2 = this.cfg.tol * 1.5;
    for (const q of t) {
      let best = 1e9;
      for (let i = 0; i < s.pts.length; i += 2) { const d = dist(q, s.pts[i]); if (d < best) best = d; }
      if (best <= lim2) near++;
    }
    return Math.min(hit / n, (near / t.length) / 0.9 * 0.8 + 0.0);
  }

  private completeStroke(): Ev {
    const s0 = this.prep[this.cur];
    if (!s0.dot && this.coverage(s0) < 0.8) return this.fail('off');
    const stroke = this.cur;
    this.resetStroke();
    this.cur += 1;
    this.consumed = true;
    if (this.cur >= this.prep.length) { this.done = true; return { t: 'stroke', stroke, done: true }; }
    return { t: 'stroke', stroke, done: false };
  }

  pointerDown(p: Pt): Ev {
    if (this.done) return { t: 'none' };
    this.consumed = false;
    this.last = p;
    this.drawn = 0;
    this.off = 0;
    if (this.cursor === 0) this.trail = [p]; else this.trail.push(p);
    const s = this.prep[this.cur];
    const c = this.cfg;
    if (s.dot) {
      if (dist(p, s.start) <= c.startTol * 1.3) return this.completeStroke();
      return this.misplaced(p);
    }
    if (this.cursor > 0) {
      // continue where she stopped, or start the stroke again from its start
      const [d, sArc] = this.nearest(s, p, Math.max(0, this.cursor - c.tol * 1.5), this.cursor + c.tol * 3);
      if (d <= c.tol * 1.35) { this.active = true; this.cursor = Math.max(this.cursor, sArc); return { t: 'progress', stroke: this.cur, frac: this.frac }; }
      if (dist(p, s.start) <= c.startTol) { this.cursor = 0; this.active = true; return { t: 'progress', stroke: this.cur, frac: 0 }; }
      return { t: 'badstart', stroke: this.cur };
    }
    if (dist(p, s.start) <= c.startTol) { this.active = true; return { t: 'progress', stroke: this.cur, frac: 0 }; }
    return this.misplaced(p);
  }

  private misplaced(p: Pt): Ev {
    for (let k = this.cur + 1; k < this.prep.length; k++) {
      if (dist(p, this.prep[k].start) <= this.cfg.startTol * 0.9 && dist(p, this.prep[this.cur].start) > this.cfg.startTol * 1.2) return { t: 'wrongorder', stroke: this.cur, want: k };
    }
    return { t: 'badstart', stroke: this.cur };
  }

  pointerMove(p: Pt): Ev {
    if (this.done || !this.active || this.consumed) return { t: 'none' };
    const s = this.prep[this.cur];
    const c = this.cfg;
    const stepLen = this.last ? dist(this.last, p) : 0;
    this.drawn += stepLen;
    this.last = p;
    if (this.trail.length < 600) this.trail.push(p);
    if (this.drawn > Math.max(70, s.len * c.maxDraw + 40)) return this.fail('scribble');
    const [d, sArc] = this.nearest(s, p, Math.max(0, this.cursor - c.tol * 1.2), this.cursor + Math.max(c.tol * 3.2, 48));
    if (d <= c.tol) {
      this.off = 0;
      if (sArc > this.cursor) this.cursor = sArc;
      if (this.cursor >= s.len * 0.97) return this.completeStroke();
      return { t: 'progress', stroke: this.cur, frac: this.frac };
    }
    // off the path: small slips are forgiven while she stays close and comes back
    this.off += stepLen;
    const [dg] = this.nearest(s, p, 0, s.len);
    if (dg > c.tol * 2.4 || this.off > c.slip) {
      // far away: wrong direction (towards the start, behind the cursor) or just off
      const [, backArc] = this.nearest(s, p, 0, s.len);
      if (this.cursor < s.len * 0.3 && backArc < this.cursor - c.tol) return this.fail('reversed');
      return this.fail('off');
    }
    return { t: 'none' };
  }

  pointerUp(): Ev {
    if (this.done || !this.active) { this.active = false; return { t: 'none' }; }
    this.active = false;
    this.last = null;
    if (this.consumed) return { t: 'none' };
    const s = this.prep[this.cur];
    if (this.cursor >= s.len * this.cfg.complete) return this.completeStroke();
    if (this.cursor < s.len * 0.08) { this.cursor = 0; return { t: 'none' }; }
    return { t: 'lift', stroke: this.cur, frac: this.frac };
  }
}

/** Run a whole synthetic trace (list of strokes of points) through a fresh tracer; used by tests and the autoplayer. */
export function runTrace(strokes: Stroke[], trace: Pt[][], cfg: TraceCfg): { done: boolean; strokes: number; events: Ev[] } {
  const t = new Tracer(strokes, cfg);
  const events: Ev[] = [];
  for (const line of trace) {
    if (!line.length) continue;
    events.push(t.pointerDown(line[0]));
    for (let i = 1; i < line.length; i++) events.push(t.pointerMove(line[i]));
    events.push(t.pointerUp());
  }
  return { done: t.done, strokes: t.cur, events };
}
