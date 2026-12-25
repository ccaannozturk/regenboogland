import { useEffect, useRef } from 'preact/hooks';
import { env } from '@/core/env';
import { rng } from '@/core/rng';
import { store } from '@/core/store';

export const CELEBRATION_VARIANTS = ['confetti', 'stars', 'hearts', 'balloons', 'fireworks', 'bubbles', 'petals', 'ribbons', 'sparkles', 'butterflies'] as const;
export type CelebrationVariant = (typeof CELEBRATION_VARIANTS)[number];

const COLS = ['#ff6fa8', '#ffd23f', '#35b8ff', '#3ed598', '#7a5cff', '#ff9a3c', '#ff4d4d'];

interface P { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; life: number; max: number; k: number; w: number }

function spawn(v: CelebrationVariant, W: number, H: number, n: number, t: number, ps: P[]): void {
  const R = rng();
  const col = (): string => COLS[R.int(COLS.length)];
  const mk = (o: Partial<P>): void => { ps.push({ x: W / 2, y: H / 2, vx: 0, vy: 0, r: 0, vr: 0, s: 8, c: col(), life: 0, max: 100, k: 0, w: 0, ...o }); };
  for (let i = 0; i < n; i++) {
    switch (v) {
      case 'confetti': mk({ x: R.next() * W, y: -10 - R.next() * H * 0.3, vx: (R.next() - 0.5) * 1.4, vy: 1.4 + R.next() * 2, r: R.next() * 6, vr: (R.next() - 0.5) * 0.3, s: 6 + R.next() * 6, max: 140, k: R.int(2) }); break;
      case 'stars': { const a = R.next() * 6.283, sp = 2 + R.next() * 5; mk({ vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, s: 8 + R.next() * 12, vr: 0.08, max: 70, c: R.chance(0.6) ? '#ffd23f' : col() }); break; }
      case 'hearts': mk({ x: R.next() * W, y: H + 10, vx: (R.next() - 0.5) * 0.8, vy: -1.5 - R.next() * 2, s: 10 + R.next() * 14, max: 150, c: R.chance(0.5) ? '#ff6fa8' : '#ff4d7d' }); break;
      case 'balloons': mk({ x: R.next() * W, y: H + 30, vx: (R.next() - 0.5) * 0.6, vy: -1.2 - R.next() * 1.6, s: 18 + R.next() * 10, max: 200, w: R.next() * 6 }); break;
      case 'fireworks': {
        if (i === 0) { t = 0; }
        const cx = W * (0.2 + R.next() * 0.6), cy = H * (0.2 + R.next() * 0.4), c = col();
        for (let j = 0; j < 14; j++) { const a = (j / 14) * 6.283, sp = 2 + R.next() * 2.5; ps.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 0, vr: 0, s: 4, c, life: 0, max: 55, k: 0, w: 0 }); }
        i += 3; break;
      }
      case 'bubbles': mk({ x: R.next() * W, y: H + 20, vx: (R.next() - 0.5) * 0.6, vy: -1 - R.next() * 1.8, s: 8 + R.next() * 20, max: 170, w: R.next() * 6 }); break;
      case 'petals': mk({ x: R.next() * W, y: -10, vx: (R.next() - 0.5) * 1.2, vy: 0.8 + R.next() * 1.4, r: R.next() * 6, vr: (R.next() - 0.5) * 0.12, s: 8 + R.next() * 6, max: 190, c: R.pick(['#ffb3d1', '#ffd6e8', '#ffc4a3', '#fff0b8']), w: R.next() * 6 }); break;
      case 'ribbons': { const side = R.chance(0.5); mk({ x: side ? -5 : W + 5, y: H * (0.2 + R.next() * 0.5), vx: (side ? 1 : -1) * (3 + R.next() * 3), vy: -2 - R.next() * 2, s: 12 + R.next() * 8, r: 0, vr: 0.15, max: 110, k: i % 7, c: ['#ff4d4d', '#ff9a3c', '#ffd93d', '#4cd964', '#35b8ff', '#5b6bff', '#b46bff'][i % 7] }); break; }
      case 'sparkles': mk({ x: R.next() * W, y: R.next() * H, s: 4 + R.next() * 10, max: 40 + R.next() * 30, c: R.chance(0.5) ? '#fff6c2' : '#ffd23f', k: R.int(3) }); break;
      case 'butterflies': mk({ x: R.next() * W, y: H + 10, vx: (R.next() - 0.5) * 1.2, vy: -1 - R.next() * 1.2, s: 12 + R.next() * 8, max: 220, w: R.next() * 6, c: R.pick(['#ff6fa8', '#7a5cff', '#35b8ff', '#ff9a3c']) }); break;
    }
  }
  void t;
}

function star(c: CanvasRenderingContext2D, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const rad = i % 2 ? r * 0.45 : r; const a = (i / 10) * 6.283 - 1.5708; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
  c.closePath(); c.fill();
}
function heart(c: CanvasRenderingContext2D, s: number): void {
  c.beginPath();
  c.moveTo(0, s * 0.35);
  c.bezierCurveTo(-s, -s * 0.2, -s * 0.5, -s * 0.9, 0, -s * 0.4);
  c.bezierCurveTo(s * 0.5, -s * 0.9, s, -s * 0.2, 0, s * 0.35);
  c.fill();
}

function draw(c: CanvasRenderingContext2D, v: CelebrationVariant, p: P): void {
  const a = Math.max(0, Math.min(1, (p.max - p.life) / 25));
  c.globalAlpha = a;
  c.fillStyle = p.c;
  c.save();
  c.translate(p.x, p.y);
  switch (v) {
    case 'confetti': c.rotate(p.r); c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); break;
    case 'stars': c.rotate(p.r); star(c, p.s); break;
    case 'hearts': heart(c, p.s); break;
    case 'balloons':
      c.beginPath(); c.ellipse(0, 0, p.s * 0.8, p.s, 0, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(58,42,106,0.4)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, p.s); c.quadraticCurveTo(6, p.s * 1.6, -2, p.s * 2.2); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-p.s * 0.3, -p.s * 0.4, p.s * 0.15, p.s * 0.25, 0.5, 0, 6.283); c.fill();
      break;
    case 'fireworks': c.beginPath(); c.arc(0, 0, p.s * (1 - p.life / p.max * 0.6), 0, 6.283); c.fill(); break;
    case 'bubbles':
      c.strokeStyle = 'rgba(80,170,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, p.s, 0, 6.283); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(-p.s * 0.35, -p.s * 0.35, p.s * 0.2, 0, 6.283); c.fill();
      break;
    case 'petals': c.rotate(p.r); c.beginPath(); c.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.283); c.fill(); break;
    case 'ribbons': c.rotate(p.r); c.fillRect(-p.s, -2, p.s * 2, 4); break;
    case 'sparkles': {
      const g = Math.sin((p.life / p.max) * 3.1416) * p.s;
      c.rotate(0.785); c.fillRect(-g, -1.2, g * 2, 2.4); c.rotate(-0.785 * 2); c.fillRect(-g, -1.2, g * 2, 2.4); break;
    }
    case 'butterflies': {
      const f = Math.abs(Math.sin(p.life * 0.35)) * p.s;
      c.beginPath(); c.ellipse(-f * 0.5, 0, f * 0.6 + 1, p.s * 0.7, -0.3, 0, 6.283); c.ellipse(f * 0.5, 0, f * 0.6 + 1, p.s * 0.7, 0.3, 0, 6.283); c.fill();
      c.fillStyle = '#3a2a6a'; c.fillRect(-1, -p.s * 0.5, 2, p.s); break;
    }
  }
  c.restore();
  c.globalAlpha = 1;
}

export interface CelebrationProps {
  variant?: CelebrationVariant | 'random';
  /** more particles for end-of-day / level-up */
  big?: boolean;
  onEnd?: () => void;
}

/** Light full-screen canvas celebration (about 2 s). 10 variants; honours reduced motion (a still, quick star burst). */
export function Celebration(p: CelebrationProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const v: CelebrationVariant = !p.variant || p.variant === 'random' ? rng().pick(CELEBRATION_VARIANTS) : p.variant;
    const done = (): void => { if (p.onEnd) p.onEnd(); };
    if (env.fast) { const t = setTimeout(done, 5); return () => clearTimeout(t); }
    const W = Math.max(200, Math.round(cv.clientWidth / 2)), H = Math.max(120, Math.round(cv.clientHeight / 2));
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    if (!c) { done(); return; }
    const ps: P[] = [];
    const reduced = store.data.settings.reducedMotion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) {
      spawn('stars', W, H, 10, 0, ps);
      c.clearRect(0, 0, W, H);
      for (const q of ps) { q.x = W / 2 + q.vx * 14; q.y = H / 2 + q.vy * 14; q.life = 0; draw(c, 'stars', q); }
      cv.style.transition = 'opacity 700ms'; cv.style.opacity = '1';
      const t1 = setTimeout(() => { cv.style.opacity = '0'; }, 50);
      const t2 = setTimeout(done, 800);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
    let raf = 0, frame = 0, stopped = false;
    const total = p.big ? 150 : 110;
    const tick = (): void => {
      if (stopped) return;
      frame++;
      if (frame < total * 0.6) spawn(v, W, H, v === 'fireworks' ? (frame % 22 === 1 ? 1 : 0) : p.big ? 3 : 2, frame, ps);
      c.clearRect(0, 0, W, H);
      for (let i = ps.length - 1; i >= 0; i--) {
        const q = ps[i];
        q.life++;
        q.x += q.vx + (q.w ? Math.sin(q.life * 0.08 + q.w) * 0.6 : 0);
        q.y += q.vy;
        q.r += q.vr;
        if (v === 'stars' || v === 'fireworks') q.vy += 0.07;
        if (q.life > q.max || q.y < -40 || q.y > H + 60) { ps.splice(i, 1); continue; }
        draw(c, v, q);
      }
      if (frame < total || ps.length) raf = requestAnimationFrame(tick); else done();
    };
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} class="rb-celebration" aria-hidden="true" />;
}
