import { IDBFactory } from 'fake-indexeddb';
import { setNow } from '../src/core/clock';
import { freshData, resetDbHandle, store } from '../src/core/store';
import { resetSession } from '../src/core/variety';
import { setOpenAll } from '../src/core/curriculum';
import { clearFixture, useFixture } from './fixture';

/** Fresh store, fresh IndexedDB, fixed clock at 2026-01-05 10:00 local, fixture words. */
export async function freshWorld(withWords = true): Promise<void> {
  (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
  resetDbHandle();
  localStorage.clear();
  store.data = freshData();
  store.recordings.clear();
  store.gallery = [];
  store.ready = true;
  setNow(new Date(2026, 0, 5, 10, 0, 0).getTime());
  resetSession();
  if (withWords) useFixture(); else clearFixture();
  void setOpenAll;
}
