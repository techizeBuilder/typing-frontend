import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2Icon, EyeIcon, InfoIcon, LayoutListIcon, MonitorIcon, PencilIcon, PlusIcon, RotateCcwIcon, SaveIcon, Trash2Icon, Volume2Icon, XIcon,
} from 'lucide-react';
import { examService, settingService } from '../../services/api';
import { PageHeading } from '../../ui/PageHeading';
import { LoadingState } from '../../features/exams/ExamUI';
import { getExamFontGroups, screenLabel, setExamScreen } from '../../features/exams/adminExamData';
import {
  CANDIDATE_POSITIONS, DEFAULT_LAYOUT, DEFAULT_LAYOUT_ID, HEIGHT_LIMITS, LAYOUT_POSITIONS, layoutIdOf, mergeLayout, newLayoutId, parseLayouts,
  playKeyClick, screenTypeFor, serializeLayouts, setLayoutSettings,
} from '../../features/screenLayout/screenLayout';
import { FullScreenPreview, LayoutThumb, SampleScreen } from '../../features/screenLayout/LayoutPreview';

const card = 'rounded-xl border border-slate-200 bg-white p-4 shadow-card';
const labelCls = 'mb-1.5 block text-[11.5px] font-semibold text-navy-800';
const inputCls = 'w-full rounded-md border border-slate-300 px-3 py-2 text-[12px] outline-none focus:border-primary';
const PAGE_SIZE = 10;

const HEADER_OPTIONS = [['examName', 'Exam Name'], ['mainTitle', 'Exam Title'], ['instruction', 'Instruction (sub title)'], ['logo', 'Logo'], ['showHideText', 'Show / Hide Text Option']];
const BUTTON_OPTIONS = [['fontSize', 'Font Size Buttons (A- / A+)'], ['fullScreen', 'Full Screen'], ['pause', 'Pause / Resume'], ['submit', 'Submit Button']];
const CANDIDATE_OPTIONS = [['photo', 'Candidate Photo'], ['name', 'Name'], ['rollNo', 'Roll No.']];
const COLOR_LABELS = [
  ['headerBg', 'Header BG'], ['headerText', 'Header Text'], ['bodyBg', 'Body BG'], ['passageBg', 'Passage BG'],
  ['typingBg', 'Typing BG'], ['buttonBg', 'Button BG'], ['buttonText', 'Button Text'], ['border', 'Border Color'],
  ['submitBg', 'Submit Button'], ['fontBtnBg', 'A- / A+ Button BG'], ['fontBtnText', 'A- / A+ Button Text'],
];
const CANDIDATE_POSITION_LABELS = { Right: 'Right of passage', Left: 'Left of passage', Top: 'Above passage', Bottom: 'Below typing box' };

const errorMessage = (err, fallback) => {
  const msg = err?.response?.data?.message || err?.message || fallback;
  return Array.isArray(msg) ? msg.join(', ') : msg;
};
const fmtDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).replace(',', '').toUpperCase();
};
const clone = (v) => JSON.parse(JSON.stringify(v));
const isTypingExam = (e) => getExamFontGroups(e).some((g) => !g.includes('Steno'));

function Checks({ options, values, onChange }) {
  return (
    <ul className="space-y-2">
      {options.map(([key, label]) => (
        <li key={key}>
          <label className="flex items-center gap-2 text-[12px] text-slate-700">
            <input type="checkbox" checked={values[key]} onChange={(e) => onChange({ ...values, [key]: e.target.checked })} className="h-3.5 w-3.5 accent-primary" />
            {label}
          </label>
        </li>
      ))}
    </ul>
  );
}

function PositionPicker({ value, onChange, label }) {
  return (
    <div>
      <p className={labelCls}>{label}</p>
      <ul className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={label}>
        {LAYOUT_POSITIONS.map((p) => {
          const active = p === value;
          return (
            <li key={p}>
              <button type="button" role="radio" aria-checked={active} onClick={() => onChange(p)} title={p}
                className={`relative w-full rounded-md border p-1.5 transition-colors duration-150 ${active ? 'border-primary bg-primary-50' : 'border-slate-200 hover:border-primary'}`}>
                <span className="block h-9 rounded-sm border border-slate-200 bg-white p-1">
                  <span className={`block h-2 w-7 rounded-sm bg-primary/60 ${p.includes('Bottom') ? 'mt-[18px]' : ''} ${p.startsWith('Center') ? 'mx-auto' : p.startsWith('Right') ? 'ml-auto' : ''}`} />
                </span>
                <span className="mt-1 block text-[10px] text-slate-600">{p}</span>
                {active && <CheckCircle2Icon className="absolute -right-1.5 -top-1.5 h-4 w-4 fill-primary text-white" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Candidate details box: right / left of the passage, or above / below it.
function CandidatePositionPicker({ value, onChange }) {
  return (
    <div>
      <p className={labelCls}>Candidate Details Position</p>
      <ul className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Candidate Details Position">
        {CANDIDATE_POSITIONS.map((p) => {
          const active = p === value;
          const box = <span className="block h-full rounded-[2px] bg-primary/60" />;
          const text = <span className="block h-full flex-1 rounded-[2px] bg-slate-200" />;
          return (
            <li key={p}>
              <button type="button" role="radio" aria-checked={active} onClick={() => onChange(p)}
                className={`relative w-full rounded-md border p-1.5 transition-colors duration-150 ${active ? 'border-primary bg-primary-50' : 'border-slate-200 hover:border-primary'}`}>
                <span className={`flex h-9 gap-1 rounded-sm border border-slate-200 bg-white p-1 ${p === 'Top' || p === 'Bottom' ? 'flex-col' : ''}`}>
                  {p === 'Left' && <span className="w-3">{box}</span>}
                  {p === 'Top' && <span className="h-1.5">{box}</span>}
                  {text}
                  {p === 'Right' && <span className="w-3">{box}</span>}
                  {p === 'Bottom' && <span className="h-1.5">{box}</span>}
                </span>
                <span className="mt-1 block text-[10px] text-slate-600">{CANDIDATE_POSITION_LABELS[p]}</span>
                {active && <CheckCircle2Icon className="absolute -right-1.5 -top-1.5 h-4 w-4 fill-primary text-white" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Typing exams using this layout, and a quick way to switch another exam to it.
function LayoutExams({ entry, exams, onChanged, layouts }) {
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const typing = (exams || []).filter(isTypingExam);
  const using = typing.filter((e) => layoutIdOf(e.screen_type) === entry.id);
  const others = typing.filter((e) => layoutIdOf(e.screen_type) !== entry.id);
  const apply = async () => {
    const exam = others.find((e) => e.id === pick);
    if (!exam) return;
    setBusy(true); setMsg('');
    try { await setExamScreen(exam, screenTypeFor(entry.id)); setPick(''); await onChanged(); setMsg(`${exam.name} now uses this layout.`); }
    catch (err) { setMsg(errorMessage(err, 'Could not update the exam.')); }
    finally { setBusy(false); }
  };
  return (
    <section className={`${card} mb-4`}>
      <h3 className="text-[12.5px] font-bold text-navy-800">Where this layout appears</h3>
      <p className="mb-2.5 text-[11.5px] text-slate-500">Students see it on the typing screen of every exam whose Screen Layout is “{entry.name} (Custom Layout)”. Choose it here, or in Add / Edit Exam → Screen Layout.</p>
      {exams && (using.length
        ? <ul className="mb-3 flex flex-wrap gap-2">{using.map((e) => <li key={e.id}><Link to={`/admin/exams/${e.id}/edit`} className="rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-semibold text-emerald-700 hover:underline">{e.name}</Link></li>)}</ul>
        : <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-[12px] text-amber-800">No exam uses this layout yet, so students do not see it anywhere.</p>)}
      {entry.active ?
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Exam to use this layout" value={pick} onChange={(e) => setPick(e.target.value)} className={`${inputCls} max-w-[340px]`}>
            <option value="">Use this layout in another exam…</option>
            {others.map((e) => <option key={e.id} value={e.id}>{e.name} (now {screenLabel(e.screen_type, layouts)})</option>)}
          </select>
          <button type="button" onClick={apply} disabled={!pick || busy} className="rounded-md bg-primary px-4 py-2 text-[12px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">{busy ? 'Applying…' : 'Apply'}</button>
          {msg && <span role="status" className="text-[12px] text-slate-600">{msg}</span>}
        </div>
        : <p className="text-[12px] text-slate-500">This layout is inactive, so it can’t be chosen for more exams. Set it Active to use it.</p>}
    </section>
  );
}

// Add / edit one layout.
function LayoutEditor({ initial, isNew, branding, exams, layouts, onReloadExams, onSave, onCancel, saving }) {
  const [entry, setEntry] = useState(initial);
  const [preview, setPreview] = useState(false);
  const layout = entry.layout;
  const set = (patch) => setEntry((e) => ({ ...e, layout: { ...e.layout, ...patch } }));
  const fingerprint = (e) => JSON.stringify([e.name, e.description, e.active, e.layout]);
  const dirty = isNew || fingerprint(entry) !== fingerprint(initial);

  const save = (andPreview) => onSave(entry, () => { if (andPreview) setPreview(true); });

  return (
    <div className="mb-6">
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {[
            ['topHeaderTitle', '1. Top Header Title', 'Shown in the top header. Empty = your institute name.', branding.name || 'Typing Examination', 100],
            ['mainTitle', '2. Main Title', 'Shown above the passage. Empty = the exam name.', 'SSC Typing Examination', 120],
            ['subTitle', '3. Sub Title', 'Instruction shown under the main title.', '', 200],
          ].map(([key, title, help, placeholder, max]) => (
            <section key={key} className={card}>
              <label className="block">
                <span className="mb-1 block text-[12px] font-bold text-navy-800">{title}</span>
                <span className="mb-2 block text-[11px] text-slate-500">{help}</span>
                <input type="text" maxLength={max} value={layout[key]} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} className={inputCls} />
              </label>
            </section>
          ))}
        </div>

        <section className={`${card} border-primary/30`} aria-label="Save layout">
          <h3 className="mb-2.5 text-[12.5px] font-bold uppercase tracking-wide text-navy-800">{isNew ? 'New Layout' : 'Save Layout'}</h3>
          <label className="mb-2.5 block">
            <span className={labelCls}>Layout Name <span className="text-danger">*</span></span>
            <input type="text" maxLength={80} value={entry.name} onChange={(e) => setEntry({ ...entry, name: e.target.value })} placeholder="e.g. Default Layout 2026" className={inputCls} />
          </label>
          <label className="mb-2.5 block">
            <span className={labelCls}>Type / Description</span>
            <input type="text" maxLength={200} value={entry.description} onChange={(e) => setEntry({ ...entry, description: e.target.value })} placeholder="e.g. Logo on left, timer on right" className={inputCls} />
          </label>
          <fieldset className="mb-3">
            <legend className={labelCls}>Status</legend>
            <div className="flex gap-4">
              {[[true, 'Active'], [false, 'Inactive']].map(([v, t]) => (
                <label key={t} className="flex items-center gap-1.5 text-[12px] text-slate-700">
                  <input type="radio" name="layoutStatus" checked={entry.active === v} onChange={() => setEntry({ ...entry, active: v })} className="h-3.5 w-3.5 accent-primary" /> {t}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => save(false)} disabled={saving || !dirty}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
              <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" /> {saving ? 'Saving…' : 'Save Layout'}
            </button>
            <button type="button" onClick={() => save(true)} disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              <EyeIcon className="h-3.5 w-3.5" aria-hidden="true" /> Save &amp; Preview
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => setEntry({ ...entry, layout: clone(DEFAULT_LAYOUT) })}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-[12px] font-medium text-danger hover:bg-rose-50">
              <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Reset Layout
            </button>
            <button type="button" onClick={() => setPreview(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-medium text-navy-800 hover:bg-slate-50">
              <MonitorIcon className="h-3.5 w-3.5" aria-hidden="true" /> Full Screen Preview
            </button>
            <button type="button" onClick={onCancel} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-50">
              <XIcon className="h-3.5 w-3.5" aria-hidden="true" /> Close
            </button>
          </div>
        </section>
      </div>

      {!isNew && <LayoutExams entry={entry} exams={exams} onChanged={onReloadExams} layouts={layouts} />}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="space-y-4">
          <section className={card}>
            <h3 className="mb-2.5 text-[12.5px] font-bold text-navy-800">Header Content</h3>
            <Checks options={HEADER_OPTIONS} values={layout.header} onChange={(header) => set({ header })} />
          </section>
          <section className={card}>
            <PositionPicker label="Timer Position" value={layout.timerPosition} onChange={(timerPosition) => set({ timerPosition })} />
          </section>
          <section className={card}>
            <p className={labelCls}>Buttons (Show / Hide)</p>
            <Checks options={BUTTON_OPTIONS} values={layout.buttons} onChange={(buttons) => set({ buttons })} />
            <div className="mt-3">
              <PositionPicker label="Button Position (Alignment)" value={layout.buttonPosition} onChange={(buttonPosition) => set({ buttonPosition })} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block">
                <span className={labelCls}>Button Style</span>
                <select value={layout.buttonStyle} onChange={(e) => set({ buttonStyle: e.target.value })} className={inputCls}>
                  <option>Modern</option><option>Classic</option>
                </select>
              </label>
              <label className="block">
                <span className={labelCls}>Keyboard Sound</span>
                <span className="flex gap-1.5">
                  <select value={layout.keyboardSound} onChange={(e) => set({ keyboardSound: e.target.value })} className={inputCls}>
                    <option>Off</option><option>Click 1</option><option>Click 2</option>
                  </select>
                  <button type="button" aria-label="Play keyboard sound" disabled={layout.keyboardSound === 'Off'} onClick={() => playKeyClick(layout.keyboardSound)}
                    className="grid w-9 shrink-0 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-40">
                    <Volume2Icon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </span>
              </label>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className={card}>
            <h3 className="mb-2.5 text-[12.5px] font-bold text-navy-800">Candidate Details</h3>
            <Checks options={CANDIDATE_OPTIONS} values={layout.candidate} onChange={(candidate) => set({ candidate })} />
            <div className="mt-3">
              <CandidatePositionPicker value={layout.candidatePosition} onChange={(candidatePosition) => set({ candidatePosition })} />
            </div>
          </section>
          <section className={card}>
            <h3 className="mb-2.5 text-[12.5px] font-bold text-navy-800">Panel Heights <span className="font-normal text-slate-500">(10pt to 250pt)</span></h3>
            {[['header', 'Header Height'], ['passage', 'Passage Height'], ['typing', 'Typing Box Height']].map(([key, label], i) => (
              <label key={key} className="mb-3 block">
                <span className={labelCls}>{i + 1}. {label}</span>
                <span className="flex items-center gap-2">
                  <input type="range" min={HEIGHT_LIMITS[key][0]} max={HEIGHT_LIMITS[key][1]} value={layout.heights[key]} aria-label={label}
                    onChange={(e) => set({ heights: { ...layout.heights, [key]: Number(e.target.value) } })} className="flex-1 accent-primary" />
                  <input type="number" min={HEIGHT_LIMITS[key][0]} max={HEIGHT_LIMITS[key][1]} key={layout.heights[key]} defaultValue={layout.heights[key]} aria-label={`${label} in points`}
                    onBlur={(e) => { const n = Math.round(Number(e.target.value)); const v = Number.isFinite(n) && e.target.value !== '' ? Math.max(HEIGHT_LIMITS[key][0], Math.min(HEIGHT_LIMITS[key][1], n)) : layout.heights[key]; e.target.value = v; if (v !== layout.heights[key]) set({ heights: { ...layout.heights, [key]: v } }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    className="w-[64px] rounded-md border border-slate-300 px-2 py-1 text-right text-[12px] font-semibold text-navy-800" />
                  <span className="text-[12px] text-slate-500">pt</span>
                </span>
              </label>
            ))}
          </section>
          <section className={card}>
            <h3 className="mb-2.5 text-[12.5px] font-bold text-navy-800">Colours</h3>
            <ul className="grid grid-cols-2 gap-2.5">
              {COLOR_LABELS.map(([key, label]) => (
                <li key={key}>
                  <label className="flex items-center gap-2 text-[11.5px] text-slate-700">
                    <input type="color" value={layout.colors[key]} aria-label={label}
                      onChange={(e) => set({ colors: { ...layout.colors, [key]: e.target.value.toUpperCase() } })}
                      className="h-7 w-9 shrink-0 cursor-pointer rounded border border-slate-300 bg-white p-0.5" />
                    <span className="min-w-0"><span className="block truncate font-medium">{label}</span><span className="block text-[10.5px] text-slate-400">{layout.colors[key]}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className={`${card} min-w-0`}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[12.5px] font-bold text-navy-800">
              <EyeIcon className="h-4 w-4 text-primary" aria-hidden="true" /> LIVE PREVIEW
            </h3>
            <button type="button" onClick={() => setPreview(true)} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11.5px] font-medium text-navy-800 hover:bg-slate-50">
              <MonitorIcon className="h-3.5 w-3.5" aria-hidden="true" /> Full Screen
            </button>
          </div>
          <p className="mb-3 text-[11px] text-slate-500">This is how students will see the exam screen. Buttons here only change the preview.</p>
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <SampleScreen layout={layout} branding={branding} />
          </div>
          <p className="mt-3 flex items-start gap-2 rounded-md bg-primary-50 p-2.5 text-[11px] text-primary-700">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Only the look changes. Timer, backspace rules, highlighting and result calculation come from each exam&apos;s own settings, exactly as on Screens 1–6.
          </p>
        </section>
      </div>
      {preview && <FullScreenPreview entry={entry} branding={branding} onClose={() => setPreview(false)} />}
    </div>
  );
}

export default function AdminScreenLayout() {
  const [layouts, setLayouts] = useState(null);
  const [settings, setSettings] = useState({});
  const [exams, setExams] = useState(null);
  const [editing, setEditing] = useState(null); // { entry, isNew }
  const [previewing, setPreviewing] = useState(null);
  const [status, setStatus] = useState({ kind: '', text: '' });
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const editorRef = useRef(null);

  const branding = { name: settings.institute_name || '', logoUrl: settings.institute_logo_url || '' };
  const loadExams = () => examService.getExams().then((d) => setExams(Array.isArray(d) ? d : [])).catch(() => setExams([]));
  useEffect(() => {
    settingService.getAll()
      .then((all) => { setSettings(all || {}); setLayouts(parseLayouts(all?.screen_layouts, all?.screen_layout)); })
      .catch((err) => { setLayouts(parseLayouts('', '')); setStatus({ kind: 'error', text: errorMessage(err, 'Could not load the saved layouts.') }); });
    loadExams();
  }, []);

  const usage = useMemo(() => {
    const m = {};
    (exams || []).filter(isTypingExam).forEach((e) => { const id = layoutIdOf(e.screen_type); if (id) (m[id] = m[id] || []).push(e); });
    return m;
  }, [exams]);

  if (!layouts) return <div className="nd"><LoadingState>Loading screen layouts…</LoadingState></div>;

  const pages = Math.max(1, Math.ceil(layouts.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = layouts.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const open = (entry, isNew = false) => {
    setEditing({ entry: clone(entry), isNew });
    setStatus({ kind: '', text: '' });
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  const addNew = () => open({ id: newLayoutId(), name: '', description: '', active: true, created_at: null, updated_at: null, layout: mergeLayout('') }, true);

  // Saves the whole list; the default layout is mirrored to the older single key.
  const persist = async (next, message) => {
    const res = await settingService.update('screen_layouts', serializeLayouts(next));
    const saved = parseLayouts(res.value, '');
    const def = saved.find((l) => l.id === DEFAULT_LAYOUT_ID);
    const prevDef = layouts.find((l) => l.id === DEFAULT_LAYOUT_ID);
    let legacy = settings.screen_layout;
    if (def && JSON.stringify(def.layout) !== JSON.stringify(prevDef?.layout)) {
      legacy = (await settingService.update('screen_layout', JSON.stringify(def.layout)).catch(() => ({ value: legacy }))).value;
    }
    const nextSettings = { ...settings, screen_layouts: res.value, screen_layout: legacy };
    setSettings(nextSettings);
    setLayouts(saved);
    setLayoutSettings(nextSettings);
    setStatus({ kind: 'ok', text: message });
    return saved;
  };

  const saveEntry = async (entry, after) => {
    const name = entry.name.trim();
    if (!name) { setStatus({ kind: 'error', text: 'Enter a Layout Name.' }); return; }
    if (layouts.some((l) => l.id !== entry.id && l.name.trim().toLowerCase() === name.toLowerCase())) { setStatus({ kind: 'error', text: `A layout named "${name}" already exists.` }); return; }
    const inUse = (usage[entry.id] || []).length;
    if (!entry.active && inUse && !window.confirm(`${inUse} exam(s) use this layout. Inactive layouts keep working for those exams but can't be chosen for new ones. Continue?`)) return;
    setSaving(true); setStatus({ kind: '', text: '' });
    const now = new Date().toISOString();
    const clean = { ...entry, name, description: entry.description.trim(), updated_at: now, created_at: entry.created_at || now };
    const exists = layouts.some((l) => l.id === entry.id);
    const next = exists ? layouts.map((l) => (l.id === entry.id ? clean : l)) : [...layouts, clean];
    try {
      const saved = await persist(next, exists ? `Layout "${name}" saved.` : `Layout "${name}" added. Choose it for an exam in Add / Edit Exam → Screen Layout.`);
      const fresh = saved.find((l) => l.id === entry.id);
      if (fresh) setEditing({ entry: clone(fresh), isNew: false });
      after?.();
    } catch (err) {
      setStatus({ kind: 'error', text: errorMessage(err, 'Could not save the layout.') });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (entry) => {
    if (entry.id === DEFAULT_LAYOUT_ID) return;
    const inUse = usage[entry.id] || [];
    if (inUse.length) {
      setStatus({ kind: 'error', text: `"${entry.name}" is used by ${inUse.map((e) => e.name).join(', ')}. Choose another Screen Layout for ${inUse.length > 1 ? 'those exams' : 'that exam'} first.` });
      return;
    }
    if (!window.confirm(`Delete the layout "${entry.name}"?`)) return;
    try {
      await persist(layouts.filter((l) => l.id !== entry.id), `Layout "${entry.name}" deleted.`);
      if (editing?.entry.id === entry.id) setEditing(null);
    } catch (err) {
      setStatus({ kind: 'error', text: errorMessage(err, 'Could not delete the layout.') });
    }
  };

  return (
    <div className="nd">
      <PageHeading
        icon={<MonitorIcon className="h-5 w-5" aria-hidden="true" />}
        title="Screen Layout Settings"
        subtitle="Design exam screens. Every layout here appears in Add / Edit Exam → Screen Layout, next to Screens 1–6."
        actions={
          <button type="button" onClick={addNew} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-[12px] font-semibold text-white hover:bg-primary-700">
            <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Add New Layout
          </button>
        } />

      {status.text &&
        <p role={status.kind === 'error' ? 'alert' : 'status'} className={`mb-4 rounded-lg border px-3 py-2 text-[12.5px] ${status.kind === 'error' ? 'border-rose-200 bg-rose-50 text-danger' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>{status.text}</p>
      }

      <div ref={editorRef} className="scroll-mt-4">
        {editing &&
          <>
            <h2 className="mb-3 flex items-center gap-2 font-display text-[15px] font-bold text-navy-800">
              <PencilIcon className="h-4 w-4 text-primary" aria-hidden="true" /> {editing.isNew ? 'Add New Layout' : `Edit Layout: ${editing.entry.name}`}
            </h2>
            <LayoutEditor
              key={editing.entry.id}
              initial={editing.entry}
              isNew={editing.isNew}
              branding={branding}
              exams={exams}
              layouts={layouts}
              onReloadExams={loadExams}
              onSave={saveEntry}
              onCancel={() => setEditing(null)}
              saving={saving} />
          </>}
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card" aria-label="Screen Layout List">
        <div className="flex items-center justify-between gap-3 bg-primary px-4 py-3 text-white">
          <h2 className="flex items-center gap-2 text-[14px] font-bold"><LayoutListIcon className="h-4 w-4" aria-hidden="true" /> Screen Layout List</h2>
          <button type="button" onClick={addNew} className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/25">
            <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Add New Layout
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[12px]">
            <thead className="bg-slate-50 text-[11.5px] font-semibold text-slate-600">
              <tr>{['#', 'Layout Name', 'Type / Description', 'Preview', 'Used In', 'Status', 'Created On', 'Action'].map((h) => <th key={h} scope="col" className="px-3 py-2.5">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((l, i) => {
                const used = usage[l.id] || [];
                return (
                  <tr key={l.id} className={editing?.entry.id === l.id ? 'bg-primary-50/50' : 'hover:bg-slate-50/70'}>
                    <td className="px-3 py-2.5 text-slate-500">{(current - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="px-3 py-2.5 font-semibold text-navy-800">{l.name}{l.id === DEFAULT_LAYOUT_ID && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-[1px] text-[10px] font-medium text-slate-500">Default</span>}</td>
                    <td className="px-3 py-2.5 text-slate-600">{l.description || '—'}</td>
                    <td className="px-3 py-2"><button type="button" onClick={() => setPreviewing(l)} aria-label={`Preview ${l.name}`} title="Full screen preview" className="block rounded hover:ring-2 hover:ring-primary/40"><LayoutThumb layout={l.layout} branding={branding} /></button></td>
                    <td className="px-3 py-2.5 text-slate-600">{exams === null ? '…' : used.length ? <span title={used.map((e) => e.name).join(', ')}>{used.length} exam{used.length > 1 ? 's' : ''}</span> : '—'}</td>
                    <td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-[3px] text-[10.5px] font-semibold ${l.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{l.active ? 'Active' : 'Inactive'}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{fmtDate(l.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => open(l)} aria-label={`Edit ${l.name}`} className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-primary-700"><PencilIcon className="h-3 w-3" aria-hidden="true" /> Edit</button>
                        <button type="button" onClick={() => setPreviewing(l)} aria-label={`Preview ${l.name}`} className="inline-flex items-center gap-1 rounded bg-violet-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-violet-700"><EyeIcon className="h-3 w-3" aria-hidden="true" /> Preview</button>
                        <button type="button" onClick={() => remove(l)} disabled={l.id === DEFAULT_LAYOUT_ID} aria-label={`Delete ${l.name}`}
                          title={l.id === DEFAULT_LAYOUT_ID ? 'The default layout is used by exams set to “Screen 7” and can’t be deleted.' : used.length ? 'Used by exams — change their Screen Layout first.' : 'Delete'}
                          className="inline-flex items-center gap-1 rounded bg-rose-500 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-rose-600 disabled:opacity-40"><Trash2Icon className="h-3 w-3" aria-hidden="true" /> Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-[12px] text-slate-500">
          <span>Showing {(current - 1) * PAGE_SIZE + 1} to {(current - 1) * PAGE_SIZE + rows.length} of {layouts.length} entries</span>
          {pages > 1 &&
            <div className="flex gap-1">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" onClick={() => setPage(n)} aria-current={n === current ? 'page' : undefined}
                  className={`h-7 min-w-7 rounded px-2 text-[12px] font-semibold ${n === current ? 'bg-primary text-white' : 'border border-slate-300 text-slate-600 hover:bg-slate-50'}`}>{n}</button>
              ))}
            </div>}
        </div>
      </section>

      {previewing && <FullScreenPreview entry={previewing} branding={branding} onClose={() => setPreviewing(null)} />}
    </div>
  );
}
