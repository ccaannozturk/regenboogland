import { useEffect, useRef } from 'preact/hooks';
import { content } from '@/core/content';
import { env, wait } from '@/core/env';
import { grItem } from '@/core/lexicon';
import type { Rng } from '@/core/rng';
import { soundKey } from '@/core/variety';
import type { ProgressView, Word } from '@/core/types';

/**
 * Shared helpers of the island (the Woordentuin keeps an identical copy of this file): pointer dragging with tap as
 * alternative, the automatic player hook, "sound at a position" word pools, and the confusable-picture rule.
 * Island code may not import from another island, so this file is copied, not shared.
 */

/* ======================= generator context (so unit tests can call generators without Preact) ======================= */
export type Fresh = <T>(cands: readonly T[], form: string, id: (t: T) => string) => T;
export interface GenCtx {
  rng: Rng;
  level: number;
  index: number;
  total: number;
  fresh: Fresh;
  focus(i?: number): string | undefined;
}

/** extra fields that content/words.json carries */
export type WordX = Word & { alt?: string[]; irr?: boolean; pos?: string };
const X = (w: Word): WordX => w as WordX;

/* ======================= sound model ======================= */
const SINGLE_VOWEL = ['a', 'e', 'i', 'o', 'u'];
const VOWEL_G = ['a', 'e', 'i', 'o', 'u', 'y', 'aa', 'ee', 'oo', 'uu', 'ie', 'oe', 'eu', 'ui', 'ij', 'ei', 'au', 'ou'];
const NO_START = ['c', 'q', 'x', 'y', 'ch'];
/** words where a letter does not sound as the letter says (sj, ks, schwa...) */
const SJ = ['shirt', 'chocolade', 'douche', 'parachute', 'sjaal'];
/** c-words that start with the k sound */
const K_C = ['cactus', 'cadeau', 'camera', 'computer', 'clown', 'croissant', 'cupcake'];
const PREFIX = ['ge', 'be', 'ver', 'ont', 'her', 'er'];
const NO_END = ['a', 'e', 'i', 'o', 'u', 'y', 'b', 'd', 'v', 'z', 'w', 'c', 'q', 'x', 'ch', 'j', 'h'];

export function isVowelG(g: string): boolean { return VOWEL_G.indexOf(g) >= 0; }
export function isSingleVowel(g: string): boolean { return SINGLE_VOWEL.indexOf(g) >= 0; }

/** index of the syllable that grapheme i belongs to */
export function sylOf(w: Word, i: number): number {
  let letters = 0;
  for (let k = 0; k < i; k++) letters += w.g[k].length;
  let acc = 0;
  for (let s = 0; s < w.syl.length; s++) { acc += w.syl[s].length; if (letters < acc) return s; }
  return Math.max(0, w.syl.length - 1);
}
function stressedVowel(w: Word, i: number): boolean {
  if (X(w).irr) return false;
  if (sylOf(w, i) !== 0) return false;
  if (PREFIX.indexOf(w.syl[0]) >= 0 && w.syl.length > 1) return false;
  return true;
}
export function cleanWord(w: Word): boolean { return /^[a-z]+$/.test(w.w) && !!w.pic && w.g.join('') === w.w; }

/** The grapheme at the start really sounds like that letter. */
export function startOk(w: Word): boolean {
  if (!cleanWord(w) || SJ.indexOf(w.w) >= 0) return false;
  const g = w.g[0];
  if (g === 'c') return K_C.indexOf(w.w) >= 0;
  if (NO_START.indexOf(g) >= 0) return false;
  if (isSingleVowel(g) && !stressedVowel(w, 0)) return false;
  return true;
}
export function endOk(w: Word): boolean {
  if (!cleanWord(w) || SJ.indexOf(w.w) >= 0 || w.g.length < 2) return false;
  const g = w.g[w.g.length - 1];
  if (NO_END.indexOf(g) >= 0) return false;
  if (g === 'n' && w.g[w.g.length - 2] === 'e') return false; // -en: the n is not spoken
  if (isVowelG(g) && X(w).irr) return false;
  return true;
}
/** grapheme i (not first, not last) really sounds like the letter */
export function midOk(w: Word, i: number): boolean {
  if (!cleanWord(w) || SJ.indexOf(w.w) >= 0) return false;
  const g = w.g[i];
  if (i < 1 || i > w.g.length - 2) return false;
  if (g === 'c' || g === 'q' || g === 'y') return false;
  if (isSingleVowel(g)) return stressedVowel(w, i);
  if (g === 'w') return !isVowelG(w.g[i - 1]);
  if (g === 'b' || g === 'd' || g === 'v' || g === 'z') return isVowelG(w.g[i + 1]);
  return true;
}
/** sounds a grapheme may contain, as sound keys (generous on purpose: used to keep WRONG answers really wrong) */
export function soundsOf(g: string): string[] {
  switch (g) {
    case 'sch': return ['s', 'g'];
    case 'ng': return ['ng', 'n'];
    case 'nk': return ['ng', 'n', 'k'];
    case 'x': return ['k', 's'];
    case 'c': return ['k', 's'];
    case 'y': return ['j', 'ei'];
    case 'q': return ['k'];
    default: return [soundKey(g)];
  }
}
/** the letter family used to keep two baskets / two letters apart ('sch' starts with an s, 'nk' ends with a k) */
export function fam(g: string, pos: Pos = 'start'): string {
  if (g === 'sch') return pos === 'start' ? 's' : 'sch';
  if (g === 'nk') return pos === 'end' ? 'k' : 'nk';
  return soundKey(g);
}
export function startKey(w: Word): string | null { return startOk(w) ? fam(w.g[0], 'start') : null; }
export function endKey(w: Word): string | null { return endOk(w) ? fam(w.g[w.g.length - 1], 'end') : null; }

export type Pos = 'start' | 'mid' | 'end';
interface Index { ws: Word[]; start: Map<string, Word[]>; mid: Map<string, Word[]>; end: Map<string, Word[]>; indep: Map<string, number> }
let idx: Index | null = null;
function index(): Index {
  const ws = content.words();
  if (idx && idx.ws === ws) return idx;
  const n: Index = { ws, start: new Map(), mid: new Map(), end: new Map(), indep: new Map() };
  const add = (m: Map<string, Word[]>, g: string, w: Word): void => { const l = m.get(g); if (l) l.push(w); else m.set(g, [w]); };
  for (const w of ws) {
    if (startOk(w)) add(n.start, w.g[0], w);
    if (endOk(w)) add(n.end, w.g[w.g.length - 1], w);
    const seen: string[] = [];
    for (let i = 1; i < w.g.length - 1; i++) if (seen.indexOf(w.g[i]) < 0 && midOk(w, i)) { seen.push(w.g[i]); add(n.mid, w.g[i], w); }
  }
  idx = n;
  return n;
}
/** Words in which grapheme g sounds at the position (reliable ones only). Includes every word with a picture. */
export function wordsAt(g: string, pos: Pos): Word[] {
  const i = index();
  return (pos === 'start' ? i.start : pos === 'mid' ? i.mid : i.end).get(g) || [];
}
export function keyAt(w: Word, pos: Pos): string | null { return pos === 'start' ? startKey(w) : pos === 'end' ? endKey(w) : null; }
/** Is the sound of grapheme g anywhere in the word? (generous: also hidden in sch, nk, x, c...) */
export function hasSoundAnywhere(w: Word, g: string): boolean { const k = soundKey(g); return w.g.some((x) => soundsOf(x).indexOf(k) >= 0); }
export function labelFor(p: ProgressView, w: Word): string | undefined { return p.canUseWord(w) ? w.w : undefined; }

/* ======================= confusable pictures ======================= */
const GROUPS: string[][] = [
  ['auto', 'taxi', 'bestelauto', 'raceauto', 'politieauto', 'brandweerauto', 'ambulance', 'autobus', 'bus', 'vrachtwagen', 'tankwagen', 'tractor'],
  ['trein', 'sneltrein', 'stoomtrein', 'metro', 'tram', 'spoor', 'station'],
  ['boot', 'veerboot', 'zeilboot', 'schip', 'kano'],
  ['man', 'papa', 'opa', 'jongen', 'kind', 'baby', 'vrouw', 'mama', 'oma', 'meisje', 'juf', 'leerling', 'koning', 'prins', 'prinses', 'kerstman'],
  ['vogel', 'adelaar', 'merel', 'duif', 'flamingo', 'papegaai', 'pauw', 'uil', 'zwaan', 'kip', 'haan', 'eend', 'gans', 'kalkoen', 'kuiken'],
  ['bloem', 'roos', 'tulp', 'zonnebloem', 'bloesem', 'boeket', 'plant', 'plantje', 'kruid', 'klaver'],
  ['boom', 'den', 'eik', 'palmboom', 'kastanje', 'kerstboom', 'bos'],
  ['klok', 'wekker', 'uurwerk', 'horloge', 'uur', 'uurtje', 'minuut', 'zandloper'],
  ['telefoon', 'mobiel', 'koptelefoon'],
  ['pen', 'vulpen', 'potlood', 'kleurpotlood', 'krijtje', 'kwast'],
  ['geld', 'euro', 'munt', 'bankbiljet', 'pinpas'],
  ['gebouw', 'huis', 'kerk', 'school', 'fabriek', 'ziekenhuis', 'hotel', 'kasteel', 'winkel', 'bioscoop', 'schuur', 'hut', 'tent'],
  ['vis', 'goudvis', 'kogelvis', 'haai', 'walvis', 'dolfijn'],
  ['bal', 'voetbal', 'basketbal', 'honkbal', 'volleybal', 'tennis'],
  ['kleur', 'kleurboek', 'kleurplaat', 'palet'],
  ['hond', 'poes', 'kat', 'hamster', 'konijn'],
  ['dag', 'nacht', 'ochtend', 'avond'],
  ['bed', 'bad', 'douche', 'toilet'],
  ['aarde', 'planeet', 'wereldbol', 'wereldkaart'],
  ['lamp', 'zaklamp', 'kaars', 'vuur', 'vuurtje'],
  ['hand', 'vinger', 'duim', 'arm'],
  ['voet', 'been'],
  ['regen', 'druppel', 'wolk', 'paraplu'],
  ['sneeuw', 'sneeuwvlok', 'sneeuwpop'],
  ['taart', 'appeltaart', 'cupcake', 'gebak', 'pudding'],
  ['brood', 'stokbrood', 'boterham', 'krakeling', 'croissant'],
];
const GROUP_OF = new Map<string, number[]>();
GROUPS.forEach((g, i) => g.forEach((w) => { const l = GROUP_OF.get(w); if (l) l.push(i); else GROUP_OF.set(w, [i]); }));

/** True when the two pictures could both be called "the same thing" by a child (synonym, same family, part-of): never offer them together. */
export function confusable(a: Word, b: Word): boolean {
  if (a.w === b.w || a.pic === b.pic) return true;
  if ((X(a).alt || []).indexOf(b.w) >= 0 || (X(b).alt || []).indexOf(a.w) >= 0) return true;
  if (a.w.length >= 3 && b.w.length >= 3 && (a.w.indexOf(b.w) >= 0 || b.w.indexOf(a.w) >= 0)) return true;
  const ga = GROUP_OF.get(a.w), gb = GROUP_OF.get(b.w);
  if (ga && gb && ga.some((x) => gb.indexOf(x) >= 0)) return true;
  return false;
}

/** Pick n words pairwise not confusable, each through ctx.fresh (so words do not come back in the same form this session). */
export function pickMany(fresh: Fresh, cands: readonly Word[], n: number, form: string, keep: (w: Word, chosen: Word[]) => boolean = () => true): Word[] {
  const out: Word[] = [];
  let pool = cands.slice();
  while (out.length < n && pool.length) {
    const w = fresh(pool, form, (x) => x.w);
    out.push(w);
    pool = pool.filter((c) => c !== w && !confusable(c, w) && keep(c, out));
  }
  return out;
}

/** Choose the letter of a question: the trip's focus letter; on every second question never seen before due, on the others due before never seen; else anything from `cands` (graphemes). */
export function pickLetter(p: ProgressView, ctx: GenCtx, cands: string[], form: string, skill = 'hear'): string {
  const f = ctx.focus();
  if (f && f.indexOf('gr:') === 0 && cands.indexOf(f.slice(3)) >= 0) return f.slice(3);
  const items = cands.map(grItem);
  const due = p.due(items, skill).map((x) => x.slice(3));
  const unseen = p.unseen(items, skill).map((x) => x.slice(3));
  const pool = ctx.index % 2 === 1
    ? (unseen.length ? unseen : due.length ? due : cands)
    : (due.length ? due : unseen.length ? unseen : cands);
  return ctx.fresh(pool, form, (x) => x);
}

export function capital(g: string): string | null {
  if (g === 'ij') return 'IJ';
  return g.length === 1 && /[a-z]/.test(g) ? g.toUpperCase() : null;
}

/* ======================= automatic player / timers ======================= */
export function useAuto(fn: (() => Promise<void>) | null): void {
  const ref = useRef(fn);
  ref.current = fn;
  const on = fn !== null;
  useEffect(() => {
    if (!on) return undefined;
    const f = (): Promise<void> => (ref.current ? ref.current() : Promise.resolve());
    window.__autoplay = f;
    return () => { if (window.__autoplay === f) delete window.__autoplay; };
  }, [on]);
}
/** Timers that die with the component. */
export function useLater(): { later: (fn: () => void, ms: number) => void; alive: () => boolean } {
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  return { later: (fn, ms) => { void wait(ms).then(() => { if (live.current) fn(); }); }, alive: () => live.current };
}
export function tapEl(el: Element): void {
  const r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, pointerType: 'touch', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  el.dispatchEvent(new PointerEvent('pointerup', o));
}
/** A finger drag from one element to another, with real pointer events. */
export async function dragEl(el: Element, to: Element): Promise<void> {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const base = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x0, clientY: y0 }));
  for (let s = 1; s <= 4; s++) {
    el.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: x0 + ((x1 - x0) * s) / 4, clientY: y0 + ((y1 - y0) * s) / 4 }));
    await wait(8);
  }
  el.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x1, clientY: y1 }));
  await wait(env.fast ? 30 : 400);
}

/* ======================= dragging with tap as alternative ======================= */
export interface DragOpts {
  /** return false to ignore the touch (locked) */
  canDrag(id: string): boolean;
  /** `drop` = id of the nearest [data-drop] zone when the finger was dragged and let go (null = dropped nowhere); tap = a tap, not a drag */
  onEnd(id: string, drop: string | null, tap: boolean): void;
}
function dropZones(): HTMLElement[] { return Array.prototype.slice.call(document.querySelectorAll('[data-drop]')) as HTMLElement[]; }
/** nearest drop zone to the point, forgiving by `pad` px */
export function nearestDrop(x: number, y: number, pad: number): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bd = Infinity;
  for (const z of dropZones()) {
    const r = z.getBoundingClientRect();
    if (!r.width) continue;
    const inside = x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    if (!inside) continue;
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bd) { bd = d; best = z; }
  }
  return best;
}
/** Returns `bind(id)` giving the props for a draggable element. Listeners are removed when the component goes away. */
export function useDrag(opts: DragOpts): (id: string) => { onPointerDown: (e: PointerEvent) => void; onClick: (e: MouseEvent) => void } {
  const o = useRef(opts);
  o.current = opts;
  const stop = useRef<(() => void) | null>(null);
  const lastUp = useRef(0);
  useEffect(() => () => { if (stop.current) stop.current(); }, []);
  return (id: string) => ({
    onPointerDown: (e: PointerEvent) => {
      if (stop.current !== null || !o.current.canDrag(id) || (e.button !== undefined && e.button > 0)) return;
      const el = e.currentTarget as HTMLElement;
      const sx = e.clientX, sy = e.clientY, pid = e.pointerId;
      const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 60;
      let moved = false;
      let hot: HTMLElement | null = null;
      try { el.setPointerCapture(pid); } catch { /* synthetic pointer */ }
      const setHot = (z: HTMLElement | null): void => {
        if (z === hot) return;
        if (hot) hot.classList.remove('is-hot');
        hot = z;
        if (hot) hot.classList.add('is-hot');
      };
      const move = (ev: PointerEvent): void => {
        if (ev.pointerId !== pid) return;
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) > u * 0.18) { moved = true; el.classList.add('is-dragging'); }
        if (moved) {
          el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.12)';
          setHot(nearestDrop(ev.clientX, ev.clientY, u * 0.5));
        }
      };
      const finish = (ev: PointerEvent, cancelled: boolean): void => {
        if (ev.pointerId !== pid) return;
        stop.current = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        const z = moved && !cancelled ? nearestDrop(ev.clientX, ev.clientY, u * 0.5) : null;
        setHot(null);
        el.classList.remove('is-dragging');
        el.style.transform = '';
        lastUp.current = Date.now();
        if (cancelled) return;
        o.current.onEnd(id, moved ? (z ? z.getAttribute('data-drop') : null) : null, !moved);
      };
      const up = (ev: PointerEvent): void => finish(ev, false);
      const cancel = (ev: PointerEvent): void => finish(ev, true);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      stop.current = () => {
        stop.current = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        setHot(null);
      };
    },
    // keyboard / assistive click without a pointer: counts as a tap (a click right after a pointer gesture was already handled)
    onClick: () => { if (Date.now() - lastUp.current > 700 && o.current.canDrag(id)) o.current.onEnd(id, null, true); },
  });
}

/** How many pairwise non-confusable words a list holds (greedy; cached per key while the content stays the same). */
export function independent(list: readonly Word[], key?: string): number {
  const c = index().indep;
  if (key !== undefined) { const hit = c.get(key); if (hit !== undefined) return hit; }
  const chosen: Word[] = [];
  for (const w of list) if (chosen.every((x) => !confusable(x, w))) chosen.push(w);
  if (key !== undefined) c.set(key, chosen.length);
  return chosen.length;
}
export function indepAt(g: string, pos: Pos): number { return independent(wordsAt(g, pos), g + '|' + pos); }
