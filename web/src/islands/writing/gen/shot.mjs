// Screenshots of games for manual review: node shot.mjs <outdir> <WxH> <port> <game:level[:rounds]>... ; takes a start shot and a shot after the autoplayer did one item.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(here, '../../../../package.json'));
const { chromium } = require('@playwright/test');
const [out, size, port, ...games] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
const pg = await b.newPage({ viewport: { width: W, height: H } });
const errs = [];
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
pg.on('pageerror', (e) => errs.push('pageerror ' + e.message));
for (const g of games) {
  const [id, level, rounds, seed] = g.split(':');
  await pg.goto(`http://localhost:${port}/?game=${id}&level=${level || 1}&rounds=${rounds || 3}&open=all&seed=${seed || 4}&mute=1`);
  await pg.waitForTimeout(2600);
  await pg.screenshot({ path: path.join(out, `${id}-L${level}-${W}-a.png`) });
  if (process.env.SOLVE !== '0') {
    await pg.evaluate(() => window.__autoplay && window.__autoplay()).catch((e) => errs.push('autoplay ' + e.message));
    await pg.waitForTimeout(1900);
    await pg.screenshot({ path: path.join(out, `${id}-L${level}-${W}-b.png`) });
  }
}
console.log('errors:', JSON.stringify(errs.slice(0, 8)));
await b.close();
