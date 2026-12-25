import fs from 'node:fs';
import path from 'node:path';
import { makeRng } from '../src/core/rng';
import type { Glyph, Pt, Stroke } from '../src/islands/writing/engine';
import { prepare } from '../src/islands/writing/engine';

export const STROKES = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../content/strokes.json'), 'utf8')) as { glyphs: Record<string, Glyph> };
export const KEYS = Object.keys(STROKES.glyphs);

type R = ReturnType<typeof makeRng>;
const gauss = (r: R): number => { let s = 0; for (let i = 0; i < 6; i++) s += r.next(); return (s - 3) / 0.7071; };

/** points along one stroke with irregular spacing, low-frequency wobble (amplitude `amp`) and small noise */
export function jitterStroke(s: Stroke, r: R, amp: number, noise = 1.5, startOff = 0): Pt[] {
  const pr = prepare([s])[0];
  if (pr.dot) return [[pr.start[0] + gauss(r) * 2, pr.start[1] + gauss(r) * 2]];
  const out: Pt[] = [];
  const ph1 = r.next() * 6.28, ph2 = r.next() * 6.28, f1 = 0.03 + r.next() * 0.04, f2 = 0.09 + r.next() * 0.05;
  const sx = (r.next() - 0.5) * 2 * startOff, sy = (r.next() - 0.5) * 2 * startOff;
  let a = 0;
  const at = (arc: number): Pt => {
    let lo = 0, hi = pr.cum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pr.cum[m] < arc) lo = m + 1; else hi = m; }
    const p = pr.pts[lo], q = pr.pts[Math.max(0, lo - 1)];
    // local normal
    const dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1;
    const off = amp * (0.6 * Math.sin(arc * f1 + ph1) + 0.4 * Math.sin(arc * f2 + ph2));
    return [p[0] - (dy / l) * off + gauss(r) * noise, p[1] + (dx / l) * off + gauss(r) * noise];
  };
  while (a < pr.len) {
    const p = at(a);
    out.push([p[0] + (a === 0 ? sx : 0), p[1] + (a === 0 ? sy : 0)]);
    a += 3 + r.next() * 10;
  }
  out.push(at(pr.len));
  return out;
}

/** a child's trace of a glyph: strokes in order, optionally lifting once in the middle of one stroke */
export function goodTrace(g: Glyph, r: R, amp: number, startOff: number, lift = false): Pt[][] {
  const lines: Pt[][] = [];
  g.strokes.forEach((s, i) => {
    const pts = jitterStroke(s, r, amp, 1.5, startOff);
    if (lift && !s.dot && i === 0 && pts.length > 12) {
      const k = 4 + Math.floor(r.next() * (pts.length - 8));
      lines.push(pts.slice(0, k + 1));
      lines.push(pts.slice(k).map((p) => [p[0] + (r.next() - 0.5) * 3, p[1] + (r.next() - 0.5) * 3] as Pt));
    } else lines.push(pts);
  });
  return lines;
}

export function scribble(g: Glyph, r: R): Pt[][] {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const s of g.strokes) for (const p of s.p || [s.dot as Pt]) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  minX -= 25; maxX += 25; minY -= 15; maxY += 15;
  const kind = r.int(3);
  const pts: Pt[] = [];
  let x = minX + r.next() * (maxX - minX), y = minY + r.next() * (maxY - minY);
  for (let i = 0; i < 160; i++) {
    if (kind === 0) { x = minX + r.next() * (maxX - minX); y = minY + r.next() * (maxY - minY); }
    else if (kind === 1) { x = minX + (i % 2 ? 1 : 0) * (maxX - minX) + gauss(r) * 3; y = minY + ((i / 160) * (maxY - minY)); }
    else { x += gauss(r) * 14; y += gauss(r) * 14; }
    pts.push([x, y]);
  }
  return [pts];
}
