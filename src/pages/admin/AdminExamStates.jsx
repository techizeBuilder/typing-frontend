import { useEffect, useRef, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, ImagePlusIcon, Loader2Icon, MapPinIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react';
import { settingService } from '../../services/api';
import { PageHeading } from '../../ui/PageHeading';
import { StateIcon } from '../../features/exams/ExamFilters';
import { parseStates, setExamStates } from '../../features/exams/examStates';
import { msgOf } from '../../features/exams/adminExamData';

// Exam Management › States & Logos: the state chips students see under
// "Select Exam Pattern", also the Region choices on the exam form.
const MAX_LOGO = 1024 * 1024;
let nextId = 0;
const toRow = (s) => ({ id: (nextId += 1), name: s.name, old_name: s.name, icon: s.icon, logo_url: s.logo_url, file: null, preview: '' });
const iconBtn = 'grid h-8 w-8 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-30';

export default function AdminExamStates() {
  const [rows, setRows] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null); // { ok, msg }
  const lastInput = useRef(null);

  useEffect(() => {
    let cancelled = false;
    settingService.get('exam_states')
      .then((s) => { if (!cancelled) setRows(parseStates(s?.value).states.map(toRow)); })
      .catch((e) => { if (!cancelled) setStatus({ ok: false, msg: 'Could not load the states: ' + msgOf(e) }); });
    return () => { cancelled = true; };
  }, []);

  const change = (fn) => { setRows(fn); setDirty(true); setStatus(null); };
  const patch = (id, p) => change((list) => list.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (i, d) => change((list) => { const next = [...list]; [next[i], next[i + d]] = [next[i + d], next[i]]; return next; });
  const add = () => {
    change((list) => [...list, { ...toRow({ name: '', icon: '', logo_url: '' }), old_name: '' }]);
    setTimeout(() => lastInput.current?.focus(), 0);
  };
  const pickLogo = (id, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(jpe?g|png|webp|gif)$/i.test(file.name)) { setStatus({ ok: false, msg: 'Logo must be a JPG, PNG, WEBP or GIF image.' }); return; }
    if (file.size > MAX_LOGO) { setStatus({ ok: false, msg: 'Logo must be smaller than 1 MB.' }); return; }
    patch(id, { file, preview: URL.createObjectURL(file) });
  };

  const save = async () => {
    const names = rows.map((r) => r.name.trim().toLowerCase());
    if (names.some((n) => !n)) { setStatus({ ok: false, msg: 'Every state needs a name.' }); return; }
    const twice = rows.find((r, i) => names.indexOf(names[i]) !== i);
    if (twice) { setStatus({ ok: false, msg: `"${twice.name.trim()}" is in the list twice.` }); return; }
    setSaving(true);
    setStatus(null);
    try {
      const done = [];
      for (const r of rows) {
        const logo_url = r.file ? (await settingService.uploadStateLogo(r.file)).url : r.logo_url;
        done.push({ ...r, logo_url, file: null, preview: '' });
      }
      setRows(done); // uploaded logos are not sent again if the save below fails
      const { value } = await settingService.update('exam_states', JSON.stringify(done.map(({ name, old_name, icon, logo_url }) => ({ name: name.trim(), old_name, icon, logo_url }))));
      setExamStates(value);
      setRows(parseStates(value).states.map(toRow));
      setDirty(false);
      setStatus({ ok: true, msg: 'States saved. Students see them on the Typing Exam page.' });
    } catch (e) {
      setStatus({ ok: false, msg: msgOf(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="nd">
      <PageHeading icon={<MapPinIcon className="h-5 w-5" />} title="States & Logos"
        subtitle="The state buttons students see under “Select Exam Pattern”. Add a state, upload its logo, then Save."
        crumbs={[{ label: 'Exam Management', to: '/admin/exams' }, { label: 'States & Logos' }]} />

      <section className="max-w-[820px] rounded-xl border border-slate-200 bg-white shadow-card">
        {!rows
          ? <p className="p-6 text-[12.5px] text-slate-500">{status ? status.msg : 'Loading…'}</p>
          : (
            <>
              <ul className="divide-y divide-slate-100">
                {rows.map((r, i) => {
                  const label = r.name.trim() || 'new state';
                  const hasLogo = r.preview || r.logo_url;
                  return (
                    <li key={r.id} data-state-row="" className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-md border border-slate-200 bg-white">
                        {r.preview ? <img src={r.preview} alt="" className="h-14 w-14 object-contain" /> : <StateIcon state={r} className="h-14 w-14" />}
                      </span>
                      <input ref={i === rows.length - 1 ? lastInput : undefined} type="text" value={r.name} maxLength={40} placeholder="State name, e.g. Punjab" aria-label={`Name of ${label}`}
                        onChange={(e) => patch(r.id, { name: e.target.value })}
                        className="min-w-[160px] flex-1 rounded-md border border-slate-300 px-3 py-2 text-[13px] text-navy-800 outline-none focus:border-primary" />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-[12px] font-medium text-slate-700 focus-within:border-primary hover:bg-slate-50">
                        <ImagePlusIcon className="h-4 w-4" aria-hidden="true" /> {hasLogo ? 'Change Logo' : 'Upload Logo'}
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label={`Logo of ${label}`} className="sr-only" onChange={(e) => pickLogo(r.id, e)} />
                      </label>
                      <span className="flex items-center gap-1.5">
                        <button type="button" onClick={() => patch(r.id, { file: null, preview: '', logo_url: '' })} disabled={!hasLogo} aria-label={`Remove logo of ${label}`} title="Remove logo" className={iconBtn}><XIcon className="h-4 w-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${label} up`} title="Move up" className={iconBtn}><ArrowUpIcon className="h-4 w-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move ${label} down`} title="Move down" className={iconBtn}><ArrowDownIcon className="h-4 w-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => change((list) => list.filter((x) => x.id !== r.id))} aria-label={`Delete ${label}`} title="Delete state" className={`${iconBtn} text-danger`}><Trash2Icon className="h-4 w-4" aria-hidden="true" /></button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 p-4">
                <button type="button" onClick={add} className="inline-flex items-center gap-1.5 rounded-md border border-primary px-4 py-2 text-[12.5px] font-semibold text-primary hover:bg-primary-50"><PlusIcon className="h-4 w-4" aria-hidden="true" /> Add State</button>
                <button type="button" onClick={save} disabled={saving || !dirty} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-5 py-2 text-[12.5px] font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
                  {saving && <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />} {saving ? 'Saving…' : 'Save'}
                </button>
                {status
                  ? <span role={status.ok ? 'status' : 'alert'} className={`text-[12px] font-semibold ${status.ok ? 'text-emerald-700' : 'text-danger'}`}>{status.msg}</span>
                  : dirty && <span className="text-[12px] text-amber-700">Changes are not saved yet.</span>}
              </div>
            </>
          )}
      </section>
      <p className="mt-3 max-w-[820px] text-[12px] leading-relaxed text-slate-500">
        To put an exam under a state, open Manage Exams, edit the exam and choose its Region. Logo: a square PNG or JPG under 1 MB works best.
        A state that exams still use cannot be deleted; renaming a state also updates its exams.
      </p>
    </div>
  );
}
