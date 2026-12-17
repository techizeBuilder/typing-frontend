// Renders an admin-designed exam screen layout ("Screen 7"). Used by
// TestEngine (live test, fed the engine's own state and handlers) and by the
// Screen Layout admin page / exam form (previews with sample text).
//
// Every component (logo, titles, timer, each button, candidate details) has its
// own slot in layout.placement; components sharing a slot appear in layout.order.
// With onResize (the editor's live preview) the header, passage and typing box
// get drag handles that report new sizes back.
import { useRef, useState } from 'react';
import { ClockIcon, EyeIcon, EyeOffIcon, MaximizeIcon, MinimizeIcon, PauseIcon, PlayIcon, SendIcon, UserCircle2Icon } from 'lucide-react';
import { HEADER_SLOTS, HEIGHT_LIMITS, LAYOUT_POSITIONS, SIDE_SLOTS, WIDTH_LIMITS, playKeyClick } from './screenLayout';
import { TYPING_INPUT_MODE } from '../../utils/typingKeyboard';

// The exam logo and candidate photo grow with the screen (phone → tablet → PC).
const LOGO_SIZE = 'h-[clamp(48px,6vw,88px)] w-[clamp(48px,6vw,88px)]';
const SIDE_PHOTO_SIZE = 'h-[clamp(80px,10vw,144px)] w-[clamp(80px,10vw,144px)]';

const TEXT_KEYS = ['title', 'examName', 'mainTitle', 'instruction'];
const clamp = (v, [min, max]) => Math.max(min, Math.min(max, Math.round(v)));
const alignOf = (slot) => (slot.includes('Left') ? 'left' : slot.includes('Right') ? 'right' : 'center');

// Drag handle: reports pointer movement (dx, dy in px) from where the drag started.
function DragHandle({ onDrag, onStart, className, title }) {
  const down = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const y0 = e.clientY;
    onStart?.();
    const move = (ev) => onDrag(ev.clientX - x0, ev.clientY - y0);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return <span role="presentation" title={title} onPointerDown={down} className={`absolute z-10 touch-none ${className}`} />;
}

// The exam's logo: the first image that loads, else its initials (previews: "LOGO").
function ScreenLogo({ srcs, text }) {
  const [failed, setFailed] = useState([]);
  const src = srcs.find((s) => !failed.includes(s));
  if (src) {
    return <img src={src} alt="Exam logo" onError={() => setFailed((f) => [...f, src])} className={`${LOGO_SIZE} shrink-0 rounded-full bg-white object-contain p-[2px]`} />;
  }
  return <span className={`grid ${LOGO_SIZE} shrink-0 place-items-center rounded-full bg-white text-[12px] font-bold text-slate-500`}>{text}</span>;
}

// Candidate photo, or the person icon when there is none (or it cannot load).
function CandidatePhoto({ src, boxCls, iconCls }) {
  const [failedSrc, setFailedSrc] = useState('');
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full ${boxCls}`}>
      {src && src !== failedSrc
        ? <img src={src} alt="Candidate" className="h-full w-full object-cover" onError={() => setFailedSrc(src)} />
        : <UserCircle2Icon className={iconCls} aria-hidden="true" />}
    </span>
  );
}

export default function InstituteScreen({
  layout,
  branding = {},
  logoSrcs = [], // tried in order
  logoText = '', // shown when no logo image loads
  examName,
  candidate = {},
  timeText,
  passage,
  hindiBanner = null,
  showText = true,
  onToggleText,
  fontSize,
  onFontSize,
  isFullscreen,
  onFullScreen,
  paused = false,
  onPause,
  pauseDisabled = false,
  onSubmit,
  textareaProps = {},
  preview = false,
  onResize = null, // (patch: { heights?, widths? }) => void — editor live preview only
}) {
  const c = layout.colors;
  const workRef = useRef(null);
  const passageRef = useRef(null);
  const typingRef = useRef(null);
  const headerRef = useRef(null);
  const start = useRef({});
  const rounded = layout.buttonStyle === 'Modern' ? 'rounded-lg shadow-sm' : 'rounded-none border';
  const btn = `inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-semibold transition-opacity duration-150 hover:opacity-90 disabled:opacity-50 ${rounded}`;
  const btnStyle = { background: c.buttonBg, color: c.buttonText, borderColor: c.border };
  const title = layout.topHeaderTitle || branding.name || 'Typing Examination';
  const mainTitle = layout.mainTitle || examName || '';
  const placement = layout.placement;
  const sideBySide = layout.workArrangement === 'Side by side';
  const headerH = layout.heights.header;

  const visible = {
    logo: layout.header.logo && (logoSrcs.length > 0 || !!logoText || preview),
    title: layout.header.title && !!title,
    examName: layout.header.examName && !!examName,
    mainTitle: layout.header.mainTitle && !!mainTitle,
    instruction: layout.header.instruction && !!layout.subTitle,
    candidate: layout.candidate.photo || layout.candidate.name || layout.candidate.rollNo,
    timer: true,
    fontSize: layout.buttons.fontSize,
    hideText: layout.header.showHideText,
    fullScreen: layout.buttons.fullScreen,
    pause: layout.buttons.pause,
    submit: layout.buttons.submit,
  };

  // Where a slot is drawn decides the look of text and candidate details.
  const zoneOf = (slot) => (HEADER_SLOTS.includes(slot) ? 'header' : LAYOUT_POSITIONS.includes(slot) ? 'bar' : SIDE_SLOTS.includes(slot) ? 'side' : 'body');

  const text = (key, zone) => {
    const inBody = zone === 'body' || zone === 'side';
    if (key === 'title') {
      return <p key={key} className="truncate font-display font-bold leading-tight" style={{ fontSize: zone === 'header' ? `${Math.min(17, headerH * 0.8)}px` : '15px', color: inBody ? c.headerBg : undefined }}>{title}</p>;
    }
    if (key === 'examName') return <p key={key} className={`truncate text-[12px] ${inBody ? 'text-slate-600' : 'opacity-80'}`}>{examName}</p>;
    if (key === 'mainTitle') {
      return inBody
        ? <h2 key={key} className="font-display text-[18px] font-bold" style={{ color: c.headerBg }}>{mainTitle}</h2>
        : <p key={key} className="truncate font-display text-[15px] font-bold leading-tight">{mainTitle}</p>;
    }
    return <p key={key} className={`text-[12.5px] ${inBody ? 'text-slate-600' : 'opacity-80'}`}>{layout.subTitle}</p>;
  };

  const candidateNode = (zone) => {
    const lines = (
      <>
        {layout.candidate.name && candidate.name && <div><dt className="inline font-semibold">Name: </dt><dd className="inline opacity-80">{candidate.name}</dd></div>}
        {layout.candidate.rollNo && candidate.rollNo && <div><dt className="inline font-semibold">Roll No: </dt><dd className="inline break-all opacity-80">{candidate.rollNo}</dd></div>}
      </>
    );
    if (zone === 'header' || zone === 'bar') {
      return (
        <div key="candidate" aria-label="Candidate details" className="inline-flex min-w-0 items-center gap-2">
          {layout.candidate.photo &&
            <CandidatePhoto src={candidate.photo} boxCls={`${LOGO_SIZE} bg-white/20`} iconCls="h-3/4 w-3/4" />}
          <dl className="min-w-0 text-left text-[12px] leading-snug">{lines}</dl>
        </div>
      );
    }
    const side = zone === 'side';
    return (
      <aside key="candidate" aria-label="Candidate details"
        className={`border bg-white p-4 text-navy-800 ${side ? 'h-fit w-full shrink-0 text-center lg:w-[var(--cw)]' : 'flex w-full flex-wrap items-center gap-4'}`}
        style={{ borderColor: c.border, '--cw': preview ? `min(${layout.widths.candidate}px, 32%)` : `${layout.widths.candidate}px`, ...(side && preview ? { width: 'var(--cw)' } : {}) }}>
        {layout.candidate.photo &&
          <CandidatePhoto src={candidate.photo} boxCls={`${SIDE_PHOTO_SIZE} bg-slate-100 text-slate-400 ${side ? 'mx-auto mb-2' : ''}`} iconCls="h-3/5 w-3/5" />}
        <dl className={`text-left text-[clamp(12px,1vw,15px)] ${side ? 'space-y-1' : 'flex flex-wrap gap-x-6 gap-y-1'}`}>{lines}</dl>
      </aside>
    );
  };

  const item = (key, zone) => {
    switch (key) {
      case 'logo':
        return <ScreenLogo key={key} srcs={logoSrcs} text={logoText || 'LOGO'} />;
      case 'timer':
        return (
          <span key={key} className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-bold ${rounded}`} style={{ background: '#FFFFFF', color: c.headerBg, borderColor: c.border }}>
            <ClockIcon className="h-4 w-4" aria-hidden="true" /> {timeText}
          </span>
        );
      case 'fontSize':
        return (
          <span key={key} className="inline-flex items-center gap-1">
            <button type="button" aria-label="Decrease font size" onClick={() => onFontSize?.(-2)} className={`px-2.5 py-1.5 text-[12px] font-bold ${rounded}`} style={{ background: c.fontBtnBg, color: c.fontBtnText, borderColor: c.border }}>A-</button>
            <span className="w-7 text-center text-[12px] font-semibold">{fontSize}</span>
            <button type="button" aria-label="Increase font size" onClick={() => onFontSize?.(2)} className={`px-2.5 py-1.5 text-[12px] font-bold ${rounded}`} style={{ background: c.fontBtnBg, color: c.fontBtnText, borderColor: c.border }}>A+</button>
          </span>
        );
      case 'hideText':
        return (
          <button key={key} type="button" onClick={onToggleText} className={btn} style={btnStyle}>
            {showText ? <EyeOffIcon className="h-4 w-4" aria-hidden="true" /> : <EyeIcon className="h-4 w-4" aria-hidden="true" />} {showText ? 'Hide Text' : 'Show Text'}
          </button>
        );
      case 'fullScreen':
        return (
          <button key={key} type="button" onClick={onFullScreen} className={btn} style={btnStyle}>
            {isFullscreen ? <MinimizeIcon className="h-4 w-4" aria-hidden="true" /> : <MaximizeIcon className="h-4 w-4" aria-hidden="true" />} {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          </button>
        );
      case 'pause':
        return (
          <button key={key} type="button" onClick={onPause} disabled={pauseDisabled} className={btn} style={btnStyle}>
            {paused ? <PlayIcon className="h-4 w-4" aria-hidden="true" /> : <PauseIcon className="h-4 w-4" aria-hidden="true" />} {paused ? 'Resume' : 'Pause'}
          </button>
        );
      case 'submit':
        return (
          <button key={key} type="button" onClick={onSubmit} className={btn} style={{ ...btnStyle, background: c.submitBg }}>
            <SendIcon className="h-4 w-4" aria-hidden="true" /> Submit
          </button>
        );
      case 'candidate':
        return candidateNode(zone);
      default:
        return null;
    }
  };

  const keysIn = (slot) => layout.order.filter((k) => visible[k] && placement[k] === slot);

  // A slot's components, in order; neighbouring text lines stack into one column.
  const slotContent = (slot) => {
    const zone = zoneOf(slot);
    const align = zone === 'body' ? 'center' : alignOf(slot);
    const out = [];
    let column = null;
    keysIn(slot).forEach((k) => {
      if (TEXT_KEYS.includes(k)) {
        if (!column) { column = []; out.push(column); }
        column.push(text(k, zone));
      } else {
        column = null;
        out.push(item(k, zone));
      }
    });
    return out.map((n, i) => (Array.isArray(n)
      ? <div key={`col${i}`} className={`min-w-0 ${zone === 'body' ? 'w-full' : ''}`} style={{ textAlign: align }}>{n}</div>
      : n));
  };

  const row = (slots, color, style, className = '') => {
    const [l, m, r] = slots.map(slotContent);
    if (!l.length && !m.length && !r.length) return null;
    return (
      <div className={`grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2 ${className}`} style={{ color, ...style }}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">{l}</div>
        <div className="flex min-w-0 flex-wrap items-center justify-center gap-2">{m}</div>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">{r}</div>
      </div>
    );
  };

  const body = (slot, className) => {
    const nodes = slotContent(slot);
    return nodes.length ? <div className={`flex flex-wrap items-center justify-center gap-3 ${className}`}>{nodes}</div> : null;
  };

  const onKeyDown = (e) => {
    playKeyClick(layout.keyboardSound);
    textareaProps.onKeyDown?.(e);
  };

  // ─── Drag-resize (editor only) ────────────────────────────────────────────
  const beginSize = (key) => {
    const el = { header: headerRef, passage: passageRef, typing: typingRef }[key];
    const box = el.current?.getBoundingClientRect();
    start.current[key] = { w: box?.width || 0, h: box?.height || 0, cw: workRef.current?.getBoundingClientRect().width || 1 };
  };
  const dragBox = (key) => (dx, dy) => {
    const s = start.current[key];
    if (!s) return;
    const factor = sideBySide ? 1 : 2; // stacked boxes are centred, so they grow on both sides
    onResize({
      widths: { ...layout.widths, [key]: clamp(((s.w + dx * factor) / s.cw) * 100, WIDTH_LIMITS[key]) },
      heights: { ...layout.heights, [key]: clamp((s.h + dy) * 0.75, HEIGHT_LIMITS[key]) },
    });
  };
  const dragHeader = (dx, dy) => {
    const s = start.current.header;
    if (s) onResize({ heights: { ...layout.heights, header: clamp((s.h + dy) * 0.75, HEIGHT_LIMITS.header) } });
  };
  const corner = (key) => onResize &&
    <DragHandle title="Drag to change width and height" onStart={() => beginSize(key)} onDrag={dragBox(key)}
      className="-bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-white bg-primary shadow" />;

  const boxStyle = (key) => ({ width: `${layout.widths[key]}%`, ...(sideBySide ? { flex: '0 1 auto' } : {}) });

  const work = (
    <div ref={workRef} className={`inst-work flex min-w-0 flex-1 gap-3 ${sideBySide ? 'flex-row items-start' : 'flex-col items-center'}`}>
      {showText &&
        <div ref={passageRef} className="inst-box relative min-w-0" style={boxStyle('passage')}>
          <div className="inst-passage overflow-y-auto border p-4 leading-relaxed" style={{ height: `${layout.heights.passage}pt`, background: c.passageBg, borderColor: c.border, fontSize: fontSize ? `${fontSize}px` : undefined }}>
            {passage}
          </div>
          {corner('passage')}
        </div>
      }
      <div ref={typingRef} className="inst-box relative min-w-0" style={boxStyle('typing')}>
        <textarea
          {...textareaProps}
          inputMode={TYPING_INPUT_MODE}
          onKeyDown={onKeyDown}
          aria-label="Type here"
          className="inst-typing block w-full resize-none border p-4 leading-relaxed text-navy-800 outline-none"
          style={{ ...(textareaProps.style || {}), height: `${layout.heights.typing}pt`, background: c.typingBg, borderColor: c.border }} />
        {paused &&
          <div className="absolute inset-0 grid place-items-center bg-navy-900/70 text-center text-white">
            <span><PauseIcon className="mx-auto mb-1 h-7 w-7" aria-hidden="true" /> <b>Test Paused</b><br /><span className="text-[12px] opacity-80">Click Resume to continue</span></span>
          </div>
        }
        {corner('typing')}
      </div>
    </div>
  );

  const leftSide = slotContent('Left of Passage');
  const rightSide = slotContent('Right of Passage');
  const rowCls = preview ? 'flex-row' : 'flex-col lg:flex-row';

  return (
    <div className={`nd flex flex-col ${preview ? '' : 'min-h-screen'}`} style={{ background: c.bodyBg }}>
      <header ref={headerRef} className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4" style={{ minHeight: `${headerH}pt`, background: c.headerBg, color: c.headerText }}>
        {HEADER_SLOTS.map((slot, i) => (
          <div key={slot} className={`flex min-w-0 flex-wrap items-center gap-2 py-1 ${i === 1 ? 'justify-center' : i === 2 ? 'justify-end' : ''}`}>{slotContent(slot)}</div>
        ))}
        {onResize &&
          <DragHandle title="Drag to change header height" onStart={() => beginSize('header')} onDrag={dragHeader}
            className="-bottom-1 left-1/2 h-2 w-12 -translate-x-1/2 cursor-ns-resize rounded-full border border-white bg-primary" />}
      </header>
      {row(LAYOUT_POSITIONS.slice(0, 3), c.headerText, { background: c.headerBg })}

      <main className="flex-1 p-4">
        {body('Above Passage', 'mb-3')}
        {hindiBanner}
        {leftSide.length || rightSide.length
          ? <div className={`flex gap-4 ${rowCls}`}>{leftSide}{work}{rightSide}</div>
          : work}
        {body('Below Typing Box', 'mt-3')}
      </main>

      {row(LAYOUT_POSITIONS.slice(3), c.headerBg, { borderColor: c.border }, 'border-t')}
    </div>
  );
}
