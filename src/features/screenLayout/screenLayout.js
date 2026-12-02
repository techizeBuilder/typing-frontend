// Admin-designed exam screens ("Screen 7" layouts), made on the Screen Layout
// page. Display options only; the typing engine and grading are shared with
// every other screen. Stored in app settings as `screen_layouts` (JSON list of
// { id, name, description, active, created_at, updated_at, layout }). An exam
// picks one with screen_type "Screen 7:<id>"; plain "Screen 7" (exams saved
// before there were several layouts) means the "default" layout, which is also
// mirrored to the older single `screen_layout` key for older app versions.
import { useEffect, useSyncExternalStore } from 'react';
import { settingService } from '../../services/api';

export const LAYOUT_POSITIONS = ['Left Top', 'Center Top', 'Right Top', 'Left Bottom', 'Center Bottom', 'Right Bottom'];
// Where the candidate details box sits around the passage / typing box.
export const CANDIDATE_POSITIONS = ['Right', 'Left', 'Top', 'Bottom'];

export const DEFAULT_LAYOUT = {
  topHeaderTitle: '',
  mainTitle: '',
  subTitle: 'Complete the passage as accurately and as fast as you can.',
  header: { examName: true, mainTitle: true, instruction: true, logo: true, showHideText: true },
  buttons: { fontSize: true, fullScreen: true, pause: true, submit: true },
  candidate: { photo: true, name: true, rollNo: true },
  timerPosition: 'Right Top',
  buttonPosition: 'Center Bottom',
  buttonStyle: 'Modern',
  keyboardSound: 'Off',
  candidatePosition: 'Right',
  heightUnit: 'pt',
  heights: { header: 52, passage: 150, typing: 120 },
  colors: {
    headerBg: '#0A2E6B',
    headerText: '#FFFFFF',
    bodyBg: '#F5F7FA',
    passageBg: '#FFFBE6',
    typingBg: '#FFFFFF',
    buttonBg: '#0D6EFD',
    buttonText: '#FFFFFF',
    border: '#D9E1EC',
    submitBg: '#198754',
    fontBtnBg: '#F0F4FF',
    fontBtnText: '#0A2E6B',
  },
};

// Panel heights in points.
export const HEIGHT_LIMITS = { header: [10, 250], passage: [10, 250], typing: [10, 250] };
const HEX = /^#[0-9a-f]{6}$/i;

// Saved JSON → full layout. Anything missing or invalid falls back to the default.
export function mergeLayout(raw) {
  let saved = raw;
  if (typeof raw === 'string') {
    try { saved = raw ? JSON.parse(raw) : {}; } catch { saved = {}; }
  }
  saved = saved && typeof saved === 'object' ? saved : {};
  // Layouts saved before heights were in points hold pixels: convert once (1px = 0.75pt).
  if (saved.heights && saved.heightUnit !== 'pt') {
    saved = { ...saved, heights: Object.fromEntries(Object.entries(saved.heights).map(([k, v]) =>
      [k, Number.isInteger(v) && v <= 400 ? Math.max(10, Math.min(250, Math.round(v * 0.75))) : v])) };
  }
  const d = DEFAULT_LAYOUT;
  const pick = (v, ok, fallback) => (ok(v) ? v : fallback);
  const group = (name) => Object.fromEntries(Object.keys(d[name]).map((k) => [k, pick(saved[name]?.[k], (v) => typeof v === 'boolean', d[name][k])]));
  return {
    topHeaderTitle: pick(saved.topHeaderTitle, (v) => typeof v === 'string', d.topHeaderTitle),
    mainTitle: pick(saved.mainTitle, (v) => typeof v === 'string', d.mainTitle),
    subTitle: pick(saved.subTitle, (v) => typeof v === 'string', d.subTitle),
    header: group('header'),
    buttons: group('buttons'),
    candidate: group('candidate'),
    timerPosition: pick(saved.timerPosition, (v) => LAYOUT_POSITIONS.includes(v), d.timerPosition),
    buttonPosition: pick(saved.buttonPosition, (v) => LAYOUT_POSITIONS.includes(v), d.buttonPosition),
    buttonStyle: pick(saved.buttonStyle, (v) => ['Modern', 'Classic'].includes(v), d.buttonStyle),
    keyboardSound: pick(saved.keyboardSound, (v) => ['Off', 'Click 1', 'Click 2'].includes(v), d.keyboardSound),
    candidatePosition: pick(saved.candidatePosition, (v) => CANDIDATE_POSITIONS.includes(v), d.candidatePosition),
    heightUnit: 'pt',
    heights: Object.fromEntries(Object.entries(HEIGHT_LIMITS).map(([k, [min, max]]) =>
      [k, pick(saved.heights?.[k], (v) => Number.isInteger(v) && v >= min && v <= max, d.heights[k])])),
    colors: Object.fromEntries(Object.keys(d.colors).map((k) => [k, pick(saved.colors?.[k], (v) => HEX.test(String(v)), d.colors[k])])),
  };
}

// ─── Several layouts ─────────────────────────────────────────────────────────
export const DEFAULT_LAYOUT_ID = 'default';
const parseJson = (raw, fallback) => {
  if (raw && typeof raw === 'object') return raw;
  try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
};

// Settings (screen_layouts + the older screen_layout) → full layout entries.
// Before anything is saved in the list, the old single layout is the "Default Layout".
export function parseLayouts(listRaw, legacyRaw) {
  const list = parseJson(listRaw, []);
  if (Array.isArray(list) && list.length) {
    return list.filter((e) => e && e.id).map((e) => ({
      id: String(e.id), name: String(e.name || 'Layout'), description: String(e.description || ''), active: e.active !== false,
      created_at: e.created_at || null, updated_at: e.updated_at || null, layout: mergeLayout(e.layout || {}),
    }));
  }
  return [{ id: DEFAULT_LAYOUT_ID, name: 'Default Layout', description: 'Institute exam screen', active: true, created_at: null, updated_at: null, layout: mergeLayout(legacyRaw || '') }];
}

// screen_type ↔ layout id.
export const isLayoutScreen = (screenType) => String(screenType || '').split(':')[0] === 'Screen 7';
export const layoutIdOf = (screenType) => (isLayoutScreen(screenType) ? (String(screenType).split(':')[1] || DEFAULT_LAYOUT_ID) : null);
export const screenTypeFor = (id) => (id === DEFAULT_LAYOUT_ID ? 'Screen 7' : `Screen 7:${id}`);
// The entry an exam uses; a deleted / unknown id falls back to the default (or first) layout.
export const findLayout = (layouts, id) => layouts.find((l) => l.id === id) || layouts.find((l) => l.id === DEFAULT_LAYOUT_ID) || layouts[0] || null;

export const newLayoutId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Entries → the JSON the backend stores.
export const serializeLayouts = (layouts) => JSON.stringify(layouts.map(({ id, name, description, active, created_at, updated_at, layout }) =>
  ({ id, name, description, active, created_at, updated_at, layout })));

// ─── Loader (cached so the desktop app can open these screens offline) ───────
const CACHE_KEY = 'screen-layouts-v2';
const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
};
const fromSettings = (all) => ({
  layouts: parseLayouts(all?.screen_layouts, all?.screen_layout ?? (() => { try { return localStorage.getItem('screen-layout'); } catch { return ''; } })()),
  branding: { name: all?.institute_name || '', logoUrl: all?.institute_logo_url || '' },
});
let state = fromSettings(readCache() || {});
const listeners = new Set();
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const snapshot = () => state;

// Called with the settings object (GET /settings) or after the admin saves.
export function setLayoutSettings(all) {
  const keep = {
    screen_layouts: all?.screen_layouts ?? '', screen_layout: all?.screen_layout ?? '',
    institute_name: all?.institute_name ?? state.branding.name, institute_logo_url: all?.institute_logo_url ?? state.branding.logoUrl,
  };
  state = fromSettings(keep);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(keep)); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

let loaded = false;
export function refreshScreenLayouts() {
  loaded = true;
  return settingService.getAll()
    .then((all) => setLayoutSettings(all || {}))
    .catch(() => { loaded = false; });
}

// All layouts (for admin pickers) plus institute branding.
export function useScreenLayouts() {
  const snap = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => { if (!loaded) refreshScreenLayouts(); }, []);
  return snap;
}

// The layout one exam uses (TestEngine).
export function useScreenLayout(layoutId = DEFAULT_LAYOUT_ID) {
  const { layouts, branding } = useScreenLayouts();
  return { layout: findLayout(layouts, layoutId)?.layout || mergeLayout(''), branding };
}

// Short synthesized key click (no audio files needed).
let audioCtx = null;
export function playKeyClick(kind) {
  if (!kind || kind === 'Off') return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = kind === 'Click 2' ? 'triangle' : 'square';
    osc.frequency.value = kind === 'Click 2' ? 520 : 1400;
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.04);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.05);
  } catch { /* audio unavailable */ }
}
