// A random id for this browser / desktop install, sent at login so the server can
// keep a "Single Device" student on the device they first logged in on. It must
// survive logouts, so code that wipes localStorage uses clearSessionStorage().
const KEY = 'device_id_v1';

const randomId = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

// The site is reached as balajityping.in, www.balajityping.in and new.balajityping.in,
// and each has its own localStorage. A cookie on the parent domain gives all of them
// the same id, so the same browser counts as one device whichever address is used.
const COOKIE_DAYS = 3650;
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(v);

function parentDomain() {
  const host = window.location.hostname || '';
  if (!host || host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':')) return null;
  const parts = host.split('.');
  return parts.length >= 2 ? parts.slice(-2).join('.') : null;
}

function readCookie() {
  try {
    const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${KEY}=([^;]+)`));
    return m && isId(m[1]) ? m[1] : null;
  } catch { return null; }
}

function writeCookie(id) {
  try {
    if (!/^https?:$/.test(window.location.protocol)) return; // desktop app (file://)
    const base = `${KEY}=${id}; path=/; max-age=${COOKIE_DAYS * 86400}; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
    const domain = parentDomain();
    if (domain) document.cookie = `${base}; domain=${domain}`;
    if (readCookie() !== id) document.cookie = base;
  } catch { /* cookies unavailable */ }
}

export function getDeviceId() {
  let id = null;
  try { id = localStorage.getItem(KEY); } catch { /* storage unavailable */ }
  const fromCookie = readCookie();
  if (fromCookie) id = fromCookie;
  if (!isId(id)) {
    try { id = randomId(); } catch { return null; }
  }
  try { if (localStorage.getItem(KEY) !== id) localStorage.setItem(KEY, id); } catch { /* storage unavailable */ }
  if (fromCookie !== id) writeCookie(id);
  return id;
}

// Short label shown to the admin, e.g. "Desktop app · Windows" or "Chrome · Android".
export function getDeviceInfo() {
  const ua = navigator.userAgent || '';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows'
    : /Mac OS X/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Unknown OS';
  if (window.electronAPI) return `Desktop app · ${os}`;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${browser} · ${os}`;
}

// localStorage.clear() that keeps the device id.
export function clearSessionStorage() {
  let id = null;
  try { id = localStorage.getItem(KEY); } catch { /* storage unavailable */ }
  localStorage.clear();
  if (id) { try { localStorage.setItem(KEY, id); } catch { /* storage unavailable */ } }
}
