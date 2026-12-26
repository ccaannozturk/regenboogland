import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../src/core/clock';
import { freshData, migrate, resetDbHandle, store } from '../src/core/store';
import { freshWorld } from './helpers';

describe('store', () => {
  beforeEach(async () => { await freshWorld(); });

  it('migrates partial and rejects junk or newer versions', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ v: 99 })).toBeNull();
    const d = migrate({ v: 1, stars: 5, profile: { name: '' } });
    expect(d?.stars).toBe(5);
    expect(d?.profile.name).toBe('Mila');
    expect(d?.settings.sessionMin).toBe(20);
    expect(d?.openedGroups).toEqual([0]);
  });

  it('defaults noteNames to doremi, migrates old saves once, and keeps a later abc choice', async () => {
    expect(freshData().settings.noteNames).toBe('doremi');
    expect(freshData().flags.notesDoremi).toBe(true);

    const oldSave = migrate({ v: 1, settings: { ...freshData().settings, noteNames: 'abc' }, flags: {} });
    expect(oldSave?.settings.noteNames).toBe('doremi');
    expect(oldSave?.flags.notesDoremi).toBe(true);

    const chosenAbc = migrate({ v: 1, settings: { ...freshData().settings, noteNames: 'abc' }, flags: { notesDoremi: true } });
    expect(chosenAbc?.settings.noteNames).toBe('abc');
    expect(chosenAbc?.flags.notesDoremi).toBe(true);

    // round-trip through localStorage/IDB after parent chooses 'abc'
    store.update((d) => { d.settings.noteNames = 'abc'; });
    await store.flush();
    store.data = freshData();
    await store.init();
    expect(store.data.settings.noteNames).toBe('abc');

    // importing an old backup without the flag switches it to doremi
    const backup = JSON.stringify({ app: 'regenboogland', data: { v: 1, settings: { ...freshData().settings, noteNames: 'abc' }, flags: {} } });
    expect(await store.importJson(backup)).toBe('');
    expect(store.data.settings.noteNames).toBe('doremi');
    expect(store.data.flags.notesDoremi).toBe(true);
  });

  it('saves and loads again (IndexedDB + localStorage mirror)', async () => {
    store.update((d) => { d.stars = 7; d.profile.name = 'Lotte'; });
    await store.flush();
    store.data = freshData();
    await store.init();
    expect(store.data.stars).toBe(7);
    expect(store.data.profile.name).toBe('Lotte');
  });

  it('debounces writes and flushes at once on request', async () => {
    store.debounceMs = 50;
    store.update((d) => { d.stars = 1; });
    store.update((d) => { d.stars = 2; });
    expect(localStorage.getItem('rbl.progress')).toBeNull();
    await store.flush();
    expect(JSON.parse(localStorage.getItem('rbl.progress') as string).stars).toBe(2);
  });

  it('flushes when the page is hidden and on native pause', async () => {
    const { installFlushHooks } = await import('../src/core/store');
    installFlushHooks();
    store.update((d) => { d.stars = 11; });
    window.dispatchEvent(new CustomEvent('native', { detail: { type: 'pause' } }));
    expect(JSON.parse(localStorage.getItem('rbl.progress') as string).stars).toBe(11);
    store.update((d) => { d.stars = 12; });
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(localStorage.getItem('rbl.progress') as string).stars).toBe(12);
  });

  it('survives a corrupt primary copy by using the backup', async () => {
    store.update((d) => { d.stars = 3; });
    await store.flush();
    setNow(Date.now() + 1000);
    store.update((d) => { d.stars = 4; });
    await store.flush();
    localStorage.setItem('rbl.progress', '{not json');
    // damage the IndexedDB primary too
    const idb = (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB;
    const db: IDBDatabase = await new Promise((res) => { const r = idb.open('regenboogland', 1); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put('garbage', 'progress'); tx.oncomplete = () => res(); });
    resetDbHandle();
    await store.init();
    expect(store.recovered).toBe('backup');
    expect([3, 4]).toContain(store.data.stars);
  });

  it('starts fresh when everything is corrupt, without throwing', async () => {
    localStorage.setItem('rbl.progress', 'xxx');
    localStorage.setItem('rbl.progress.bak', '[]');
    await store.init();
    expect(store.recovered).toBe('fresh');
    expect(store.data.profile.name).toBe('Mila');
  });

  it('stores recordings and gallery items', async () => {
    await store.saveRecording('w/kat', new Blob(['abc'], { type: 'audio/webm' }), 800);
    expect(store.hasRecording('w/kat')).toBe(true);
    const b = await store.getRecording('w/kat');
    expect(b?.size).toBe(3);
    await store.init();
    expect(store.hasRecording('w/kat')).toBe(true);
    await store.deleteRecording('w/kat');
    expect(store.hasRecording('w/kat')).toBe(false);
    await store.addGallery({ id: 'a', kind: 'letter', label: 'a', png: 'data:image/png;base64,AA', at: 1 });
    await store.init();
    expect(store.gallery.length).toBe(1);
  });

  it('exports and imports everything, and refuses wrong files without touching data', async () => {
    store.update((d) => { d.stars = 9; d.rewards.stickers.push('m'); });
    await store.saveRecording('w/kat', new Blob(['hello'], { type: 'audio/webm' }), 500);
    const json = await store.exportJson();
    store.data = freshData();
    await store.clearRecordings();
    expect(await store.importJson(json)).toBe('');
    expect(store.data.stars).toBe(9);
    expect(store.hasRecording('w/kat')).toBe(true);
    expect((await store.getRecording('w/kat'))?.size).toBe(5);
    expect(await store.importJson('nonsense')).not.toBe('');
    expect(await store.importJson(JSON.stringify({ app: 'other' }))).not.toBe('');
    expect(await store.importJson(JSON.stringify({ app: 'regenboogland', data: { v: 99 } }))).not.toBe('');
    expect(store.data.stars).toBe(9);
  });

  it('rejects backups with corrupt recordings or invalid gallery without touching existing data', async () => {
    store.update((d) => { d.stars = 14; });
    await store.saveRecording('w/kat', new Blob(['hello'], { type: 'audio/webm' }), 500);
    await store.addGallery({ id: 'g1', kind: 'letter', label: 'a', png: 'data:image/png;base64,AA', at: 1 });
    const badBase64 = JSON.stringify({
      app: 'regenboogland',
      data: freshData(),
      recordings: { 'w/bad': { ms: 200, at: 1, mime: 'audio/webm', b64: '!!!not-base64!!!' } },
      gallery: [],
    });
    expect(await store.importJson(badBase64)).not.toBe('');
    expect(store.data.stars).toBe(14);
    expect(store.hasRecording('w/kat')).toBe(true);
    expect(store.gallery.length).toBe(1);

    const badRecShape = JSON.stringify({
      app: 'regenboogland',
      data: freshData(),
      recordings: [{ ms: 100, b64: 'YQ==' }],
    });
    expect(await store.importJson(badRecShape)).not.toBe('');
    expect(store.data.stars).toBe(14);
    expect(store.hasRecording('w/kat')).toBe(true);

    const badGallery = JSON.stringify({
      app: 'regenboogland',
      data: freshData(),
      recordings: {},
      gallery: [{ id: 'x', kind: 123 }],
    });
    expect(await store.importJson(badGallery)).not.toBe('');
    expect(store.data.stars).toBe(14);
    expect(store.hasRecording('w/kat')).toBe(true);
    expect(store.gallery.length).toBe(1);
  });
});
