import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Pic } from '@/ui';
import { env, wait } from '@/core/env';
import { store } from '@/core/store';
import { cfgForLevel, isMiss, Tracer } from './engine';
import type { Ev, Pt } from './engine';
import type { BoardSpec } from './layout';
import './writing.css';

export interface BoardApi {
  /** play the hand demo for the current stroke (or all strokes when `all`) */
  demo(all?: boolean): Promise<void>;
  clear(): void;
  /** solve the rest the way a child would: real pointer events */
  solve(): Promise<void>;
  /** free mode: draw these polylines (units) with pointer events */
  solveWith(polys: Pt[][]): Promise<void>;
  /** the strokes drawn so far, in units (free mode) */
  strokes(): Pt[][];
  /** png data url of lines + ink */
  snapshot(w?: number): string;
  /** show the thick guide for a while (after misses) */
  peek(): void;
  /** the unit space maps to the screen with this scale (px per unit) */
  tracer(): Tracer | null;
}

export interface BoardProps {
  spec: BoardSpec;
  /** support level 1..4: thick guide with demo, thin guide, dots only, empty line after a short look */
  level: number;
  /** 'free': no guide at all, just ink (write the sound you hear) */
  free?: boolean;
  /** tolerance scale (paths use another unit size) */
  tolScale?: number;
  /** show the demo hand at the start (level 1 default) */
  demoAtStart?: boolean;
  onStroke?(i: number, glyphDone: boolean, glyph: number): void;
  onDone?(): void;
  onMiss?(kind: string): void;
  /** free mode: a stroke started (pointerdown) */
  onStrokeStart?(): void;
  /** free mode: a stroke was finished (number of strokes so far) */
  onInk?(count: number): void;
  apiRef?(api: BoardApi | null): void;
  /** while true the board ignores the finger (round locked) */
  locked?: boolean;
  testid?: string;
  /** pictures laid over the board at unit positions (start and goal of a path) */
  decor?: { pic: string; at: Pt; size: number }[];
}

interface Pos { ox: number; oy: number; sc: number; cw: number; ch: number; dpr: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; hue: number; s: number }

const HAND = (
  <svg viewBox="0 0 64 64" class="wr-hand-svg" aria-hidden="true">
    <path d="M22 6c-3 0-5 2-5 5v26l-6-6c-2-2-6-1-6 2 0 2 1 3 2 5l10 14c3 4 7 6 12 6h8c8 0 14-6 14-14V30c0-3-2-5-5-5-1 0-2 0-3 1-1-2-3-3-5-3-1 0-3 0-4 1-1-2-3-3-5-3V11c0-3-2-5-5-5z" fill="#ffd9b3" stroke="#d9904a" stroke-width="2.5" stroke-linejoin="round" />
  </svg>
);

export function Board(pp: BoardProps) {
  const [, setSz] = useState(0);
  const holder = useRef<BoardProps>({ ...pp });
  Object.assign(holder.current, pp);
  const p = holder.current;
  const wrap = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const st = useRef<{
    pos: Pos; tracer: Tracer | null; ink: Pt[][]; ptr: number | null; penDown: boolean; sparks: Spark[]; raf: number; alive: boolean;
    doneStrokes: number; glyphsDone: number[]; guide: number; peekUntil: number; showUntil: number; demoToken: number; idle: number; props: BoardProps; free: Pt[][]; touched: boolean;
    cum: number[];
  }>({
    pos: { ox: 0, oy: 0, sc: 1, cw: 1, ch: 1, dpr: 1 }, tracer: null, ink: [], ptr: null, penDown: false, sparks: [], raf: 0, alive: true,
    doneStrokes: 0, glyphsDone: [], guide: p.level, peekUntil: 0, showUntil: 0, demoToken: 0, idle: 0, props: p, free: [], touched: false, cum: [],
  });
  st.current.props = p;
  const S = st.current;

  /* ---------- geometry ---------- */
  const toPx = (q: Pt): [number, number] => [S.pos.ox + q[0] * S.pos.sc, S.pos.oy + (q[1] - p.spec.top) * S.pos.sc];
  const toUnit = (x: number, y: number): Pt => [(x - S.pos.ox) / S.pos.sc, (y - S.pos.oy) / S.pos.sc + p.spec.top];

  const measure = (): void => {
    const w = wrap.current;
    if (!w) return;
    const r = w.getBoundingClientRect();
    const cw = Math.max(50, r.width), ch = Math.max(50, r.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sc = Math.min((cw - 8) / p.spec.w, (ch - 8) / p.spec.h);
    S.pos = { cw, ch, dpr, sc, ox: (cw - p.spec.w * sc) / 2, oy: (ch - p.spec.h * sc) / 2 };
    for (const c of [bgRef.current, inkRef.current, fxRef.current]) {
      if (!c) continue;
      c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr);
      c.style.width = cw + 'px'; c.style.height = ch + 'px';
    }
    drawBg(); redrawInk();
    setSz((n) => n + 1);
  };

  /* ---------- drawing ---------- */
  const ctxOf = (c: HTMLCanvasElement | null): CanvasRenderingContext2D | null => {
    const g = c ? c.getContext('2d') : null;
    if (g) g.setTransform(S.pos.dpr, 0, 0, S.pos.dpr, 0, 0);
    return g;
  };
  const path = (g: CanvasRenderingContext2D, pts: Pt[]): void => {
    g.beginPath();
    pts.forEach((q, i) => { const [x, y] = toPx(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  };

  const drawBg = (): void => {
    const g = ctxOf(bgRef.current);
    if (!g) return;
    const { cw, ch, sc } = S.pos;
    g.clearRect(0, 0, cw, ch);
    // paper
    g.fillStyle = 'rgba(255,255,255,0.92)';
    const rx = 14;
    g.beginPath();
    g.moveTo(rx, 0); g.lineTo(cw - rx, 0); g.quadraticCurveTo(cw, 0, cw, rx); g.lineTo(cw, ch - rx); g.quadraticCurveTo(cw, ch, cw - rx, ch);
    g.lineTo(rx, ch); g.quadraticCurveTo(0, ch, 0, ch - rx); g.lineTo(0, rx); g.quadraticCurveTo(0, 0, rx, 0); g.fill();
    const L = p.spec.lines;
    if (L) {
      const line = (y: number, col: string, dash: number[], w: number): void => {
        const py = S.pos.oy + (y - p.spec.top) * sc;
        g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash);
        g.beginPath(); g.moveTo(12, py); g.lineTo(cw - 12, py); g.stroke();
      };
      line(L.sky, 'rgba(53,184,255,0.7)', [8, 7], 2.5);
      line(L.grass, 'rgba(62,213,152,0.9)', [8, 7], 2.5);
      line(L.ground, 'rgba(217,116,26,0.8)', [], 3.5);
      g.setLineDash([]);
    }
    if (p.free) return;
    // guide
    const lvl = S.guide;
    const hidden = lvl === 4 && Date.now() > S.showUntil && Date.now() > S.peekUntil;
    const lv = Date.now() < S.peekUntil ? 1 : lvl;
    const cur = S.tracer ? S.tracer.cur : 0;
    const strokes = p.spec.strokes;
    strokes.forEach((s, i) => {
      const done = i < cur;
      if (hidden && !done) return;
      const kind = done ? (lv >= 3 ? 'none' : 'done') : lv === 4 ? 'thick' : lv === 1 ? 'thick' : lv === 2 ? 'thin' : 'dots';
      if (kind === 'none') return;
      const pts = s.p || [s.dot as Pt];
      if (s.dot || pts.length < 2) {
        const [x, y] = toPx(pts[0]);
        g.fillStyle = done ? 'rgba(62,213,152,0.5)' : 'rgba(122,92,255,0.35)';
        g.beginPath(); g.arc(x, y, (kind === 'thick' ? 7 : 5) * sc, 0, 6.283); g.fill();
        return;
      }
      g.lineCap = 'round'; g.lineJoin = 'round';
      if (kind === 'thick') { g.strokeStyle = 'rgba(122,92,255,0.2)'; g.lineWidth = Math.max(16, 15 * sc); path(g, pts); g.stroke(); g.strokeStyle = 'rgba(122,92,255,0.28)'; g.lineWidth = Math.max(2, 1.2 * sc); g.setLineDash([2 * sc, 5 * sc]); path(g, pts); g.stroke(); g.setLineDash([]); }
      else if (kind === 'thin') { g.strokeStyle = 'rgba(122,92,255,0.45)'; g.lineWidth = Math.max(4, 3.5 * sc); path(g, pts); g.stroke(); }
      else if (kind === 'done') { g.strokeStyle = 'rgba(62,213,152,0.35)'; g.lineWidth = Math.max(4, 3.5 * sc); path(g, pts); g.stroke(); }
      else {
        // dots only
        g.fillStyle = 'rgba(122,92,255,0.7)';
        let acc = 0;
        for (let k = 1; k < pts.length; k++) {
          const a = pts[k - 1], b = pts[k];
          acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (acc >= 9) { acc = 0; const [x, y] = toPx(b); g.beginPath(); g.arc(x, y, Math.max(2.5, 1.8 * sc), 0, 6.283); g.fill(); }
        }
      }
      // direction chevron in the middle of thick/thin guides of the current stroke
    });
    // start badges: current stroke always (unless hidden), later strokes on levels 1-2
    strokes.forEach((s, i) => {
      if (i < cur) return;
      if (hidden) return;
      if (lv >= 3 && i !== cur) return;
      const pt = (s.p ? s.p[0] : s.dot) as Pt;
      const [x, y] = toPx(pt);
      const isCur = i === cur;
      g.fillStyle = isCur ? '#3ed598' : 'rgba(122,92,255,0.75)';
      g.beginPath(); g.arc(x, y, Math.max(11, (isCur ? 6.5 : 5.2) * sc), 0, 6.283); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
      // number badge only when the glyph has more than one stroke
      const nInGlyph = p.spec.owner.filter((o) => o === p.spec.owner[i]).length;
      if (nInGlyph > 1 || strokes.length > 1) {
        const first = p.spec.owner.indexOf(p.spec.owner[i]);
        g.fillStyle = '#fff'; g.font = '700 ' + Math.max(12, 5.4 * sc) + 'px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(i - first + 1), x, y + 0.5);
      }
    });
  };

  const hue = (strokeIdx: number, k: number): string => 'hsl(' + ((k * 2.2 + strokeIdx * 55) % 360).toFixed(0) + ',92%,58%)';
  const inkWidth = (): number => Math.max(9, Math.min(22, 6.4 * S.pos.sc));

  const redrawInk = (): void => {
    const g = ctxOf(inkRef.current);
    if (!g) return;
    g.clearRect(0, 0, S.pos.cw, S.pos.ch);
    S.ink.forEach((pts, si) => drawInkRange(g, pts, si, 0));
  };
  /** draw ink segments starting at point index `from`, smoothed with midpoints */
  const drawInkRange = (g: CanvasRenderingContext2D, pts: Pt[], si: number, from: number): void => {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = inkWidth();
    if (pts.length === 1) { g.fillStyle = hue(si, 0); g.beginPath(); g.arc(pts[0][0], pts[0][1], inkWidth() / 2, 0, 6.283); g.fill(); return; }
    let acc = 0;
    for (let i = Math.max(1, from); i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const m0: Pt = i >= 2 ? [(pts[i - 2][0] + a[0]) / 2, (pts[i - 2][1] + a[1]) / 2] : a;
      const m1: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
      g.strokeStyle = hue(si, i * 6 + acc / 12);
      g.beginPath(); g.moveTo(m0[0], m0[1]); g.quadraticCurveTo(a[0], a[1], m1[0], m1[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
  };

  /* ---------- sparkles ---------- */
  const burst = (x: number, y: number, n: number, spread: number): void => {
    const reduced = store.data.settings.reducedMotion;
    const k = reduced ? Math.ceil(n / 4) : n;
    for (let i = 0; i < k; i++) {
      const a = Math.random() * 6.283, sp = 0.5 + Math.random() * spread;
      S.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 0, max: 30 + Math.random() * 30, hue: Math.random() * 360, s: 3 + Math.random() * 5 });
    }
    if (!S.raf) S.raf = requestAnimationFrame(tick);
  };
  const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.4 : r; const a = (i * Math.PI) / 4 - Math.PI / 2; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
  };
  const tick = (): void => {
    S.raf = 0;
    if (!S.alive) return;
    const g = ctxOf(fxRef.current);
    if (!g) return;
    g.clearRect(0, 0, S.pos.cw, S.pos.ch);
    // demo trail
    if (demoTrail) { g.strokeStyle = 'rgba(255,154,60,0.9)'; g.lineWidth = Math.max(6, 3.2 * S.pos.sc); g.lineCap = 'round'; g.lineJoin = 'round'; path(g, demoTrail); g.stroke(); }
    S.sparks = S.sparks.filter((s) => s.life < s.max);
    for (const s of S.sparks) {
      s.life++; s.x += s.vx; s.y += s.vy; s.vy += 0.04;
      g.globalAlpha = Math.max(0, 1 - s.life / s.max);
      g.fillStyle = 'hsl(' + s.hue + ',95%,60%)';
      star(g, s.x, s.y, s.s);
    }
    g.globalAlpha = 1;
    if (S.sparks.length || demoTrail) S.raf = requestAnimationFrame(tick);
  };
  let demoTrail: Pt[] | null = null;

  /* ---------- hand demo ---------- */
  const moveHand = (x: number, y: number, show: boolean): void => {
    const h = handRef.current;
    if (!h) return;
    h.style.opacity = show ? '1' : '0';
    h.style.transform = 'translate(' + (x - 14) + 'px,' + (y - 6) + 'px)';
  };
  const demoStroke = async (i: number, token: number): Promise<boolean> => {
    const tr = S.tracer;
    const s = p.spec.strokes[i];
    if (!tr || !s) return false;
    const pr = tr.prep[i];
    const pts: Pt[] = pr.pts;
    const dur = env.fast ? 30 : pr.dot ? 600 : Math.max(900, Math.min(2200, pr.len * 16));
    const t0 = performance.now();
    return new Promise<boolean>((res) => {
      const step = (): void => {
        if (!S.alive || token !== S.demoToken) { res(false); return; }
        const k = Math.min(1, (performance.now() - t0) / dur);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const idx = Math.floor(e * (pts.length - 1));
        const here = pts[idx];
        const [x, y] = toPx(here);
        demoTrail = pr.dot ? null : pts.slice(0, idx + 1);
        moveHand(x, y, true);
        if (!S.raf) S.raf = requestAnimationFrame(tick);
        if (k >= 1) { res(true); return; }
        requestAnimationFrame(step);
      };
      step();
    });
  };
  const stopDemo = (): void => {
    S.demoToken++;
    demoTrail = null;
    moveHand(0, 0, false);
    if (!S.raf) S.raf = requestAnimationFrame(tick);
  };
  const runDemo = async (all: boolean, loops = 1): Promise<void> => {
    const tr = S.tracer;
    if (!tr || tr.done) return;
    const token = ++S.demoToken;
    const from = tr.cur;
    const to = all ? Math.min(p.spec.strokes.length, from + Math.max(1, p.spec.owner.filter((o) => o === p.spec.owner[from]).length)) : from + 1;
    for (let l = 0; l < loops; l++) {
      for (let i = from; i < to; i++) {
        demoTrail = null;
        const ok = await demoStroke(i, token);
        if (!ok) return;
        await wait(450);
        if (token !== S.demoToken) return;
      }
    }
    if (token === S.demoToken) stopDemo();
  };

  /* ---------- pointer input ---------- */
  const rel = (e: PointerEvent): [number, number] => {
    const r = wrap.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const miss = (kind: string): void => {
    // wipe the ink of the failed stroke, show it again with the hand
    const idx = S.tracer ? S.tracer.cur : 0;
    S.ink[idx] = [];
    redrawInk();
    S.peekUntil = Date.now() + 4500;
    drawBg();
    p.onMiss && p.onMiss(kind);
    void runDemo(false, 2);
  };
  const onEv = (ev: Ev): void => {
    if (ev.t === 'none' || ev.t === 'progress' || ev.t === 'lift') return;
    if (ev.t === 'badstart' || ev.t === 'wrongorder') {
      if (Date.now() - S.idle > 1200) { S.idle = Date.now(); void runDemo(false, 1); }
      return;
    }
    if (isMiss(ev)) { miss(ev.t); return; }
    if (ev.t === 'stroke') {
      const i = ev.stroke;
      S.doneStrokes = i + 1;
      const tr = S.tracer as Tracer;
      const pr = tr.prep[i];
      const end = toPx(pr.end);
      burst(end[0], end[1], 10, 2.4);
      const gl = p.spec.owner[i];
      const last = i + 1 >= p.spec.strokes.length || p.spec.owner[i + 1] !== gl;
      S.peekUntil = 0;
      drawBg();
      p.onStroke && p.onStroke(i, last, gl);
      if (last) {
        const pts = p.spec.strokes.filter((_, k) => p.spec.owner[k] === gl).map((s) => (s.p ? s.p[Math.floor(s.p.length / 2)] : s.dot) as Pt);
        const c = pts[Math.floor(pts.length / 2)];
        const [cx, cy] = toPx(c);
        burst(cx, cy, 34, 4.5);
      }
      if (ev.done) {
        stopDemo();
        window.setTimeout(() => { if (S.alive) p.onDone && p.onDone(); }, env.fast ? 0 : 450);
      }
    }
  };

  const feed = (e: PointerEvent, kind: 'down' | 'move' | 'up'): void => {
    const [x, y] = rel(e);
    const u = toUnit(x, y);
    if (kind === 'down') {
      S.touched = true;
      stopDemo();
      if (p.free) { p.onStrokeStart && p.onStrokeStart(); S.free.push([u]); S.ink.push([[x, y]]); drawInkRange(ctxOf(inkRef.current) as CanvasRenderingContext2D, S.ink[S.ink.length - 1], S.ink.length - 1, 0); return; }
      const tr = S.tracer as Tracer;
      const idx = tr.cur;
      const ev = tr.pointerDown(u);
      S.ink[idx] = [];
      if (tr.active) { S.ink[idx].push([x, y]); const g = ctxOf(inkRef.current); if (g) drawInkRange(g, S.ink[idx], idx, 0); }
      onEv(ev);
      return;
    }
    if (kind === 'move') {
      if (p.free) {
        const cur = S.free[S.free.length - 1], ink = S.ink[S.ink.length - 1];
        if (!cur) return;
        cur.push(u); ink.push([x, y]);
        const g = ctxOf(inkRef.current); if (g) drawInkRange(g, ink, S.ink.length - 1, ink.length - 1);
        return;
      }
      const tr = S.tracer as Tracer;
      const idx = tr.cur;
      const wasActive = tr.active;
      const ev = tr.pointerMove(u);
      if (wasActive) {
        const ink = (S.ink[idx] = S.ink[idx] || []);
        ink.push([x, y]);
        const g = ctxOf(inkRef.current);
        if (g && !isMiss(ev)) drawInkRange(g, ink, idx, ink.length - 1);
      }
      onEv(ev);
      return;
    }
    // up
    if (p.free) { p.onInk && p.onInk(S.free.length); return; }
    onEv((S.tracer as Tracer).pointerUp());
  };

  const accept = (e: PointerEvent): boolean => {
    if (p.locked) return false;
    if (e.pointerType === 'touch') {
      if (S.penDown) return false; // palm while the pen is down
      if (e.width > 46 && e.height > 46 && e.width + e.height > 0 && e.pointerType === 'touch' && e.width < 400) return false; // palm-sized contact
    }
    return true;
  };

  useLayoutEffect(() => {
    S.alive = true;
    const el = fxRef.current as HTMLCanvasElement;
    const tr = new Tracer(p.spec.strokes, cfgForLevel(p.level, p.tolScale || 1));
    S.tracer = p.free ? null : tr;
    S.guide = p.level;
    S.showUntil = Date.now() + (env.fast ? 10 : 2200);
    measure();
    const down = (e: PointerEvent): void => {
      if (S.ptr !== null || !accept(e)) return;
      e.preventDefault();
      S.ptr = e.pointerId;
      if (e.pointerType === 'pen') S.penDown = true;
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic events have no active pointer */ }
      feed(e, 'down');
    };
    const move = (e: PointerEvent): void => {
      if (S.ptr !== e.pointerId) return;
      e.preventDefault();
      const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      if (list && list.length) for (const c of list) feed(c, 'move'); else feed(e, 'move');
    };
    const up = (e: PointerEvent): void => {
      if (S.ptr !== e.pointerId) return;
      S.ptr = null;
      if (e.pointerType === 'pen') S.penDown = false;
      feed(e, 'up');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    const onResize = (): void => measure();
    window.addEventListener('resize', onResize);
    // level 4: hide the guide after a short look
    let hideT = 0;
    if (p.level === 4 && !p.free) hideT = window.setTimeout(() => { if (S.alive) drawBg(); }, env.fast ? 12 : 2300);
    // level 1: demo of the first glyph's strokes
    if ((p.demoAtStart ?? p.level === 1) && !p.free) window.setTimeout(() => { if (S.alive && !S.touched) void runDemo(true, 1); }, env.fast ? 0 : 500);
    // a gentle hand after a while without touching
    const idleT = window.setInterval(() => {
      if (!S.alive || p.free || (S.tracer && S.tracer.done) || env.fast || p.locked) return;
      if (S.ptr === null && Date.now() - Math.max(S.idle, S.touched ? S.idle : 0) > 9000) { S.idle = Date.now(); if (p.level >= 4) S.peekUntil = Date.now() + 3500; drawBg(); void runDemo(false, 1); }
    }, 3000);
    S.idle = Date.now();

    /* api */
    const api: BoardApi = {
      demo: (all) => runDemo(!!all, 1),
      clear: () => { S.ink = []; S.free = []; redrawInk(); },
      strokes: () => S.free.map((s) => s.slice()),
      peek: () => { S.peekUntil = Date.now() + 3500; drawBg(); },
      tracer: () => S.tracer,
      snapshot: (w = 220) => {
        const c = document.createElement('canvas');
        const k = w / S.pos.cw;
        c.width = w; c.height = Math.max(40, Math.round(S.pos.ch * k));
        const g = c.getContext('2d') as CanvasRenderingContext2D;
        g.fillStyle = '#fffdf8'; g.fillRect(0, 0, c.width, c.height);
        const bg = bgRef.current, ink = inkRef.current;
        if (p.spec.lines) {
          const L = p.spec.lines;
          g.lineWidth = 1.5;
          for (const [y, col] of [[L.sky, '#a9dcff'], [L.grass, '#a6e8c8'], [L.ground, '#e9b88a']] as [number, string][]) {
            const py = (S.pos.oy + (y - p.spec.top) * S.pos.sc) * k;
            g.strokeStyle = col; g.beginPath(); g.moveTo(4, py); g.lineTo(c.width - 4, py); g.stroke();
          }
        }
        void bg;
        if (ink) g.drawImage(ink, 0, 0, c.width, c.height);
        return c.toDataURL('image/png');
      },
      solve: async () => {
        const tr2 = S.tracer;
        if (!tr2) return;
        while (S.alive && !tr2.done) {
          const i = tr2.cur;
          const pr = tr2.prep[i];
          await drag(pr.dot ? [pr.start, pr.start] : pr.pts);
          if (S.tracer !== tr2) return;
          if (tr2.cur === i && !tr2.done) { await wait(30); if (tr2.cur === i) return; }
        }
      },
      solveWith: async (polys) => { for (const poly of polys) await drag(poly); },
    };
    const drag = async (poly: Pt[]): Promise<void> => {
      const r = wrap.current!.getBoundingClientRect();
      const mk = (type: string, q: Pt): PointerEvent => {
        const [x, y] = toPx(q);
        return new PointerEvent(type, { pointerId: 17, pointerType: 'touch', isPrimary: true, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true, width: 8, height: 8, button: 0, buttons: 1 });
      };
      el.dispatchEvent(mk('pointerdown', poly[0]));
      const stepN = Math.max(1, Math.round(poly.length / 40));
      for (let i = 1; i < poly.length; i += stepN) { el.dispatchEvent(mk('pointermove', poly[i])); if (i % (stepN * 8) === 0) await wait(0); }
      el.dispatchEvent(mk('pointermove', poly[poly.length - 1]));
      el.dispatchEvent(mk('pointerup', poly[poly.length - 1]));
      await wait(0);
    };
    void drag;
    p.apiRef && p.apiRef(api);
    return () => {
      S.alive = false;
      window.clearTimeout(hideT); window.clearInterval(idleT);
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      window.removeEventListener('resize', onResize);
      if (S.raf) cancelAnimationFrame(S.raf);
      p.apiRef && p.apiRef(null);
    };
  }, []);

  useEffect(() => { drawBg(); }, [p.level, p.free]);

  return (
    <div class="wr-board" ref={wrap} data-testid={p.testid || 'board'} data-small-ok="1">
      <canvas class="wr-cv" ref={bgRef} />
      <canvas class="wr-cv" ref={inkRef} />
      <canvas class="wr-cv wr-top" ref={fxRef} />
      {(p.decor || []).map((d, i) => { const [x, y] = toPx(d.at); const w = d.size * S.pos.sc; return <div key={i} class="wr-decor" style={{ left: x - w / 2 + 'px', top: y - w / 2 + 'px', width: w + 'px', height: w + 'px' }}><Pic id={d.pic} /></div>; })}
      <div class="wr-hand" ref={handRef}>{HAND}</div>
    </div>
  );
}
