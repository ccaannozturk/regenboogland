import { now, today } from './clock';
import { store } from './store';
import type { ItemResult, MasteryEntry } from './types';

/** Leitner: days until an item in box 0..5 is due again. Boxes 0 and 1 come back in the same session. */
export const DUE_DAYS = [0, 0, 1, 3, 7, 21];
export const MAX_BOX = 5;

export function mkey(item: string, skill: string): string { return item + '@' + skill; }

export function blank(): MasteryEntry {
  return { box: 0, due: 0, last: 0, seen: 0, right: 0, wrong: 0, hinted: 0, days: [], ms: 0 };
}

/**
 * Rules (PLAN section 3.6):
 *  - right without hint: box + 1, but from box 2 up only when the item is due (practising early does not promote:
 *    this is what keeps the letter groups from opening in one afternoon)
 *  - right with hint: box stays
 *  - wrong: box - 2, never below 1 (a brand-new item that is wrong stays in box 0)
 * "ok" and "hinted" come from useRound: first try = ok+!hinted; second try = ok+hinted; revealed = !ok+hinted.
 */
export function applyResult(prev: MasteryEntry | undefined, r: Pick<ItemResult, 'ok' | 'hinted' | 'ms'>, day: number, at: number): MasteryEntry {
  const e: MasteryEntry = prev ? { ...prev, days: prev.days.slice() } : blank();
  e.seen += 1;
  e.last = at;
  e.ms += Math.max(0, Math.min(r.ms, 120000));
  if (r.ok && !r.hinted) {
    e.right += 1;
    if (e.box <= 1 || e.due <= day) e.box = Math.min(MAX_BOX, e.box + 1);
    if (e.days.indexOf(day) < 0) { e.days.push(day); if (e.days.length > 6) e.days.shift(); }
  } else if (r.ok && r.hinted) {
    e.hinted += 1;
  } else {
    e.wrong += 1;
    e.box = e.box > 0 ? Math.max(1, e.box - 2) : 0;
  }
  e.due = day + DUE_DAYS[e.box];
  return e;
}

export function isKnownEntry(e: MasteryEntry | undefined): boolean {
  return !!e && e.box >= 4 && e.days.length >= 2;
}

let hook: (() => void) | null = null;
/** curriculum registers here to re-check group opening after each save */
export function onMasteryChanged(fn: () => void): void { hook = fn; }

export function recordResult(r: ItemResult): void {
  recordResults([r]);
}
export function recordResults(rs: ItemResult[]): void {
  const day = today();
  const at = now();
  store.update((d) => {
    for (const r of rs) {
      const k = mkey(r.item, r.skill);
      d.mastery[k] = applyResult(d.mastery[k], r, day, at);
    }
  });
  if (hook) hook();
}

/** Index of skills per item, rebuilt lazily after any store change. */
let idx: Map<string, string[]> | null = null;
store.subscribe(() => { idx = null; });
export function skillsOf(item: string): string[] {
  if (!idx) {
    idx = new Map();
    for (const k of Object.keys(store.data.mastery)) {
      const at = k.lastIndexOf('@');
      const it = k.slice(0, at);
      const arr = idx.get(it);
      if (arr) arr.push(k.slice(at + 1)); else idx.set(it, [k.slice(at + 1)]);
    }
  }
  return idx.get(item) || [];
}
export function entry(item: string, skill: string): MasteryEntry | undefined {
  return store.data.mastery[mkey(item, skill)];
}
