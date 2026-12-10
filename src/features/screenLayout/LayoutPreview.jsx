// Previews of an admin-designed exam screen layout: the interactive sample
// screen (editor live preview), a small list thumbnail, and a full-screen
// preview used on the Screen Layout page and the exam form.
import { useEffect, useRef, useState } from 'react';
import { XIcon } from 'lucide-react';
import InstituteScreen from './InstituteScreen';
import { resolveAssetUrl } from '../exams/examData';

const SAMPLE = 'India is a land of diversity. It is a country where people of different religions, cultures and traditions live together in unity. Our country has made great progress in every field. Education, science, technology, agriculture and industry have developed rapidly.';

// Sample exam screen with working Show/Hide text, A-/A+, pause and full-screen-free buttons.
export function SampleScreen({ layout, branding = {}, preview = true, examName = 'SSC CGL Typing Test', onResize = null }) {
  const [showText, setShowText] = useState(true);
  const [fontSize, setFontSize] = useState(18);
  const [paused, setPaused] = useState(false);
  return (
    <InstituteScreen
      preview={preview}
      onResize={onResize}
      layout={layout}
      branding={branding}
      logoSrcs={branding.logoUrl ? [resolveAssetUrl(branding.logoUrl)] : []}
      examName={examName}
      candidate={{ name: 'Student Name', rollNo: 'student_login' }}
      timeText="13:45"
      passage={<p>{SAMPLE}</p>}
      showText={showText}
      onToggleText={() => setShowText((v) => !v)}
      fontSize={fontSize}
      onFontSize={(d) => setFontSize((f) => Math.max(10, Math.min(40, f + d)))}
      paused={paused}
      onPause={() => setPaused((p) => !p)}
      onSubmit={() => {}}
      onFullScreen={() => {}}
      textareaProps={{ placeholder: 'Students type here…', readOnly: paused, style: { fontSize: `${fontSize}px` } }} />
  );
}

// Tiny non-interactive picture of the layout for the list.
export function LayoutThumb({ layout, branding }) {
  const W = 900;
  const scale = 0.13;
  return (
    <span className="relative block h-[66px] w-[117px] overflow-hidden rounded border border-slate-200 bg-white" aria-hidden="true">
      <span inert="" className="pointer-events-none absolute left-0 top-0 block origin-top-left" style={{ width: W, transform: `scale(${scale})` }}>
        <SampleScreen layout={layout} branding={branding} />
      </span>
    </span>
  );
}

// Whole-window preview (and real full screen where the browser allows it).
export function FullScreenPreview({ entry, branding, onClose }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const el = ref.current;
    let entered = false;
    const close = () => closeRef.current();
    const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) close(); };
    const onChange = () => {
      if (document.fullscreenElement) entered = true;
      else if (entered) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onChange);
    el?.requestFullscreen?.().catch(() => { /* not allowed: the overlay still fills the window */ });
    el?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Preview of ${entry.name}`} className="nd fixed inset-0 z-[300] flex flex-col overflow-hidden bg-white outline-none">
      <div className="flex items-center justify-between gap-3 bg-navy-900 px-4 py-1.5 text-[12px] text-white">
        <span className="truncate">Preview: <b>{entry.name}</b> <span className="opacity-70">— sample text, nothing is saved</span></span>
        <button type="button" onClick={onClose} className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25">
          <XIcon className="h-3.5 w-3.5" aria-hidden="true" /> Close Preview (Esc)
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <SampleScreen layout={entry.layout} branding={branding} preview={false} />
      </div>
    </div>
  );
}
