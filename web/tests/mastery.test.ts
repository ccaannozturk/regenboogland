import { beforeEach, describe, expect, it } from 'vitest';
import { advanceDays } from '../src/core/clock';
import { applyResult, DUE_DAYS, recordResult } from '../src/core/mastery';
import { getProgress } from '../src/core/progress';
import { store } from '../src/core/store';
import { freshWorld } from './helpers';

const R = (ok: boolean, hinted = false) => ({ item: 'gr:m', skill: 'hear', ok, hinted, ms: 1000 });

describe('mastery (Leitner)', () => {
  beforeEach(async () => { await freshWorld(); });

  it('right without hint climbs one box, up to 5', () => {
    let e = applyResult(undefined, R(true), 100, 0);
    expect(e.box).toBe(1);
    for (let i = 0; i < 10; i++) e = applyResult(e, R(true), 100 + i * 30, 0);
    expect(e.box).toBe(5);
  });
  it('practising early (not due) does not promote from box 2 up', () => {
    let e = applyResult(undefined, R(true), 100, 0);
    e = applyResult(e, R(true), 100, 0);
    expect(e.box).toBe(2);
    e = applyResult(e, R(true), 100, 0); // same day, due tomorrow
    expect(e.box).toBe(2);
    e = applyResult(e, R(true), 101, 0);
    expect(e.box).toBe(3);
  });
  it('right with hint stays', () => {
    let e = applyResult(undefined, R(true), 100, 0);
    e = applyResult(e, R(true), 100, 0);
    const b = e.box;
    e = applyResult(e, R(true, true), 100, 0);
    expect(e.box).toBe(b);
  });
  it('wrong goes down two but not below 1; a new item stays at 0', () => {
    let e = applyResult(undefined, R(false, true), 100, 0);
    expect(e.box).toBe(0);
    e = { ...e, box: 5 };
    e = applyResult(e, R(false, true), 100, 0);
    expect(e.box).toBe(3);
    e = applyResult(e, R(false, true), 100, 0);
    expect(e.box).toBe(1);
    e = applyResult(e, R(false, true), 100, 0);
    expect(e.box).toBe(1);
  });
  it('due dates follow 0,0,1,3,7,21 days', () => {
    let e = applyResult(undefined, R(true), 100, 0);
    expect(e.due).toBe(100 + DUE_DAYS[1]);
    e = applyResult(e, R(true), 100, 0);
    expect(e.due).toBe(101);
    e = applyResult(e, R(true), 101, 0);
    expect(e.due).toBe(104);
    e = applyResult(e, R(true), 104, 0);
    expect(e.due).toBe(111);
    e = applyResult(e, R(true), 111, 0);
    expect(e.due).toBe(132);
  });
  it('"known" needs box >= 4 and right on two different days', () => {
    for (let i = 0; i < 2; i++) recordResult(R(true));
    advanceDays(1); recordResult(R(true));
    advanceDays(3); recordResult(R(true));
    const p = getProgress();
    expect(p.box('gr:m', 'hear')).toBe(4);
    expect(p.isKnown('gr:m')).toBe(true);
    // box 4 reached but right on one day only is not "known"
    for (let i = 0; i < 4; i++) recordResult({ item: 'gr:k', skill: 'hear', ok: true, hinted: false, ms: 1 });
    expect(p.isKnown('gr:k')).toBe(false);
  });
  it('due() lists items whose date has come, most overdue first', () => {
    recordResult({ item: 'a', skill: 'x', ok: true, hinted: false, ms: 1 });
    recordResult({ item: 'a', skill: 'x', ok: true, hinted: false, ms: 1 });
    recordResult({ item: 'b', skill: 'x', ok: true, hinted: false, ms: 1 });
    const p = getProgress();
    expect(p.due(['a', 'b', 'c'], 'x')).toEqual(['b']);
    advanceDays(2);
    expect(p.due(['a', 'b', 'c'], 'x').sort()).toEqual(['a', 'b']);
    expect(p.unseen(['a', 'c'])).toEqual(['c']);
  });
  it('writes into the store', () => {
    recordResult(R(true));
    expect(Object.keys(store.data.mastery)).toContain('gr:m@hear');
  });
});
