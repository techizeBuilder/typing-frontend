// States offered as an exam's Region and as chips on the student Typing Exam
// page. The admin edits them on Exam Management › States & Logos; they live in
// the `exam_states` app setting (JSON list of { name, icon, logo_url }). Blank
// = the built-in list. Cached so the chips also work offline.
import { useEffect, useSyncExternalStore } from 'react';
import { settingService } from '../../services/api';
import { EXAM_REGIONS } from './adminExamData';

const CACHE_KEY = 'exam-states-v1';
const BUILT_IN = EXAM_REGIONS.map((name) => ({ name, icon: name, logo_url: '' }));

// → { states, custom }: custom = the admin has saved a list of their own.
export function parseStates(raw) {
  if (raw) {
    try {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        return { custom: true, states: list.filter((s) => s && s.name).map((s) => ({ name: String(s.name), icon: s.icon || '', logo_url: s.logo_url || '' })) };
      }
    } catch { /* unreadable: built-in list */ }
  }
  return { custom: false, states: BUILT_IN };
}

const readCache = () => { try { return localStorage.getItem(CACHE_KEY) || ''; } catch { return ''; } };
let state = parseStates(readCache());
const listeners = new Set();
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const snapshot = () => state;

// Called with the setting's value after it is loaded or saved.
export function setExamStates(raw) {
  state = parseStates(raw);
  try { localStorage.setItem(CACHE_KEY, raw || ''); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}

export const refreshExamStates = () => settingService.get('exam_states').then((s) => setExamStates(s?.value || ''));

// Reloads on every page visit, so a state the admin just added shows up.
export function useExamStates() {
  const snap = useSyncExternalStore(subscribe, snapshot);
  useEffect(() => { refreshExamStates().catch(() => { /* offline: cached list */ }); }, []);
  return snap;
}
