// Admin-designed exam screens ("Screen 7" layouts), made on the Screen Layout
// page. Display options only; the typing engine and grading are shared with
// every other screen. Stored in app settings as `screen_layouts` (JSON list of
// { id, name, description, active, created_at, updated_at, layout }). An exam
// picks one with screen_type "Screen 7:<id>"; plain "Screen 7" (exams saved
// before there were several layouts) means the "default" layout, which is also
// mirrored to the older single `screen_layout` key for older app versions.
import { useEffect, useSyncExternalStore } from 'react';
import { settingService } from '../../services/api';

// Bar slots (the strip under the header and the strip at the bottom). Old layouts
// stored timerPosition / buttonPosition with these values; they are still written
// for older app versions.
export const LAYOUT_POSITIONS = ['Left Top', 'Center Top', 'Right Top', 'Left Bottom', 'Center Bottom', 'Right Bottom'];
// Where the candidate details box sat in older layouts.
export const CANDIDATE_POSITIONS = ['Right', 'Left', 'Top', 'Bottom'];

// Every place a component can go. Side slots are for the candidate details only.
export const HEADER_SLOTS = ['Header Left', 'Header Center', 'Header Right'];
export const BODY_SLOTS = ['Above Passage', 'Below Typing Box'];
export const SIDE_SLOTS = ['Left of Passage', 'Right of Passage'];
export const SLOTS = [...HEADER_SLOTS, ...LAYOUT_POSITIONS.slice(0, 3), ...BODY_SLOTS, ...LAYOUT_POSITIONS.slice(3)];
export const SLOT_LABELS = {
  'Header Left': 'Header – Left', 'Header Center': 'Header – Centre', 'Header Right': 'Header – Right',
  'Left Top': 'Top Bar – Left', 'Center Top': 'Top Bar – Centre', 'Right Top': 'Top Bar – Right',
  'Above Passage': 'Above Passage', 'Below Typing Box': 'Below Typing Box',
  'Left Bottom': 'Bottom Bar – Left', 'Center Bottom': 'Bottom Bar – Centre', 'Right Bottom': 'Bottom Bar – Right',
  'Left of Passage': 'Left of Passage (side column)', 'Right of Passage': 'Right of Passage (side column)',
};
// Each screen component: key, label, where its Show switch lives ([group, key]).
export const COMPONENTS = [
  ['logo', 'Logo', ['header', 'logo']],
  ['title', 'Top Header Title', ['header', 'title']],
  ['examName', 'Exam Name', ['header', 'examName']],
  ['mainTitle', 'Main Title', ['header', 'mainTitle']],
  ['instruction', 'Instruction (sub title)', ['header', 'instruction']],
  ['candidate', 'Candidate Details', null],
  ['timer', 'Timer', null],
  ['fontSize', 'Font Size Buttons (A- / A+)', ['buttons', 'fontSize']],
  ['hideText', 'Show / Hide Text Button', ['header', 'showHideText']],
  ['fullScreen', 'Full Screen Button', ['buttons', 'fullScreen']],
  ['pause', 'Pause / Resume Button', ['buttons', 'pause']],
  ['submit', 'Submit Button', ['buttons', 'submit']],
];
export const COMPONENT_KEYS = COMPONENTS.map(([k]) => k);
export const BUTTON_KEYS = ['fontSize', 'hideText', 'fullScreen', 'pause', 'submit'];
export const slotsFor = (key) => (key === 'candidate' ? [...SLOTS, ...SIDE_SLOTS] : SLOTS);
export const WORK_ARRANGEMENTS = ['Stacked', 'Side by side'];

export const DEFAULT_LAYOUT = {
  topHeaderTitle: '',
  mainTitle: '',
  subTitle: 'Complete the passage as accurately and as fast as you can.',
  header: { title: true, examName: true, mainTitle: true, instruction: true, logo: true, showHideText: true },
  buttons: { fontSize: true, fullScreen: true, pause: true, submit: true },
  candidate: { photo: true, name: true, rollNo: true },
  timerPosition: 'Right Top',
  buttonPosition: 'Center Bottom',
  buttonStyle: 'Modern',
  keyboardSound: 'Off',
  candidatePosition: 'Right',
  placement: {
    logo: 'Header Left', title: 'Header Left', examName: 'Header Left', mainTitle: 'Above Passage', instruction: 'Above Passage',
    candidate: 'Right of Passage', timer: 'Right Top',
    fontSize: 'Center Bottom', hideText: 'Center Bottom', fullScreen: 'Center Bottom', pause: 'Center Bottom', submit: 'Center Bottom',
  },
  order: [...COMPONENT_KEYS],
  workArrangement: 'Stacked',
  heightUnit: 'pt',
  heights: { header: 52, passage: 150, typing: 120 },
  widths: { passage: 100, typing: 100, candidate: 220 },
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

// Panel heights in points; box widths in % of the work area (candidate column in px).
export const HEIGHT_LIMITS = { header: [10, 600], passage: [10, 600], typing: [10, 600] };
export const WIDTH_LIMITS = { passage: [20, 100], typing: [20, 100], candidate: [100, 400] };
const HEX = /^#[0-9a-f]{6}$/i;
const CANDIDATE_TO_SLOT = { Right: 'Right of Passage', Left: 'Left of Passage', Top: 'Above Passage', Bottom: 'Below Typing Box' };
const SLOT_TO_CANDIDATE = Object.fromEntries(Object.entries(CANDIDATE_TO_SLOT).map(([a, b]) => [b, a]));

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
      [k, Number.isInteger(v) && v <= 800 ? Math.max(10, Math.min(600, Math.round(v * 0.75))) : v])) };
  }
  const d = DEFAULT_LAYOUT;
  const pick = (v, ok, fallback) => (ok(v) ? v : fallback);
  const group = (name) => Object.fromEntries(Object.keys(d[name]).map((k) => [k, pick(saved[name]?.[k], (v) => typeof v === 'boolean', d[name][k])]));
  const timerPosition = pick(saved.timerPosition, (v) => LAYOUT_POSITIONS.includes(v), d.timerPosition);
  const buttonPosition = pick(saved.buttonPosition, (v) => LAYOUT_POSITIONS.includes(v), d.buttonPosition);
  const candidatePosition = pick(saved.candidatePosition, (v) => CANDIDATE_POSITIONS.includes(v), d.candidatePosition);
  // Layouts saved before per-component placement: timer / buttons / candidate follow the old settings.
  const fallbackPlacement = {
    ...d.placement, timer: timerPosition, candidate: CANDIDATE_TO_SLOT[candidatePosition],
    ...Object.fromEntries(BUTTON_KEYS.map((k) => [k, buttonPosition])),
  };
  const placement = Object.fromEntries(COMPONENT_KEYS.map((k) =>
    [k, pick(saved.placement?.[k], (v) => slotsFor(k).includes(v), fallbackPlacement[k])]));
  const savedOrder = Array.isArray(saved.order) ? saved.order.filter((k, i, a) => COMPONENT_KEYS.includes(k) && a.indexOf(k) === i) : [];
  const order = [...savedOrder, ...COMPONENT_KEYS.filter((k) => !savedOrder.includes(k))];
  const num = (v, [min, max], fallback) => pick(v, (n) => Number.isInteger(n) && n >= min && n <= max, fallback);
  return {
    topHeaderTitle: pick(saved.topHeaderTitle, (v) => typeof v === 'string', d.topHeaderTitle),
    mainTitle: pick(saved.mainTitle, (v) => typeof v === 'string', d.mainTitle),
    subTitle: pick(saved.subTitle, (v) => typeof v === 'string', d.subTitle),
    header: group('header'),
    buttons: group('buttons'),
    candidate: group('candidate'),
    timerPosition,
    buttonPosition,
    buttonStyle: pick(saved.buttonStyle, (v) => ['Modern', 'Classic'].includes(v), d.buttonStyle),
    keyboardSound: pick(saved.keyboardSound, (v) => ['Off', 'Click 1', 'Click 2'].includes(v), d.keyboardSound),
    candidatePosition,
    placement,
    order,
    workArrangement: pick(saved.workArrangement, (v) => WORK_ARRANGEMENTS.includes(v), d.workArrangement),
    heightUnit: 'pt',
    heights: Object.fromEntries(Object.entries(HEIGHT_LIMITS).map(([k, lim]) => [k, num(saved.heights?.[k], lim, d.heights[k])])),
    widths: Object.fromEntries(Object.entries(WIDTH_LIMITS).map(([k, lim]) => [k, num(saved.widths?.[k], lim, d.widths[k])])),
    colors: Object.fromEntries(Object.keys(d.colors).map((k) => [k, pick(saved.colors?.[k], (v) => HEX.test(String(v)), d.colors[k])])),
  };
}

// Before saving: keep the older single-position fields roughly in step with the
// new placement, so app versions without per-component placement still look close.
export function withLegacyFields(layout) {
  const p = layout.placement || {};
  const bar = (v, fallback) => (LAYOUT_POSITIONS.includes(v) ? v : fallback);
  const firstButton = BUTTON_KEYS.map((k) => p[k]).find((v) => LAYOUT_POSITIONS.includes(v));
  return {
    ...layout,
    timerPosition: bar(p.timer, layout.timerPosition),
    buttonPosition: firstButton || layout.buttonPosition,
    candidatePosition: SLOT_TO_CANDIDATE[p.candidate] || layout.candidatePosition,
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
  ({ id, name, description, active, created_at, updated_at, layout: withLegacyFields(layout) })));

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
