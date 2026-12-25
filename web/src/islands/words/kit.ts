import { useEffect, useRef } from 'preact/hooks';
import { content } from '@/core/content';
import { env, wait } from '@/core/env';
import type { Rng } from '@/core/rng';
import { soundKey } from '@/core/variety';
import type { Word } from '@/core/types';

/**
 * Shared helpers of the Woordentuin (copied from the Letterbos pattern; islands never import from each other):
 * pointer dragging with tap as alternative, automatic player hook, sound-at-position index, confusable-picture rule,
 * and article + word speech helpers.
 */

/* ======================= generator context (pure generators for unit tests) ======================= */
export type Fresh = <T>(cands: readonly T[], form: string, id: (t: T) => string) => T;
export interface GenCtx {
  rng: Rng;
  level: number;
  index: number;
  total: number;
  fresh: Fresh;
  focus(i?: number): string | undefined;
}

/** Extra fields carried by content/words.json */
export type WordX = Word & { alt?: string[]; irr?: boolean; pos?: string };
const X = (w: Word): WordX => w as WordX;

/* ======================= sound model ======================= */
const SINGLE_VOWEL = ['a', 'e', 'i', 'o', 'u'];
const VOWEL_G = ['a', 'e', 'i', 'o', 'u', 'y', 'aa', 'ee', 'oo', 'uu', 'ie', 'oe', 'eu', 'ui', 'ij', 'ei', 'au', 'ou'];
const NO_START = ['c', 'q', 'x', 'y', 'ch'];
const SJ = ['shirt', 'chocolade', 'douche', 'parachute'];
const K_C = ['cactus', 'cadeau', 'camera', 'computer', 'clown', 'croissant', 'cupcake'];
const PREFIX = ['ge', 'be', 'ver', 'ont', 'her', 'er'];

export function isSingleVowel(g: string): boolean { return SINGLE_VOWEL.indexOf(g) >= 0; }
export function isVowelG(g: string): boolean { return VOWEL_G.indexOf(g) >= 0; }

export function sylOf(w: Word, i: number): number {
  let letters = 0;
  for (let k = 0; k < i; k++) letters += w.g[k].length;
  let acc = 0;
  for (let s = 0; s < w.syl.length; s++) {
    acc += w.syl[s].length;
    if (letters < acc) return s;
  }
  return Math.max(0, w.syl.length - 1);
}

function stressedVowel(w: Word, i: number): boolean {
  if (X(w).irr) return false;
  if (sylOf(w, i) !== 0) return false;
  if (PREFIX.indexOf(w.syl[0]) >= 0 && w.syl.length > 1) return false;
  return true;
}

export function cleanWord(w: Word): boolean {
  return /^[a-z]+$/.test(w.w) && !!w.pic && w.g.join('') === w.w;
}

/** True when the first grapheme of w reliably sounds like that letter. */
export function startOk(w: Word): boolean {
  if (!cleanWord(w) || SJ.indexOf(w.w) >= 0) return false;
  const g = w.g[0];
  if (g === 'c') return K_C.indexOf(w.w) >= 0;
  if (NO_START.indexOf(g) >= 0) return false;
  if (isSingleVowel(g) && !stressedVowel(w, 0)) return false;
  return true;
}

/** Sound family used to keep two letters apart in listening tasks ('sch' starts with s). */
export function fam(g: string): string {
  if (g === 'sch') return 's';
  return soundKey(g);
}

export function startKey(w: Word): string | null {
  return startOk(w) ? fam(w.g[0]) : null;
}

/** First grapheme to speak for "begint met ..." (maps reliable c-words like 'cadeau' to 'k'). */
export function spokenStartG(w: Word): string | null {
  if (!startOk(w)) return null;
  const g = w.g[0];
  if (g === 'c') return 'k';
  if (g === 'sch') return 's';
  return g;
}

/** Words with a picture that reliably start with the same sound family as `g`. */
export function wordsStartingWithSound(g: string): Word[] {
  const k = fam(g);
  return content.words().filter((w) => startKey(w) === k);
}

/** Audio sequence for article + word (falls back to word alone when no article). */
export function articleSay(w: Word): string[] {
  return w.art ? ['v/words.art.' + w.art, 'w/' + w.w] : ['w/' + w.w];
}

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
  ['schoen', 'sportschoen', 'balletschoen', 'laars', 'slipper'],
  ['sok', 'kous'],
  ['muts', 'pet', 'hoed', 'helm'],
  ['beker', 'kop', 'mok', 'glas', 'fles'],
  ['sinaasappel', 'citroen', 'limoen', 'mandarijn'],
];
const GROUP_OF = new Map<string, number[]>();
GROUPS.forEach((g, i) => g.forEach((w) => {
  const l = GROUP_OF.get(w);
  if (l) l.push(i);
  else GROUP_OF.set(w, [i]);
}));

/** True when two words could be confused by a child (same word/pic, synonym alt, substring, or same visual family). */
export function confusable(a: Word, b: Word): boolean {
  if (a.w === b.w || a.pic === b.pic) return true;
  if ((X(a).alt || []).indexOf(b.w) >= 0 || (X(b).alt || []).indexOf(a.w) >= 0) return true;
  if (a.w.length >= 3 && b.w.length >= 3 && (a.w.indexOf(b.w) >= 0 || b.w.indexOf(a.w) >= 0)) return true;
  const ga = GROUP_OF.get(a.w), gb = GROUP_OF.get(b.w);
  if (ga && gb && ga.some((x) => gb.indexOf(x) >= 0)) return true;
  return false;
}

/** Pick n pairwise non-confusable words using ctx.fresh. */
export function pickMany(
  fresh: Fresh,
  cands: readonly Word[],
  n: number,
  form: string,
  keep: (w: Word, chosen: Word[]) => boolean = () => true,
): Word[] {
  const out: Word[] = [];
  let pool = cands.filter((c) => keep(c, out));
  while (out.length < n && pool.length) {
    const w = fresh(pool, form, (x) => x.w);
    out.push(w);
    pool = pool.filter((c) => c !== w && !confusable(c, w) && keep(c, out));
  }
  return out;
}

export function independentCount(list: readonly Word[]): number {
  const chosen: Word[] = [];
  for (const w of list) if (chosen.every((x) => !confusable(x, w))) chosen.push(w);
  return chosen.length;
}

/** Focus word from daily trip (`word:<w>`) if present in candidates. */
export function pickFocusWord(ctx: GenCtx, cands: readonly Word[], form: string): Word {
  const f = ctx.focus();
  if (f && f.indexOf('word:') === 0) {
    const hit = cands.find((w) => w.w === f.slice(5));
    if (hit) return hit;
  }
  return ctx.fresh(cands, form, (w) => w.w);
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

export function useLater(): { later: (fn: () => void, ms: number) => void; alive: () => boolean } {
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  return {
    later: (fn, ms) => { void wait(ms).then(() => { if (live.current) fn(); }); },
    alive: () => live.current,
  };
}

export function tapEl(el: Element): void {
  const r = el.getBoundingClientRect();
  const o = {
    bubbles: true,
    cancelable: true,
    clientX: r.left + r.width / 2,
    clientY: r.top + r.height / 2,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
  };
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  el.dispatchEvent(new PointerEvent('pointerup', o));
  if (el instanceof HTMLElement) el.click();
  else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: o.clientX, clientY: o.clientY }));
}

export async function dragEl(el: Element, to: Element): Promise<void> {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const base = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x0, clientY: y0 }));
  for (let s = 1; s <= 4; s++) {
    el.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: x0 + ((x1 - x0) * s) / 4, clientY: y0 + ((y1 - y0) * s) / 4 }));
    await wait(8);
  }
  el.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x1, clientY: y1 }));
  await wait(env.fast ? 20 : 400);
}

/* ======================= dragging with tap as alternative ======================= */
export interface DragOpts {
  canDrag(id: string): boolean;
  onEnd(id: string, drop: string | null, tap: boolean): void;
}

function dropZones(): HTMLElement[] {
  return Array.prototype.slice.call(document.querySelectorAll('[data-drop]')) as HTMLElement[];
}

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

export function useDrag(opts: DragOpts): (id: string) => { onPointerDown: (e: PointerEvent) => void; onClick: (e: MouseEvent) => void } {
  const o = useRef(opts);
  o.current = opts;
  const stop = useRef<(() => void) | null>(null);
  const lastUp = useRef(0);
  useEffect(() => () => { if (stop.current) stop.current(); }, []);
  return (id: string) => ({
    onPointerDown: (e: PointerEvent) => {
      if (!o.current.canDrag(id) || (e.button !== undefined && e.button > 0)) return;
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
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        setHot(null);
      };
    },
    onClick: () => { if (Date.now() - lastUp.current > 700 && o.current.canDrag(id)) o.current.onEnd(id, null, true); },
  });
}
