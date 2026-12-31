import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterIcon, AlignJustifyIcon, AlignLeftIcon, AlignRightIcon, BoldIcon, FileTextIcon, HighlighterIcon, IndentDecreaseIcon, IndentIncreaseIcon, ItalicIcon,
  ListIcon, ListOrderedIcon, LogOutIcon, RedoIcon, RemoveFormattingIcon, SendIcon, StrikethroughIcon, SubscriptIcon, SuperscriptIcon, TimerIcon, TypeIcon, UnderlineIcon, UndoIcon,
} from 'lucide-react';
import { htmlToText, sanitizeHtml } from '../../utils/formatText';

// The student screen of a Formatting Test: the source passage above, a rich-text
// editor below. The student reproduces the words AND the formatting. The parent
// (TestEngine) owns the timer, the scoring and the submit.

const NAVY = '#0a1f44';
const COLORS = ['#000000', '#c00000', '#ff0000', '#ed7d31', '#ffc000', '#00b050', '#0070c0', '#002060', '#7030a0', '#7f7f7f'];
const FONTS = ['Times New Roman', 'Arial', 'Calibri', 'Verdana', 'Georgia', 'Courier New'];
const SIZES = [[1, '8'], [2, '10'], [3, '12'], [4, '14'], [5, '18'], [6, '24'], [7, '36']];

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Tool({ title, onRun, active, children }) {
  return (
    <button type="button" title={title} aria-label={title}
      // mouseDown (not click) with preventDefault keeps the selection inside the editor.
      onMouseDown={(e) => { e.preventDefault(); onRun(); }}
      className="grid h-7 w-7 place-items-center rounded text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      style={active ? { background: 'rgba(255,255,255,0.2)' } : undefined}>
      {children}
    </button>
  );
}
const Sep = () => <span className="mx-1 h-5 w-px bg-white/20" aria-hidden="true" />;

function ColorMenu({ title, icon, current, onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <button type="button" title={title} aria-label={title} aria-expanded={open}
        onMouseDown={(e) => { e.preventDefault(); setOpen((o) => !o); }}
        className="grid h-7 w-8 place-items-center rounded text-white/80 hover:bg-white/15 hover:text-white">
        <span className="flex flex-col items-center leading-none">{icon}<span className="mt-0.5 block h-[3px] w-4 rounded" style={{ background: current || '#fff' }} /></span>
      </button>
      {open &&
        <div className="absolute bottom-full left-0 z-20 mb-1 grid grid-cols-5 gap-1 rounded-md border border-slate-300 bg-white p-2 shadow-lg" role="menu">
          {COLORS.map((c) => (
            <button key={c} type="button" role="menuitem" aria-label={`${title} ${c}`} onMouseDown={(e) => { e.preventDefault(); onPick(c); setOpen(false); }}
              className="h-5 w-5 rounded border border-slate-300" style={{ background: c }} />
          ))}
          <button type="button" role="menuitem" onMouseDown={(e) => { e.preventDefault(); onPick(''); setOpen(false); }}
            className="col-span-5 mt-1 rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700">None</button>
        </div>}
    </span>
  );
}

export default function FormatTestScreen({
  title, timeLeft, started, totalWords, passageHtml, editorRef, passageFontSize = 14, onChange, onSubmit, onExit, fontFamily,
}) {
  const [counts, setCounts] = useState({ words: 0, chars: 0 });
  const [textColor, setTextColor] = useState('');
  const [hiColor, setHiColor] = useState('');
  const safePassage = useMemo(() => sanitizeHtml(passageHtml), [passageHtml]);
  const localRef = useRef(null);
  const ref = editorRef || localRef;

  useEffect(() => {
    // Word's own look: inline styles rather than <font> tags.
    try { document.execCommand('styleWithCSS', false, true); } catch { /* old engines */ }
  }, []);

  const run = (cmd, value) => { ref.current?.focus(); document.execCommand(cmd, false, value ?? null); sync(); };
  function sync() {
    const html = ref.current?.innerHTML || '';
    const text = htmlToText(html);
    const next = { words: text.split(/\s+/).filter(Boolean).length, chars: text.length };
    setCounts(next);
    onChange?.({ text, html, ...next });
  }
  const state = (cmd) => { try { return document.queryCommandState(cmd); } catch { return false; } };
  const [, force] = useState(0);
  const refresh = () => force((n) => n + 1);

  return (
    <div className="flex min-h-screen flex-col bg-slate-100" style={{ color: NAVY }}>
      <header className="nd flex items-center gap-4 px-4 py-2.5 text-white" style={{ background: NAVY }}>
        <span className="text-[13px] font-bold">{title}</span>
        <span className="mx-auto flex items-center gap-3 text-[13px]">
          <span className="flex items-center gap-1.5 font-bold" style={{ color: timeLeft < 60 ? '#fca5a5' : '#4ade80' }}><TimerIcon className="h-4 w-4" aria-hidden="true" />{fmt(timeLeft)}</span>
          <span className="text-white/70">Words: <b className="text-white">{counts.words}</b> / {totalWords}</span>
        </span>
        <button type="button" onClick={onExit} className="flex items-center gap-1.5 rounded border border-white/30 px-3 py-1 text-[12px] font-semibold hover:bg-white/10"><LogOutIcon className="h-3.5 w-3.5" aria-hidden="true" />Exit</button>
      </header>

      <div className="flex items-center gap-1.5 border-b border-sky-200 bg-sky-50 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-sky-800">
        <FileTextIcon className="h-3.5 w-3.5" aria-hidden="true" /> Source passage — reproduce with exact formatting
      </div>
      <div className="max-h-[38vh] min-h-[120px] resize-y overflow-y-auto border-b border-slate-300 bg-[#fdfcf9] px-6 py-4 leading-relaxed"
        style={{ fontFamily: fontFamily || "'Times New Roman', serif", fontSize: passageFontSize }}
        aria-label="Source passage" dangerouslySetInnerHTML={{ __html: safePassage }} />

      <div className="nd flex flex-wrap items-center gap-0.5 px-3 py-1.5 text-white" style={{ background: NAVY }} role="toolbar" aria-label="Formatting">
        <select aria-label="Font" defaultValue="Times New Roman" onChange={(e) => run('fontName', e.target.value)} className="h-7 rounded border border-white/30 bg-transparent px-1 text-[12px]">
          {FONTS.map((f) => <option key={f} value={f} className="text-black">{f}</option>)}
        </select>
        <select aria-label="Font size" defaultValue="3" onChange={(e) => run('fontSize', e.target.value)} className="ml-1 h-7 rounded border border-white/30 bg-transparent px-1 text-[12px]">
          {SIZES.map(([v, l]) => <option key={v} value={v} className="text-black">{l}</option>)}
        </select>
        <Sep />
        <Tool title="Bold (Ctrl+B)" active={state('bold')} onRun={() => run('bold')}><BoldIcon className="h-4 w-4" /></Tool>
        <Tool title="Italic (Ctrl+I)" active={state('italic')} onRun={() => run('italic')}><ItalicIcon className="h-4 w-4" /></Tool>
        <Tool title="Underline (Ctrl+U)" active={state('underline')} onRun={() => run('underline')}><UnderlineIcon className="h-4 w-4" /></Tool>
        <Tool title="Strikethrough" active={state('strikeThrough')} onRun={() => run('strikeThrough')}><StrikethroughIcon className="h-4 w-4" /></Tool>
        <Tool title="Superscript" active={state('superscript')} onRun={() => run('superscript')}><SuperscriptIcon className="h-4 w-4" /></Tool>
        <Tool title="Subscript" active={state('subscript')} onRun={() => run('subscript')}><SubscriptIcon className="h-4 w-4" /></Tool>
        <Sep />
        <Tool title="Bulleted list" onRun={() => run('insertUnorderedList')}><ListIcon className="h-4 w-4" /></Tool>
        <Tool title="Numbered list" onRun={() => run('insertOrderedList')}><ListOrderedIcon className="h-4 w-4" /></Tool>
        <Sep />
        <Tool title="Align left" active={state('justifyLeft')} onRun={() => run('justifyLeft')}><AlignLeftIcon className="h-4 w-4" /></Tool>
        <Tool title="Align centre" active={state('justifyCenter')} onRun={() => run('justifyCenter')}><AlignCenterIcon className="h-4 w-4" /></Tool>
        <Tool title="Align right" active={state('justifyRight')} onRun={() => run('justifyRight')}><AlignRightIcon className="h-4 w-4" /></Tool>
        <Tool title="Justify" active={state('justifyFull')} onRun={() => run('justifyFull')}><AlignJustifyIcon className="h-4 w-4" /></Tool>
        <Tool title="Decrease indent" onRun={() => run('outdent')}><IndentDecreaseIcon className="h-4 w-4" /></Tool>
        <Tool title="Increase indent" onRun={() => run('indent')}><IndentIncreaseIcon className="h-4 w-4" /></Tool>
        <Sep />
        <ColorMenu title="Text colour" icon={<TypeIcon className="h-3.5 w-3.5" />} current={textColor}
          onPick={(c) => { setTextColor(c); run('foreColor', c || '#000000'); }} />
        <ColorMenu title="Highlight colour" icon={<HighlighterIcon className="h-3.5 w-3.5" />} current={hiColor}
          onPick={(c) => { setHiColor(c); run('hiliteColor', c || 'transparent'); }} />
        <Sep />
        <Tool title="Undo (Ctrl+Z)" onRun={() => run('undo')}><UndoIcon className="h-4 w-4" /></Tool>
        <Tool title="Redo (Ctrl+Y)" onRun={() => run('redo')}><RedoIcon className="h-4 w-4" /></Tool>
        <Tool title="Clear formatting" onRun={() => run('removeFormat')}><RemoveFormattingIcon className="h-4 w-4" /></Tool>
      </div>

      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Type here with the same formatting"
        spellCheck={false}
        onInput={sync}
        onKeyUp={refresh}
        onMouseUp={refresh}
        // Plain text only: formatting must be applied with the toolbar, not pasted in.
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
        onDrop={(e) => e.preventDefault()}
        className="min-h-[220px] flex-1 overflow-y-auto bg-white px-6 py-4 leading-relaxed outline-none"
        style={{ fontFamily: fontFamily || "'Times New Roman', serif", fontSize: 18 }}
      />

      <footer className="nd flex items-center gap-4 py-2 pl-4 pr-20 text-[11px] text-white" style={{ background: NAVY }}>
        <span>Words: <b>{counts.words}</b></span>
        <span>Chars: <b>{counts.chars}</b></span>
        {!started && <span className="text-white/60">The timer starts when you begin typing.</span>}
        <button type="button" onClick={onSubmit} className="ml-auto flex items-center gap-1.5 rounded px-4 py-1.5 text-[12px] font-bold text-white" style={{ background: '#0ea5e9' }}>
          <SendIcon className="h-3.5 w-3.5" aria-hidden="true" /> Submit Test
        </button>
      </footer>
    </div>
  );
}
