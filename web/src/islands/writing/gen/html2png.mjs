// node html2png.mjs <in.html> <out.png> [width]
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../package.json'));
const { chromium } = require('@playwright/test');
const [inp, out, w] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const pg = await b.newPage({ viewport: { width: Number(w || 1520), height: 800 } });
await pg.goto(pathToFileURL(path.resolve(inp)).href);
await pg.waitForTimeout(300);
await pg.screenshot({ path: out, fullPage: true });
await b.close();
