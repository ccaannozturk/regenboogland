import type { Rng } from '@/core/rng';
import type { Pt } from './engine';

/** Magic paths in a view of 200 x 100 units. Always left to right (the writing direction). */
export interface PathKind { id: string; level: number; make(r: Rng): Pt[] }
export interface Theme { id: string; from: string; to: string }

const X0 = 36, X1 = 164;

function sampleFn(fn: (t: number) => Pt, n = 90): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) out.push(fn(i / n));
  return out;
}
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
function polyline(pts: Pt[]): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  return out;
}
const round1 = (p: Pt[]): Pt[] => p.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10] as Pt);

export const KINDS: PathKind[] = [
  { id: 'line', level: 1, make: (r) => { const y = r.range(35, 65); return polyline([[X0, y], [X1, y + r.range(-6, 6)]]); } },
  { id: 'up', level: 1, make: () => polyline([[X0, 82], [X1, 20]]) },
  { id: 'down', level: 1, make: () => polyline([[X0, 20], [X1, 80]]) },
  { id: 'arch', level: 1, make: (r) => { const h = r.range(35, 55); return sampleFn((t) => [lerp(X0, X1, t), 78 - Math.sin(t * Math.PI) * h]); } },
  { id: 'bigwave', level: 1, make: (r) => { const a = r.range(22, 30); return sampleFn((t) => [lerp(X0, X1, t), 50 + Math.sin(t * Math.PI * 2) * a * (r.next() > 2 ? 1 : 1)], 110); } },
  { id: 'scurve', level: 1, make: () => sampleFn((t) => [lerp(X0, X1, t), 50 - Math.cos(t * Math.PI) * 28]) },
  { id: 'hills', level: 2, make: (r) => { const n = r.range(3, 4); return sampleFn((t) => [lerp(X0, X1, t), 70 - Math.abs(Math.sin(t * Math.PI * n)) * 36], 140); } },
  { id: 'wave', level: 2, make: (r) => { const n = r.range(2, 3); const a = r.range(16, 24); return sampleFn((t) => [lerp(X0, X1, t), 50 + Math.sin(t * Math.PI * 2 * n) * a], 150); } },
  { id: 'zigzag', level: 2, make: (r) => { const n = r.range(4, 6); const pts: Pt[] = []; for (let i = 0; i <= n; i++) pts.push([lerp(X0, X1, i / n), i % 2 ? 72 : 28]); return polyline(pts); } },
  { id: 'steps', level: 2, make: (r) => { const n = r.range(3, 4); const pts: Pt[] = [[X0, 85]]; for (let i = 0; i < n; i++) { const x = lerp(X0, X1, (i + 1) / n); const y = 85 - ((i + 1) * 62) / n; pts.push([x - 22, pts[pts.length - 1][1]]); pts.push([x - 22, y]); pts.push([x, y]); } return polyline(pts.map((q) => [Math.min(q[0], X1), q[1]] as Pt)); } },
  { id: 'mountains', level: 2, make: (r) => { const n = r.range(2, 3); const pts: Pt[] = [[X0, 82]]; for (let i = 0; i < n; i++) { pts.push([lerp(X0, X1, (i + 0.5) / n), r.range(18, 30)]); pts.push([lerp(X0, X1, (i + 1) / n), 82]); } return polyline(pts); } },
  { id: 'loops', level: 3, make: (r) => { const n = r.range(3, 4); const R = r.range(15, 19); return sampleFn((t) => { const a = t * Math.PI * 2 * n; return [lerp(X0 + R, X1 - R, t) - Math.sin(a) * R * 1.1, 50 + Math.cos(a) * R * 1.35 - R * 1.35 * 0]; }, 200).map((q) => [q[0], q[1] - 0] as Pt); } },
  { id: 'spiral', level: 3, make: (r) => { const turns = r.range(2, 3); return sampleFn((t) => { const a = t * Math.PI * 2 * turns; const rad = lerp(40, 7, t); return [100 + Math.cos(a + Math.PI) * rad * 1.6 * (1 - 0) , 50 + Math.sin(a + Math.PI) * rad]; }, 200); } },
  { id: 'coils', level: 3, make: (r) => { const n = r.range(4, 5); return sampleFn((t) => { const a = t * Math.PI * 2 * n; return [lerp(X0, X1, t) + Math.sin(a) * 10, 50 - Math.cos(a) * 24]; }, 220); } },
  { id: 'ring', level: 3, make: () => sampleFn((t) => { const a = Math.PI + t * Math.PI * 1.9; return [100 + Math.cos(a) * 52, 52 + Math.sin(a) * 36]; }, 120) },
  { id: 'snake', level: 4, make: (r) => { const a = r.range(14, 22); return sampleFn((t) => [lerp(X0, X1, t), 50 + Math.sin(t * Math.PI * 5) * a * (0.5 + t * 0.6)], 220); } },
  { id: 'wiggle', level: 4, make: () => { const pts: Pt[] = [[X0, 70]]; const xs = [40, 62, 84, 106, 128, 150, X1]; xs.forEach((x, i) => pts.push([x, i % 2 ? 66 : 30])); return sampleFn((t) => { const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))); const f = t * (pts.length - 1) - i; const a = pts[i], b = pts[i + 1]; const s = (1 - Math.cos(f * Math.PI)) / 2; return [lerp(a[0], b[0], f), lerp(a[1], b[1], s)]; }, 200); } },
];

export const THEMES: Theme[] = [
  { id: 'bij', from: 'bij', to: 'bloem' }, { id: 'slak', from: 'slak', to: 'huis' }, { id: 'muis', from: 'muis', to: 'kaas' },
  { id: 'vlinder', from: 'vlinder', to: 'bloem' }, { id: 'konijn', from: 'konijn', to: 'wortel' }, { id: 'eekhoorn', from: 'eekhoorn', to: 'kastanje' },
  { id: 'hond', from: 'hond', to: 'bot' }, { id: 'kat', from: 'kat', to: 'vis' }, { id: 'aap', from: 'aap', to: 'banaan' },
  { id: 'beer', from: 'beer', to: 'honing' }, { id: 'boot', from: 'boot', to: 'eiland' }, { id: 'raket', from: 'raket', to: 'maan' },
  { id: 'trein', from: 'trein', to: 'station' }, { id: 'vliegtuig', from: 'vliegtuig', to: 'wolk' }, { id: 'kikker', from: 'kikker', to: 'blad' },
  { id: 'auto', from: 'auto', to: 'tankstation' }, { id: 'schaap', from: 'schaap', to: 'gras' }, { id: 'eend', from: 'eend', to: 'zee' },
];

export function kindsForLevel(level: number): PathKind[] {
  return KINDS.filter((k) => k.level <= level && k.level >= Math.max(1, level - 2));
}

export interface PathPick { kind: string; theme: Theme; pts: Pt[] }
export function makePath(kind: PathKind, theme: Theme, r: Rng): PathPick {
  const pts = round1(kind.make(r));
  return { kind: kind.id, theme, pts };
}
/** how many distinct kind x theme combinations the game can show */
export function pathVariants(): number { return KINDS.length * THEMES.length; }
