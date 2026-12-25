import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { arm, layoutProblems, savedProgress, VIEWPORTS } from './util';

/**
 * Walks every registered game at every level with the automatic player (data-answer / window.__autoplay).
 * One test per island and screen size so they run in parallel:
 *   npm run e2e -- --grep letters          one island
 *   npm run e2e -- --grep "letters.*960"   one island, one size
 * Fails on: console/page errors, requests to other origins, missing audio or pictures, elements outside the screen,
 * touch targets under 72 px, a round that does not finish, progress that is not saved.
 */
const ISLANDS = ['letters', 'writing', 'reading', 'music', 'numbers', 'words'];
const ROUNDS = Number(process.env.E2E_ROUNDS || 4);

interface GameInfo { id: string; island: string; levels: number }

async function playRound(page: Page, label: string, problems: string[], checkMiss: boolean): Promise<void> {
  const frame = page.locator('[data-testid="game-frame"]');
  await expect(frame, label + ': frame shows').toBeVisible({ timeout: 15000 });
  let guard = 0;
  let layoutChecked = new Set<string>();
  let missDone = !checkMiss;
  for (;;) {
    if (guard++ > 400) { problems.push(label + ': round did not finish (loop guard)'); return; }
    const st = await page.evaluate(() => {
      const f = document.querySelector('[data-testid="game-frame"]');
      return f ? { phase: f.getAttribute('data-phase'), index: f.getAttribute('data-index') } : null;
    });
    if (!st) { problems.push(label + ': frame vanished'); return; }
    if (st.phase === 'done') break;
    if (st.phase !== 'ask' && st.phase !== 'reveal') { await page.waitForTimeout(15); continue; }
    if (!layoutChecked.has(String(st.index))) {
      layoutChecked.add(String(st.index));
      await page.waitForTimeout(350); // let entry animation settle
      for (const p of await layoutProblems(page)) problems.push(label + ' item ' + st.index + ': ' + p);
    }
    await page.waitForFunction(() => { const f = document.querySelector('[data-testid="game-frame"]'); return !f || f.getAttribute('data-locked') === '0'; }, undefined, { timeout: 8000 }).catch(() => undefined);
    const hasAuto = await page.evaluate(() => typeof window.__autoplay === 'function');
    if (hasAuto) {
      await page.evaluate(() => window.__autoplay && window.__autoplay());
    } else {
      const wrong = page.locator('[data-testid="game-frame"] [data-answer="wrong"]:not([disabled])');
      if (!missDone && st.phase === 'ask' && (await wrong.count()) > 0) {
        missDone = true;
        await wrong.first().click({ timeout: 5000, force: true });
        await expect(frame).toHaveAttribute('data-misses', '1', { timeout: 5000 });
        await expect(frame).toHaveAttribute('data-phase', 'ask', { timeout: 5000 });
        await expect(frame).toHaveAttribute('data-locked', '0', { timeout: 5000 });
        const wrong2 = page.locator('[data-testid="game-frame"] [data-answer="wrong"]:not([disabled])');
        if ((await wrong2.count()) > 0) {
          await wrong2.first().click({ timeout: 5000, force: true });
          await expect(frame).toHaveAttribute('data-phase', 'reveal', { timeout: 5000 });
          const glow = await page.locator('[data-testid="game-frame"] .is-glow').count();
          if (glow < 1) problems.push(label + ': right answer does not glow after the second miss');
        }
      }
      const right = page.locator('[data-testid="game-frame"] [data-answer="right"]:not([disabled])');
      if ((await right.count()) === 0) { await page.waitForTimeout(40); continue; }
      await right.first().click({ timeout: 5000, force: true });
    }
    // wait for the next item or the end
    await page.waitForFunction((idx) => {
      const f = document.querySelector('[data-testid="game-frame"]');
      return !f || f.getAttribute('data-phase') === 'done' || (f.getAttribute('data-phase') === 'ask' && f.getAttribute('data-index') !== idx);
    }, st.index, { timeout: 15000 }).catch(() => { problems.push(label + ': stuck at item ' + st.index); });
    if (problems.some((p) => p.indexOf(label + ': stuck') === 0)) return;
  }
}

for (const island of ISLANDS) {
  for (const vp of VIEWPORTS) {
    test(`${island} games at ${vp.width}x${vp.height}`, async ({ page, baseURL }) => {
      test.setTimeout(10 * 60 * 1000);
      await page.setViewportSize(vp);
      const watch = await arm(page, baseURL as string);
      await page.goto('./?fast=1&open=all&seed=1');
      await page.waitForFunction(() => Array.isArray((window as unknown as { __games?: unknown[] }).__games), undefined, { timeout: 20000 });
      const games: GameInfo[] = (await page.evaluate(() => (window as unknown as { __games: GameInfo[] }).__games)).filter((g) => g.island === island);
      test.skip(games.length === 0, 'no games registered on ' + island + ' yet');
      const problems: string[] = [];
      for (const g of games) {
        for (let level = 1; level <= g.levels; level++) {
          const label = `${g.id} L${level}`;
          await page.goto(`./?game=${encodeURIComponent(g.id)}&level=${level}&rounds=${ROUNDS}&fast=1&open=all&seed=${level}`);
          await playRound(page, label, problems, level === 1);
          if (problems.some((p) => p.indexOf(label) === 0 && /stuck|loop guard|vanished/.test(p))) continue;
          await page.locator('[data-testid="continue"]').click({ timeout: 5000 }).catch(() => problems.push(label + ': no continue button after the round'));
          // progress must be saved
          await page.waitForFunction(() => { try { const j = JSON.parse(localStorage.getItem('rbl.progress') || 'null'); return !!j && Object.keys(j.mastery || {}).length > 0; } catch { return false; } }, undefined, { timeout: 6000 })
            .catch(() => problems.push(label + ': no progress saved'));
          const sp = await savedProgress(page);
          if (sp && !(sp.gameState && sp.gameState[g.id] && sp.gameState[g.id].plays >= 1)) problems.push(label + ': game play not counted in progress');
          const missing = await page.evaluate(() => ({ a: window.__missingAudio || [], i: window.__missingAssets || [] }));
          for (const m of missing.a) problems.push(label + ': missing audio ' + m);
          for (const m of missing.i) problems.push(label + ': missing picture ' + m);
          await page.evaluate(() => { localStorage.clear(); });
        }
      }
      for (const e of watch.errors) problems.push(e);
      for (const f of watch.foreign) problems.push('foreign request ' + f);
      for (const f of watch.failed) problems.push(f);
      const uniq = Array.from(new Set(problems));
      expect(uniq, uniq.join('\n')).toEqual([]);
    });
  }
}
