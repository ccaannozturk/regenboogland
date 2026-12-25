// Renders all glyphs of content/strokes.json on writing lines (+ Andika underneath) to a PNG: node sheet.mjs <out.png> [keys]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, '../../../..');
const require = createRequire(path.join(webDir, 'package.json'));
const { chromium } = require('@playwright/test');
const data = JSON.parse(fs.readFileSync(path.resolve(webDir, '../content/strokes.json'), 'utf8'));
const out = process.argv[2];
const keys = (process.argv[3] || Object.keys(data.glyphs).sort((a, b) => (a.toLowerCase() === a && b.toLowerCase() !== b ? -1 : 0)).join('')).split('');
const font = pathToFileURL(path.join(webDir, 'public/assets/fonts/andika-400-latin.woff2')).href;
const cell = (k) => {
  const g = data.glyphs[k];
  const w = Math.max(g.adv, 56) + 20;
  let svg = `<svg width="${w * 1.6}" height="${190 * 1.6}" viewBox="-10 -20 ${w} 190" style="background:#fff;border:1px solid #ddd">`;
  svg += `<line x1="-10" x2="${w}" y1="16" y2="16" stroke="#8cf" stroke-dasharray="3 3"/><line x1="-10" x2="${w}" y1="50" y2="50" stroke="#7c7" stroke-dasharray="3 3"/><line x1="-10" x2="${w}" y1="100" y2="100" stroke="#a74"/>`;
  g.strokes.forEach((s, i) => {
    const col = ['#d33', '#27d', '#2a5', '#c70'][i % 4];
    if (s.dot) { svg += `<circle cx="${s.dot[0]}" cy="${s.dot[1]}" r="4" fill="${col}"/>`; return; }
    svg += `<polyline fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" points="${s.p.map((p) => p.join(',')).join(' ')}"/>`;
    svg += `<circle cx="${s.p[0][0]}" cy="${s.p[0][1]}" r="4.5" fill="#000"/><text x="${s.p[0][0] + 5}" y="${s.p[0][1] - 4}" font-size="11" fill="#000">${i + 1}</text>`;
  });
  // Andika reference, baseline at y=100; 0.5em ~ x-height 50 => font-size 100? tuned below
  svg += `<text x="0" y="100" font-family="Andika" font-size="${process.env.FS || 96}" fill="#0003">${k}</text>`;
  svg += `</svg>`;
  return `<div style="display:inline-block;margin:2px;vertical-align:top;text-align:center;font:12px sans-serif">${svg}<br>${k}</div>`;
};
const html = `<html><head><style>@font-face{font-family:Andika;src:url(${font})}</style></head><body style="margin:6px;width:1500px">${keys.map(cell).join('')}</body></html>`;
const tmp = path.join(path.dirname(out), 'sheet.html');
fs.writeFileSync(tmp, html);
const b = await chromium.launch({ channel: 'chrome' });
const pg = await b.newPage({ viewport: { width: 1520, height: 900 } });
await pg.goto(pathToFileURL(tmp).href);
await pg.waitForTimeout(400);
await pg.screenshot({ path: out, fullPage: true });
await b.close();
