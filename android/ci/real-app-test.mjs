#!/usr/bin/env node
// Real-app test: the QA build with the real web app (all games, clips, pictures) runs inside the Android WebView shell on an
// emulator. The page is driven over DevTools (CDP, forwarded with adb); touches are real `adb shell input` events.
//
// Env (set by real-app-test.sh):
//   APK_OLD, APK_NEW     signed QA APKs (1.0.0 / 1.0.1)       CODE_OLD, CODE_NEW, NAME_OLD, NAME_NEW
//   ART                  artifact directory                    WM_SIZE (e.g. 1920x1200)  WM_DENSITY
//   ONLY                 optional comma list of sections (a,b,c,d,f,e,g,h,i)
// Local dry run against desktop Chrome (no adb): LOCAL_BASE=http://localhost:4173/ LOCAL_CDP=9333  (sections a-d, f)
//
// Needs Node 22+ (global WebSocket and fetch). No dependencies.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E = process.env;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOCAL = !!E.LOCAL_BASE;
const PKG = 'io.github.ccaannozturk.regenboogland';
const ART = path.resolve(E.ART || 'build/ci-artifacts/real');
const SHOTS = path.join(ART, 'shots');
const APK_OLD = E.APK_OLD || '';
const APK_NEW = E.APK_NEW || '';
const CODE_OLD = Number(E.CODE_OLD || 10000);
const CODE_NEW = Number(E.CODE_NEW || 10001);
const NAME_OLD = E.NAME_OLD || '1.0.0';
const NAME_NEW = E.NAME_NEW || '1.0.1';
const [WM_W, WM_H] = (E.WM_SIZE || '1920x1200').split('x').map(Number);
const ONLY = (E.ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);
const GAMES_LIMIT = Number(E.GAMES_LIMIT || 0);
const PORT_CDP = LOCAL ? Number(E.LOCAL_CDP || 9333) : 9222;
const PORT_UPDATE = 8123;
const BASE = LOCAL ? E.LOCAL_BASE.replace(/\/?$/, '/') : 'https://appassets.androidplatform.net/';
const ORIGIN = new URL(BASE).origin;
const ISLANDS = ['letters', 'writing', 'reading', 'music', 'numbers', 'words'];
const RIGHT = '[data-testid="game-frame"] [data-answer="right"]:not([disabled]):not([aria-disabled="true"])';

fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- results
const results = [];      // {id, ok, detail}
const problems = [];     // page-level problems, tagged with the section that was running
const notes = [];        // facts for the report
const metrics = {};
let section = 'start';
function check(id, ok, detail = '') {
  results.push({ id, ok: !!ok, detail: String(detail) });
  log(ok ? 'PASS' : 'FAIL', id, detail ? '- ' + String(detail).slice(0, 300) : '');
}
function problem(text) {
  const t = `[${section}] ${text}`;
  if (!problems.includes(t)) { problems.push(t); log('PROBLEM', t.slice(0, 300)); }
}
function note(text) { notes.push(text); log('NOTE', text); }
async function runSection(id, title, fn) {
  if (ONLY.length && !ONLY.includes(id)) return;
  section = id;
  log(`===== ${id}: ${title} =====`);
  const before = problems.length;
  try { await fn(); } catch (e) { check(`${id}.exception`, false, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e); }
  check(`${id}.no-page-problems`, problems.length === before, problems.slice(before).slice(0, 8).join(' ## '));
}

// ---------------------------------------------------------------- adb
function adb(args, opts = {}) {
  const r = spawnSync('adb', args, { encoding: opts.binary ? null : 'utf8', maxBuffer: 512 << 20, timeout: opts.timeout || 120000 });
  if (opts.binary) return r.stdout || Buffer.alloc(0);
  return { out: (r.stdout || '').replace(/\r/g, ''), err: r.stderr || '', code: r.status };
}
const sh = (cmd, timeout) => adb(['shell', cmd], { timeout }).out.trim();

// ---------------------------------------------------------------- CDP client
class Cdp {
  constructor() { this.id = 0; this.pending = new Map(); this.handlers = new Map(); this.closed = false; }
  connect(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('websocket error ' + url));
      ws.onmessage = (ev) => this.onMessage(String(ev.data));
      ws.onclose = () => {
        this.closed = true;
        for (const [, p] of this.pending) p.rej(new Error('CDP connection closed'));
        this.pending.clear();
      };
    });
  }
  onMessage(data) {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (m.id) {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result);
    } else if (m.method) {
      for (const h of this.handlers.get(m.method) || []) { try { h(m.params); } catch { /* ignore */ } }
    }
  }
  on(method, fn) { if (!this.handlers.has(method)) this.handlers.set(method, []); this.handlers.get(method).push(fn); }
  send(method, params = {}, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error('CDP connection closed'));
    const id = ++this.id;
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error('CDP timeout ' + method)); }, timeout);
      this.pending.set(id, { res: (v) => { clearTimeout(t); res(v); }, rej: (e) => { clearTimeout(t); rej(e); } });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

let cdp = null;
let dpr = 1;
const netUrls = new Map();

async function attachPage() {
  const c = cdp;
  c.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error' || p.type === 'assert') problem('console.' + p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  });
  c.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {};
    problem('page error: ' + ((d.exception && (d.exception.description || d.exception.value)) || d.text || '?').toString().slice(0, 300));
  });
  c.on('Log.entryAdded', (p) => {
    const e = p.entry || {};
    if (e.level === 'error' && !/Failed to load resource|Blocked call to navigator\.vibrate/.test(e.text || '')) problem('log error: ' + (e.text || '').slice(0, 300) + ' ' + (e.url || ''));
  });
  c.on('Network.requestWillBeSent', (p) => {
    const u = p.request.url;
    netUrls.set(p.requestId, u);
    if (/^(data|blob|about|chrome|devtools):/.test(u)) return;
    try { if (new URL(u).origin !== ORIGIN) problem('request to another origin: ' + u); } catch { /* ignore */ }
  });
  c.on('Network.responseReceived', (p) => {
    if (p.response.status >= 400 && !(LOCAL && /favicon\.ico$/.test(p.response.url))) problem('HTTP ' + p.response.status + ' ' + p.response.url);
  });
  c.on('Network.loadingFailed', (p) => {
    if (p.canceled || /ERR_ABORTED/.test(p.errorText || '')) return;
    problem('request failed: ' + (netUrls.get(p.requestId) || p.requestId) + ' ' + p.errorText);
  });
  c.on('Page.javascriptDialogOpening', (p) => {
    problem('JavaScript dialog: ' + p.message);
    c.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined);
  });
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Network.enable');
  await c.send('Log.enable');
}

async function connect(timeoutMs = 90000) {
  if (cdp) { cdp.close(); cdp = null; }
  const end = Date.now() + timeoutMs;
  if (!LOCAL) {
    let pid = '';
    while (Date.now() < end && !pid) {
      pid = sh(`pidof ${PKG}`).split(/\s+/)[0] || '';
      if (!pid) await sleep(300);
    }
    if (!pid) throw new Error('app process not found');
    adb(['forward', '--remove', `tcp:${PORT_CDP}`]);
    const f = adb(['forward', `tcp:${PORT_CDP}`, `localabstract:webview_devtools_remote_${pid}`]);
    if (f.code !== 0) throw new Error('adb forward failed: ' + f.err);
  }
  let target = null;
  while (Date.now() < end && !target) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT_CDP}/json`)).json();
      target = list.find((t) => t.type === 'page' && t.url.startsWith(ORIGIN)) || null;
    } catch { /* not up yet */ }
    if (!target) await sleep(400);
  }
  if (!target) throw new Error('no DevTools page target for ' + ORIGIN);
  cdp = new Cdp();
  await cdp.connect(`ws://127.0.0.1:${PORT_CDP}/devtools/page/${target.id}`);
  await attachPage();
  dpr = await ev('window.devicePixelRatio');
}

async function ev(expression, opt = {}) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: !!opt.await, userGesture: !!opt.gesture }, opt.timeout || 30000);
  if (r.exceptionDetails) throw new Error('evaluate failed: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
  return r.result.value;
}
async function tryEv(expression, opt) { try { return await ev(expression, opt); } catch { return undefined; } }
async function waitFor(fn, ms, what, step = 100) {
  const end = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await fn(); } catch { v = false; }
    if (v) return v;
    if (Date.now() > end) throw new Error('timeout waiting for ' + what);
    await sleep(step);
  }
}
const has = (testid) => tryEv(`!!document.querySelector('[data-testid="${testid}"]')`);
const waitTestid = (testid, ms = 30000) => waitFor(() => has(testid), ms, 'testid ' + testid);

async function gotoApp(query) {
  await ev('window.__stale = 1');
  await cdp.send('Page.navigate', { url: BASE + 'index.html' + query });
  await waitFor(() => tryEv('window.__stale === undefined && Array.isArray(window.__games)'), 45000, 'page load ' + query, 150);
  dpr = await ev('window.devicePixelRatio');
}

async function shot(name) {
  const file = path.join(SHOTS, name.replace(/[^A-Za-z0-9._-]/g, '_') + '.png');
  try {
    if (LOCAL) {
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    } else {
      fs.writeFileSync(file, adb(['exec-out', 'screencap', '-p'], { binary: true, timeout: 60000 }));
    }
  } catch (e) { log('screenshot failed', name, e.message); }
}

// ---------------------------------------------------------------- input (real touches on the device)
async function rectOf(sel) {
  return ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center',inline:'center'});`
    + `var r=e.getBoundingClientRect();var cx=r.left+r.width/2,cy=r.top+r.height/2;var t=document.elementFromPoint(cx,cy);`
    + `return {x:r.left,y:r.top,w:r.width,h:r.height,hit:!!t&&(e===t||e.contains(t)||t.contains(e))}})()`);
}
async function mouse(type, x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
}
async function tapCss(x, y) {
  if (LOCAL) { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await sleep(60); await mouse('mouseReleased', x, y); return; }
  adb(['shell', 'input', 'tap', String(Math.round(x * dpr)), String(Math.round(y * dpr))]);
}
async function tapSel(sel) {
  const r = await rectOf(sel);
  if (!r) throw new Error('no element ' + sel);
  await tapCss(r.x + r.w / 2, r.y + r.h / 2);
  return r;
}
const tapId = (id) => tapSel(`[data-testid="${id}"]`);
async function holdCss(x, y, ms) {
  if (LOCAL) { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await sleep(ms); await mouse('mouseReleased', x, y); return; }
  const px = String(Math.round(x * dpr)), py = String(Math.round(y * dpr));
  adb(['shell', 'input', 'swipe', px, py, px, py, String(ms)], { timeout: ms + 30000 });
}
async function swipeCss(x1, y1, x2, y2, ms) {
  if (LOCAL) {
    await mouse('mouseMoved', x1, y1); await mouse('mousePressed', x1, y1);
    for (let i = 1; i <= 12; i++) { await mouse('mouseMoved', x1 + ((x2 - x1) * i) / 12, y1 + ((y2 - y1) * i) / 12); await sleep(ms / 12); }
    await mouse('mouseReleased', x2, y2);
    return;
  }
  adb(['shell', 'input', 'swipe', ...[x1, y1, x2, y2].map((v) => String(Math.round(v * dpr))), String(ms)]);
}

// ---------------------------------------------------------------- app control
function dumpFocus() { return sh('dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | head -3'); }
function appPid() { return LOCAL ? 'local' : sh(`pidof ${PKG}`).split(/\s+/)[0] || ''; }

async function startApp(updateUrl) {
  if (LOCAL) { const t0 = Date.now(); await ev('window.__stale=1').catch(() => undefined); await cdp.send('Page.navigate', { url: BASE }); await waitFor(() => tryEv('window.__stale === undefined && Array.isArray(window.__games)'), 45000, 'local load'); return { t0, total: 0 }; }
  adb(['shell', 'am', 'force-stop', PKG]);
  await sleep(700);
  const args = ['shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`];
  if (updateUrl) args.push('--es', 'update_url', updateUrl);
  const t0 = Date.now();
  const r = adb(args, { timeout: 120000 });
  const total = Number((/TotalTime:\s*(\d+)/.exec(r.out) || [])[1] || 0);
  const wait = Number((/WaitTime:\s*(\d+)/.exec(r.out) || [])[1] || 0);
  await connect();
  return { t0, total, wait };
}

// ---------------------------------------------------------------- update server (version.json + APK), like update-test.sh
let serverMode = 'same';
const apkInfo = {};
function fileInfo(p) {
  const b = fs.readFileSync(p);
  return { size: b.length, sha: crypto.createHash('sha256').update(b).digest('hex') };
}
function startServer() {
  if (APK_OLD) apkInfo.old = fileInfo(APK_OLD);
  if (APK_NEW) apkInfo.new = fileInfo(APK_NEW);
  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    if (u === '/version.json') {
      const isNew = serverMode !== 'same';
      const info = isNew ? apkInfo.new : apkInfo.old;
      const body = JSON.stringify({
        versionCode: isNew ? CODE_NEW : CODE_OLD, versionName: isNew ? NAME_NEW : NAME_OLD,
        sha256: serverMode === 'bad' ? '0'.repeat(64) : info.sha, size: info.size,
        apk: `http://10.0.2.2:${PORT_UPDATE}/apk/${isNew ? NAME_NEW : NAME_OLD}.apk`, notes: ['Test update'],
      });
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(body); return;
    }
    const m = /^\/apk\/(.+)\.apk$/.exec(u);
    if (m) {
      const p = m[1] === NAME_NEW ? APK_NEW : APK_OLD;
      res.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'content-length': fs.statSync(p).size });
      fs.createReadStream(p).pipe(res); return;
    }
    res.writeHead(404); res.end();
  });
  srv.listen(PORT_UPDATE, '127.0.0.1');
  return srv;
}
const UPDATE_URL = `http://10.0.2.2:${PORT_UPDATE}/version.json`;

// ---------------------------------------------------------------- progress fingerprint (localStorage and IndexedDB copies)
async function readProgress() {
  return ev(`(async function(){
    function h(s){var x=5381;for(var i=0;i<s.length;i++){x=((x<<5)+x+s.charCodeAt(i))|0}return (x>>>0).toString(16)}
    function fp(t){try{var j=typeof t==='string'?JSON.parse(t):t;if(!j)return null;
      var s=JSON.stringify({m:j.mastery,g:j.gameState,s:j.stars,n:j.profile&&j.profile.name,w:j.profile&&j.profile.welcomed});
      return {hash:h(s),mastery:Object.keys(j.mastery||{}).length,stars:j.stars,name:j.profile&&j.profile.name,welcomed:j.profile&&j.profile.welcomed}}catch(e){return {hash:'bad'}}}
    var ls=fp(localStorage.getItem('rbl.progress'));
    var idb=await new Promise(function(res){try{var rq=indexedDB.open('regenboogland',1);rq.onsuccess=function(){try{
      var g=rq.result.transaction('kv','readonly').objectStore('kv').get('progress');g.onsuccess=function(){res(fp(g.result))};g.onerror=function(){res(null)}}catch(e){res(null)}};
      rq.onerror=function(){res(null)}}catch(e){res(null)}});
    return {ls:ls,idb:idb}})()`, { await: true });
}

// ---------------------------------------------------------------- games
async function frameState() {
  return tryEv(`(function(){var f=document.querySelector('[data-testid="game-frame"]');return f?{phase:f.getAttribute('data-phase'),index:f.getAttribute('data-index'),locked:f.getAttribute('data-locked')}:null})()`);
}
async function diagnose() {
  return (await tryEv(`(function(){var f=document.querySelector('[data-testid="game-frame"]');var r=document.querySelectorAll(${JSON.stringify(RIGHT)}).length;`
    + `return 'phase='+(f?f.getAttribute('data-phase'):'no frame')+' index='+(f?f.getAttribute('data-index'):'-')+' locked='+(f?f.getAttribute('data-locked'):'-')+' rightAnswers='+r+' autoplay='+(typeof window.__autoplay)})()`, { timeout: 5000 })) || 'page does not answer';
}
async function missingAssets(label) {
  const m = await tryEv('({a:window.__missingAudio||[],i:window.__missingAssets||[]})');
  if (!m) return;
  for (const a of m.a) problem(`${label}: missing audio ${a}`);
  for (const i of m.i) problem(`${label}: missing picture ${i}`);
}
async function progressSaved() {
  return waitFor(() => tryEv(`(function(){try{var j=JSON.parse(localStorage.getItem('rbl.progress')||'null');return !!j&&Object.keys(j.mastery||{}).length>0}catch(e){return false}})()`), 8000, 'progress saved', 200);
}

/** One round of one game, played by the automatic player (fast mode): window.__autoplay or right-answer clicks. */
async function autoplayRound(g, level, rounds, shotName) {
  const label = `${g.id} L${level}`;
  const q = `?game=${encodeURIComponent(g.id)}&level=${level}&rounds=${rounds}&fast=1&open=all&seed=${level}`;
  await gotoApp(q);
  try { await waitTestid('game-frame', 20000); } catch { problem(`${label}: no game frame`); return false; }
  await sleep(500);
  if (shotName) await shot(shotName);
  let settled = null;
  let retries = 0;
  for (let guard = 0; ; guard++) {
    if (guard > 400) { problem(`${label}: round did not finish (loop guard)`); return false; }
    const st = await frameState();
    if (!st) { problem(`${label}: frame vanished`); return false; }
    if (st.phase === 'done') break;
    if (st.phase !== 'ask' && st.phase !== 'reveal') { await sleep(30); continue; }
    if (settled !== st.index) { settled = st.index; await sleep(350); } // let the entry animation settle, as the web e2e does
    await waitFor(() => frameState().then((s) => !s || s.locked === '0'), 8000, 'unlock', 50).catch(() => undefined);
    const auto = await tryEv("typeof window.__autoplay === 'function'", { timeout: 10000 });
    if (auto === undefined) { problem(`${label}: page froze at item ${st.index} (${await diagnose()})`); return false; }
    if (auto) {
      try { await ev('window.__autoplay && window.__autoplay()', { await: true, timeout: 12000 }); }
      catch (e) { problem(`${label}: autoplay failed at item ${st.index}: ${e.message.slice(0, 120)} (${await diagnose()})`); return false; }
    } else {
      const r = await rectOf(RIGHT);
      if (!r) { await sleep(60); continue; }
      await tapCss(r.x + r.w / 2, r.y + r.h / 2);
    }
    const idx = st.index;
    try {
      await waitFor(() => frameState().then((s) => !s || s.phase === 'done' || (s.phase === 'ask' && s.index !== idx)), 15000, 'next item', 40);
    } catch {
      // the robot can be too late on a slow emulator (rhythm): the game then shows the example again and waits for a new try
      if (auto && retries < 4 && (await frameState())) { retries++; note(`${label}: item ${idx} answered wrong by the robot, trying again (${await diagnose()})`); continue; }
      problem(`${label}: stuck at item ${idx} (${await diagnose()})`); return false;
    }
  }
  try { await tapId('continue'); } catch { problem(`${label}: no continue button after the round`); }
  try { await progressSaved(); } catch { problem(`${label}: no progress saved`); }
  await missingAssets(label);
  return true;
}

/** Real finger taps on the right answers, normal speed (silent only, so a stuck audio device cannot block it). */
async function touchRound(g, rounds) {
  const label = `${g.id} L1 (touch)`;
  await gotoApp(`?game=${encodeURIComponent(g.id)}&level=1&rounds=${rounds}&open=all&seed=1&mute=1`);
  try { await waitTestid('game-frame', 20000); } catch { problem(`${label}: no game frame`); return 'fail'; }
  const first = Date.now();
  let taps = 0, notHit = 0;
  const endBy = Date.now() + 180000;
  while (Date.now() < endBy) {
    const st = await frameState();
    if (!st) { problem(`${label}: frame vanished`); return 'fail'; }
    if (st.phase === 'done') break;
    if (st.phase === 'ask' && st.locked === '0') {
      const r = await rectOf(RIGHT);
      if (!r) {
        // letters.meet: the question comes after every picture has been tapped
        const pic = await rectOf('[data-meetpic]:not(.is-seen) button');
        if (pic) { await tapCss(pic.x + pic.w / 2, pic.y + pic.h / 2); await sleep(500); continue; }
        if (taps === 0 && Date.now() - first > 6000) return 'skip';
        await sleep(200);
        continue;
      }
      if (taps === 0) await shot(`touch-${g.id}-before`);
      if (!r.hit) notHit++;
      await tapCss(r.x + r.w / 2, r.y + r.h / 2);
      taps++;
      const idx = st.index;
      try {
        await waitFor(() => frameState().then((s) => !s || s.phase === 'done' || (s.phase !== 'ask' || s.index !== idx)), 20000, 'tap result', 100);
        await waitFor(() => frameState().then((s) => !s || s.phase === 'done' || (s.phase === 'ask' && s.index !== idx)), 30000, 'next item', 100);
      } catch {
        if (taps === 1) { note(`${g.id}: a tap on the right answer did not advance the first item; probably a drag game (${await diagnose()}), skipped`); return 'skip'; }
        problem(`${label}: a real tap on the right answer did not advance item ${idx} (${await diagnose()})`); return 'fail';
      }
    } else await sleep(100);
  }
  const last = await frameState();
  if (!last || last.phase !== 'done') { problem(`${label}: round did not finish`); return 'fail'; }
  await shot(`touch-${g.id}-done`);
  try { await tapId('continue'); } catch { problem(`${label}: no continue button`); }
  try { await progressSaved(); } catch { problem(`${label}: no progress saved`); }
  await missingAssets(label);
  if (notHit) note(`${g.id}: ${notHit} tap(s) landed on an element that is not the answer button or its child (still advanced or not, see above)`);
  return taps >= 1 ? 'ok' : 'skip';
}

async function openParentGate() {
  await tapId('gear');
  await waitTestid('gate', 10000);
  const r = await rectOf('[data-testid="gate-hold"]');
  if (!r) throw new Error('no hold button');
  await holdCss(r.x + r.w / 2, r.y + r.h / 2, 3600);
  await waitTestid('gate-sum', 8000);
  const sum = await ev("document.querySelector('[data-testid=\"gate-sum\"]').textContent");
  const [a, b] = sum.split('+').map((x) => Number(x.trim()));
  await shot('parent-gate-sum');
  for (const ch of String(a + b)) await tapId('key-' + ch);
  await waitTestid('parent', 8000);
}

// ================================================================= main
const server = startServer();
let logcatProc = null;
const started = Date.now();

try {
  if (!LOCAL) {
    adb(['wait-for-device']);
    for (let i = 0; i < 150 && sh('getprop sys.boot_completed') !== '1'; i++) await sleep(2000);
    sh('input keyevent 82');
    sh('settings put secure immersive_mode_confirmations confirmed');
    adb(['shell', 'wm', 'size', `${WM_W}x${WM_H}`]);
    adb(['shell', 'wm', 'density', E.WM_DENSITY || '240']);
    adb(['logcat', '-G', '16M']);
    adb(['logcat', '-c']);
    logcatProc = spawn('adb', ['logcat', '-v', 'threadtime'], { stdio: ['ignore', fs.openSync(path.join(ART, 'logcat-full.txt'), 'w'), 'ignore'] });
    notes.push('display: ' + sh('wm size').replace(/\n/g, ' ') + ' ' + sh('wm density').replace(/\n/g, ' ') + ', sdk ' + sh('getprop ro.build.version.sdk') + ', ' + sh('getprop ro.product.model'));
    sleep(1000);
    adb(['uninstall', PKG]);
    const inst = adb(['install', '-r', APK_OLD], { timeout: 240000 });
    check('install.old', inst.code === 0 && /Success/.test(inst.out), inst.out + inst.err);
    sh(`appops set ${PKG} REQUEST_INSTALL_PACKAGES allow`);
    metrics.apkSizeOldBytes = fs.statSync(APK_OLD).size;
    metrics.apkSizeNewBytes = APK_NEW ? fs.statSync(APK_NEW).size : 0;
    metrics.versionCodeInstalled = (/versionCode=(\d+)/.exec(sh(`dumpsys package ${PKG} | grep -m1 versionCode`)) || [])[1];
  } else {
    // desktop Chrome is started by the caller with --remote-debugging-port; just attach to its page
    const t = await fetch(`http://127.0.0.1:${PORT_CDP}/json/new?${encodeURIComponent(BASE)}`, { method: 'PUT' }).catch(() => null);
    if (!t) throw new Error('cannot reach Chrome on ' + PORT_CDP);
    await sleep(500);
    await connect();
  }

  let games = [];

  // ---------------------------------------------------------- a. first start
  await runSection('a', 'first start: welcome, tap through, map', async () => {
    const st = await startApp(UPDATE_URL);
    await waitFor(() => tryEv(`!!document.querySelector('[data-testid="welcome"],[data-testid="map"]')`), 60000, 'welcome or map', 150);
    const tWelcome = Date.now() - st.t0;
    metrics.amStartTotalMs = st.total;
    metrics.startToWelcomeMs = tWelcome;
    check('a.welcome-shown', await has('welcome'), `start to welcome screen ${tWelcome} ms (am start TotalTime ${st.total} ms)`);
    const info = await tryEv("window.RegenboogNative ? window.RegenboogNative.appInfo() : null");
    if (info) { try { const o = JSON.parse(info); metrics.appInfo = o; check('a.native-bridge', o.native !== false && o.versionName === NAME_OLD, `version ${o.versionName} (${o.versionCode}), sdk ${o.sdk}, webview ${o.webview}`); } catch { check('a.native-bridge', false, info); } }
    else check('a.native-bridge', LOCAL, 'no window.RegenboogNative');
    metrics.userAgent = await ev('navigator.userAgent');
    // landscape and no system bars: the page covers the whole display
    const dim = await ev('({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,sw:screen.width,sh:screen.height})');
    check('a.landscape', dim.w > dim.h, `page ${dim.w}x${dim.h} css px, dpr ${dim.dpr}`);
    if (!LOCAL) {
      const cw = Math.round(dim.w * dim.dpr), chh = Math.round(dim.h * dim.dpr);
      check('a.no-system-bars', Math.abs(cw - WM_W) <= 3 && Math.abs(chh - WM_H) <= 3, `page covers ${cw}x${chh} px of ${WM_W}x${WM_H}`);
      const wind = sh('dumpsys window windows | grep -E "isVisible=true.*(StatusBar|NavigationBar)|Window\\{.*(StatusBar|NavigationBar)" | head -4');
      note('window dump (status/nav bars): ' + (wind || 'none listed'));
    }
    await shot('a-1-welcome');
    const t1 = Date.now();
    await tapId('welcome-go');
    await shot('a-2-after-tap');
    await waitTestid('map', 60000);
    metrics.welcomeTapToMapMs = Date.now() - t1;
    metrics.coldStartToUsableMapMs = tWelcome + metrics.welcomeTapToMapMs;
    check('a.map-after-welcome', true, `map ${metrics.welcomeTapToMapMs} ms after the tap`);
    await sleep(1500);
    await shot('a-3-map');
    const n = await ev(`document.querySelectorAll('[data-testid^="island-"]').length`);
    check('a.six-islands-on-map', n === 6, 'islands on map: ' + n);
    const p = await readProgress();
    check('a.profile-saved', p.ls && p.ls.welcomed === true, JSON.stringify(p.ls));
    games = await ev('window.__games');
    check('a.games-registered', Array.isArray(games) && games.length >= 40, 'games: ' + (games ? games.length : 0));
    if (E.GAMES_ORDER === 'reverse') games = games.slice().reverse();
    else if (E.GAMES_ORDER) games = games.filter((g) => g.id === E.GAMES_ORDER).concat(games.filter((g) => g.id !== E.GAMES_ORDER));
    if (GAMES_LIMIT) games = games.slice(0, GAMES_LIMIT);
  });
  if (!games.length) {
    try { await gotoApp('?mute=1'); games = await ev('window.__games'); } catch { /* reported by checks */ }
    if (GAMES_LIMIT) games = games.slice(0, GAMES_LIMIT);
  }

  // ---------------------------------------------------------- b. islands and all games
  await runSection('b', 'six islands open; every game at level 1 played to the end', async () => {
    await gotoApp('?mute=1');
    await waitTestid('map', 30000);
    for (const id of ISLANDS) {
      try {
        await tapId('island-' + id);
        try { await waitTestid('island-screen-' + id, 4000); } catch {
          note('island ' + id + ': the first tap (right after the screen change) did nothing, tapped again');
          await tapId('island-' + id);
          await waitTestid('island-screen-' + id, 10000);
        }
        await shot('b-island-' + id);
        await tapId('back');
        await waitTestid('map', 10000);
        check('b.island-' + id, true);
      } catch (e) { check('b.island-' + id, false, e.message); await gotoApp('?mute=1'); }
    }
    for (const sc of ['wardrobe', 'unicorns', 'garden', 'stickers', 'trip']) {
      try { await gotoApp('?mute=1&screen=' + sc); await sleep(800); await shot('b-screen-' + sc); } catch (e) { problem('screen ' + sc + ': ' + e.message); }
    }
    let ok = 0;
    for (const g of games) {
      const t = Date.now();
      let played = false;
      try { played = await autoplayRound(g, 1, 4, `game-${g.id}-L1`); } catch (e) { problem(`${g.id} L1: ${e.message}`); }
      if (played) ok++;
      log(`  ${g.id} ${played ? 'ok' : 'FAILED'} ${Date.now() - t} ms`);
    }
    check('b.all-games-L1', ok === games.length, `${ok} of ${games.length} games played to the end`);
    if (!LOCAL) { const m = sh(`dumpsys meminfo ${PKG}`); fs.writeFileSync(path.join(ART, 'meminfo-after-games.txt'), m); metrics.memAfterGames = (/TOTAL PSS:\s*(\d+)/.exec(m) || /TOTAL\s+(\d+)/.exec(m) || [])[1]; }
  });

  // ---------------------------------------------------------- c. real touches
  await runSection('c', 'real adb taps and a swipe', async () => {
    if (!LOCAL) adb(['shell', 'dumpsys', 'gfxinfo', PKG, 'reset']);
    let okIslands = 0;
    for (const isl of ISLANDS) {
      if (isl === 'writing') { okIslands++; continue; } // writing is proven by the swipe below (its games are drawing and dragging)
      const cand = games.filter((g) => g.island === isl && g.id !== 'writing.trace');
      let done = false;
      for (const g of cand.slice(0, 5)) {
        const r = await touchRound(g, 3);
        log(`  touch ${g.id}: ${r}`);
        if (r === 'ok') { done = true; check('c.touch-' + isl, true, g.id); break; }
        if (r === 'fail') { /* reported as a problem, try another game of the island */ }
      }
      if (done) okIslands++; else check('c.touch-' + isl, false, 'no game of the island could be played with real taps');
    }
    check('c.touch-all-islands', okIslands === ISLANDS.length, `${okIslands} of ${ISLANDS.length} islands`);

    // writing.trace: a real swipe over the board
    await gotoApp('?game=writing.trace&level=1&rounds=2&open=all&seed=1&mute=1');
    await waitTestid('game-frame', 20000);
    await sleep(2500);
    await ev(`window.__ptr={down:0,move:0,up:0,types:{}};['pointerdown','pointermove','pointerup'].forEach(function(t){document.addEventListener(t,function(e){var k=t==='pointerdown'?'down':t==='pointermove'?'move':'up';window.__ptr[k]++;window.__ptr.types[e.pointerType]=1},true)});0`);
    const br = await rectOf('[data-testid="board"]');
    if (!br) { check('c.swipe-trace', false, 'no board'); return; }
    await shot('c-trace-before-swipe');
    await swipeCss(br.x + br.w * 0.3, br.y + br.h * 0.25, br.x + br.w * 0.65, br.y + br.h * 0.8, 700);
    await sleep(500);
    await shot('c-trace-after-swipe');
    const pt = await ev('window.__ptr');
    check('c.swipe-trace', pt.down >= 1 && pt.move >= 3 && (LOCAL || pt.types.touch), `pointer events: ${JSON.stringify(pt)}`);
    check('c.touch-writing', pt.down >= 1 && pt.move >= 3 && (LOCAL || pt.types.touch), 'real swipe on the writing board');
    // finish the round with the automatic player
    for (let guard = 0; guard < 60; guard++) {
      const st = await frameState();
      if (!st || st.phase === 'done') break;
      if (st.phase === 'ask' || st.phase === 'reveal') {
        await ev('window.__autoplay && window.__autoplay()', { await: true, timeout: 20000 }).catch(() => undefined);
      }
      await sleep(300);
    }
    check('c.trace-round-done', (await frameState())?.phase === 'done', await diagnose());
    if (!LOCAL) {
      const g = sh(`dumpsys gfxinfo ${PKG}`);
      fs.writeFileSync(path.join(ART, 'gfxinfo-after-touch.txt'), g);
      metrics.gfx = {
        total: (/Total frames rendered:\s*(\d+)/.exec(g) || [])[1], janky: (/Janky frames:\s*([^\n]+)/.exec(g) || [])[1],
        p50: (/50th percentile:\s*(\d+)ms/.exec(g) || [])[1], p90: (/90th percentile:\s*(\d+)ms/.exec(g) || [])[1],
        p99: (/99th percentile:\s*(\d+)ms/.exec(g) || [])[1],
      };
      const m = sh(`dumpsys meminfo ${PKG}`);
      fs.writeFileSync(path.join(ART, 'meminfo-after-touch.txt'), m);
      metrics.memAfterTouchPssKb = (/TOTAL PSS:\s*(\d+)/.exec(m) || /TOTAL\s+(\d+)/.exec(m) || [])[1];
    }
  });

  // ---------------------------------------------------------- d. audio
  await runSection('d', 'audio decodes and plays (no gesture)', async () => {
    await gotoApp('');
    await waitTestid('map', 30000);
    const man = await ev(`fetch('assets/audio/manifest.json').then(function(r){return r.json()}).then(function(j){return Object.keys(j.clips)})`, { await: true });
    const pick = (prefix) => man.find((k) => k.startsWith(prefix + '/'));
    const ids = ['w', 'n', 'l', 'ph', 's', 'b', 'v'].map((p) => ({ p, id: pick(p) }));
    for (const x of ids) check('d.manifest-' + x.p, !!x.id, x.id || 'no clip with this prefix');
    const files = ids.filter((x) => x.id).map((x) => 'audio/' + x.id + '.mp3').concat(['piano/C4.mp3', 'piano/Fs3.mp3', 'piano/A5.mp3']);
    const out = await ev(`(async function(files){
      var AC=window.AudioContext||window.webkitAudioContext;var ctx=new AC();var res={state0:ctx.state,items:[]};
      try{await ctx.resume()}catch(e){}
      res.state1=ctx.state;
      for(var i=0;i<files.length;i++){var f=files[i];var o={file:f};
        try{var r=await fetch('assets/'+f);o.status=r.status;o.ct=r.headers.get('content-type');var buf=await r.arrayBuffer();o.bytes=buf.byteLength;
          var ab=await ctx.decodeAudioData(buf);o.dur=Math.round(ab.duration*1000)/1000;o.rate=ab.sampleRate;
          var t0=ctx.currentTime;var src=ctx.createBufferSource();src.buffer=ab;src.connect(ctx.destination);
          o.ended=await new Promise(function(res2){var d=false;src.onended=function(){d=true;res2(true)};var play=Math.min(ab.duration,3);o.played=play;src.start(0,0,play);setTimeout(function(){if(!d)res2(false)},play*1000+4000)});
          o.advanced=Math.round((ctx.currentTime-t0)*1000)/1000;
        }catch(e){o.error=String(e)}
        res.items.push(o)}
      var a=new Audio(new URL('assets/'+files[0],document.baseURI).href);var el={};
      try{await a.play();el.resolved=true;await new Promise(function(r){setTimeout(r,1200)});el.currentTime=a.currentTime;el.paused=a.paused}catch(e){el.error=String(e)}
      a.pause();res.element=el;res.finalState=ctx.state;return res})(${JSON.stringify(files)})`, { await: true, timeout: 120000 });
    fs.writeFileSync(path.join(ART, 'audio-check.json'), JSON.stringify(out, null, 1));
    note(`audio context: ${out.state0} -> ${out.state1} -> ${out.finalState}`);
    for (const it of out.items) {
      const good = it.status === 200 && it.dur > 0.05 && !it.error;
      const played = it.ended && it.advanced >= Math.min(it.dur, 3) * 0.5;
      check('d.decode-' + it.file, good, JSON.stringify(it));
      check('d.play-' + it.file, played, `ended=${it.ended} advanced=${it.advanced}s of ${it.dur}s`);
    }
    check('d.audio-element-play-no-gesture', out.element && out.element.resolved && out.element.currentTime > 0.3, JSON.stringify(out.element));
    await missingAssets('d');
  });

  // ---------------------------------------------------------- f. parent corner
  await runSection('f', 'parent corner: 3 s hold, sum, update tab, credits', async () => {
    await gotoApp('?mute=1');
    await waitTestid('map', 30000);
    await openParentGate();
    check('f.parent-opens', true);
    await shot('f-1-parent-progress');
    await tapId('ptab-update');
    await waitTestid('update', 8000);
    const ver = await ev("document.querySelector('[data-testid=\"version\"]').textContent");
    check('f.version-shown', LOCAL ? true : ver === NAME_OLD, 'version in the update tab: ' + ver);
    await tapId('update-check');
    await sleep(3000);
    await shot('f-2-update-tab');
    const txt = await ev("document.querySelector('[data-testid=\"update\"]').innerText");
    check('f.update-tab-works', LOCAL ? true : /nieuwste versie/.test(txt), txt.replace(/\n/g, ' | ').slice(0, 200));
    for (const t of ['settings', 'studio', 'backup']) { await tapId('ptab-' + t); await sleep(500); await shot('f-3-' + t); }
    await tapId('ptab-credits');
    await waitTestid('credits', 8000);
    const li = await ev("document.querySelectorAll('[data-testid=\"credits\"] li').length");
    await shot('f-4-credits');
    check('f.credits-show', li >= 5, li + ' credit lines');
    await tapId('back');
    await waitTestid('map', 8000);
  });

  if (!LOCAL) {
    // -------------------------------------------------------- e. lifecycle
    await runSection('e', 'back, home and return, screen off/on, rotation, kill and restart', async () => {
      await startApp(UPDATE_URL);
      await waitTestid('map', 60000);
      const pid0 = appPid();
      await ev('window.__marker = 12345');
      // back: island -> map; back on the map does nothing
      await tapId('island-letters');
      await waitTestid('island-screen-letters', 10000);
      sh('input keyevent KEYCODE_BACK');
      await waitTestid('map', 8000);
      check('e.back-leaves-island', true);
      sh('input keyevent KEYCODE_BACK');
      await sleep(2500);
      check('e.back-on-map-keeps-app', appPid() === pid0 && (await has('map')) && /io\.github\.ccaannozturk/.test(dumpFocus()), 'pid ' + pid0 + '->' + appPid() + ' ' + dumpFocus().replace(/\n/g, ' '));
      await shot('e-1-after-back');
      // home and return
      sh('input keyevent KEYCODE_HOME');
      await sleep(2500);
      sh(`am start -n ${PKG}/.MainActivity`);
      await sleep(2500);
      check('e.home-and-return', appPid() === pid0 && (await has('map')), 'pid kept: ' + (appPid() === pid0));
      note('page state kept after home and return: ' + ((await tryEv('window.__marker === 12345')) ? 'yes' : 'no (page was reloaded; progress is stored)'));
      await shot('e-2-after-home');
      // screen off and on
      sh('input keyevent 223');
      await sleep(3000);
      sh('input keyevent 224');
      await sleep(1500);
      sh('wm dismiss-keyguard');
      sh('input keyevent 82');
      await waitFor(() => /io\.github\.ccaannozturk/.test(dumpFocus()), 15000, 'focus back after screen on', 500).catch(() => undefined);
      check('e.screen-off-on', appPid() === pid0 && (await has('map')) && /io\.github\.ccaannozturk/.test(dumpFocus()), dumpFocus().replace(/\n/g, ' '));
      note('page state kept after screen off/on: ' + ((await tryEv('window.__marker === 12345')) ? 'yes' : 'no'));
      await shot('e-3-after-screen-on');
      // rotation requests stay landscape
      for (const rot of [1, 3, 2, 0]) {
        sh(`wm user-rotation lock ${rot}`);
        await sleep(3500);
        const d = await tryEv('({w:innerWidth,h:innerHeight})');
        const ui = spawnSync('python3', [path.join(HERE, 'ui.py'), 'app-landscape', '--package', PKG], { encoding: 'utf8' });
        check('e.rotation-' + rot + '-stays-landscape', d && d.w > d.h && ui.status === 0, `page ${d && d.w}x${d && d.h}; ${ui.stdout.trim()}`);
        await shot('e-4-rotation-' + rot);
      }
      sh('wm user-rotation free');
      await sleep(1500);
      // kill and restart: progress still there
      await sleep(3000);
      const before = await readProgress();
      check('e.progress-exists-before-kill', before.ls && before.ls.mastery > 0, JSON.stringify(before));
      const t = await startApp(UPDATE_URL);
      await waitTestid('map', 60000);
      metrics.warmRestartToMapMs = Date.now() - t.t0;
      const after = await readProgress();
      check('e.progress-after-kill', before.ls && after.ls && before.ls.hash === after.ls.hash, `before ${JSON.stringify(before.ls)} after ${JSON.stringify(after.ls)}`);
      check('e.progress-idb-after-kill', before.idb && after.idb && before.idb.hash === after.idb.hash, `idb before ${JSON.stringify(before.idb)} after ${JSON.stringify(after.idb)}`);
      check('e.no-welcome-again', !(await has('welcome')), `restart to usable map ${metrics.warmRestartToMapMs} ms`);
      await shot('e-5-after-restart');
    });

    // -------------------------------------------------------- g. offline
    await runSection('g', 'airplane mode: start, play, friendly update message', async () => {
      let r = adb(['shell', 'cmd', 'connectivity', 'airplane-mode', 'enable']);
      if (r.code !== 0) { sh('svc wifi disable'); sh('svc data disable'); }
      await sleep(5000);
      const ping = adb(['shell', 'ping', '-c', '1', '-W', '3', '1.1.1.1']);
      note('network after airplane mode: ' + (ping.code === 0 ? 'STILL REACHABLE (airplane mode did not cut the emulator network)' : 'unreachable'));
      const t = await startApp('http://10.0.2.2:9/version.json'); // nothing listens there: a refused connection like no network
      await waitTestid('map', 60000);
      metrics.offlineStartToMapMs = Date.now() - t.t0;
      check('g.offline-start', true, `${metrics.offlineStartToMapMs} ms`);
      await shot('g-1-offline-map');
      const sample = ISLANDS.map((isl) => games.find((g) => g.island === isl)).filter(Boolean);
      let ok = 0;
      for (const g of sample) { if (await autoplayRound(g, 1, 3, `g-offline-${g.id}`)) ok++; }
      check('g.offline-play', ok === sample.length, `${ok} of ${sample.length} games (one per island) played offline`);
      await gotoApp('?mute=1');
      await waitTestid('map', 20000);
      await openParentGate();
      await tapId('ptab-update');
      await waitTestid('update', 8000);
      await tapId('update-check');
      await waitTestid('update-error', 30000).catch(() => undefined);
      await sleep(500);
      const txt = (await tryEv("(document.querySelector('[data-testid=\"update\"]')||{}).innerText")) || '';
      await shot('g-2-update-offline');
      const friendly = (await has('update-error')) && !/exception|java\.|errno|ECONN|UnknownHost/i.test(txt) && /verbinding|internet|netwerk|updateserver/i.test(txt);
      check('g.update-check-friendly', friendly, txt.replace(/\n/g, ' | ').slice(0, 300));
      adb(['shell', 'cmd', 'connectivity', 'airplane-mode', 'disable']);
      sh('svc wifi enable'); sh('svc data enable');
      await sleep(3000);
    });

    // -------------------------------------------------------- h. update 1.0.0 -> 1.0.1
    await runSection('h', 'update from ' + NAME_OLD + ' to ' + NAME_NEW + ' keeps the progress', async () => {
      serverMode = 'bad';
      adb(['shell', 'cmd', 'connectivity', 'airplane-mode', 'disable']); // also when section g stopped halfway
      await sleep(2000);
      await startApp(UPDATE_URL);
      await waitTestid('map', 60000);
      const before = await readProgress();
      check('h.progress-before', before.ls && before.ls.mastery > 0, JSON.stringify(before.ls));
      await openParentGate();
      await tapId('ptab-update');
      await sleep(500);
      await tapId('update-check');
      await waitTestid('update-available', 30000);
      check('h.update-offered', /1\.0\.1/.test(await ev("document.querySelector('[data-testid=\"update-available\"]').innerText")));
      await shot('h-1-available');
      await tapId('update-download');
      await waitTestid('update-error', 120000);
      const errTxt = await ev("document.querySelector('[data-testid=\"update\"]').innerText");
      check('h.wrong-hash-refused', /hash/i.test(errTxt) || /SHA|controle/i.test(errTxt), errTxt.replace(/\n/g, ' | ').slice(0, 200));
      await shot('h-2-hash-refused');
      serverMode = 'newer';
      await tapId('update-check');
      await waitTestid('update-available', 30000);
      await tapId('update-download');
      await waitTestid('update-ready', 180000);
      check('h.downloaded-and-verified', true);
      await shot('h-3-ready');
      const ui = spawn('python3', [path.join(HERE, 'ui.py'), 'click-install', '--package', PKG, '--version-code', String(CODE_NEW), '--timeout', '300', '--shots', SHOTS], { stdio: ['ignore', 'pipe', 'pipe'] });
      let uiOut = '';
      ui.stdout.on('data', (d) => { uiOut += d; });
      ui.stderr.on('data', (d) => { uiOut += d; });
      const uiDone = new Promise((res) => ui.on('close', res));
      await tapId('update-install');
      const code = await uiDone;
      check('h.installed-by-system', code === 0, uiOut.trim().split('\n').slice(-4).join(' | '));
      await sleep(3000);
      const t = await startApp(UPDATE_URL);
      await waitTestid('map', 60000);
      metrics.startAfterUpdateToMapMs = Date.now() - t.t0;
      const after = await readProgress();
      check('h.progress-kept-ls', before.ls && after.ls && before.ls.hash === after.ls.hash, `${JSON.stringify(before.ls)} -> ${JSON.stringify(after.ls)}`);
      check('h.progress-kept-idb', before.idb && after.idb && before.idb.hash === after.idb.hash, `${JSON.stringify(before.idb)} -> ${JSON.stringify(after.idb)}`);
      check('h.no-welcome-after-update', !(await has('welcome')));
      await openParentGate();
      await tapId('ptab-update');
      await waitTestid('update', 8000);
      const ver = await ev("document.querySelector('[data-testid=\"version\"]').textContent");
      check('h.version-shows-new', ver === NAME_NEW, 'version in the update tab: ' + ver);
      await shot('h-4-after-update');
      const dp = sh(`dumpsys package ${PKG} | grep -E "versionName|versionCode" | head -3`);
      check('h.package-version', dp.includes(NAME_NEW) && dp.includes('versionCode=' + CODE_NEW), dp.replace(/\n/g, ' '));
      // the new version plays too
      const g = games.find((x) => x.island === 'letters') || games[0];
      check('h.new-version-plays', await autoplayRound(g, 1, 3, 'h-5-new-version-game'), g.id);
    });

    // -------------------------------------------------------- i. logcat and metrics
    await runSection('i', 'logcat: crashes, ANR, renderer kills; memory, size', async () => {
      await sleep(1500);
      const m = sh(`dumpsys meminfo ${PKG}`);
      fs.writeFileSync(path.join(ART, 'meminfo-final.txt'), m);
      metrics.memFinalPssKb = (/TOTAL PSS:\s*(\d+)/.exec(m) || /TOTAL\s+(\d+)/.exec(m) || [])[1];
      metrics.webview = sh('dumpsys webviewupdate | grep -iE "Current WebView package|versionName" | head -3').replace(/\n/g, ' ');
      fs.writeFileSync(path.join(ART, 'apk-contents.txt'), spawnSync('unzip', ['-l', APK_NEW], { encoding: 'utf8' }).stdout || '');
      if (logcatProc) { logcatProc.kill(); await sleep(500); }
      const lc = fs.readFileSync(path.join(ART, 'logcat-full.txt'), 'utf8');
      const lines = lc.split('\n');
      const find = (re) => lines.filter((l) => re.test(l)).slice(0, 6);
      const fatal = find(/FATAL EXCEPTION/);
      const anr = find(/ANR in io\.github\.ccaannozturk|am_anr.*io\.github\.ccaannozturk/);
      const gone = find(/render process gone|RenderProcessGone|Render process.*(crash|kill)/i);
      const sig = find(/Fatal signal.*(io\.github\.ccaannozturk|chromium|webview|sandboxed)/i);
      const lmk = find(/lmkd.*(Kill|kill).*(io\.github\.ccaannozturk|sandboxed_process)|Killing .*io\.github\.ccaannozturk.*(lowmem|cached)/i);
      check('i.no-crash', fatal.length === 0, fatal.join(' | '));
      check('i.no-anr', anr.length === 0, anr.join(' | '));
      check('i.no-renderer-kill', gone.length === 0 && sig.length === 0 && lmk.length === 0, [...gone, ...sig, ...lmk].join(' | '));
      note(`logcat lines: ${lines.length}`);
    });
  }
} catch (e) {
  check('run.exception', false, e && e.stack ? e.stack : e);
} finally {
  try { if (cdp) cdp.close(); } catch { /* ignore */ }
  try { if (logcatProc) logcatProc.kill(); } catch { /* ignore */ }
  server.close();
}

// ---------------------------------------------------------------- report
const failed = results.filter((r) => !r.ok);
const lines = [];
lines.push(`# Real-app test (${PKG})`, '', `Display ${WM_W}x${WM_H}, density ${E.WM_DENSITY || '?'}; ran ${Math.round((Date.now() - started) / 1000)} s; ${results.length} checks, ${failed.length} failed.`, '');
lines.push('## Metrics', '```', JSON.stringify(metrics, null, 1), '```', '');
lines.push('## Failed checks', ...(failed.length ? failed.map((r) => `- ${r.id}: ${r.detail}`) : ['none']), '');
lines.push('## Page problems', ...(problems.length ? problems.map((p) => '- ' + p) : ['none']), '');
lines.push('## Notes', ...notes.map((n) => '- ' + n), '');
lines.push('## All checks', ...results.map((r) => `- ${r.ok ? 'PASS' : 'FAIL'} ${r.id}${r.detail ? ': ' + r.detail.slice(0, 200) : ''}`));
fs.writeFileSync(path.join(ART, 'REPORT.md'), lines.join('\n'));
fs.writeFileSync(path.join(ART, 'report.json'), JSON.stringify({ metrics, results, problems, notes }, null, 1));
console.log('\n' + lines.slice(0, 40).join('\n'));
console.log(failed.length ? `\nREAL APP TEST FAILED (${failed.length} checks)` : '\nREAL APP TEST OK');
process.exit(failed.length ? 1 : 0);
