import 'fake-indexeddb/auto';
import { beforeEach } from 'vitest';
import { setEnv } from '../src/core/env';

beforeEach(() => {
  setEnv({ fast: true, mute: true });
  localStorage.clear();
});
