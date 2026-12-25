import { beforeEach, describe, expect, it } from 'vitest';
import { advanceDays } from '../src/core/clock';
import { content } from '../src/core/content';
import { groups, groupProgress, highestOpenGroup, openGraphemes, openGroupIds, openGroupManually, refreshOpening, setOpenAll } from '../src/core/curriculum';
import { recordResult } from '../src/core/mastery';
import { getProgress } from '../src/core/progress';
import { store } from '../src/core/store';
import { freshWorld } from './helpers';

const know = (g: string, times = 3) => { for (let i = 0; i < times; i++) { advanceDays(i === 0 ? 0 : 1); recordResult({ item: 'gr:' + g, skill: 'hear', ok: true, hinted: false, ms: 5 }); } };

describe('curriculum', () => {
  beforeEach(async () => { await freshWorld(); });

  it('has the nine plan groups, Start first', () => {
    const g = groups();
    expect(g.length).toBe(9);
    expect(g[0].graphemes).toEqual(['i', 'k', 'm', 's']);
    expect(g[7].graphemes).toEqual(['ch', 'ng', 'nk', 'sch']);
    expect(content.curriculum().openShare).toBe(0.8);
  });
  it('only Start is open at the beginning', () => {
    expect(openGroupIds()).toEqual([0]);
    expect(openGraphemes()).toEqual(['i', 'k', 'm', 's']);
  });
  it('opens the next group when 80% of the letters reached box 3', () => {
    know('i'); know('k'); know('m');
    expect(groupProgress(0)).toBe(0.75);
    expect(openGroupIds()).toEqual([0]);
    know('s');
    expect(openGroupIds()).toEqual([0, 1]);
    expect(getProgress().isGraphemeOpen('aa')).toBe(true);
    expect(getProgress().isGraphemeOpen('n')).toBe(false);
  });
  it('an opened group stays open and does not skip groups', () => {
    for (const g of ['i', 'k', 'm', 's']) know(g);
    expect(highestOpenGroup()).toBe(1);
    for (const g of groups()[3].graphemes) know(g);
    expect(highestOpenGroup()).toBe(1); // group 2 not done: group 4 stays shut
    store.update((d) => { d.mastery = {}; });
    refreshOpening();
    expect(openGroupIds()).toContain(1);
  });
  it('parent can open a group by hand (all before it too) or everything', () => {
    openGroupManually(3);
    expect(openGroupIds()).toEqual([0, 1, 2, 3]);
    setOpenAll(true);
    expect(openGroupIds().length).toBe(9);
    expect(getProgress().openAll).toBe(true);
  });
  it('uses only words made from open graphemes', () => {
    const p = getProgress();
    const w = content.words().filter((x) => p.canUseWord(x)).map((x) => x.w);
    expect(w).toContain('kim');
    expect(w).not.toContain('kat');
    expect(w).not.toContain('maan');
  });
  it('alphabetical order setting regroups', () => {
    store.update((d) => { d.settings.letterOrder = 'alpha'; });
    expect(groups()[0].graphemes[0]).toBe('a');
  });
});
