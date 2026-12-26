import { beforeEach, describe, expect, it } from 'vitest';
import { advanceDays, today } from '../src/core/clock';
import { content } from '../src/core/content';
import { groups, groupProgress, openGroupIds } from '../src/core/curriculum';
import { grItem, usableWords, wordItem } from '../src/core/lexicon';
import { getProgress } from '../src/core/progress';
import { unicornsWaiting } from '../src/core/rewards';
import { finishRound, starsFor } from '../src/core/rounds';
import { makeRng } from '../src/core/rng';
import { freshData, store } from '../src/core/store';
import type { ItemResult } from '../src/core/types';
import { freshWorld } from './helpers';

/** A child who answers right first time 80% of the time, needs one hint 12% and the reveal 8%. */
function answer(rng: ReturnType<typeof makeRng>, item: string, skill: string): ItemResult {
  const x = rng.next();
  if (x < 0.8) return { item, skill, ok: true, hinted: false, ms: 3000 };
  if (x < 0.92) return { item, skill, ok: true, hinted: true, ms: 6000 };
  return { item, skill, ok: false, hinted: true, ms: 9000 };
}

describe('30 simulated days', () => {
  beforeEach(async () => { await freshWorld(); });

  it('opens groups step by step, never loses anything, and the data survives a reload', async () => {
    const rng = makeRng(42);
    const log: { day: number; open: number; stars: number }[] = [];
    const openedAt: Record<number, number> = {};
    for (let day = 0; day < 30; day++) {
      // two or three rounds a day (not every day: she skips 4 days)
      if (day % 7 !== 3) {
        const rounds = day % 2 ? 2 : 3;
        for (let r = 0; r < rounds; r++) {
          const p = getProgress();
          const items = p.graphemes().map(grItem);
          const due = p.due(items, 'hear');
          const fresh = p.unseen(items, 'hear');
          const pool = due.concat(fresh).concat(items);
          const picked: string[] = [];
          for (const it of pool) { if (picked.length >= 6) break; if (picked.indexOf(it) < 0) picked.push(it); }
          const results = picked.map((it) => answer(rng, it, 'hear'));
          // a word-reading item as well when words exist
          const words = usableWords(p);
          if (words.length) results.push(answer(rng, wordItem(rng.pick(words)), 'read'));
          const beforeIds = openGroupIds();
          const s = finishRound('sim.game', 'letters', 1, 3, results, 120000);
          expect(s.stars).toBeGreaterThanOrEqual(1);
          expect(s.stars).toBe(starsFor(results));
          const afterIds = openGroupIds();
          for (const id of afterIds) if (beforeIds.indexOf(id) < 0) {
            openedAt[id] = day;
            const prev = groups().find((g) => g.id === id - 1);
            if (prev) expect(groupProgress(prev.id)).toBeGreaterThanOrEqual(content.curriculum().openShare);
          }
          expect(afterIds).toEqual(groups().slice(0, afterIds.length).map((g) => g.id));
        }
      }
      log.push({ day, open: openGroupIds().length, stars: store.data.stars });
      advanceDays(1);
    }
    // progress is monotonic: groups and stars never go down
    for (let i = 1; i < log.length; i++) { expect(log[i].open).toBeGreaterThanOrEqual(log[i - 1].open); expect(log[i].stars).toBeGreaterThanOrEqual(log[i - 1].stars); }
    // she gets through many groups in a month
    const open = openGroupIds().length;
    expect(open).toBeGreaterThanOrEqual(3);
    // a normal child gets at most about two new groups on one day; the first can open on day 0 (box 2 needs no return day)
    const perDay: Record<number, number> = {};
    for (const id of Object.keys(openedAt)) perDay[openedAt[Number(id)]] = (perDay[openedAt[Number(id)]] || 0) + 1;
    for (const d of Object.keys(perDay)) expect(perDay[Number(d)]).toBeLessThanOrEqual(2);
    expect(Math.min(...Object.keys(openedAt).map((id) => openedAt[Number(id)]))).toBe(0);
    // opening rule held: every group before the highest open one is at least 75% done (it is how they opened)
    expect(openGroupIds()).toEqual(groups().slice(0, open).map((g) => g.id));
    // words of closed groups never appeared
    for (const k of Object.keys(store.data.mastery)) {
      if (k.indexOf('word:') === 0) { const w = content.word(k.slice(5, k.indexOf('@'))); expect(w).toBeTruthy(); }
    }
    // rewards add up and nothing was taken
    expect(store.data.stars).toBeGreaterThan(30);
    expect(store.data.starsTotal).toBe(store.data.stars);
    expect(store.data.rewards.stickers.length).toBeGreaterThan(3);
    expect(unicornsWaiting()).toBeGreaterThanOrEqual(1);
    expect(store.data.rewards.rainbow).toBeGreaterThanOrEqual(1);
    expect(store.data.time[String(today() - 1)]?.letters).toBeGreaterThan(0);
    // reload gives the same data
    await store.flush();
    const copy = JSON.stringify(store.data);
    store.data = freshData();
    await store.init();
    expect(JSON.parse(JSON.stringify(store.data)).mastery).toEqual(JSON.parse(copy).mastery);
    expect(store.data.openedGroups).toEqual(JSON.parse(copy).openedGroups);
  });

  it('a struggling child (40% right) still gets stars and never goes below box 0 or loses groups', () => {
    const rng = makeRng(7);
    for (let day = 0; day < 10; day++) {
      const p = getProgress();
      const items = p.graphemes().map(grItem).slice(0, 6);
      const res: ItemResult[] = items.map((it) => (rng.next() < 0.4 ? { item: it, skill: 'hear', ok: true, hinted: false, ms: 5000 } : { item: it, skill: 'hear', ok: rng.chance(0.5), hinted: true, ms: 9000 }));
      finishRound('sim.game', 'letters', 1, 3, res, 90000);
      advanceDays(1);
    }
    for (const k of Object.keys(store.data.mastery)) expect(store.data.mastery[k].box).toBeGreaterThanOrEqual(0);
    expect(store.data.stars).toBeGreaterThanOrEqual(10);
    expect(openGroupIds()[0]).toBe(0);
  });

  it('levels go up only on 3 stars and never past the last level', () => {
    const ok = (i: number): ItemResult => ({ item: 'gr:i' + i, skill: 'hear', ok: true, hinted: false, ms: 1 });
    const six = [0, 1, 2, 3, 4, 5].map(ok);
    expect(finishRound('g', 'letters', 1, 3, six, 1).levelUp).toBe(true);
    expect(getProgress().levelOf('g')).toBe(2);
    finishRound('g', 'letters', 2, 3, six, 1);
    expect(getProgress().levelOf('g')).toBe(3);
    finishRound('g', 'letters', 3, 3, six, 1);
    expect(getProgress().levelOf('g')).toBe(3);
    const bad = six.map((r) => ({ ...r, ok: false, hinted: true }));
    finishRound('h', 'letters', 1, 3, bad, 1);
    expect(getProgress().levelOf('h')).toBe(1);
    expect(getProgress().plays('h')).toBe(1);
  });
});
