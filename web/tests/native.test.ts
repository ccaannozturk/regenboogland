import { afterEach, describe, expect, it, vi } from 'vitest';
import * as native from '../src/native/bridge';

describe('native bridge', () => {
  afterEach(() => { delete window.RegenboogNative; });
  it('falls back in a plain browser', () => {
    expect(native.isNative()).toBe(false);
    expect(native.appInfo().native).toBe(false);
    const got: native.NativeEvent[] = [];
    const off = native.onNative('update', (e) => got.push(e));
    native.checkUpdate();
    off();
    expect(got[0]).toMatchObject({ type: 'update', state: 'none' });
  });
  it('talks to the bridge when present and parses appInfo', () => {
    const m = native.installMockNative({ versionName: '2.0', versionCode: 7 });
    expect(native.appInfo()).toMatchObject({ native: true, versionName: '2.0', versionCode: 7 });
    native.speak('hoi');
    native.keepAwake(true);
    native.downloadUpdate();
    expect(m.calls.map((c) => c.fn)).toEqual(['speak', 'keepAwake', 'downloadUpdate']);
    const got: native.NativeEvent[] = [];
    native.onNative('update', (e) => got.push(e));
    m.emit({ type: 'update', state: 'available', versionName: '2.0' });
    expect(got.length).toBe(1);
  });
  it('hardware back leaves the top screen only; with nothing registered it does nothing', () => {
    native.installBack();
    const a = vi.fn(), b = vi.fn();
    const ra = native.pushBack(a);
    const rb = native.pushBack(b);
    window.dispatchEvent(new CustomEvent('native', { detail: { type: 'back' } }));
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    rb();
    window.dispatchEvent(new CustomEvent('native', { detail: { type: 'back' } }));
    expect(a).toHaveBeenCalledTimes(1);
    ra();
    expect(() => window.dispatchEvent(new CustomEvent('native', { detail: { type: 'back' } }))).not.toThrow();
  });
});
