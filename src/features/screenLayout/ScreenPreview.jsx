// Full-screen preview of any exam screen (Screens 1–6 and custom layouts),
// rendered by the real TestEngine with a sample passage. It runs in its own
// React root + MemoryRouter so the admin page underneath (and any unsaved
// form) stays untouched. TestEngine gets `previewOnly`: Submit / Exit just
// close the preview and nothing is saved.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ChevronDownIcon, EyeIcon, XIcon } from 'lucide-react';
import TestEngine from '../../pages/TestEngine';

const SAMPLE = 'India is a land of diversity. It is a country where people of different religions, cultures and traditions live together in unity. Our country has made great progress in every field. Education, science, technology, agriculture and industry have developed rapidly. Hard work, discipline and patience are the keys to success in any examination, and regular typing practice improves both speed and accuracy.';

const sampleState = (screenType) => ({
  previewOnly: true,
  mode: 'English Typing',
  testType: 'practice',
  exam: {
    id: null, name: 'Sample Typing Exam', screen_type: screenType, test_time_minutes: 10, backspace_control: 'Full Backspace',
    highlight_word: true, highlight_color: 'yellow', auto_scroll: true, highlight_error: true,
    font_size_user_screen: 20, font_size_test_screen: 20, font_group: 'English Typing', font_groups: ['English Typing'], result_pattern: null,
  },
  chapter: { id: null, chapter_no: 1, name: 'Sample Passage', font_group: 'English Typing', content_text: SAMPLE },
});

function CloseOnMount({ onClose }) {
  useEffect(() => { onClose(); }, [onClose]);
  return null;
}

export function ScreenPreview({ screenType, label, onClose }) {
  const hostRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const mount = document.createElement('div');
    host.appendChild(mount);
    const root = createRoot(mount);
    const close = () => closeRef.current();
    root.render(
      <MemoryRouter initialEntries={[{ pathname: '/test', state: sampleState(screenType) }]}>
        <Routes>
          <Route path="/test" element={<TestEngine />} />
          <Route path="*" element={<CloseOnMount onClose={close} />} />
        </Routes>
      </MemoryRouter>,
    );
    const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) close(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      setTimeout(() => { root.unmount(); mount.remove(); }, 0);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [screenType]);

  return (
    <div role="dialog" aria-modal="true" aria-label={`Preview of ${label}`} className="fixed inset-0 z-[300] flex flex-col bg-white">
      <div className="nd flex shrink-0 items-center justify-between gap-3 bg-navy-900 px-4 py-1.5 text-[12px] text-white">
        <span className="truncate">Preview: <b>{label}</b> <span className="opacity-70">— sample passage, you can type; nothing is saved</span></span>
        <button type="button" onClick={() => closeRef.current()} className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25">
          <XIcon className="h-3.5 w-3.5" aria-hidden="true" /> Close Preview (Esc)
        </button>
      </div>
      <div ref={hostRef} className="relative min-h-0 flex-1 overflow-auto [transform:translateZ(0)]" />
    </div>
  );
}

// Screen Layout picker: a dropdown whose every row has a preview (eye) button.
export function ScreenPicker({ value, options, onChange, className = '' }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(null); // [value, label]
  const wrapRef = useRef(null);
  const current = options.find(([v]) => v === value);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const choose = (v) => { onChange(v); setOpen(false); };
  const onListKey = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...wrapRef.current.querySelectorAll('[data-screen-option]')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`Screen Layout: ${current?.[1] || value}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setTimeout(() => wrapRef.current?.querySelector('[data-screen-option][aria-selected="true"]')?.focus(), 0); } }}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-[12.5px] text-navy-800 outline-none transition-colors duration-150 focus:border-primary">
        <span className="truncate">{current?.[1] || value || 'Select…'}</span>
        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open &&
        <ul role="listbox" aria-label="Screen Layout" onKeyDown={onListKey}
          className="absolute left-0 right-0 z-50 mt-1 max-h-[320px] overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          {options.map(([v, label]) => {
            const selected = v === value;
            return (
              <li key={v} className={`group flex items-center ${selected ? 'bg-primary text-white' : 'text-navy-800 hover:bg-primary-50'}`}>
                <button type="button" role="option" aria-selected={selected} data-screen-option="" onClick={() => choose(v)}
                  className="min-w-0 flex-1 truncate px-3 py-2 text-left text-[12.5px] outline-none focus-visible:bg-primary-50 focus-visible:text-navy-800">
                  {label}
                </button>
                <button type="button" onClick={() => { setPreview([v, label]); setOpen(false); }} aria-label={`Preview ${label}`} title="Full screen preview"
                  className={`mr-1.5 grid h-7 w-7 shrink-0 place-items-center rounded transition-colors duration-150 ${selected ? 'text-white hover:bg-white/20' : 'text-slate-500 hover:bg-primary hover:text-white'}`}>
                  <EyeIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>}
      {preview && <ScreenPreview screenType={preview[0]} label={preview[1]} onClose={() => setPreview(null)} />}
    </div>
  );
}
