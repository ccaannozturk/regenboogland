import { expect, test } from '@playwright/test';
import { arm, saved, seed, VIEWPORTS } from './util';

/** World and parent corner: map, islands, trip, wardrobe, unicorns, garden, stickers, parent gate, settings, studio, backup, update. */
const ISLANDS = ['letters', 'writing', 'reading', 'music', 'numbers', 'words'];
const WARDROBE_TABS = ['head', 'eyes', 'neck', 'back', 'body', 'tail', 'colour'];

function localToday(): number {
  const now = Date.now();
  return Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);
}

async function passParentGate(page: import('@playwright/test').Page): Promise<void> {
  const hold = page.getByTestId('gate-hold');
  const hb = (await hold.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up();
  await expect(page.getByTestId('gate-sum')).toHaveCount(0);
  await page.mouse.down(); await page.waitForTimeout(3300); await page.mouse.up();
  const sumText = (await page.getByTestId('gate-sum').textContent()) as string;
  const [a, b] = sumText.split('+').map((x) => Number(x.trim()));
  for (const ch of String(a + b + 1)) await page.getByTestId('key-' + ch).click(); // wrong first
  await page.waitForTimeout(700);
  const sum2 = ((await page.getByTestId('gate-sum').textContent()) as string).split('+').map((x) => Number(x.trim()));
  for (const ch of String(sum2[0] + sum2[1])) await page.getByTestId('key-' + ch).click();
  await expect(page.getByTestId('parent')).toBeVisible();
}

for (const vp of VIEWPORTS) {
  test.describe(`world ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test('map shows six islands; every island opens; back returns; hardware back on the map does nothing', async ({ page, baseURL }) => {
      const w = await arm(page, baseURL as string);
      await seed(page, { openedGroups: [0] });
      await page.goto('./?fast=1&seed=1');
      await expect(page.getByTestId('map')).toBeVisible();
      for (const id of ISLANDS) await expect(page.getByTestId('island-' + id)).toBeVisible();
      for (const id of ISLANDS) {
        await page.getByTestId('island-' + id).click();
        await expect(page.getByTestId('island-screen-' + id)).toBeVisible();
        await page.getByTestId('back').click();
        await expect(page.getByTestId('map')).toBeVisible();
      }
      // native back from an island = leave it; from the map = nothing
      await page.getByTestId('island-letters').click();
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('native', { detail: { type: 'back' } })));
      await expect(page.getByTestId('map')).toBeVisible();
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('native', { detail: { type: 'back' } })));
      await expect(page.getByTestId('map')).toBeVisible();
      expect([...w.errors, ...w.foreign]).toEqual([]);
    });

    test('first start: welcome, default name Mila, goes to the map and remembers', async ({ page, baseURL }) => {
      const w = await arm(page, baseURL as string);
      await page.goto('./?mute=1');
      await expect(page.getByTestId('welcome')).toBeVisible();
      await expect(page.getByTestId('welcome-go')).toContainText('Mila');
      await page.getByTestId('welcome-go').click();
      await expect(page.getByTestId('map')).toBeVisible({ timeout: 15000 });
      const s = await saved(page);
      expect(s?.profile.welcomed).toBe(true);
      expect(s?.profile.name).toBe('Mila');
      await page.reload();
      await expect(page.getByTestId('map')).toBeVisible();
      expect(w.errors).toEqual([]);
    });

    test('daily trip: path with stops, start a stop, leave, still on the trip', async ({ page, baseURL }) => {
      const w = await arm(page, baseURL as string);
      await seed(page, {});
      await page.goto('./?fast=1&open=all&seed=2&screen=trip');
      await expect(page.getByTestId('trip-screen')).toBeVisible();
      const n = Number(await page.getByTestId('trip-screen').getAttribute('data-stops'));
      expect(n).toBeGreaterThanOrEqual(2);
      await page.getByTestId('trip-go').click();
      const frame = page.getByTestId('game-frame');
      if (await frame.count()) {
        await page.getByTestId('exit').click();
        await expect(page.getByTestId('trip-screen')).toBeVisible();
      }
      expect(w.errors).toEqual([]);
    });

    test('wardrobe: buy with stars, wear, take off; too few stars buys nothing', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, { stars: 10, starsTotal: 10 });
      await page.goto('./?fast=1&screen=wardrobe');
      await page.getByTestId('item-head.wizard').click(); // 8 stars
      let s = await saved(page);
      expect(s?.stars).toBe(2);
      expect(s?.rewards.owned).toContain('head.wizard');
      expect(s?.rewards.worn.head).toBe('head.wizard');
      await page.getByTestId('item-head.pirate').click(); // 10 stars: too few now
      s = await saved(page);
      expect(s?.rewards.owned).not.toContain('head.pirate');
      await page.getByTestId('item-head.wizard').click(); // take off
      s = await saved(page);
      expect(s?.rewards.worn.head).toBeUndefined();
      await page.getByTestId('tab-colour').click();
      await expect(page.getByTestId('item-colour.pink')).toBeVisible();
      expect(await page.getByRole('tab').count()).toBe(WARDROBE_TABS.length);
      expect(await page.locator('.rb-wd-item').count()).toBe(8);
      let totalItems = 0;
      for (const tab of WARDROBE_TABS) {
        await page.getByTestId('tab-' + tab).click();
        totalItems += await page.locator('.rb-wd-item').count();
      }
      expect(totalItems).toBeGreaterThanOrEqual(40);
    });

    test('unicorns: an egg hatches and gets a name', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, { stars: 5, starsTotal: 60 });
      await page.goto('./?fast=1&screen=unicorns');
      await page.getByTestId('egg').click();
      await expect(page.getByTestId('name-dialog')).toBeVisible({ timeout: 8000 });
      await page.getByTestId('uni-name').fill('Zonnetje');
      await page.getByTestId('uni-save').click();
      await expect(page.getByTestId('uni-dialog')).toBeVisible();
      const s = await saved(page);
      expect(s?.rewards.unicorns[0]).toMatchObject({ id: 'u1', name: 'Zonnetje' });
    });

    test('garden: drag a piece in, move it, drag it back to remove', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, {});
      await page.goto('./?fast=1&screen=garden');
      const item = page.getByTestId('tray-flower.red');
      const stage = page.getByTestId('garden-stage');
      const ib = (await item.boundingBox())!;
      const sb = (await stage.boundingBox())!;
      await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height / 2);
      await page.mouse.down();
      await page.mouse.move(sb.x + sb.width * 0.5, sb.y + sb.height * 0.5, { steps: 8 });
      await page.mouse.up();
      let s = await saved(page);
      expect(s?.rewards.garden.length).toBe(1);
      const x1 = s?.rewards.garden[0].x;
      const piece = page.getByTestId('gp-0');
      const pb = (await piece.boundingBox())!;
      await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
      await page.mouse.down();
      await page.mouse.move(sb.x + sb.width * 0.2, sb.y + sb.height * 0.6, { steps: 8 });
      await page.mouse.up();
      s = await saved(page);
      expect(s?.rewards.garden[0].x).toBeLessThan(x1);
      const pb2 = (await page.getByTestId('gp-0').boundingBox())!;
      await page.mouse.move(pb2.x + pb2.width / 2, pb2.y + pb2.height / 2);
      await page.mouse.down();
      await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height / 2, { steps: 8 });
      await page.mouse.up();
      s = await saved(page);
      expect(s?.rewards.garden.length).toBe(0);
    });

    test('sticker album: earned letter friends show, tap opens the friend', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, { rewards: { stickers: ['i', 'k'] } });
      await page.goto('./?fast=1&screen=stickers');
      await page.getByTestId('sticker-i').click();
      await expect(page.getByTestId('sticker-dialog')).toBeVisible();
    });

    test('parent corner: gate, progress, settings, studio recording, backup restore, update, credits, open all', async ({ page, baseURL }) => {
      test.setTimeout(120000);
      const w = await arm(page, baseURL as string);
      await seed(page, {
        stars: 33, starsTotal: 33,
        flags: { updateCheckDay: localToday() },
        mastery: { 'gr:i@hear': { box: 2, due: 0, last: 1, seen: 6, right: 2, wrong: 4, hinted: 0, days: [1], ms: 1000 } },
      });
      await page.addInitScript(() => {
        const calls: string[] = [];
        (window as unknown as { __calls: string[] }).__calls = calls;
        const emit = (d: object): void => { window.dispatchEvent(new CustomEvent('native', { detail: d })); };
        window.RegenboogNative = {
          appInfo: () => JSON.stringify({ versionName: '1.0.0', versionCode: 1 }),
          checkUpdate: () => { calls.push('check'); setTimeout(() => emit({ type: 'update', state: 'available', versionName: '1.1.0', notes: 'Nieuwe spelletjes' }), 20); },
          downloadUpdate: () => { calls.push('download'); setTimeout(() => emit({ type: 'update', state: 'downloading', progress: 0.5 }), 20); setTimeout(() => emit({ type: 'update', state: 'ready' }), 60); },
          installUpdate: () => { calls.push('install'); },
          speak: () => undefined, stopSpeak: () => undefined, haptic: () => undefined, keepAwake: () => undefined, requestMic: () => { calls.push('mic'); setTimeout(() => emit({ type: 'mic', granted: true }), 10); },
        };
      });
      await page.goto('./?seed=1&mute=1');
      await page.getByTestId('gear').click();
      // gate: a short press must not open it; a 3 s hold then the sum does
      await passParentGate(page);
      // progress
      await expect(page.getByTestId('dashboard')).toBeVisible();
      await expect(page.getByTestId('stat-letters')).toContainText('1 onderdelen');
      await expect(page.getByTestId('trouble')).toContainText('letter i');
      // settings
      await page.getByTestId('ptab-settings').click();
      await page.getByTestId('session-30').click();
      await page.getByTestId('set-left').check();
      await page.getByTestId('set-reduced').check();
      await page.getByTestId('set-name').fill('Lotte');
      let s = await saved(page);
      expect(s?.settings.sessionMin).toBe(30);
      expect(s?.settings.leftHanded).toBe(true);
      expect(s?.settings.reducedMotion).toBe(true);
      expect(s?.profile.name).toBe('Lotte');
      expect(await page.evaluate(() => document.documentElement.classList.contains('rb-reduced'))).toBe(true);
      await page.getByTestId('set-rec').check();
      await page.getByTestId('set-midi').check();
      // studio: record with the fake microphone, replaces the clip, delete again
      await page.getByTestId('ptab-studio').click();
      await page.getByTestId('recbtn-ph/i').click();
      await page.waitForTimeout(900);
      await page.getByTestId('recbtn-ph/i').click();
      await expect(page.getByTestId('rec-ph/i')).toContainText('eigen stem', { timeout: 8000 });
      await page.getByTestId('delbtn-ph/i').click();
      await expect(page.getByTestId('rec-ph/i')).toContainText('standaard', { timeout: 8000 });
      await page.getByTestId('cat-w').click();
      await expect(page.locator('.rb-recrow').first()).toBeVisible();
      // backup: export a file, wipe, restore
      await page.getByTestId('ptab-backup').click();
      const dl = page.waitForEvent('download');
      await page.getByTestId('backup-export').click();
      const file = await (await dl).path();
      await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('rbl.progress') as string); d.stars = 0; localStorage.setItem('rbl.progress', JSON.stringify(d)); });
      const chooser = page.waitForEvent('filechooser');
      await page.getByTestId('backup-import').click();
      await (await chooser).setFiles(file as string);
      await page.getByTestId('backup-yes').click();
      await expect(page.getByTestId('backup-msg')).toContainText('Teruggezet');
      s = await saved(page);
      expect(s?.stars).toBe(33);
      // update
      await page.getByTestId('ptab-update').click();
      await page.getByTestId('update-check').click();
      await expect(page.getByTestId('update-available')).toContainText('1.1.0');
      await page.getByTestId('update-download').click();
      await expect(page.getByTestId('update-ready')).toBeVisible();
      await page.getByTestId('update-install').click();
      expect(await page.evaluate(() => (window as unknown as { __calls: string[] }).__calls)).toEqual(['mic', 'mic', 'check', 'download', 'install']);
      // credits
      await page.getByTestId('ptab-credits').click();
      await expect(page.getByTestId('credits')).toContainText('Salamander');
      // open all
      await page.getByTestId('ptab-progress').click();
      await page.getByTestId('open-all').check();
      s = await saved(page);
      expect(s?.settings.openAll).toBe(true);
      expect(w.errors).toEqual([]);
      expect(w.foreign).toEqual([]);
    });

    test('daily automatic update check runs once per day and shows dot on the gear', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, {});
      await page.addInitScript(() => {
        const w = window as unknown as { __autoChecks: number };
        w.__autoChecks = 0;
        const emit = (d: object): void => { window.dispatchEvent(new CustomEvent('native', { detail: d })); };
        window.RegenboogNative = {
          appInfo: () => JSON.stringify({ versionName: '1.0.0', versionCode: 10000 }),
          checkUpdate: () => {
            w.__autoChecks += 1;
            setTimeout(() => emit({ type: 'update', state: 'available', versionName: '1.2.0', versionCode: 10200, size: 12582912, notes: 'Nieuwe boekjes' }), 20);
          },
          downloadUpdate: () => undefined, installUpdate: () => undefined,
          speak: () => undefined, stopSpeak: () => undefined, haptic: () => undefined, keepAwake: () => undefined, requestMic: () => undefined,
        };
      });
      await page.goto('./?mute=1');
      await expect(page.getByTestId('update-dot')).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __autoChecks: number }).__autoChecks)).toBe(1);
      const s = await saved(page);
      expect(s?.flags.updateCheckDay).toBe(localToday());
      await page.reload();
      await expect(page.getByTestId('map')).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __autoChecks: number }).__autoChecks)).toBe(0);
    });

    test('update screen handles every native update event state including needsPermission and Auto Blocker hint', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, { flags: { updateCheckDay: localToday() } });
      await page.addInitScript(() => {
        const calls: string[] = [];
        (window as unknown as { __updCalls: string[] }).__updCalls = calls;
        window.RegenboogNative = {
          appInfo: () => JSON.stringify({ versionName: '1.0.0', versionCode: 10000 }),
          checkUpdate: () => { calls.push('check'); },
          downloadUpdate: () => { calls.push('download'); },
          installUpdate: () => { calls.push('install'); },
          speak: () => undefined, stopSpeak: () => undefined, haptic: () => undefined, keepAwake: () => undefined, requestMic: () => undefined,
        };
      });
      await page.goto('./?seed=1&mute=1&screen=parent');
      await passParentGate(page);
      await page.getByTestId('ptab-update').click();
      const send = (detail: object) => page.evaluate((d) => window.dispatchEvent(new CustomEvent('native', { detail: d })), detail);

      await send({ type: 'update', state: 'none', currentVersionName: '1.0.0', currentVersionCode: 10000 });
      await expect(page.getByTestId('update-none')).toContainText('nieuwste versie');

      await send({ type: 'update', state: 'available', versionName: '1.2.0', versionCode: 10200, size: 12582912, notes: 'Nieuwe boekjes' });
      await expect(page.getByTestId('update-available')).toContainText('1.2.0');
      await expect(page.getByTestId('update-available')).toContainText('12,0 MB');
      await expect(page.getByTestId('update-available')).toContainText('Nieuwe boekjes');

      await send({ type: 'update', state: 'downloading', progress: 42 });
      await expect(page.getByTestId('update-downloading')).toContainText('42%');

      await send({ type: 'update', state: 'ready', canInstall: false, message: 'Bevestig de installatie.' });
      await expect(page.getByTestId('update-ready')).toBeVisible();
      await expect(page.getByTestId('update-permission-note')).toBeVisible();
      await expect(page.getByTestId('autoblocker-hint')).toContainText('Auto Blocker');
      await expect(page.getByTestId('update-message')).toContainText('Bevestig de installatie.');

      await send({ type: 'update', state: 'error', code: 'install_permission', needsPermission: true, message: 'Zet Toestaan aan.' });
      await expect(page.getByTestId('update-needs-permission')).toBeVisible();
      await expect(page.getByTestId('autoblocker-hint')).toContainText('Beveiliging en privacy');
      await expect(page.getByTestId('autoblocker-hint')).toContainText('weer aan');
      await page.getByTestId('update-install').click();

      await send({ type: 'update', state: 'error', code: 'install_blocked', message: 'Geblokkeerd.' });
      await expect(page.getByTestId('autoblocker-hint')).toBeVisible();
      await expect(page.getByTestId('update-code')).toContainText('install_blocked');

      await send({ type: 'update', state: 'error', code: 'hash' });
      await expect(page.getByTestId('update-error')).toContainText('SHA-256');
      await page.getByTestId('update-download').click();

      expect(await page.evaluate(() => (window as unknown as { __updCalls: string[] }).__updCalls)).toEqual(['install', 'download']);
    });

    test('backup restore supports native data field and reports errors', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, { stars: 5, starsTotal: 5, flags: { updateCheckDay: localToday() } });
      await page.goto('./?seed=1&mute=1&screen=parent');
      await passParentGate(page);
      await page.getByTestId('ptab-backup').click();
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('native', { detail: { type: 'file', ok: false, error: 'Bestand kiezen geannuleerd.' } })));
      await expect(page.getByTestId('backup-msg')).toContainText('geannuleerd');
      const backupPayload = JSON.stringify({ app: 'regenboogland', format: 1, exportedAt: 1, data: { v: 1, savedAt: 2, stars: 44, starsTotal: 44, profile: { name: 'Mila', welcomed: true, birthday: '' } }, recordings: {}, gallery: [] });
      await page.evaluate((json) => {
        const data = btoa(unescape(encodeURIComponent(json)));
        window.dispatchEvent(new CustomEvent('native', { detail: { type: 'file', ok: true, name: 'native.json', data } }));
      }, backupPayload);
      await page.getByTestId('backup-yes').click();
      await expect(page.getByTestId('backup-msg')).toContainText('Teruggezet');
      const s = await saved(page);
      expect(s?.stars).toBe(44);
    });

    test('update dot on the gear when an update is waiting', async ({ page, baseURL }) => {
      await arm(page, baseURL as string);
      await seed(page, {});
      await page.goto('./?fast=1');
      await expect(page.getByTestId('update-dot')).toHaveCount(0);
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('native', { detail: { type: 'update', state: 'available', versionName: '9.9' } })));
      await expect(page.getByTestId('update-dot')).toBeVisible();
    });
  });
}
