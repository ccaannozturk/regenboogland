import { content } from './content';
import { env } from './env';
import { onMasteryChanged, skillsOf, entry } from './mastery';
import { store } from './store';
import type { LetterGroup } from './types';

/** Groups in the order the settings ask for ('class' = classroom order, 'alpha' = alphabetical chunks). */
export function groups(): LetterGroup[] {
  const c = content.curriculum();
  if (store.data.settings.letterOrder !== 'alpha') return c.groups;
  const all: string[] = [];
  for (const g of c.groups) for (const x of g.graphemes) all.push(x);
  all.sort((a, b) => (a.length === b.length ? (a < b ? -1 : 1) : a.length - b.length));
  const out: LetterGroup[] = [];
  const size = 5;
  for (let i = 0; i * size < all.length; i++) out.push({ id: i, name: i === 0 ? 'Start' : 'Groep ' + i, graphemes: all.slice(i * size, i * size + size) });
  return out;
}

export function allOpen(): boolean { return store.data.settings.openAll || env.openAll; }

export function openGroupIds(): number[] {
  const gs = groups();
  if (allOpen()) return gs.map((g) => g.id);
  const open = store.data.openedGroups.filter((id) => gs.some((g) => g.id === id));
  if (open.indexOf(0) < 0) open.unshift(0);
  return open.sort((a, b) => a - b);
}

export function openGraphemes(): string[] {
  const ids = openGroupIds();
  const out: string[] = [];
  for (const g of groups()) if (ids.indexOf(g.id) >= 0) out.push(...g.graphemes);
  return out;
}

export function groupOfGrapheme(g: string): number {
  for (const x of groups()) if (x.graphemes.indexOf(g) >= 0) return x.id;
  return -1;
}

export function graphemeBox(g: string): number {
  let best = 0;
  for (const s of skillsOf('gr:' + g)) { const e = entry('gr:' + g, s); if (e && e.box > best) best = e.box; }
  return best;
}

/** Share of a group's graphemes that reached the opening box. */
export function groupProgress(id: number): number {
  const g = groups().find((x) => x.id === id);
  if (!g || !g.graphemes.length) return 0;
  const box = content.curriculum().openBox;
  return g.graphemes.filter((x) => graphemeBox(x) >= box).length / g.graphemes.length;
}

/**
 * Opening rule: group n+1 opens when 80% of group n's graphemes reached box 3 (highest of their skills).
 * Opened groups are remembered and never close. Returns the newly opened group ids.
 */
export function refreshOpening(): number[] {
  const gs = groups();
  const share = content.curriculum().openShare;
  const opened: number[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    const open = store.data.openedGroups;
    for (let i = 0; i < gs.length - 1; i++) {
      if (open.indexOf(gs[i].id) >= 0 && open.indexOf(gs[i + 1].id) < 0 && groupProgress(gs[i].id) >= share) {
        store.update((d) => { d.openedGroups.push(gs[i + 1].id); });
        opened.push(gs[i + 1].id);
        changed = true;
      }
    }
  }
  return opened;
}
/** Parent: open one group (and all before it) by hand. */
export function openGroupManually(id: number): void {
  const gs = groups();
  store.update((d) => {
    for (const g of gs) { if (g.id <= id && d.openedGroups.indexOf(g.id) < 0) d.openedGroups.push(g.id); }
  });
}
export function setOpenAll(on: boolean): void { store.update((d) => { d.settings.openAll = on; }); }

export function highestOpenGroup(): number {
  const ids = openGroupIds();
  return ids.length ? ids[ids.length - 1] : 0;
}

onMasteryChanged(() => { refreshOpening(); });
