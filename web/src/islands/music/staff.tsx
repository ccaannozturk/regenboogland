import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BASS_PATH, BASS_W, TREBLE_PATH, TREBLE_W } from './clefs';
import { CLEF_LINES, keyAlters, keyPref, keySigStep, letterOf, noteColour, spell } from './theory';
import type { Acc, ClefName, KeySig, Pref } from './theory';

/**
 * SVG staff renderer: treble, bass, grand staff and a one-line rhythm staff. Whole to eighth notes, dots, rests, beams,
 * ledger lines, bar lines, sharps / flats / naturals, key signature, repeat sign. Pure layout (layoutStaff) + a small component.
 * Units: one staff space = S (10) svg units. y grows downwards.
 */
export const S = 10;
const INK = '#3a2a6a';
const STEP_TOP = 56;
function yStep(step: number): number { return (STEP_TOP - step) * S / 2; }

export interface StaffEv {
  id?: number | string;
  /** midi pitch (omit for a rest) */
  midi?: number;
  rest?: boolean;
  /** length in quarter notes: 4 3 2 1.5 1 0.75 0.5 */
  beats: number;
  /** which staff in grand mode (default: treble from middle C up) */
  staff?: ClefName;
  /** force the spelling: -1 flat, 0 natural, 1 sharp (default from key) */
  acc?: Acc;
  color?: string;
  /** lyric syllable below the staff */
  text?: string;
}
export interface StaffVoice { staff?: ClefName; events: StaffEv[] }
export interface StaffOpts {
  clef: ClefName | 'grand' | 'rhythm';
  key?: KeySig | string;
  /** quarter notes per bar; 0 / undefined = no bar lines */
  beats?: number;
  /** length of the first (incomplete) bar */
  pickup?: number;
  timeSig?: boolean;
  endBar?: boolean;
  repeatEnd?: boolean;
  /** colour the notes per pitch */
  coloured?: boolean;
  /** space reserved under the staff for lyrics */
  lyrics?: boolean;
  /** extra width at the end */
  tail?: number;
}
export type Mark = 'now' | 'done' | 'ghost' | 'miss' | 'next';

export interface Placed {
  voice: number;
  idx: number;
  ev: StaffEv;
  start: number;
  x: number;
  y: number;
  step: number;
  acc: Acc;
  showAcc: 0 | 1 | -1 | 2; // 2 = natural sign
  staff: ClefName | 'rhythm';
  stemUp: boolean;
  /** y of the stem end (beams excluded) */
  ledgers: number[];
}
export interface Beam { voice: number; members: number[]; up: boolean; y: number }
export interface Layout {
  width: number;
  headWidth: number;
  top: number;
  bottom: number;
  placed: Placed[];
  bars: { x: number; end: boolean }[];
  /** staff line y per staff */
  staves: { clef: ClefName | 'rhythm'; ys: number[] }[];
  beams: Beam[];
  /** x of each onset time, for cursors */
  onsets: { t: number; x: number }[];
  lyricY: number;
  opts: StaffOpts;
  voices: StaffVoice[];
}

const T_EPS = 1e-6;
function isEighth(b: number): boolean { return b > 0.01 && b <= 0.5 + T_EPS; }

function clefOfEvent(ev: StaffEv, voice: StaffVoice, opts: StaffOpts): ClefName | 'rhythm' {
  if (opts.clef === 'rhythm') return 'rhythm';
  if (opts.clef !== 'grand') return opts.clef;
  if (ev.staff) return ev.staff;
  if (voice.staff) return voice.staff;
  return (ev.midi ?? 60) >= 60 ? 'treble' : 'bass';
}

/** steps shown per clef, so a staff keeps its size */
function baseRange(opts: StaffOpts): { lo: number; hi: number } {
  if (opts.clef === 'rhythm') return { lo: 28, hi: 40 };
  if (opts.clef === 'treble') return { lo: 26, hi: 43 };
  if (opts.clef === 'bass') return { lo: 14, hi: 31 };
  return { lo: 16, hi: 42 };
}

export function layoutStaff(voices: StaffVoice[], opts: StaffOpts): Layout {
  const key = opts.key || 'C';
  const pref: Pref = keyPref(key);
  const alters = keyAlters(key);
  const keyAcc: Record<number, Acc> = {};
  for (const a of alters) keyAcc[a.letter] = a.acc;
  const barLen = opts.beats && opts.beats > 0 ? opts.beats : 0;
  const pickup = opts.pickup && barLen && opts.pickup < barLen ? opts.pickup : 0;
  const offset = barLen && pickup ? barLen - pickup : 0; // time zero sits `offset` into the first bar
  const rhythm = opts.clef === 'rhythm';

  // head: clef, key signature, time signature
  const clefs: ClefName[] = opts.clef === 'grand' ? ['treble', 'bass'] : rhythm ? [] : [opts.clef as ClefName];
  let headW = rhythm ? 3.2 : 4.4;
  headW += alters.length * 1.2 * (rhythm ? 0 : 1);
  if (opts.timeSig && barLen) headW += 2.4;
  headW *= S;

  // onset times
  const starts: number[][] = voices.map((v) => {
    const out: number[] = [];
    let t = 0;
    for (const e of v.events) { out.push(t); t += e.beats; }
    return out;
  });
  const endTimes = voices.map((v, i) => (v.events.length ? starts[i][v.events.length - 1] + v.events[v.events.length - 1].beats : 0));
  const total = Math.max(0, ...endTimes);
  const times: number[] = [];
  const addT = (t: number): void => { if (!times.some((x) => Math.abs(x - t) < T_EPS)) times.push(t); };
  voices.forEach((_, i) => starts[i].forEach(addT));
  times.sort((a, b) => a - b);

  // spacing: each onset gets room for its duration and its accidental
  const needsAcc = (vi: number, ei: number): boolean => voices[vi].events[ei].midi !== undefined && !voices[vi].events[ei].rest;
  void needsAcc;
  const barStartTimes: number[] = [];
  if (barLen) {
    let t = pickup || barLen;
    while (t < total - T_EPS) { barStartTimes.push(t); t += barLen; }
  }
  const onsetX = new Map<number, number>();
  const K = 1.7 * S; // width per quarter note
  let x = headW + 0.6 * S;
  const bars: { x: number; end: boolean }[] = [];
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const isBarStart = barStartTimes.some((b) => Math.abs(b - t) < T_EPS);
    if (isBarStart) { bars.push({ x: x - 0.5 * S, end: false }); x += 0.35 * S; }
    // accidental room?
    let accRoom = 0;
    voices.forEach((v, vi) => {
      const k = starts[vi].findIndex((s) => Math.abs(s - t) < T_EPS);
      if (k >= 0 && v.events[k].midi !== undefined && !v.events[k].rest) {
        const sp = spellFor(v.events[k], pref);
        if (sp.acc !== (keyAcc[letterOf(sp.step)] || 0)) accRoom = 1.5 * S;
      }
    });
    onsetX.set(t, x + accRoom + 0.7 * S);
    // distance to next onset
    const next = i + 1 < times.length ? times[i + 1] : total;
    const dt = Math.max(0.25, next - t);
    const need = Math.max(2.1 * S, K * Math.pow(dt, 0.78) + 0.4 * S);
    x += accRoom + need;
  }
  const bodyEnd = x + (opts.tail ?? 0.4) * S;
  if (opts.endBar || opts.repeatEnd) bars.push({ x: bodyEnd - 0.6 * S, end: true });
  const width = bodyEnd + (opts.endBar || opts.repeatEnd ? 0.8 * S : 0);

  // place notes
  const placed: Placed[] = [];
  const staves: Layout['staves'] = [];
  const range = baseRange(opts);
  let minStep = range.lo, maxStep = range.hi;
  const barAcc: Record<string, Acc> = {};
  let lastBarIdx = -1;
  const order: { vi: number; ei: number; t: number }[] = [];
  voices.forEach((v, vi) => v.events.forEach((_, ei) => order.push({ vi, ei, t: starts[vi][ei] })));
  order.sort((a, b) => a.t - b.t || a.vi - b.vi);
  for (const o of order) {
    const v = voices[o.vi];
    const ev = v.events[o.ei];
    const cl = clefOfEvent(ev, v, opts);
    const bi = barLen ? Math.floor((o.t + offset + T_EPS) / barLen) : 0;
    if (bi !== lastBarIdx) { for (const k of Object.keys(barAcc)) delete barAcc[k]; lastBarIdx = bi; }
    const px = onsetX.get(o.t) as number;
    let step: number, acc: Acc = 0, showAcc: Placed['showAcc'] = 0;
    if (ev.midi === undefined || ev.rest) {
      step = cl === 'rhythm' ? 34 : CLEF_LINES[cl as ClefName].middle;
    } else if (rhythm) {
      step = 34;
    } else {
      const sp = spellFor(ev, pref);
      step = sp.step; acc = sp.acc;
      const letter = letterOf(step);
      const key2 = cl + ':' + step;
      const current = barAcc[key2] !== undefined ? barAcc[key2] : (keyAcc[letter] || 0);
      if (acc !== current) { showAcc = acc === 0 ? 2 : acc; }
      barAcc[key2] = acc;
      minStep = Math.min(minStep, step - 1); maxStep = Math.max(maxStep, step + 1);
    }
    const mid = cl === 'rhythm' ? 34 : CLEF_LINES[cl as ClefName].middle;
    const stemUp = step < mid;
    const ledgers: number[] = [];
    if (cl !== 'rhythm' && ev.midi !== undefined && !ev.rest) {
      const c = CLEF_LINES[cl as ClefName];
      for (let s = c.top + 2; s <= step; s += 2) ledgers.push(s);
      for (let s = c.bottom - 2; s >= step; s -= 2) ledgers.push(s);
    }
    placed.push({ voice: o.vi, idx: o.ei, ev, start: o.t, x: px, y: yStep(step), step, acc, showAcc, staff: cl, stemUp, ledgers });
  }

  // beams: consecutive eighths of one voice in the same beat
  const beams: Beam[] = [];
  voices.forEach((v, vi) => {
    const mine = placed.filter((p) => p.voice === vi).sort((a, b) => a.idx - b.idx);
    let group: Placed[] = [];
    const flush = (): void => {
      if (group.length >= 2) {
        const mids = group.map((g) => (g.staff === 'rhythm' ? 34 : CLEF_LINES[g.staff].middle));
        let far = 0;
        group.forEach((g, i) => { const d = g.step - mids[i]; if (Math.abs(d) > Math.abs(far)) far = d; });
        const up = far < 0 || (far === 0 && group[0].stemUp);
        const stemLen = 3.4 * S;
        const y = up ? Math.min(...group.map((g) => g.y)) - stemLen : Math.max(...group.map((g) => g.y)) + stemLen;
        for (const g of group) g.stemUp = up;
        beams.push({ voice: vi, members: group.map((g) => g.idx), up, y });
      }
      group = [];
    };
    for (const p of mine) {
      const ok = p.ev.midi !== undefined && !p.ev.rest && isEighth(p.ev.beats);
      if (!ok) { flush(); continue; }
      const pos = barLen ? (p.start + offset) % barLen : p.start;
      const beat = Math.floor(pos + T_EPS);
      const lastBeat = group.length ? group[group.length - 1] : null;
      const lastPos = lastBeat ? (barLen ? (lastBeat.start + offset) % barLen : lastBeat.start) : 0;
      if (lastBeat && (Math.floor(lastPos + T_EPS) !== beat || Math.abs(lastBeat.start + lastBeat.ev.beats - p.start) > T_EPS)) flush();
      group.push(p);
    }
    flush();
  });

  // vertical extent
  let top = yStep(maxStep), bottom = yStep(minStep);
  for (const p of placed) {
    if (p.ev.rest || p.ev.midi === undefined) continue;
    if (p.ev.beats < 4) {
      const beam = beams.find((b) => b.voice === p.voice && b.members.indexOf(p.idx) >= 0);
      const endY = beam ? beam.y : p.stemUp ? p.y - 3.4 * S : p.y + 3.4 * S;
      top = Math.min(top, endY - 0.6 * S); bottom = Math.max(bottom, endY + 0.6 * S);
    }
  }
  const usedStaffs: (ClefName | 'rhythm')[] = rhythm ? ['rhythm'] : opts.clef === 'grand' ? ['treble', 'bass'] : [opts.clef as ClefName];
  for (const c of usedStaffs) {
    if (c === 'rhythm') staves.push({ clef: c, ys: [yStep(34)] });
    else { const cl = CLEF_LINES[c]; staves.push({ clef: c, ys: [0, 1, 2, 3, 4].map((i) => yStep(cl.bottom + 2 * i)) }); }
  }
  void clefs;
  const lyricY = bottom + 1.6 * S;
  const bot = opts.lyrics ? lyricY + 1.0 * S : bottom + 0.4 * S;
  return { width, headWidth: headW, top: top - 0.4 * S, bottom: bot, placed, bars, staves, beams, onsets: times.map((t) => ({ t, x: onsetX.get(t) as number })), lyricY, opts, voices };
}

function spellFor(ev: StaffEv, pref: Pref): { step: number; acc: Acc } {
  const m = ev.midi as number;
  if (ev.acc !== undefined) {
    // forced spelling: sharp (1) or flat (-1) for black keys
    const pc = ((m % 12) + 12) % 12;
    const black = [1, 3, 6, 8, 10].indexOf(pc) >= 0;
    if (black) return spell(m, ev.acc > 0 ? 'sharp' : 'flat');
  }
  return spell(m, pref);
}

/* ---------- glyphs ---------- */
function Sharp(p: { x: number; y: number; c?: string }) {
  const { x, y } = p;
  return (
    <g stroke={p.c || INK} fill="none" stroke-linecap="butt">
      <path d={`M${x - 2.2} ${y - 14} V${y + 14} M${x + 2.2} ${y - 16} V${y + 12}`} stroke-width="1.5" />
      <path d={`M${x - 5} ${y + 3.5} L${x + 5} ${y + 0.5} M${x - 5} ${y - 3.2} L${x + 5} ${y - 6.2}`} stroke-width="3.2" />
    </g>
  );
}
function Flat(p: { x: number; y: number; c?: string }) {
  const { x, y } = p;
  return (
    <path d={`M${x - 2} ${y - 18} V${y + 6} C${x + 8} ${y + 1} ${x + 8} ${y - 11} ${x - 2} ${y - 5}`} fill="none" stroke={p.c || INK} stroke-width="2.2" stroke-linejoin="round" />
  );
}
function Natural(p: { x: number; y: number }) {
  const { x, y } = p;
  return (
    <g stroke={INK} fill="none">
      <path d={`M${x - 3} ${y - 14} V${y + 4} M${x + 3} ${y - 4} V${y + 14}`} stroke-width="1.5" />
      <path d={`M${x - 3} ${y + 4} L${x + 3} ${y + 1.5} M${x - 3} ${y - 2.5} L${x + 3} ${y - 5}`} stroke-width="3" />
    </g>
  );
}
function accGlyph(a: number, x: number, y: number) {
  return a === 1 ? <Sharp x={x} y={y} /> : a === -1 ? <Flat x={x} y={y} /> : <Natural x={x} y={y} />;
}

function Rest(p: { beats: number; x: number; y: number; c: string }) {
  const { x, y } = p;
  if (p.beats >= 4) return <rect x={x - 6} y={y - S} width="12" height="5" fill={INK} />;
  if (p.beats >= 2) return <rect x={x - 6} y={y - 5} width="12" height="5" fill={INK} />;
  if (p.beats >= 1) {
    return <path d={`M${x - 2} ${y - 14} L${x + 3} ${y - 7} L${x - 3} ${y - 1} L${x + 3} ${y + 6} C${x - 3} ${y + 4} ${x - 4} ${y + 9} ${x + 1} ${y + 12} C${x - 5} ${y + 11} ${x - 6} ${y + 5} ${x - 2} ${y + 3} L${x - 5} ${y - 1} L${x + 1} ${y - 7} Z`} fill={INK} stroke={INK} stroke-width="0.8" stroke-linejoin="round" />;
  }
  return (
    <g fill={INK} stroke={INK}>
      <circle cx={x - 2.5} cy={y - 4} r="2.4" stroke="none" />
      <path d={`M${x + 4} ${y - 6} L${x - 3} ${y + 10}`} stroke-width="1.8" fill="none" stroke-linecap="round" />
      <path d={`M${x - 2} ${y - 4} C${x + 1} ${y - 4} ${x + 3} ${y - 6} ${x + 4.5} ${y - 7.5}`} stroke-width="1.6" fill="none" />
    </g>
  );
}

function Head(p: { x: number; y: number; hollow: boolean; fill: string; whole: boolean }) {
  const { x, y } = p;
  if (p.whole) {
    return (
      <g>
        <ellipse cx={x} cy={y} rx="6.6" ry="4.6" fill="#fff" stroke={INK} stroke-width="1.9" />
        <ellipse cx={x} cy={y} rx="2.2" ry="3.6" transform={`rotate(-30 ${x} ${y})`} fill={p.fill === '#fff' ? INK : p.fill} stroke="none" />
      </g>
    );
  }
  return <ellipse cx={x} cy={y} rx="6.1" ry="4.5" transform={`rotate(-20 ${x} ${y})`} fill={p.hollow ? '#fff' : p.fill} stroke={INK} stroke-width={p.hollow ? 2 : 1.4} />;
}

export interface StaffViewProps {
  layout: Layout;
  marks?: Record<number, Mark>;
  /** voice-less convenience: marks apply to this voice (default 0); for two hands use marksB */
  marksB?: Record<number, Mark>;
  /** scroll mode: keep this onset time at 38% of the width */
  follow?: number;
  /** contain mode: scale the whole staff into the box */
  fit?: 'contain' | 'scroll';
  /** note index (voice 0) that pops */
  pop?: number;
  /** x position (svg units) of a time cursor */
  cursorT?: number;
  /** a cursor line that the caller moves itself (x1 / x2 in svg units) */
  cursorRef?: { current: SVGLineElement | null };
  /** draw a soft bubble around these notes of voice 0 */
  bubbles?: number[];
  class?: string;
  label?: string;
  testid?: string;
}

function markOf(layoutMarks: StaffViewProps, p: Placed): Mark | undefined {
  const m = p.voice === 0 ? layoutMarks.marks : layoutMarks.marksB;
  return m ? m[p.idx] : undefined;
}

/** x of a time position (interpolated between onsets) */
export function xOfTime(l: Layout, t: number): number {
  const o = l.onsets;
  if (!o.length) return l.headWidth;
  if (t <= o[0].t) return o[0].x - (o[0].t - t) * 1.7 * S;
  for (let i = 0; i < o.length - 1; i++) {
    if (t >= o[i].t - T_EPS && t < o[i + 1].t) return o[i].x + (o[i + 1].x - o[i].x) * (t - o[i].t) / (o[i + 1].t - o[i].t);
  }
  const last = o[o.length - 1];
  return last.x + (t - last.t) * 1.7 * S;
}

export function StaffView(p: StaffViewProps) {
  const l = p.layout;
  const box = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 600, h: 200 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = (): void => { const w = el.clientWidth, h = el.clientHeight; if (w > 0 && h > 0) setDim((d) => (d.w === w && d.h === h ? d : { w, h })); };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const t = setTimeout(() => { const w = el.clientWidth, h = el.clientHeight; if (w > 0 && h > 0) setDim((d) => (d.w === w && d.h === h ? d : { w, h })); }, 60);
    return () => clearTimeout(t);
  });
  const vbH = l.bottom - l.top;
  const fit = p.fit || 'contain';
  const bodyW = l.width - l.headWidth;
  let scale = dim.h / vbH;
  if (fit === 'contain') scale = Math.min(scale, dim.w / l.width, (dim.h / vbH) * 1.0);
  const headPx = l.headWidth * scale;
  const bodyPx = bodyW * scale;
  let shift = 0;
  if (fit === 'scroll') {
    const viewW = dim.w - headPx;
    const fx = p.follow !== undefined ? xOfTime(l, p.follow) - l.headWidth : 0;
    shift = Math.max(0, Math.min(Math.max(0, bodyPx - viewW), fx * scale - viewW * 0.38));
  }
  const total = fit === 'scroll' ? dim.w : headPx + bodyPx;
  const left = fit === 'contain' ? Math.max(0, (dim.w - total) / 2) : 0;
  const topPx = fit === 'contain' ? Math.max(0, (dim.h - vbH * scale) / 2) : 0;
  const st = (n: number): string => n.toFixed(2);

  const lines = (x1: number, x2: number) => l.staves.map((sv, si) => sv.ys.map((y, i) => <line key={si + '-' + i} x1={x1} y1={y} x2={x2} y2={y} stroke={INK} stroke-width="1.1" opacity="0.9" />));

  // head content
  const key = l.opts.key || 'C';
  const alters = keyAlters(key);
  const head = (
    <svg class="mu-staff-head" width={st(headPx)} height={st(vbH * scale)} viewBox={`0 ${l.top} ${l.headWidth} ${vbH}`} aria-hidden="true">
      {lines(0, l.headWidth)}
      {l.staves.map((sv, si) => {
        if (sv.clef === 'rhythm') {
          const y = sv.ys[0];
          return <g key={'c' + si}><rect x={S * 0.9} y={y - S * 1.1} width="3" height={S * 2.2} fill={INK} /><rect x={S * 1.6} y={y - S * 1.1} width="3" height={S * 2.2} fill={INK} /></g>;
        }
        const treble = sv.clef === 'treble';
        const lineY = treble ? sv.ys[3] : sv.ys[1];
        return (
          <path key={'c' + si} d={treble ? TREBLE_PATH : BASS_PATH} transform={`translate(${S * 0.5} ${lineY}) scale(${S})`} fill={INK} fill-rule="evenodd" />
        );
      })}
      {l.opts.clef === 'grand' ? (
        <g>
          <line x1="0.8" y1={l.staves[0].ys[0]} x2="0.8" y2={l.staves[1].ys[4]} stroke={INK} stroke-width="1.6" />
          <path d={`M-2 ${l.staves[0].ys[0]} C${-S} ${(l.staves[0].ys[0] + l.staves[1].ys[4]) / 2 - 20} ${-S} ${(l.staves[0].ys[0] + l.staves[1].ys[4]) / 2 + 20} -2 ${l.staves[1].ys[4]}`} fill="none" stroke={INK} stroke-width="2.4" />
        </g>
      ) : null}
      {l.staves.map((sv, si) => sv.clef === 'rhythm' ? null : alters.map((a, ai) => {
        const step = keySigStep(a.letter, a.acc, sv.clef as ClefName);
        const cx = (sv.clef === 'treble' ? TREBLE_W : BASS_W) * S + S * 0.9 + ai * S * 1.15;
        return <g key={'k' + si + '-' + ai}>{a.acc > 0 ? <Sharp x={cx} y={yStep(step)} /> : <Flat x={cx} y={yStep(step)} />}</g>;
      }))}
      {l.opts.timeSig && l.opts.beats ? l.staves.map((sv, si) => {
        const mid = sv.clef === 'rhythm' ? sv.ys[0] : sv.ys[2];
        const cx = l.headWidth - S * 1.2;
        return (
          <g key={'t' + si} fill={INK} font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="22" text-anchor="middle">
            <text x={cx} y={mid - 4}>{l.opts.beats}</text>
            <text x={cx} y={mid + 18}>4</text>
          </g>
        );
      }) : null}
    </svg>
  );

  const stemOf = (pl: Placed, beam: Beam | undefined): JSX.Element | null => {
    const b = pl.ev.beats;
    if (b >= 4 || pl.ev.rest || pl.ev.midi === undefined) return null;
    const up = pl.stemUp;
    const sx = up ? pl.x + 5.8 : pl.x - 5.8;
    const endY = beam ? beam.y : up ? pl.y - 3.4 * S : pl.y + 3.4 * S;
    const showFlag = !beam && b <= 0.5 + T_EPS;
    return (
      <g key={'s'}>
        <line x1={sx} y1={pl.y + (up ? -1 : 1)} x2={sx} y2={endY} stroke={INK} stroke-width="1.6" stroke-linecap="round" />
        {showFlag ? (up
          ? <path d={`M${sx} ${endY} C${sx + 2} ${endY + 9} ${sx + 10} ${endY + 10} ${sx + 8} ${endY + 21} C${sx + 8} ${endY + 12} ${sx + 3} ${endY + 12} ${sx} ${endY + 9}`} fill={INK} stroke={INK} stroke-width="0.8" />
          : <path d={`M${sx} ${endY} C${sx + 2} ${endY - 9} ${sx + 10} ${endY - 10} ${sx + 8} ${endY - 21} C${sx + 8} ${endY - 12} ${sx + 3} ${endY - 12} ${sx} ${endY - 9}`} fill={INK} stroke={INK} stroke-width="0.8" />) : null}
      </g>
    );
  };

  const beamOf = (bm: Beam, i: number): JSX.Element => {
    const ps = bm.members.map((idx) => l.placed.find((q) => q.voice === bm.voice && q.idx === idx) as Placed);
    const xa = ps[0].x + (bm.up ? 5.8 : -5.8), xb = ps[ps.length - 1].x + (bm.up ? 5.8 : -5.8);
    const dy = bm.up ? 0 : -5;
    return <rect key={'b' + i} x={xa - 0.8} y={bm.y + (bm.up ? 0 : -5)} width={xb - xa + 1.6} height="5" fill={INK} data-dy={dy} />;
  };

  const barYs = l.staves.map((sv) => [sv.ys[0], sv.ys[sv.ys.length - 1]]);
  const barSpan = barYs.length ? [barYs[0][0], barYs[barYs.length - 1][1]] : [0, 0];
  const body = (
    <svg class="mu-staff-body" width={st(bodyPx)} height={st(vbH * scale)} viewBox={`${l.headWidth} ${l.top} ${bodyW} ${vbH}`} aria-hidden="true" style={{ transform: `translateX(${st(-shift)}px)` }}>
      {lines(l.headWidth, l.width)}
      {l.bars.map((b, i) => (
        <g key={'bar' + i}>
          {barYs.map((y, si) => <line key={si} x1={b.x} y1={y[0]} x2={b.x} y2={y[1]} stroke={INK} stroke-width="1.5" />)}
          {l.opts.clef === 'grand' ? <line x1={b.x} y1={barYs[0][0]} x2={b.x} y2={barYs[1][1]} stroke={INK} stroke-width="1.5" /> : null}
          {b.end ? barYs.map((y, si) => <rect key={'e' + si} x={b.x + 4} y={y[0]} width="4.5" height={y[1] - y[0]} fill={INK} />) : null}
          {b.end && l.opts.repeatEnd ? barYs.map((y, si) => <g key={'r' + si} fill={INK}><circle cx={b.x - 6} cy={(y[0] + y[1]) / 2 - S * 0.5} r="2.4" /><circle cx={b.x - 6} cy={(y[0] + y[1]) / 2 + S * 0.5} r="2.4" /></g>) : null}
        </g>
      ))}
      {l.placed.map((pl, i) => {
        const ev = pl.ev;
        const mk = markOf(p, pl);
        const popCls = p.pop !== undefined && pl.voice === 0 && pl.idx === p.pop ? ' is-pop' : '';
        const cls = 'mu-ev' + (mk ? ' is-' + mk : '') + popCls;
        if (ev.rest || ev.midi === undefined) {
          return <g key={i} class={cls} data-idx={pl.idx}><Rest beats={ev.beats} x={pl.x} y={pl.y} c={INK} />{ev.text ? lyric(pl.x, l.lyricY, ev.text) : null}</g>;
        }
        const fillC = ev.color || (l.opts.coloured ? noteColour(ev.midi, keyPref(key)) : INK);
        const hollow = ev.beats >= 2;
        const beam = l.beams.find((b) => b.voice === pl.voice && b.members.indexOf(pl.idx) >= 0);
        const dots = Math.abs(ev.beats - 3) < T_EPS || Math.abs(ev.beats - 1.5) < T_EPS || Math.abs(ev.beats - 0.75) < T_EPS;
        const onLine = pl.staff === 'rhythm' ? true : pl.step % 2 === 0;
        return (
          <g key={i} class={cls} data-idx={pl.idx} data-voice={pl.voice}>
            {pl.ledgers.map((s) => <line key={s} x1={pl.x - 10} y1={yStep(s)} x2={pl.x + 10} y2={yStep(s)} stroke={INK} stroke-width="1.4" />)}
            {pl.showAcc ? accGlyph(pl.showAcc, pl.x - 13.5, pl.y) : null}
            <g class="mu-head"><Head x={pl.x} y={pl.y} hollow={hollow} fill={fillC} whole={ev.beats >= 4} /></g>
            {dots ? <circle cx={pl.x + 11} cy={pl.y + (onLine ? -S / 2 : 0)} r="1.9" fill={INK} /> : null}
            {stemOf(pl, beam)}
            {ev.text ? lyric(pl.x, l.lyricY, ev.text) : null}
          </g>
        );
      })}
      {l.beams.map(beamOf)}
      {l.beams.filter((b) => b.members.length >= 2).map((b, i) => {
        // second beam for sixteenths is not drawn (not used)
        void i; return null;
      })}
      {p.cursorT !== undefined ? <line x1={xOfTime(l, p.cursorT)} y1={l.top + 4} x2={xOfTime(l, p.cursorT)} y2={barSpan[1] + S * 1.5} stroke="#ff6fa8" stroke-width="2.4" stroke-linecap="round" class="mu-cursor" /> : null}
      {p.cursorRef ? <line ref={p.cursorRef} x1={l.headWidth} y1={l.top + 4} x2={l.headWidth} y2={barSpan[1] + S * 1.5} stroke="#ff6fa8" stroke-width="2.6" stroke-linecap="round" class="mu-cursor" opacity="0" /> : null}
      {p.bubbles ? l.placed.filter((q) => q.voice === 0 && (p.bubbles as number[]).indexOf(q.idx) >= 0 && !q.ev.rest).map((q) => <circle key={'bb' + q.idx} class="mu-bubble" cx={q.x} cy={q.y} r={S * 1.5} fill="rgba(255,255,255,0.35)" stroke="#35b8ff" stroke-width="1.6" />) : null}
    </svg>
  );

  return (
    <div ref={box} class={'mu-staff ' + (p.class || '')} role="img" aria-label={p.label || 'Notenbalk'} data-testid={p.testid} data-fit={fit}>
      <div class="mu-staff-in" style={{ marginLeft: st(left) + 'px', marginTop: st(topPx) + 'px', width: st(total) + 'px', height: st(vbH * scale) + 'px' }}>
        {head}
        <div class="mu-staff-clip" style={{ width: st(fit === 'scroll' ? Math.max(0, dim.w - headPx) : bodyPx) + 'px', height: st(vbH * scale) + 'px' }}>{body}</div>
      </div>
    </div>
  );
}

function lyric(x: number, y: number, t: string): JSX.Element {
  return <text x={x} y={y} class="mu-lyric" text-anchor="middle" font-size="15" fill={INK} font-family="Andika, Nunito, sans-serif" font-weight="700">{t}</text>;
}
