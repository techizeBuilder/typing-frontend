import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenIcon, CalendarDaysIcon, CrownIcon, FileTextIcon, InfoIcon, KeyboardIcon, LayersIcon, PencilIcon, SearchIcon, Trash2Icon, UploadCloudIcon, UploadIcon, XIcon,
} from 'lucide-react';
import { magazineService } from '../../services/api';
import { PageHeading } from '../../ui/PageHeading';
import { StatCard } from '../../ui/StatCard';
import { LoadingState } from '../../features/exams/ExamUI';

// Steno PDFs go into a collection; typing PDFs have their own folder.
const MAGAZINE_COLLECTIONS = [['kc', 'KC Magazines'], ['progressive', 'Progressive Magazines'], ['legal', 'Legal Magazines']];
const COLLECTION_LABEL = { kc: 'KC Magazines', progressive: 'Progressive Magazines', legal: 'Legal Magazines', typing: 'Typing PDFs' };
const HINDI_FONTS = ['Kruti Dev', 'Mangal', 'Remington (GAIL)'];
const PDF_LIMIT = 50 * 1024 * 1024;
const card = 'rounded-xl border border-slate-200 bg-white p-4 shadow-card';
const labelCls = 'mb-1.5 block text-[12px] font-bold text-navy-800';
const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[12.5px] outline-none focus:border-primary';
const fmtSize = (b) => (!b ? '—' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const errorMessage = (err, fallback) => {
  const msg = err?.response?.data?.message || err?.message || fallback;
  return Array.isArray(msg) ? msg.join(', ') : msg;
};
// Today in India time (the server checks live PDFs against the same date).
const todayIst = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const fmtDay = (ymd) => {
  if (!ymd) return '—';
  const d = new Date(`${ymd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
const EMPTY = { section: 'steno', collection: 'kc', language: 'english', hindi_font: 'Kruti Dev', validity: 'live', valid_on: '', folder: '', title: '', subtitle: '', is_premium: false };

function Radio({ name, value, current, onChange, children }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-[12.5px] text-slate-700">
      <input type="radio" name={name} checked={current === value} onChange={() => onChange(value)} className="h-4 w-4 accent-primary" /> {children}
    </label>
  );
}

// Folder (Steno / Typing), collection, language + font, validity, premium — shared by upload and edit.
function KindFields({ form, set, idPrefix }) {
  const steno = form.section === 'steno';
  const live = form.validity === 'live';
  return (
    <>
      <div>
        <span className={labelCls}>Folder <span className="text-danger">*</span></span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Folder">
          {[['steno', 'STENO', LayersIcon], ['typing', 'TYPING', KeyboardIcon]].map(([v, label, Icon]) => (
            <button key={v} type="button" role="radio" aria-checked={form.section === v} onClick={() => set({ section: v })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-[12.5px] font-bold transition-colors duration-150 ${form.section === v ? 'border-primary bg-primary text-white' : 'border-slate-300 bg-white text-navy-800 hover:bg-slate-50'}`}>
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      <fieldset className={`rounded-lg border p-3 ${steno ? 'border-primary/30 bg-primary-50/40' : 'border-slate-200 bg-slate-50 opacity-60'}`} disabled={!steno}>
        <legend className="px-1 text-[12px] font-bold text-navy-800"><BookOpenIcon className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" /> Collection <span className="font-normal text-slate-500">(Only for Steno)</span></legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {MAGAZINE_COLLECTIONS.map(([v, label]) => <Radio key={v} name={`${idPrefix}-collection`} value={v} current={steno ? form.collection : ''} onChange={(collection) => set({ collection })}>{label}</Radio>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className={labelCls}>Language <span className="text-danger">*</span></legend>
        <div className="flex gap-4 py-1.5">
          <Radio name={`${idPrefix}-language`} value="english" current={form.language} onChange={(language) => set({ language })}>Eng</Radio>
          <Radio name={`${idPrefix}-language`} value="hindi" current={form.language} onChange={(language) => set({ language })}>Hindi</Radio>
        </div>
      </fieldset>
      <label className={`block rounded-lg p-2.5 ${form.language === 'hindi' ? 'bg-violet-50' : 'bg-slate-50 opacity-60'}`}>
        <span className={labelCls}>Hindi Font:</span>
        <select value={form.hindi_font} disabled={form.language !== 'hindi'} onChange={(e) => set({ hindi_font: e.target.value })} className={inputCls}>
          {HINDI_FONTS.map((f) => <option key={f}>{f}</option>)}
        </select>
      </label>
      <label className={`flex items-start gap-2 rounded-lg border p-2.5 ${form.is_premium ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
        <input type="checkbox" checked={form.is_premium} onChange={(e) => set({ is_premium: e.target.checked })} className="mt-0.5 h-4 w-4 accent-primary" />
        <span><span className="block text-[12.5px] font-bold text-emerald-700">Premium</span><span className="block text-[11px] text-emerald-700/80">(Needs an active student plan)</span></span>
      </label>
      <fieldset>
        <legend className={labelCls}>Valid / Save For <span className="text-danger">*</span></legend>
        <div className="flex flex-wrap gap-4 py-1">
          <Radio name={`${idPrefix}-validity`} value="live" current={form.validity} onChange={(validity) => set({ validity })}>Current Date Only (Live)</Radio>
          <Radio name={`${idPrefix}-validity`} value="preload" current={form.validity} onChange={(validity) => set({ validity })}>Pre Load</Radio>
        </div>
        {live &&
          <label className="mt-1.5 flex items-center gap-2 text-[12px] text-slate-600">
            Live on
            <input type="date" value={form.valid_on || todayIst()} onChange={(e) => set({ valid_on: e.target.value })} className="rounded-md border border-slate-300 px-2 py-1 text-[12px]" aria-label="Live date" />
          </label>}
        <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-primary-50 px-2.5 py-1.5 text-[11px] text-primary-700">
          <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {live ? 'Live PDFs are shown to students on that date only (India time), e.g. the PDF of a live test.' : 'Pre Load PDFs stay available to students all the time.'}
        </p>
      </fieldset>
    </>
  );
}

const toPayload = (form) => ({
  ...form,
  collection: form.section === 'typing' ? 'typing' : form.collection,
  hindi_font: form.language === 'hindi' ? form.hindi_font : '',
  valid_on: form.validity === 'live' ? (form.valid_on || todayIst()) : '',
});

function EditModal({ magazine, folders, onClose, onSaved }) {
  const [form, setForm] = useState({
    section: magazine.section || 'steno', collection: magazine.collection === 'typing' ? 'kc' : magazine.collection,
    language: magazine.language || 'english', hindi_font: magazine.hindi_font || 'Kruti Dev', validity: magazine.validity || 'preload', valid_on: magazine.valid_on || '',
    folder: magazine.folder || '', title: magazine.title, subtitle: magazine.subtitle || '', is_premium: magazine.is_premium, sort_order: magazine.sort_order,
  });
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!form.title.trim()) { setError('Title is required.'); return; }
    setSaving(true); setError('');
    try { await magazineService.update(magazine.id, toPayload(form)); await onSaved(); onClose(); } catch (err) { setError(errorMessage(err, 'Could not save.')); } finally { setSaving(false); }
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-900/50 p-4" role="dialog" aria-modal="true" aria-label="Edit magazine" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h3 className="font-display text-[17px] font-bold text-navy-800">Edit Magazine</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100"><XIcon className="h-4 w-4" aria-hidden="true" /></button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className={labelCls}>Title <span className="text-danger">*</span></span><input value={form.title} maxLength={150} onChange={(e) => set({ title: e.target.value })} className={inputCls} /></label>
          <label className="block"><span className={labelCls}>Subtitle (optional)</span><input value={form.subtitle} maxLength={200} onChange={(e) => set({ subtitle: e.target.value })} className={inputCls} /></label>
          <KindFields form={form} set={set} idPrefix="edit" />
          <label className="block"><span className={labelCls}>Sub-folder (optional)</span><input value={form.folder} maxLength={80} list="magazine-folders-edit" onChange={(e) => set({ folder: e.target.value })} placeholder="e.g. Progressive 2026" className={inputCls} />
            <datalist id="magazine-folders-edit">{folders.map((f) => <option key={f} value={f} />)}</datalist></label>
          <label className="block"><span className={labelCls}>Order</span><input type="number" min="0" value={form.sort_order} onChange={(e) => set({ sort_order: Number(e.target.value) || 0 })} className={inputCls} /></label>
        </div>
        {error && <p role="alert" className="mt-3 text-[12.5px] text-danger">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border border-slate-300 px-4 py-2 text-[12.5px] text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="button" onClick={save} disabled={saving} className="rounded-md bg-primary px-5 py-2 text-[12.5px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}

export default function AdminMagazines() {
  const [list, setList] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [status, setStatus] = useState({ kind: '', text: '' });
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const fileRef = useRef(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const load = () => magazineService.adminList()
    .then((d) => setList(d))
    .catch((err) => { setList([]); setStatus({ kind: 'error', text: errorMessage(err, 'Could not load magazines.') }); });
  useEffect(() => { load(); }, []);

  const all = useMemo(() => list || [], [list]);
  const today = todayIst();
  const folders = useMemo(() => [...new Set(all.map((m) => m.folder).filter(Boolean))].sort(), [all]);
  const visible = all.filter((m) => {
    if (filter === 'live') { if (m.validity !== 'live') return false; }
    else if (filter === 'steno' || filter === 'typing') { if ((m.section || 'steno') !== filter) return false; }
    else if (filter && m.collection !== filter) return false;
    return `${m.title} ${m.subtitle || ''} ${m.folder || ''} ${m.section || ''} ${COLLECTION_LABEL[m.collection] || ''}`.toLowerCase().includes(query.trim().toLowerCase());
  });

  const pick = (f) => {
    setStatus({ kind: '', text: '' });
    if (!f) return;
    if (f.type !== 'application/pdf') { setStatus({ kind: 'error', text: 'Only PDF files can be uploaded.' }); return; }
    if (f.size > PDF_LIMIT) { setStatus({ kind: 'error', text: 'The PDF must be 50 MB or smaller.' }); return; }
    setFile(f);
    if (!form.title) set({ title: f.name.replace(/\.pdf$/i, '') });
  };

  const upload = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setStatus({ kind: 'error', text: 'Title is required.' }); return; }
    if (!file) { setStatus({ kind: 'error', text: 'Choose a PDF file to upload.' }); fileRef.current?.click(); return; }
    setProgress(0); setStatus({ kind: '', text: '' });
    try {
      await magazineService.upload(toPayload(form), file, (p) => setProgress(p));
      setStatus({ kind: 'ok', text: `"${form.title}" uploaded.` });
      setForm({ ...form, title: '', subtitle: '' });
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      await load();
    } catch (err) {
      setStatus({ kind: 'error', text: errorMessage(err, 'Upload failed.') });
    } finally {
      setProgress(null);
    }
  };

  const togglePremium = async (m) => {
    try { await magazineService.update(m.id, { is_premium: !m.is_premium }); await load(); } catch (err) { setStatus({ kind: 'error', text: errorMessage(err, 'Could not update.') }); }
  };
  const remove = async (m) => {
    if (!window.confirm(`Delete "${m.title}"? The PDF file is removed permanently.`)) return;
    try { await magazineService.remove(m.id); await load(); } catch (err) { setStatus({ kind: 'error', text: errorMessage(err, 'Could not delete.') }); }
  };

  return (
    <div className="nd">
      <PageHeading icon={<BookOpenIcon className="h-5 w-5" aria-hidden="true" />} title="PDF Magazines"
        subtitle="Upload KC, Progressive and Legal magazines (Steno), typing PDFs and live test PDFs. Premium PDFs open only for students with an active plan." />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<FileTextIcon className="h-5 w-5" />} iconBg="#0D6EFD" label="Total Magazines" value={list ? all.length : '—'} />
        <StatCard icon={<BookOpenIcon className="h-5 w-5" />} iconBg="#DC3545" label="KC Magazines" value={list ? all.filter((m) => m.collection === 'kc').length : '—'} />
        <StatCard icon={<BookOpenIcon className="h-5 w-5" />} iconBg="#198754" label="Progressive Magazines" value={list ? all.filter((m) => m.collection === 'progressive').length : '—'} />
        <StatCard icon={<CrownIcon className="h-5 w-5" />} iconBg="#F59E0B" label="Premium" value={list ? all.filter((m) => m.is_premium).length : '—'} />
      </div>

      {status.text && <p role={status.kind === 'error' ? 'alert' : 'status'} className={`mb-4 rounded-lg border px-3 py-2 text-[12.5px] ${status.kind === 'error' ? 'border-rose-200 bg-rose-50 text-danger' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>{status.text}</p>}

      <form onSubmit={upload} className={`${card} mb-4`}>
        <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold text-navy-800"><UploadIcon className="h-4 w-4 text-primary" aria-hidden="true" /> Upload a Magazine</h3>
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_1fr_1fr]">
          <label className="block"><span className={labelCls}>Title <span className="text-danger">*</span></span><input value={form.title} maxLength={150} onChange={(e) => set({ title: e.target.value })} placeholder="Enter Magazine Title" className={inputCls} /></label>
          <label className="block"><span className={labelCls}>Subtitle (optional)</span><input value={form.subtitle} maxLength={200} onChange={(e) => set({ subtitle: e.target.value })} placeholder="e.g. General, Rajya Sabha, Lok Sabha" className={inputCls} /></label>
          <KindFields form={form} set={set} idPrefix="up" />
          <label className="block"><span className={labelCls}>Sub-folder (optional)</span><input value={form.folder} maxLength={80} list="magazine-folders" onChange={(e) => set({ folder: e.target.value })} placeholder="e.g. Progressive 2026" className={inputCls} />
            <datalist id="magazine-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist></label>
        </div>
        <div className="mt-4 flex flex-col items-center gap-2">
          <input ref={fileRef} id="magazine-pdf" type="file" accept="application/pdf,.pdf" onChange={(e) => pick(e.target.files?.[0])} className="sr-only" />
          <label htmlFor="magazine-pdf" className="cursor-pointer text-[12px] text-slate-600 hover:text-primary">
            {file ? <>Selected: <b className="text-navy-800">{file.name}</b> ({fmtSize(file.size)}) — <span className="text-primary underline">change</span></> : <>PDF file (max 50 MB): <span className="text-primary underline">choose file</span></>}
          </label>
          <button type="submit" disabled={progress !== null} className="inline-flex items-center gap-2 rounded-md bg-primary px-8 py-2.5 text-[13px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
            <UploadCloudIcon className="h-4 w-4" aria-hidden="true" /> {progress !== null ? `Uploading… ${progress}%` : file ? 'Upload PDF' : 'Choose & Upload PDF'}
          </button>
        </div>
      </form>

      <section className="rounded-xl border border-slate-200 bg-white shadow-card">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 p-3.5">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter magazines" className="rounded-md border border-slate-300 px-2.5 py-1.5 text-[12px] text-slate-600 outline-none focus:border-primary">
            <option value="">All Collections</option>
            <optgroup label="Folder"><option value="steno">Steno</option><option value="typing">Typing</option></optgroup>
            <optgroup label="Steno collection">{MAGAZINE_COLLECTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</optgroup>
            <option value="live">Live PDFs only</option>
          </select>
          <div className="relative ml-auto">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, folder..." aria-label="Search magazines" className="w-[240px] rounded-md border border-slate-300 py-1.5 pl-8 pr-3 text-[12px] outline-none focus:border-primary" />
          </div>
        </div>
        {list === null ? <LoadingState>Loading magazines…</LoadingState> :
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[12px]">
              <thead className="bg-slate-50 text-[11.5px] font-semibold text-slate-600">
                <tr>{['Title', 'Collection', 'Folder', 'Language', 'Font', 'Validity', 'Size', 'Access', 'Uploaded', 'Actions'].map((h) => <th key={h} scope="col" className="px-3 py-2.5">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.length === 0 && <tr><td colSpan={10} className="p-8 text-center text-slate-500">{all.length ? 'No magazines match.' : 'No magazines uploaded yet.'}</td></tr>}
                {visible.map((m) => {
                  const live = m.validity === 'live';
                  const expired = live && m.valid_on && m.valid_on < today;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5"><span className="block font-semibold text-navy-800">{m.title}</span>{(m.subtitle || m.folder) && <span className="block text-[10.5px] text-slate-500">{[m.subtitle, m.folder && `Sub-folder: ${m.folder}`].filter(Boolean).join(' · ')}</span>}</td>
                      <td className="px-3 py-2.5 text-slate-600">{m.section === 'typing' ? '—' : COLLECTION_LABEL[m.collection] || m.collection}</td>
                      <td className="px-3 py-2.5"><span className={`rounded px-2 py-[3px] text-[10.5px] font-bold ${m.section === 'typing' ? 'bg-violet-50 text-violet-700' : 'bg-primary-50 text-primary-700'}`}>{(m.section || 'steno').toUpperCase()}</span></td>
                      <td className="px-3 py-2.5 text-slate-600">{m.language === 'hindi' ? 'Hindi' : m.language === 'english' ? 'English' : '—'}</td>
                      <td className="px-3 py-2.5 text-slate-600">{m.language === 'hindi' ? m.hindi_font || '—' : '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {live
                          ? <span className={`inline-flex items-center gap-1 rounded px-2 py-[3px] text-[10.5px] font-semibold ${expired ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`} title={expired ? 'Date passed — students no longer see it' : m.valid_on === today ? 'Live today' : 'Upcoming'}>
                            <CalendarDaysIcon className="h-3 w-3" aria-hidden="true" /> {fmtDay(m.valid_on)}{expired ? ' (ended)' : ''}
                          </span>
                          : <span className="rounded bg-slate-100 px-2 py-[3px] text-[10.5px] font-semibold text-slate-600">Pre Load</span>}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{fmtSize(m.size_bytes)}</td>
                      <td className="px-3 py-2.5">
                        <button type="button" onClick={() => togglePremium(m)} title="Click to switch Free / Premium"
                          className={`rounded px-2 py-[3px] text-[10.5px] font-semibold ${m.is_premium ? 'bg-amber-50 text-[#B45309]' : 'bg-emerald-50 text-emerald-700'}`}>
                          {m.is_premium ? 'Premium' : 'Free'}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{new Date(m.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => setEditing(m)} aria-label={`Edit ${m.title}`} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-slate-600 hover:border-primary hover:text-primary"><PencilIcon className="h-3.5 w-3.5" aria-hidden="true" /> Edit</button>
                          <button type="button" onClick={() => remove(m)} aria-label={`Delete ${m.title}`} className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2 py-1 text-danger hover:bg-rose-100"><Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        }
      </section>
      {editing && <EditModal magazine={editing} folders={folders} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
}
