// @vitest-environment jsdom
// The device id must stay the same for a browser across logouts and expired
// sessions, or a Single Device student gets locked out.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearSessionStorage, getDeviceId } from '../services/device';

const wipeCookie = () => { document.cookie = 'device_id_v1=; path=/; max-age=0'; };

describe('device id', () => {
  beforeEach(() => { localStorage.clear(); wipeCookie(); });

  it('is created once and kept', () => {
    const id = getDeviceId();
    expect(id).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    expect(getDeviceId()).toBe(id);
  });
  it('survives logout / expired-session clearing', () => {
    const id = getDeviceId();
    localStorage.setItem('token', 'x');
    clearSessionStorage();
    expect(localStorage.getItem('token')).toBeNull();
    expect(getDeviceId()).toBe(id);
  });
  it('comes back from the cookie when this address has no stored id (www vs non-www)', () => {
    const id = getDeviceId();
    localStorage.clear();
    expect(getDeviceId()).toBe(id);
    expect(localStorage.getItem('device_id_v1')).toBe(id);
  });
  it('takes the shared cookie id over an older per-address id', () => {
    getDeviceId();
    const shared = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    document.cookie = `device_id_v1=${shared}; path=/`;
    expect(getDeviceId()).toBe(shared);
    expect(localStorage.getItem('device_id_v1')).toBe(shared);
  });
});
