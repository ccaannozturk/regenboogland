/** Colouring pictures: simple SVG areas in a 200 x 200 view. Colour index c (0..3) names the palette entry; c = -1 is fixed decoration. */
export type Shape =
  | { t: 'c'; x: number; y: number; r: number; c: number }
  | { t: 'e'; x: number; y: number; rx: number; ry: number; c: number }
  | { t: 'r'; x: number; y: number; w: number; h: number; c: number; rx?: number }
  | { t: 'p'; pts: number[][]; c: number }
  | { t: 'd'; d: string; c: number; lx: number; ly: number };
export interface Picture { id: string; word: string; palette: string[]; shapes: Shape[] }

const C = (x: number, y: number, r: number, c: number): Shape => ({ t: 'c', x, y, r, c });
const E = (x: number, y: number, rx: number, ry: number, c: number): Shape => ({ t: 'e', x, y, rx, ry, c });
const R = (x: number, y: number, w: number, h: number, c: number, rx = 0): Shape => ({ t: 'r', x, y, w, h, c, rx });
const P = (c: number, ...pts: number[][]): Shape => ({ t: 'p', pts, c });
function star(cx: number, cy: number, R1: number, r1: number, n: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2; const rr = i % 2 ? r1 : R1; out.push([Math.round((cx + Math.cos(a) * rr) * 10) / 10, Math.round((cy + Math.sin(a) * rr) * 10) / 10]); }
  return out;
}

export const PICTURES: Picture[] = [
  { id: 'zon', word: 'zon', palette: ['#aee3ff', '#ffd23f', '#ff9a3c', '#6fdc8c'], shapes: [R(0, 0, 200, 200, 0), E(40, 178, 70, 34, 3), E(165, 182, 80, 34, 3), C(100, 92, 56, 1), C(100, 92, 32, 2), E(28, 38, 24, 14, 0), E(168, 40, 22, 12, 0)] },
  { id: 'huis', word: 'huis', palette: ['#aee3ff', '#ffe08a', '#ff6f6f', '#6fdc8c'], shapes: [R(0, 0, 200, 200, 0), R(0, 160, 200, 40, 3), R(45, 90, 110, 72, 1), P(2, [32, 92], [100, 36], [168, 92]), R(86, 116, 30, 46, 3), R(58, 104, 24, 24, 0), R(122, 104, 24, 24, 0)] },
  { id: 'bloem', word: 'bloem', palette: ['#d9f0ff', '#ffd23f', '#ff8fc0', '#4fcf7a'], shapes: [R(0, 0, 200, 200, 0), R(88, 100, 24, 100, 3), E(64, 156, 30, 17, 3), E(136, 146, 30, 17, 3), C(100, 40, 26, 2), C(66, 68, 26, 2), C(134, 68, 26, 2), C(78, 108, 26, 2), C(122, 108, 26, 2), C(100, 76, 22, 1)] },
  { id: 'vis', word: 'vis', palette: ['#aee3ff', '#ff9a3c', '#ffd23f', '#4fcf7a'], shapes: [R(0, 0, 200, 200, 0), R(0, 176, 200, 24, 2), E(26, 150, 17, 34, 3), E(174, 158, 17, 28, 3), E(90, 98, 62, 42, 1), P(2, [146, 98], [190, 64], [190, 132]), P(2, [70, 62], [100, 40], [120, 64]), C(64, 90, 8, -1)] },
  { id: 'vlinder', word: 'vlinder', palette: ['#d9f0ff', '#ff8fc0', '#ffd23f', '#b48cff'], shapes: [R(0, 0, 200, 200, 0), E(62, 74, 44, 36, 1), E(138, 74, 44, 36, 1), E(70, 130, 32, 26, 2), E(130, 130, 32, 26, 2), C(60, 74, 16, 3), C(140, 74, 16, 3), E(100, 104, 7, 46, -1)] },
  { id: 'boom', word: 'boom', palette: ['#aee3ff', '#b8793a', '#4fcf7a', '#ff6f6f'], shapes: [R(0, 0, 200, 200, 0), R(0, 170, 200, 30, 2), R(86, 104, 28, 70, 1), C(100, 70, 46, 2), C(62, 96, 32, 2), C(138, 96, 32, 2), C(90, 62, 12, 3), C(122, 84, 12, 3), C(70, 98, 12, 3)] },
  { id: 'appel', word: 'appel', palette: ['#e6f6ff', '#ff6f6f', '#4fcf7a', '#ffc2d4'], shapes: [R(0, 0, 200, 200, 0), C(100, 112, 66, 1), E(132, 46, 30, 14, 2), R(97, 36, 7, 26, -1), E(76, 94, 14, 22, 3), R(0, 178, 200, 22, 2)] },
  { id: 'ballon', word: 'ballon', palette: ['#aee3ff', '#ff6f6f', '#ffd23f', '#4fcf7a'], shapes: [R(0, 0, 200, 200, 0), E(100, 80, 52, 64, 1), E(38, 56, 30, 38, 2), E(162, 66, 30, 38, 3), P(-1, [90, 144], [110, 144], [100, 156]), E(38, 168, 22, 22, 0)] },
  { id: 'boot', word: 'boot', palette: ['#e6f6ff', '#6bb8ff', '#ff6f6f', '#ffd23f'], shapes: [R(0, 0, 200, 110, 0), R(0, 110, 200, 90, 1), P(2, [38, 124], [162, 124], [138, 168], [62, 168]), P(3, [102, 36], [102, 118], [158, 118]), P(3, [94, 60], [94, 118], [48, 118]), R(98, 30, 5, 94, -1)] },
  { id: 'ster', word: 'ster', palette: ['#c9c6ff', '#ffd23f', '#ff9a3c', '#ffc2d4'], shapes: [R(0, 0, 200, 200, 0), { t: 'p', pts: star(100, 106, 84, 38, 5), c: 1 }, { t: 'p', pts: star(100, 106, 30, 22, 5), c: 2 }, C(30, 30, 20, 3), C(172, 28, 18, 3), C(32, 176, 18, 3), C(172, 172, 20, 3)] },
  { id: 'hart', word: 'hart', palette: ['#ffe3ee', '#ff5d7a', '#ffd23f', '#b48cff'], shapes: [R(0, 0, 200, 200, 0), C(70, 78, 38, 1), C(130, 78, 38, 1), P(1, [34, 92], [166, 92], [100, 172]), C(70, 74, 16, 2), C(32, 28, 14, 3), C(170, 170, 16, 3), C(168, 30, 12, 3)] },
  { id: 'auto', word: 'auto', palette: ['#aee3ff', '#ff6f6f', '#ffe08a', '#c8c8d8'], shapes: [R(0, 0, 200, 200, 0), R(0, 160, 200, 40, 3), R(24, 100, 152, 46, 1, 14), P(2, [58, 100], [84, 62], [132, 62], [156, 100]), C(66, 148, 22, -1), C(138, 148, 22, -1)] },
  { id: 'ijs', word: 'ijs', palette: ['#e8defa', '#e8b878', '#ff9fc4', '#9fe8c8'], shapes: [R(0, 0, 200, 200, 0), P(1, [62, 104], [138, 104], [100, 192]), C(100, 92, 42, 2), C(100, 50, 32, 3), C(100, 20, 11, -1)] },
  { id: 'slak', word: 'slak', palette: ['#aee3ff', '#ff9a3c', '#e8c898', '#6fdc8c'], shapes: [R(0, 0, 200, 200, 0), R(0, 150, 200, 50, 3), E(92, 138, 76, 24, 2), C(32, 112, 20, 2), C(112, 98, 52, 1), C(112, 98, 28, 2), R(24, 70, 4, 28, -1), R(38, 74, 4, 24, -1)] },
  { id: 'raket', word: 'raket', palette: ['#c9c6ff', '#ff6f6f', '#ffd23f', '#8fd8ff'], shapes: [R(0, 0, 200, 200, 0), P(2, [70, 126], [70, 166], [34, 172]), P(2, [130, 126], [130, 166], [166, 172]), E(100, 100, 36, 72, 1), P(2, [70, 58], [130, 58], [100, 14]), C(100, 96, 18, 3), P(2, [84, 166], [116, 166], [100, 198])] },
  { id: 'kat', word: 'kat', palette: ['#d9f0ff', '#ff9a3c', '#ffb3c8', '#fff3d6'], shapes: [R(0, 0, 200, 200, 0), P(1, [26, 96], [40, 8], [112, 60]), P(1, [174, 96], [160, 8], [88, 60]), R(56, 166, 88, 28, 2, 13), C(100, 108, 62, 1), E(100, 138, 34, 24, 3), C(76, 100, 8, -1), C(124, 100, 8, -1), C(100, 124, 6, -1)] },
];

export interface Area { i: number; shape: Shape; c: number; lx: number; ly: number; /** clearance of the label spot in units (>= 9 is enough for a label) */ room: number }

function inside(s: Shape, x: number, y: number): boolean {
  if (s.t === 'c') return (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r * s.r;
  if (s.t === 'e') return ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2 <= 1;
  if (s.t === 'r') return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
  if (s.t === 'p') {
    let c = false;
    for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
      const a = s.pts[i], b = s.pts[j];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  return false;
}
/** index of the visible (topmost) shape at a point, -2 when nothing */
function owner(pic: Picture, x: number, y: number): number {
  if (x < 0 || y < 0 || x > 200 || y > 200) return -2;
  for (let i = pic.shapes.length - 1; i >= 0; i--) if (inside(pic.shapes[i], x, y)) return i;
  return -2;
}
const cache = new Map<string, Area[]>();
/** Areas with a label spot that lies in the visible part of the area, as far from edges and other shapes as possible. */
export function areasOf(pic: Picture): Area[] {
  const hit = cache.get(pic.id);
  if (hit) return hit;
  const out: Area[] = [];
  pic.shapes.forEach((s, i) => {
    if (s.c < 0) return;
    let best = { x: 0, y: 0, room: -1, d: 1e9 };
    // centroid of the shape as a tie-break
    let cx = 100, cy = 100;
    if (s.t === 'c' || s.t === 'e') { cx = s.x; cy = s.y; } else if (s.t === 'r') { cx = s.x + s.w / 2; cy = s.y + s.h / 2; } else if (s.t === 'p') { cx = s.pts.reduce((a, q) => a + q[0], 0) / s.pts.length; cy = s.pts.reduce((a, q) => a + q[1], 0) / s.pts.length; }
    for (let y = 2; y < 200; y += 3) for (let x = 2; x < 200; x += 3) {
      if (owner(pic, x, y) !== i) continue;
      let room = 0;
      for (const r of [3, 6, 9, 12, 15, 18]) {
        let ok = true;
        for (let k = 0; k < 8 && ok; k++) { const a = (k * Math.PI) / 4; if (owner(pic, x + Math.cos(a) * r, y + Math.sin(a) * r) !== i) ok = false; }
        if (!ok) break;
        room = r;
      }
      const d = Math.hypot(x - cx, y - cy);
      if (room > best.room || (room === best.room && d < best.d)) best = { x, y, room, d };
    }
    out.push({ i, shape: s, c: s.c, lx: best.x, ly: best.y, room: best.room });
  });
  cache.set(pic.id, out);
  return out;
}
export function roomForLabel(a: Area): boolean { return a.room >= 9; }
