// Generates content/strokes.json (run: node strokes-gen.mjs). Glyph units: y 0 = sky line, 50 = grass line, 100 = ground line, descenders to ~145.
// Path mini language: "M x y", "L x y", "C x1 y1 x2 y2 x y", "E cx cy rx ry a0 a1" (ellipse arc, degrees, screen coords: 90 = down, a1 < a0 = counter-clockwise).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));

function sample(d) {
  const t = d.trim().split(/\s+/);
  let i = 0, cx = 0, cy = 0;
  const pts = [];
  const push = (x, y) => { pts.push([x, y]); cx = x; cy = y; };
  const n = () => parseFloat(t[i++]);
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M') { push(n(), n()); }
    else if (c === 'L') {
      const x = n(), y = n(); const len = Math.hypot(x - cx, y - cy); const k = Math.max(1, Math.ceil(len / 3));
      const x0 = cx, y0 = cy; for (let j = 1; j <= k; j++) push(x0 + (x - x0) * j / k, y0 + (y - y0) * j / k);
    } else if (c === 'C') {
      const x1 = n(), y1 = n(), x2 = n(), y2 = n(), x = n(), y = n();
      const x0 = cx, y0 = cy; const est = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x - x2, y - y2);
      const k = Math.max(4, Math.ceil(est / 3));
      for (let j = 1; j <= k; j++) {
        const u = j / k, v = 1 - u;
        push(v * v * v * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x, v * v * v * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y);
      }
    } else if (c === 'E') {
      const ex = n(), ey = n(), rx = n(), ry = n(), a0 = n(), a1 = n();
      const span = Math.abs(a1 - a0); const k = Math.max(8, Math.ceil(span / 6));
      for (let j = 0; j <= k; j++) {
        const a = (a0 + (a1 - a0) * j / k) * Math.PI / 180;
        push(ex + rx * Math.cos(a), ey + ry * Math.sin(a));
      }
    } else throw new Error('bad cmd ' + c + ' in ' + d);
  }
  // drop near-duplicate points, round
  const out = [];
  for (const p of pts) {
    const q = [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
    const l = out[out.length - 1];
    if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.8) out.push(q);
  }
  return out;
}

// bowl of round x-height letters: centre (24,75), rx 22, ry 25
const BW = 'E 24 75 22 25';
const G = {
  a: ['M 0 0 ' + BW + ' 308 0'.replace('M 0 0 ', ''), 'M 46 50 L 46 100'],
  b: ['M 4 0 L 4 100', 'E 26 75 22 25 195 520'],
  c: ['E 26 75 22 25 322 40'],
  d: ['E 24 75 22 25 308 0', 'M 46 0 L 46 100'],
  e: ['M 3 76 L 47 76 E 25 76 22 24 0 -318'],
  f: ['M 44 14 C 40 2 24 -2 21 22 L 21 100', 'M 5 50 L 38 50'],
  g: ['E 24 75 22 25 308 0', 'M 46 50 L 46 112 C 46 132 30 140 10 131'],
  h: ['M 4 0 L 4 100', 'M 4 76 C 6 58 16 50 28 50 C 42 50 46 60 46 74 L 46 100'],
  i: ['M 6 50 L 6 100', 'D 6 28'],
  j: ['M 18 50 L 18 112 C 18 132 8 140 0 131', 'D 18 28'],
  k: ['M 4 0 L 4 100', 'M 44 50 L 6 78 L 46 100'],
  l: ['M 6 0 L 6 100'],
  m: ['M 4 50 L 4 100', 'M 4 74 C 4 58 14 50 24 50 C 34 50 36 60 36 72 L 36 100', 'M 36 74 C 36 58 46 50 56 50 C 66 50 68 60 68 72 L 68 100'],
  n: ['M 4 50 L 4 100', 'M 4 74 C 4 58 14 50 26 50 C 38 50 42 60 42 72 L 42 100'],
  o: ['E 24 75 22 25 280 -80'],
  p: ['M 4 50 L 4 140', 'E 26 75 22 25 195 520'],
  q: ['E 24 75 22 25 308 0', 'M 46 50 L 46 140'],
  r: ['M 4 50 L 4 100', 'M 4 76 C 6 60 14 50 28 50'],
  s: ['M 38 58 C 34 50 10 46 10 62 C 10 76 38 72 38 88 C 38 104 12 102 6 92'],
  t: ['M 18 30 L 18 86 C 18 98 24 101 34 98', 'M 4 50 L 32 50'],
  u: ['M 4 50 L 4 78 C 4 94 14 101 26 101 C 38 101 46 94 46 82', 'M 46 50 L 46 100'],
  v: ['M 4 50 L 25 100 L 46 50'],
  w: ['M 4 50 L 17 100 L 32 56 L 47 100 L 60 50'],
  x: ['M 6 50 L 42 100', 'M 42 50 L 6 100'],
  y: ['M 4 50 L 4 78 C 4 94 14 101 26 101 C 38 101 46 94 46 82', 'M 46 50 L 46 112 C 46 132 30 140 10 131'],
  z: ['M 6 50 L 44 50 L 6 100 L 46 100'],
  A: ['M 4 100 L 28 0 L 52 100', 'M 14 66 L 42 66'],
  B: ['M 6 0 L 6 100', 'M 6 2 L 22 2 C 40 2 46 12 46 26 C 46 40 38 50 22 50 L 6 50', 'M 6 50 L 26 50 C 46 50 52 62 52 76 C 52 92 42 100 24 100 L 6 100'],
  C: ['E 30 50 28 50 322 38'],
  D: ['M 6 0 L 6 100', 'M 6 0 L 20 0 C 50 0 58 26 58 50 C 58 74 50 100 20 100 L 6 100'],
  E: ['M 6 0 L 6 100', 'M 6 0 L 46 0', 'M 6 50 L 38 50', 'M 6 100 L 46 100'],
  F: ['M 6 0 L 6 100', 'M 6 0 L 46 0', 'M 6 50 L 38 50'],
  G: ['E 30 50 28 50 322 12 L 34 60'],
  H: ['M 6 0 L 6 100', 'M 50 0 L 50 100', 'M 6 50 L 50 50'],
  I: ['M 6 0 L 6 100'],
  J: ['M 36 0 L 36 76 C 36 94 28 100 18 100 C 10 100 4 96 2 88'],
  K: ['M 6 0 L 6 100', 'M 46 0 L 6 54', 'M 20 36 L 48 100'],
  L: ['M 6 0 L 6 100 L 46 100'],
  M: ['M 6 100 L 6 0 L 32 70 L 58 0 L 58 100'],
  N: ['M 6 100 L 6 0 L 50 100 L 50 0'],
  O: ['E 32 50 30 50 275 -85'],
  P: ['M 6 0 L 6 100', 'M 6 2 L 24 2 C 44 2 52 14 52 28 C 52 42 42 54 24 54 L 6 54'],
  Q: ['E 32 50 30 50 275 -85', 'M 36 76 L 56 104'],
  R: ['M 6 0 L 6 100', 'M 6 2 L 24 2 C 44 2 52 14 52 28 C 52 42 42 54 24 54 L 6 54', 'M 28 54 L 52 100'],
  S: ['M 48 16 C 44 2 12 -2 10 22 C 8 42 50 50 50 76 C 50 100 14 104 4 84'],
  T: ['M 2 0 L 50 0', 'M 26 0 L 26 100'],
  U: ['M 6 0 L 6 66 C 6 92 18 100 30 100 C 44 100 54 90 54 66 L 54 0'],
  V: ['M 4 0 L 28 100 L 52 0'],
  W: ['M 2 0 L 16 100 L 32 24 L 48 100 L 62 0'],
  X: ['M 6 0 L 50 100', 'M 50 0 L 6 100'],
  Y: ['M 4 0 L 28 50', 'M 52 0 L 28 50 L 28 100'],
  Z: ['M 6 0 L 50 0 L 6 100 L 52 100'],
  0: ['E 22 50 21 50 275 -85'],
  1: ['M 8 24 L 28 0 L 28 100'],
  2: ['M 4 26 C 4 8 14 0 26 0 C 40 0 46 12 44 26 C 42 42 22 66 4 100 L 46 100'],
  3: ['M 6 10 C 14 0 38 -2 42 16 C 46 32 28 44 18 46 C 36 46 48 58 46 74 C 44 94 20 106 4 92'],
  4: ['M 35 0 L 2 70 L 48 70', 'M 35 22 L 35 100'],
  5: ['M 10 0 L 6 46 C 14 40 24 38 32 40 C 48 46 48 72 40 88 C 32 102 12 102 2 92', 'M 10 0 L 42 0'],
  6: ['M 36 4 C 20 14 4 40 4 68 C 4 90 14 100 24 100 C 38 100 46 88 46 72 C 46 56 36 48 24 48 C 12 48 5 58 4 68'],
  7: ['M 4 0 L 46 0 L 18 100'],
  8: ['M 34 12 C 30 0 10 0 10 18 C 10 34 24 40 28 48 C 38 56 46 64 44 78 C 42 96 24 102 20 100 C 4 98 0 84 6 70 C 12 56 30 50 34 12'],
  9: ['E 24 28 20 28 280 -15 C 44 56 38 96 12 100'],
};
// a/d/g/q first stroke placeholder fix (we wrote 'M 0 0 ...' above for a only)
G.a[0] = 'E 24 75 22 25 308 0';
// 8: clean figure eight (two loops crossing in the middle)
G[8] = ['M 36 14 C 30 2 8 2 8 20 C 8 36 40 46 42 72 C 44 92 28 102 22 102 C 8 102 0 88 4 74 C 8 58 40 40 36 14'];

// tall glyphs (ascenders, capitals, digits) are drawn 0..100 above and squeezed into 16..100 so they match Andika (cap height ~ 1.7 x-height)
const TALL = new Set('bdfhkl'.split('').concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('')));
const squeeze = (y) => Math.round((16 + y * 0.84) * 10) / 10;
const out = { version: 1, box: { sky: 16, grass: 50, ground: 100, desc: 150 }, glyphs: {} };
for (const k of Object.keys(G)) {
  const strokes = G[k].map((d) => {
    if (d.startsWith('D ')) { const t = d.split(/\s+/); return { dot: [parseFloat(t[1]), parseFloat(t[2])] }; }
    return { p: sample(d) };
  });
  if (TALL.has(k)) for (const st of strokes) if (st.p) st.p = st.p.map((q) => [q[0], squeeze(q[1])]);
  let maxX = 0, minX = 1e9;
  for (const s of strokes) for (const p of (s.p || [s.dot])) { maxX = Math.max(maxX, p[0]); minX = Math.min(minX, p[0]); }
  out.glyphs[k] = { adv: Math.round(maxX + 14), strokes };
}
fs.writeFileSync(path.resolve(here, '../../../../../content/strokes.json'), JSON.stringify(out));
console.log('glyphs', Object.keys(out.glyphs).length, 'bytes', JSON.stringify(out).length);
