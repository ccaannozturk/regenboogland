import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { arm, layoutProblems, savedProgress, VIEWPORTS } from './util';
import type { Watch } from './util';

/**
 * Walks every registered game at every level with the automatic player (data-answer / window.__autoplay).
 * One test per island, screen size and part (games index % 4) so they run in parallel and a hanging game hides only its part:
 *   npm run e2e -- --grep letters          one island
 *   npm run e2e -- --grep "letters.*960"   one island, one size
 *   npm run e2e -- --grep "letters.*part 2" one part
 * Fails on: console/page errors, requests to other origins, missing audio or pictures, elements outside the screen,
 * touch targets under 72 px, a round that does not finish, progress that is not saved.
 */
const ISLANDS = ['letters', 'writing', 'reading', 'music', 'numbers', 'words'];
const ROUNDS = Number(process.env.E2E_ROUNDS || 4);
const PARTS = 4;
const AUTOPLAY_LIMIT = 10_000;

interface GameInfo { id: string; island: string; levels: number }

/** The page under test; replaced when it froze, so the remaining games still get tested. */
interface Run { page: Page; vp: { width: number; height: number }; base: string; watches: Watch[] }

const FROZE = Symbol('froze');
async function limited<T>(p: Promise<T>, ms: number): Promise<T | typeof FROZE> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = new Promise<typeof FROZE>((res) => { timer = setTimeout(() => res(FROZE), ms); });
  p.catch(() => undefined); // a late rejection (page closed) must not surface
  try { return await Promise.race([p, t]); } finally { if (timer) clearTimeout(timer); }
}

async function diagnose(page: Page): Promise<string> {
  const r = await limited(page.evaluate(() => {
    const f = document.querySelector('[data-testid="game-frame"]');
    const right = document.querySelectorAll('[data-testid="game-frame"] [data-answer="right"]:not([disabled]):not([aria-disabled="true"])').length;
    return 'phase=' + (f ? f.getAttribute('data-phase') : 'no frame') + ' index=' + (f ? f.getAttribute('data-index') : '-') + ' locked=' + (f ? f.getAttribute('data-locked') : '-')
      + ' enabledRightAnswers=' + right + ' __autoplay=' + (typeof window.__autoplay === 'function' ? 'exists' : 'missing');
  }), 3000).catch((e) => 'diagnostics failed: ' + String(e).slice(0, 80));
  return r === FROZE ? 'page unresponsive (diagnostics timed out)' : r;
}

async function replacePage(run: Run): Promise<void> {
  const old = run.page;
  const next = await old.context().newPage();
  await next.setViewportSize(run.vp);
  run.watches.push(await arm(next, run.base));
  run.page = next;
  old.close({ runBeforeUnload: false }).catch(() => undefined);
}

async function playRound(run: Run, label: string, problems: string[], checkMiss: boolean): Promise<void> {
  let page = run.page;
  let frame = page.locator('[data-testid="game-frame"]');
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
      // staggered pop-in animations (e.g. letters.meet cards, 300 ms + 30 ms per card) must be finished, or cards are measured while scaled down
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity), undefined, { timeout: 2500 }).catch(() => undefined);
      for (const p of await layoutProblems(page)) problems.push(label + ' item ' + st.index + ': ' + p);
    }
    await page.waitForFunction(() => { const f = document.querySelector('[data-testid="game-frame"]'); return !f || f.getAttribute('data-locked') === '0'; }, undefined, { timeout: 8000 }).catch(() => undefined);
    const hasAuto = await limited(page.evaluate(() => typeof window.__autoplay === 'function'), AUTOPLAY_LIMIT);
    let froze = hasAuto === FROZE;
    if (hasAuto === true) {
      froze = (await limited(page.evaluate(() => window.__autoplay && window.__autoplay()), AUTOPLAY_LIMIT)) === FROZE;
    } else if (!froze) {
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
    if (froze) {
      problems.push(label + ': page froze at item ' + st.index + ' (' + await diagnose(page) + ')');
      await replacePage(run);
      return;
    }
    // wait for the next item or the end
    let advanced = true;
    await page.waitForFunction((idx) => {
      const f = document.querySelector('[data-testid="game-frame"]');
      return !f || f.getAttribute('data-phase') === 'done' || (f.getAttribute('data-phase') === 'ask' && f.getAttribute('data-index') !== idx);
    }, st.index, { timeout: 15000 }).catch(() => { advanced = false; });
    if (!advanced) { problems.push(label + ': stuck at item ' + st.index + ' (' + await diagnose(page) + ')'); return; }
  }
}

for (const island of ISLANDS) {
  for (const vp of VIEWPORTS) {
    for (let part = 1; part <= PARTS; part++) {
      test(`${island} games at ${vp.width}x${vp.height} part ${part}`, async ({ page, baseURL }) => {
        test.setTimeout(10 * 60 * 1000);
        await page.setViewportSize(vp);
        const run: Run = { page, vp, base: baseURL as string, watches: [] };
        run.watches.push(await arm(page, run.base));
        await page.goto('./?fast=1&open=all&seed=1');
        await page.waitForFunction(() => Array.isArray((window as unknown as { __games?: unknown[] }).__games), undefined, { timeout: 20000 });
        const games: GameInfo[] = (await page.evaluate(() => (window as unknown as { __games: GameInfo[] }).__games))
          .filter((g) => g.island === island)
          .filter((_g, i) => i % PARTS === part - 1);
        test.skip(games.length === 0, 'no games in ' + island + ' part ' + part);
        const problems: string[] = [];
        for (const g of games) {
          for (let level = 1; level <= g.levels; level++) {
            const label = `${g.id} L${level}`;
            await run.page.goto(`./?game=${encodeURIComponent(g.id)}&level=${level}&rounds=${ROUNDS}&fast=1&open=all&seed=${level}`);
            await playRound(run, label, problems, level === 1);
            const cur = run.page;
            if (problems.some((p) => p.indexOf(label) === 0 && /stuck|froze|loop guard|vanished/.test(p))) {
              await limited(cur.evaluate(() => { localStorage.clear(); }), 3000).catch(() => undefined);
              continue;
            }
            await cur.locator('[data-testid="continue"]').click({ timeout: 5000 }).catch(() => problems.push(label + ': no continue button after the round'));
            // progress must be saved
            await cur.waitForFunction(() => { try { const j = JSON.parse(localStorage.getItem('rbl.progress') || 'null'); return !!j && Object.keys(j.mastery || {}).length > 0; } catch { return false; } }, undefined, { timeout: 6000 })
              .catch(() => problems.push(label + ': no progress saved'));
            const sp = await savedProgress(cur);
            if (sp && !(sp.gameState && sp.gameState[g.id] && sp.gameState[g.id].plays >= 1)) problems.push(label + ': game play not counted in progress');
            const missing = await cur.evaluate(() => ({ a: window.__missingAudio || [], i: window.__missingAssets || [] }));
            for (const m of missing.a) problems.push(label + ': missing audio ' + m);
            for (const m of missing.i) problems.push(label + ': missing picture ' + m);
            await cur.evaluate(() => { localStorage.clear(); });
          }
        }
        for (const w of run.watches) {
          for (const e of w.errors) problems.push(e);
          for (const f of w.foreign) problems.push('foreign request ' + f);
          for (const f of w.failed) problems.push(f);
        }
        const uniq = Array.from(new Set(problems));
        expect(uniq, uniq.join('\n')).toEqual([]);
      });
    }
  }
}
