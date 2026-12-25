import { beforeEach, describe, expect, it } from 'vitest';
import { COAT_COLOURS, UNICORN_AT, UNICORN_COUNT, UNICORN_DESIGNS, WARDROBE } from '../src/core/catalog';
import { advanceDays } from '../src/core/clock';
import { buy, hatchUnicorn, isOwned, refreshRainbow, refreshStickers, unicornsWaiting, wear } from '../src/core/rewards';
import { recordResult } from '../src/core/mastery';
import { store } from '../src/core/store';
import { islandOfKey, islandStats, labelOfKey, troubleItems } from '../src/parent/Dashboard';
import {
  applyUpdateEvent,
  canRetryDownload,
  canRetryInstall,
  errorCodeFallback,
  formatBytes,
  hasWaitingUpdate,
  needsAutoBlockerHint,
  normalizeProgress,
  resetFullUpdateForTest,
  shouldCheckToday,
} from '../src/parent/updateState';
import { seasonsFor } from '../src/world/season';
import { ensureTrip, completeStop, finishTrip, timeIsUp } from '../src/world/tripState';
import { downsample, encodeWav, trimSilence } from '../src/audio/wav';
import { CELEBRATION_VARIANTS } from '../src/ui/Celebration';
import { ITEM_ART } from '../src/ui/sparkyItems';
import { registerIslands } from '../src/core/gameRegistry';
import { Fragment } from 'preact';
import { freshWorld } from './helpers';

describe('catalogue', () => {
  it('has 40+ wardrobe items with art for each non-colour item, 24 unicorn designs that differ', () => {
    expect(WARDROBE.length).toBeGreaterThanOrEqual(40);
    for (const w of WARDROBE.filter((x) => x.slot !== 'colour')) expect(ITEM_ART[w.id], w.id).toBeTruthy();
    for (const w of WARDROBE.filter((x) => x.slot === 'colour')) expect(COAT_COLOURS[w.id.split('.')[1]], w.id).toBeTruthy();
    expect(UNICORN_DESIGNS.length).toBe(24);
    expect(new Set(UNICORN_DESIGNS.map((d) => [d.body, d.mane, d.maneStyle, d.pattern, d.horn].join('|'))).size).toBe(24);
    expect(UNICORN_AT.length).toBe(UNICORN_COUNT);
    expect(CELEBRATION_VARIANTS.length).toBeGreaterThanOrEqual(8);
  });
});

describe('rewards', () => {
  beforeEach(async () => { await freshWorld(); });
  it('buys with stars, never below zero, never twice; wear toggles by slot', () => {
    store.update((d) => { d.stars = 9; });
    expect(buy('head.wizard')).toBe('ok');
    expect(store.data.stars).toBe(1);
    expect(buy('head.wizard')).toBe('owned');
    expect(buy('head.pirate')).toBe('poor');
    expect(store.data.stars).toBe(1);
    expect(buy('nope')).toBe('unknown');
    wear('head.wizard');
    expect(store.data.rewards.worn.head).toBe('head.wizard');
    wear('head.wizard');
    expect(store.data.rewards.worn.head).toBeUndefined();
    wear('head.pirate'); // not owned
    expect(store.data.rewards.worn.head).toBeUndefined();
    expect(isOwned('head.crown')).toBe(false);
  });
  it('unicorns hatch only when enough stars were earned in total, and keep their name', () => {
    expect(unicornsWaiting()).toBe(0);
    expect(hatchUnicorn('x')).toBeNull();
    store.update((d) => { d.starsTotal = UNICORN_AT[1]; });
    expect(unicornsWaiting()).toBe(2);
    expect(hatchUnicorn('  Sterretje  ')).toBe('u1');
    expect(hatchUnicorn('')).toBe('u2');
    expect(store.data.rewards.unicorns.map((u) => u.name)).toEqual(['Sterretje', 'Eenhoorn']);
    expect(unicornsWaiting()).toBe(0);
  });
  it('stickers and rainbow only go up', () => {
    for (let i = 0; i < 2; i++) { advanceDays(1); recordResult({ item: 'gr:m', skill: 'hear', ok: true, hinted: false, ms: 1 }); }
    recordResult({ item: 'gr:m', skill: 'hear', ok: true, hinted: false, ms: 1 });
    advanceDays(1); recordResult({ item: 'gr:m', skill: 'hear', ok: true, hinted: false, ms: 1 });
    expect(refreshStickers()).toContain('m');
    expect(refreshStickers()).toEqual([]);
    store.update((d) => { d.mastery = {}; });
    expect(store.data.rewards.stickers).toContain('m');
    store.update((d) => { for (let i = 0; i < 12; i++) d.mastery['x' + i + '@a'] = { box: 3, due: 0, last: 0, seen: 1, right: 1, wrong: 0, hinted: 0, days: [], ms: 0 }; });
    expect(refreshRainbow()).toBe(true);
    expect(store.data.rewards.rainbow).toBe(2);
    store.update((d) => { d.mastery = {}; });
    refreshRainbow();
    expect(store.data.rewards.rainbow).toBe(2);
  });
});

describe('seasons', () => {
  it('knows Sinterklaas, Christmas, Kings Day and a birthday', () => {
    expect(seasonsFor(new Date(2026, 10, 20))).toContain('sinterklaas');
    expect(seasonsFor(new Date(2026, 11, 25))).toContain('christmas');
    expect(seasonsFor(new Date(2027, 0, 1))).toContain('christmas');
    expect(seasonsFor(new Date(2027, 3, 27))).toContain('kingsday');
    expect(seasonsFor(new Date(2027, 5, 10))).toEqual([]);
    expect(seasonsFor(new Date(2027, 6, 21), '07-21')).toContain('birthday');
    expect(seasonsFor(new Date(2027, 6, 23), '07-21')).toContain('birthday');
    expect(seasonsFor(new Date(2027, 6, 30), '07-21')).not.toContain('birthday');
    expect(seasonsFor(new Date(2027, 6, 21), 'nonsense')).toEqual([]);
  });
});

describe('parent dashboard helpers', () => {
  it('maps mastery keys to islands and labels', () => {
    expect(islandOfKey('gr:m@hear')).toBe('letters');
    expect(islandOfKey('glyph:lower:a@write')).toBe('writing');
    expect(islandOfKey('word:kat@read')).toBe('reading');
    expect(islandOfKey('word:kat@mean')).toBe('words');
    expect(islandOfKey('word:kat@spell')).toBe('writing');
    expect(islandOfKey('note:60@read')).toBe('music');
    expect(islandOfKey('num:count:7@count')).toBe('numbers');
    expect(labelOfKey('gr:aa@hear')).toBe('letter aa (horen)');
    expect(labelOfKey('phon:rhyme@hear')).toBe('klank rhyme (horen)');
    expect(labelOfKey('book:b1@read')).toBe('boekje b1 (lezen)');
    expect(labelOfKey('note:60@listen')).toBe('noot 60 (luisteren)');
    expect(labelOfKey('rhythm:r1@play')).toBe('ritme r1 (spelen)');
    expect(labelOfKey('song:s1@play')).toBe('liedje s1 (spelen)');
  });
  it('finds trouble items and sums per island', () => {
    const e = (seen: number, wrong: number, box = 1) => ({ box, due: 0, last: 0, seen, right: seen - wrong, wrong, hinted: 0, days: [1, 2], ms: 0 });
    const m = { 'gr:a@hear': e(10, 5), 'gr:b@hear': e(10, 1), 'word:x@read': e(4, 0, 4) };
    expect(troubleItems(m).map((x) => x.key)).toEqual(['gr:a@hear']);
    const st = islandStats(m, { '1': { letters: 120000 } });
    expect(st.find((s) => s.id === 'letters')).toMatchObject({ items: 2, known: 0, ms: 120000 });
    expect(st.find((s) => s.id === 'reading')).toMatchObject({ items: 1, known: 1, accuracy: 100 });
  });
});

describe('trip state', () => {
  beforeEach(async () => { await freshWorld(); registerIslands([]); });
  it('composes once per day, steps forward, and reports time up only between stops', () => {
    const t = ensureTrip();
    expect(t.stops[t.stops.length - 1].kind).toBe('reward');
    expect(ensureTrip().stops).toBe(store.data.trip.stops);
    completeStop();
    expect(store.data.trip.stop).toBe(0); // only the reward stop exists: stays on the last one
    expect(timeIsUp()).toBe(false);
    store.update((d) => { d.settings.sessionMin = 10; d.time[String(Math.floor(Date.now() / 86400000))] = { letters: 11 * 60000 }; });
    finishTrip();
    expect(store.data.trip.done).toBe(true);
    advanceDays(1);
    expect(ensureTrip().done).toBe(false);
    void Fragment;
  });
});

describe('recording helpers', () => {
  it('trims silence at both ends but keeps a little around the sound', () => {
    const rate = 8000;
    const s = new Float32Array(rate * 2);
    for (let i = 0; i < rate * 0.5; i++) s[rate * 0.75 + i] = Math.sin(i / 5) * 0.5;
    const t = trimSilence(s, rate);
    expect(t.length).toBeLessThan(rate * 0.5 + rate * 0.3);
    expect(t.length).toBeGreaterThan(rate * 0.5);
    expect(trimSilence(new Float32Array(rate), rate).length).toBeLessThanOrEqual(rate * 0.1);
  });
  it('downsamples and writes a valid wav header', async () => {
    const s = new Float32Array(48000).fill(0.25);
    const d = downsample(s, 48000, 22050);
    expect(d.length).toBe(22050);
    const w = encodeWav(d, 22050);
    const buf: ArrayBuffer = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as ArrayBuffer); r.readAsArrayBuffer(w); });
    const v = new DataView(buf);
    expect(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))).toBe('RIFF');
    expect(v.getUint32(24, true)).toBe(22050);
    expect(buf.byteLength).toBe(44 + 22050 * 2);
  });
});

describe('parent update state helpers', () => {
  beforeEach(async () => { await freshWorld(); resetFullUpdateForTest(); });
  it('normalizes both fractional (0..1) and native percentage (0..100) progress', () => {
    expect(normalizeProgress(0.5, 'downloading')).toBe(50);
    expect(normalizeProgress(42, 'downloading')).toBe(42);
    expect(normalizeProgress(1, 'downloading')).toBe(1);
    expect(normalizeProgress(undefined, 'ready')).toBe(100);
    expect(normalizeProgress(50, 'none')).toBe(0);
    expect(normalizeProgress(150, 'downloading')).toBe(100);
    expect(normalizeProgress(-5, 'downloading')).toBe(0);
  });
  it('formats sizes, daily checks and Auto Blocker hint rules', () => {
    expect(formatBytes(0)).toBe('');
    expect(formatBytes(512)).toBe('1 KB');
    expect(formatBytes(12582912)).toBe('12,0 MB');
    expect(shouldCheckToday(-1, 100)).toBe(true);
    expect(shouldCheckToday(99, 100)).toBe(true);
    expect(shouldCheckToday(100, 100)).toBe(false);
    expect(needsAutoBlockerHint({ state: 'error', code: 'install_permission', needsPermission: true, canInstall: false })).toBe(true);
    expect(needsAutoBlockerHint({ state: 'error', code: 'install_blocked', needsPermission: false, canInstall: true })).toBe(true);
    expect(needsAutoBlockerHint({ state: 'ready', code: '', needsPermission: false, canInstall: false })).toBe(true);
    expect(needsAutoBlockerHint({ state: 'error', code: 'network', needsPermission: false, canInstall: true })).toBe(false);
    expect(hasWaitingUpdate('available', 'none')).toBe(true);
    expect(hasWaitingUpdate('none', 'ready')).toBe(true);
    expect(hasWaitingUpdate('error', 'none')).toBe(false);
  });
  it('tracks full native update event fields across states and errors', () => {
    const a = applyUpdateEvent({
      type: 'update', state: 'available', versionName: '1.2.0', versionCode: 10200,
      notes: 'Nieuwe boekjes', size: 12582912, currentVersionName: '1.0.0', currentVersionCode: 10000, canInstall: false,
    });
    expect(a).toMatchObject({ state: 'available', versionName: '1.2.0', versionCode: 10200, size: 12582912, currentVersionName: '1.0.0', canInstall: false, checked: true });
    expect(Number(store.data.flags.updateCheckDay)).toBeGreaterThan(0);

    const d = applyUpdateEvent({ type: 'update', state: 'downloading', progress: 55 });
    expect(d.progress).toBe(55);
    expect(d.versionName).toBe('1.2.0');

    const e = applyUpdateEvent({ type: 'update', state: 'error', code: 'install_permission', needsPermission: true, message: 'Toestaan aanzetten.' });
    expect(e).toMatchObject({ state: 'error', versionName: '1.2.0', code: 'install_permission', needsPermission: true, message: 'Toestaan aanzetten.' });
    expect(canRetryInstall(e)).toBe(true);
    expect(canRetryDownload(e)).toBe(false);

    const e2 = applyUpdateEvent({ type: 'update', state: 'error', code: 'hash' });
    expect(canRetryInstall(e2)).toBe(false);
    expect(canRetryDownload(e2)).toBe(true);
    expect(errorCodeFallback('hash')).toContain('SHA-256');

    const n = applyUpdateEvent({ type: 'update', state: 'none' });
    expect(n.versionName).toBe('');
    expect(n.progress).toBe(0);
  });
});
