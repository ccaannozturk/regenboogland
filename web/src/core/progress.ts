import { today } from './clock';
import { allOpen, groups, highestOpenGroup, openGraphemes, openGroupIds } from './curriculum';
import { entry, isKnownEntry, skillsOf } from './mastery';
import { store } from './store';
import type { ProgressView, Word } from './types';

/** A live view on the store. Cheap to create; call getProgress() whenever you need it (e.g. in isOpen / itemsFor). */
export function getProgress(): ProgressView {
  const skillList = (item: string, skill?: string): string[] => (skill ? [skill] : skillsOf(item));
  const p: ProgressView = {
    get name() { return store.data.profile.name; },
    get openAll() { return allOpen(); },
    get openGroup() { return highestOpenGroup(); },
    get stars() { return store.data.stars; },
    isGroupOpen: (g) => openGroupIds().indexOf(g) >= 0,
    graphemes: () => openGraphemes(),
    isGraphemeOpen: (g) => openGraphemes().indexOf(g) >= 0,
    canUseWord: (w: Word) => {
      const open = openGraphemes();
      return w.g.every((x) => open.indexOf(x) >= 0);
    },
    box: (item, skill) => { const e = entry(item, skill); return e ? e.box : 0; },
    bestBox: (item) => skillsOf(item).reduce((m, s) => Math.max(m, entry(item, s)?.box ?? 0), 0),
    seen: (item, skill) => skillList(item, skill).reduce((n, s) => n + (entry(item, s)?.seen ?? 0), 0),
    isKnown: (item, skill) => skillList(item, skill).some((s) => isKnownEntry(entry(item, s))),
    due: (items, skill) => {
      const day = today();
      const out: { it: string; due: number; box: number }[] = [];
      for (const it of items) {
        let best: { due: number; box: number } | null = null;
        for (const s of skillList(it, skill)) {
          const e = entry(it, s);
          if (e && e.due <= day && (!best || e.due < best.due)) best = { due: e.due, box: e.box };
        }
        if (best) out.push({ it, ...best });
      }
      out.sort((a, b) => a.due - b.due || a.box - b.box);
      return out.map((x) => x.it);
    },
    unseen: (items, skill) => items.filter((it) => p.seen(it, skill) === 0),
    levelOf: (id) => store.data.gameState[id]?.level ?? 1,
    plays: (id) => store.data.gameState[id]?.plays ?? 0,
    countAtLeast: (prefix, box) => {
      let n = 0;
      const m = store.data.mastery;
      for (const k of Object.keys(m)) if (k.indexOf(prefix) === 0 && m[k].box >= box) n++;
      return n;
    },
  };
  return p;
}

/** Group id -> graphemes of every open group in order (helper for games that show "the letters so far"). */
export function openGroupList(): { id: number; name: string; graphemes: string[] }[] {
  const ids = openGroupIds();
  return groups().filter((g) => ids.indexOf(g.id) >= 0);
}
