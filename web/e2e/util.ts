import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import type { Page, ConsoleMessage } from '@playwright/test';

const fixtureWords = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../tests/fixture-words.json'), 'utf8'));
export const VIEWPORTS = [{ width: 960, height: 600 }, { width: 1280, height: 800 }];

const wordsFile = path.resolve(__dirname, '../../content/words.json');
/** Use the small fixture (and stub pictures/audio) while content/words.json does not exist yet. E2E_FIXTURE=0/1 forces it. */
export function useFixture(): boolean {
  if (process.env.E2E_FIXTURE === '1') return true;
  if (process.env.E2E_FIXTURE === '0') return false;
  try {
    const j = JSON.parse(fs.readFileSync(wordsFile, 'utf8'));
    const n = Array.isArray(j) ? j.length : Array.isArray(j.words) ? j.words.length : 0;
    return n < 20;
  } catch { return true; }
}

// 1x1 webp and a tiny silent mp3 for fixture mode
const WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const MP3 = Buffer.from('//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRBqpAAAAAAD/+xDEAAPAAAGkAAAAIAAANIAAAAQAAAGkAAAAIAAANIAAAAQ=', 'base64');

function countFiles(dir: string, ext: string): number {
  try { return fs.readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith(ext)).length; } catch { return 0; }
}
/** Stand-ins for missing pictures/audio, until the real sets are complete. E2E_STRICT=1 turns them off (missing = failure). */
export function stubAssets(kind: 'img' | 'audio'): boolean {
  if (process.env.E2E_STRICT === '1') return false;
  if (process.env.E2E_STRICT === '0') return true;
  const pub = path.resolve(__dirname, '../public/assets');
  return countFiles(path.join(pub, kind), kind === 'img' ? '.webp' : '.mp3') < 300;
}

export interface Watch { errors: string[]; foreign: string[]; failed: string[] }

/** Attach error/foreign-request watchers and fixture stubs. Call before page.goto. */
export async function arm(page: Page, base: string): Promise<Watch> {
  const w: Watch = { errors: [], foreign: [], failed: [] };
  const origin = new URL(base).origin;
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error') {
      const t = m.text();
      if (/Failed to load resource/.test(t)) return; // reported precisely by requestfailed / response handler
      w.errors.push('console: ' + t);
    }
  });
  page.on('pageerror', (e) => w.errors.push('pageerror: ' + e.message));
  page.on('request', (r) => {
    const u = r.url();
    if (u.indexOf('data:') === 0 || u.indexOf('blob:') === 0) return;
    if (new URL(u).origin !== origin) w.foreign.push(u);
  });
  page.on('requestfailed', (r) => {
    if (r.failure()?.errorText === 'net::ERR_ABORTED') return; // download cancelled by navigation; real 404s arrive via the response handler
    w.failed.push('failed: ' + r.url());
  });
  page.on('response', (r) => { if (r.status() >= 400) w.failed.push(r.status() + ' ' + r.url()); });
  if (useFixture()) {
    await page.addInitScript((words) => { (window as unknown as { __fixtureContent: unknown }).__fixtureContent = { words }; }, fixtureWords);
  }
  {
    // pictures / audio that are not there yet are replaced by tiny stand-ins (a real file always wins)
    const stub = (body: Buffer, type: string) => async (r: import('@playwright/test').Route) => {
      const res = await r.fetch().catch(() => null);
      const ct = res ? res.headers()['content-type'] || '' : '';
      if (res && res.status() === 200 && ct.indexOf('text/html') < 0) return r.fulfill({ response: res });
      return r.fulfill({ status: 200, contentType: type, body });
    };
    if (stubAssets('img')) await page.route('**/assets/img/**', stub(WEBP, 'image/webp'));
    if (stubAssets('audio')) await page.route('**/assets/audio/**', stub(MP3, 'audio/mpeg'));
  }
  return w;
}

/** Elements that stick out of the screen, and touch targets smaller than 72 CSS px, inside the game. */
export async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = window.innerWidth, vh = window.innerHeight;
    const root = document.querySelector('[data-testid="game-host"]') || document.body;
    const vis = (el: Element): DOMRect | null => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r : null;
    };
    const name = (el: Element): string => (el.tagName.toLowerCase() + '.' + String((el as HTMLElement).className || '').split(' ').join('.') + (el.getAttribute('data-pic') ? '[' + el.getAttribute('data-pic') + ']' : '')).slice(0, 80);
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.closest('svg') || el.closest('.rb-celebration') || el.closest('[data-allow-overflow]')) continue;
      if (el.tagName === 'CANVAS' && el.classList.contains('rb-celebration')) continue;
      const r = vis(el);
      if (!r) continue;
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.push('outside ' + name(el) + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom));
    }
    const targets = root.querySelectorAll('button, [data-answer], [role="button"], input, [data-touch]');
    for (let i = 0; i < targets.length; i++) {
      const el = targets[i];
      if (el.closest('.rb-done') && false) continue;
      if (el.hasAttribute('data-small-ok') || el.closest('[data-small-ok]')) continue;
      const r = vis(el);
      if (!r) continue;
      if (r.width < 71.5 || r.height < 71.5) out.push('small target ' + name(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
    return out;
  });
}

export async function savedProgress(page: Page): Promise<{ mastery: Record<string, unknown>; gameState: Record<string, { plays: number }>; stars: number } | null> {
  return page.evaluate(() => { try { return JSON.parse(localStorage.getItem('rbl.progress') || 'null'); } catch { return null; } });
}

/** Put a (partial) save into localStorage before the app starts. migrate() fills in the rest. */
export async function seed(page: Page, patch: Record<string, unknown> = {}): Promise<void> {
  const data = { v: 1, savedAt: 1, profile: { name: 'Mila', welcomed: true, birthday: '' }, ...patch };
  await page.addInitScript((d) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('rbl.progress', JSON.stringify(d)); sessionStorage.setItem('seeded', '1'); } }, data);
}
export async function saved(page: Page): Promise<Record<string, any> | null> { // eslint-disable-line @typescript-eslint/no-explicit-any
  await page.waitForTimeout(150);
  return page.evaluate(() => { try { return JSON.parse(localStorage.getItem('rbl.progress') || 'null'); } catch { return null; } });
}
