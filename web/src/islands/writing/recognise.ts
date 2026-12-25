/**
 * Tolerant letter recogniser on the same stroke data: a point-cloud matcher in the style of $P (greedy cloud distance, ignores stroke order
 * and direction). Position on the line matters (o is small, O is tall), size and height may vary a little (scale/offset search).
 */
import type { Glyph, Pt, Stroke } from './engine';

const N = 32;

export function resamplePolys(polys: Pt[][], n: number = N): Pt[] {
  const segs = polys.filter((p) => p.length > 0);
  const lens = segs.map((p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; });
  // dots (zero length) get a small share
  const eff = lens.map((l) => (l < 1 ? 6 : l));
  const total = eff.reduce((a, b) => a + b, 0) || 1;
  const out: Pt[] = [];
  segs.forEach((p, si) => {
    const k = Math.max(2, Math.round((eff[si] / total) * n));
    if (lens[si] < 1) { for (let i = 0; i < k; i++) out.push([p[0][0], p[0][1]]); return; }
    const step = lens[si] / k;
    let acc = 0, next = step / 2;
    out.push(p[0]);
    for (let i = 1; i < p.length; i++) {
      let a = p[i - 1];
      const b = p[i];
      let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (acc + seg >= next && out.length < n * 2) {
        const t = (next - acc) / (seg || 1);
        const q: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        out.push(q);
        a = q; seg = Math.hypot(b[0] - a[0], b[1] - a[1]); acc = 0; next = step;
      }
      acc += seg;
    }
  });
  // exact length n by index sampling
  const res: Pt[] = [];
  for (let i = 0; i < n; i++) res.push(out[Math.min(out.length - 1, Math.floor((i * out.length) / n))]);
  return res;
}

function cloudDist(a: Pt[], b: Pt[], start: number): number {
  const n = a.length;
  const matched = new Array<boolean>(n).fill(false);
  let sum = 0;
  let i = start;
  let k = 0;
  do {
    let idx = -1, min = 1e9;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const d = Math.hypot(a[i][0] - b[j][0], a[i][1] - b[j][1]);
      if (d < min) { min = d; idx = j; }
    }
    matched[idx] = true;
    sum += (1 - k / n) * min;
    i = (i + 1) % n; k++;
  } while (i !== start);
  return sum;
}
export function cloudDistance(a: Pt[], b: Pt[]): number {
  const n = a.length;
  const step = Math.max(1, Math.floor(n / 4));
  let m = 1e9;
  for (let i = 0; i < n; i += step) m = Math.min(m, cloudDist(a, b, i), cloudDist(b, a, i));
  return m / n;
}

const tcache = new Map<string, Pt[]>();
export function templateCloud(key: string, g: Glyph): Pt[] {
  let c = tcache.get(key);
  if (!c) { c = resamplePolys(g.strokes.map((s) => s.p || [s.dot as Pt])); tcache.set(key, c); }
  return c;
}

function variants(user: Pt[], tc: Pt[]): Pt[][] {
  // translate in x so centroids agree; try a few scales about the ground line and small vertical offsets
  const cx = (p: Pt[]): number => p.reduce((a, q) => a + q[0], 0) / p.length;
  const dx = cx(tc) - cx(user);
  const out: Pt[][] = [];
  for (const k of [0.85, 1, 1.18]) for (const dy of [-8, 0, 8]) {
    const ux = cx(user);
    out.push(user.map((q) => [(q[0] - ux) * k + ux + dx, 100 + (q[1] - 100) * k + dy] as Pt));
  }
  return out;
}

/** distance between a user's strokes and one template (smaller is better) */
export function matchDistance(userPolys: Pt[][], key: string, g: Glyph): number {
  const user = resamplePolys(userPolys);
  const tc = templateCloud(key, g);
  let best = 1e9;
  for (const v of variants(user, tc)) best = Math.min(best, cloudDistance(v, tc));
  return best;
}

export interface Ranked { key: string; dist: number }
/** all candidates, best first */
export function rank(userPolys: Pt[][], glyphs: Record<string, Glyph>, candidates: string[]): Ranked[] {
  const out = candidates.filter((k) => glyphs[k]).map((k) => ({ key: k, dist: matchDistance(userPolys, k, glyphs[k]) }));
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

export function isRight(ranked: Ranked[], target: string, maxDist = 22, slack = 1.3): boolean {
  const t = ranked.find((r) => r.key === target);
  if (!t || !ranked.length) return false;
  return t.dist <= maxDist && t.dist <= ranked[0].dist * slack;
}

/**
 * Split strokes into `n` letters left to right by the largest horizontal gaps between stroke groups.
 * Uses x-interval gaps (suffix minX minus prefix maxX) so multi-stroke letters whose strokes overlap or
 * touch (m, a, b, d, k, f, t, i, j, ...) stay together instead of splitting on wide internal centres.
 */
export function segment(strokes: Pt[][], n: number): Pt[][][] {
  const valid = strokes.filter((s) => s.length > 0);
  if (n <= 1 || valid.length <= 1) return [valid.length ? valid : strokes];
  const info = valid.map((s) => {
    let minX = s[0][0], maxX = s[0][0];
    for (let i = 1; i < s.length; i++) {
      const x = s[i][0];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    return { minX, maxX, s };
  });
  info.sort((a, b) => a.minX - b.minX || a.maxX - b.maxX);
  const m = info.length;
  const preMax = new Array<number>(m);
  let curMax = -Infinity;
  for (let i = 0; i < m; i++) {
    if (info[i].maxX > curMax) curMax = info[i].maxX;
    preMax[i] = curMax;
  }
  const sufMin = new Array<number>(m);
  let curMin = Infinity;
  for (let i = m - 1; i >= 0; i--) {
    if (info[i].minX < curMin) curMin = info[i].minX;
    sufMin[i] = curMin;
  }
  const gaps = new Array<{ i: number; g: number }>(m - 1);
  for (let i = 0; i < m - 1; i++) gaps[i] = { i, g: sufMin[i + 1] - preMax[i] };
  const cuts = gaps.sort((a, b) => b.g - a.g).slice(0, n - 1).map((x) => x.i).sort((a, b) => a - b);
  const out: Pt[][][] = [];
  let from = 0;
  for (const c of cuts) {
    out.push(info.slice(from, c + 1).map((x) => x.s));
    from = c + 1;
  }
  out.push(info.slice(from).map((x) => x.s));
  return out;
}

export function strokePolys(strokes: Stroke[]): Pt[][] { return strokes.map((s) => s.p || [s.dot as Pt]); }
