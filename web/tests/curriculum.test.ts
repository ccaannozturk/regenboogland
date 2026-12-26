import { beforeEach, describe, expect, it } from 'vitest';
import { advanceDays } from '../src/core/clock';
import { content } from '../src/core/content';
import { groups, groupProgress, highestOpenGroup, openGraphemes, openGroupIds, openGroupManually, refreshOpening, setOpenAll } from '../src/core/curriculum';
import { recordResult } from '../src/core/mastery';
import { getProgress } from '../src/core/progress';
import { freshData, store } from '../src/core/store';
import { freshWorld } from './helpers';

const know = (g: string, times = 3) => { for (let i = 0; i < times; i++) { advanceDays(i === 0 ? 0 : 1); recordResult({ item: 'gr:' + g, skill: 'hear', ok: true, hinted: false, ms: 5 }); } };
const twice = (g: string) => { for (let i = 0; i < 2; i++) recordResult({ item: 'gr:' + g, skill: 'hear', ok: true, hinted: false, ms: 5 }); };

describe('curriculum', () => {
  beforeEach(async () => { await freshWorld(); });

  it('has the nine plan groups, Start first', () => {
    const g = groups();
    expect(g.length).toBe(9);
    expect(g[0].graphemes).toEqual(['i', 'k', 'm', 's']);
    expect(g[7].graphemes).toEqual(['ch', 'ng', 'nk', 'sch']);
    expect(content.curriculum().openShare).toBe(0.75);
    expect(content.curriculum().openBox).toBe(2);
  });
  it('only Start is open at the beginning', () => {
    expect(openGroupIds()).toEqual([0]);
    expect(openGraphemes()).toEqual(['i', 'k', 'm', 's']);
  });
  it('opens the next group on the same day after 3 of the 4 start letters were right twice', () => {
    twice('i'); twice('k'); twice('m');
    expect(groupProgress(0)).toBe(0.75);
    expect(store.data.mastery['gr:i@hear'].box).toBe(2);
    expect(openGroupIds()).toEqual([0, 1]);
    expect(getProgress().isGraphemeOpen('aa')).toBe(true);
    expect(getProgress().isGraphemeOpen('n')).toBe(false);
  });
  it('stays shut with 3 of the 5 letters of a group', () => {
    openGroupManually(1);
    for (const g of ['p', 'aa', 'r']) twice(g);
    expect(groupProgress(1)).toBe(0.6);
    expect(openGroupIds()).toEqual([0, 1]);
    twice('e');
    expect(groupProgress(1)).toBe(0.8);
    expect(openGroupIds()).toEqual([0, 1, 2]);
  });
  it('an old save with box 2 letters opens the next group at start', async () => {
    twice('i'); twice('k'); twice('m');
    expect(openGroupIds()).toEqual([0, 1]);
    // an old save made before the rule change: the letters are at box 2, group 1 was not opened yet
    store.update((d) => { d.openedGroups = [0]; });
    await store.flush();
    store.data = freshData();
    await store.init();
    expect(openGroupIds()).toEqual([0]);
    expect(refreshOpening()).toEqual([1]);
    expect(openGroupIds()).toEqual([0, 1]);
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
