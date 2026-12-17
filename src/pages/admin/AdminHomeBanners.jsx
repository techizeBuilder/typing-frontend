import { useEffect, useState } from 'react';
import { ArrowDownIcon, ArrowUpIcon, ImageIcon, ImagePlusIcon, Loader2Icon, Trash2Icon } from 'lucide-react';
import { settingService } from '../../services/api';
import { PageHeading } from '../../ui/PageHeading';
import { msgOf } from '../../features/exams/adminExamData';
import { resolveAssetUrl } from '../../features/exams/examData';
import { DEFAULT_BANNERS, parseBanners } from '../../features/banners/banners';
import { shrinkImage } from '../../features/banners/shrinkImage';

// The slides of the banner at the top of the public home page.
const MAX = 8;
let nextId = 0;
const toRow = (b) => ({
  id: (nextId += 1), image: b.image || '', title: b.title || '', subtitle: b.subtitle || '',
  description: b.description || '', link: b.link || '', active: b.active !== false, file: null, preview: '',
});
const iconBtn = 'grid h-8 w-8 place-items-center rounded-md border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-30';
const inputCls = 'w-full rounded-md border border-slate-300 px-3 py-2 text-[12.5px] text-navy-800 focus:border-primary focus:outline-none';
const FIELDS = [
  ['title', 'Heading', 80, 'Leave empty to show only the picture'],
  ['subtitle', 'Small line above the heading', 80, ''],
  ['description', 'Text below the heading', 200, ''],
  ['link', 'Link when clicked (picture only)', 300, 'https://… or /signup'],
];

export default function AdminHomeBanners() {
  const [rows, setRows] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null); // { ok, msg }

  useEffect(() => {
    let cancelled = false;
    settingService.get('landing_banners')
      .then((s) => { if (!cancelled) setRows(parseBanners(s?.value).map(toRow)); })
      .catch((e) => { if (!cancelled) setStatus({ ok: false, msg: 'Could not load the banners: ' + msgOf(e) }); });
    return () => { cancelled = true; };
  }, []);

  const change = (fn) => { setRows(fn); setDirty(true); setStatus(null); };
  const patch = (id, p) => change((list) => list.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const move = (i, d) => change((list) => { const next = [...list]; [next[i], next[i + d]] = [next[i + d], next[i]]; return next; });

  const prepare = async (input) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return null;
    try {
      const ready = await shrinkImage(file);
      return { file: ready, preview: URL.createObjectURL(ready) };
    } catch (err) {
      setStatus({ ok: false, msg: err.message });
      return null;
    }
  };
  const add = async (e) => {
    const picked = await prepare(e.target);
    if (picked) change((list) => [...list, { ...toRow({}), ...picked }]);
  };
  const replace = async (id, e) => {
    const picked = await prepare(e.target);
    if (picked) patch(id, picked);
  };

  const save = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const done = [];
      for (const r of rows) {
        const image = r.file ? (await settingService.uploadBannerImage(r.file)).url : r.image;
        done.push({ ...r, image, file: null });
      }
      setRows(done); // uploaded pictures are not sent again if the save below fails
      const list = done.map(({ image, title, subtitle, description, link, active }) => ({ image, title, subtitle, description, link, active }));
      const { value } = await settingService.update('landing_banners', JSON.stringify(list));
      setRows(parseBanners(value).map(toRow));
      setDirty(false);
      setStatus({ ok: true, msg: list.some((b) => b.active) ? 'Banners saved. They now show on the home page.' : 'Saved. The home page shows the built-in banners.' });
    } catch (e) {
      setStatus({ ok: false, msg: msgOf(e) });
    } finally {
      setSaving(false);
    }
  };

  const fileButton = (label, onChange) => (
    <label className="flex w-fit cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-[12px] font-semibold text-navy-800 hover:bg-slate-50">
      <ImagePlusIcon className="h-4 w-4" aria-hidden="true" /> {label}
      <input type="file" accept=".jpg,.jpeg,.png,.webp" className="sr-only" disabled={saving} onChange={onChange} />
    </label>
  );

  return (
    <div className="nd">
      <PageHeading icon={<ImageIcon className="h-5 w-5" />} title="Home Banners" subtitle="Slides at the top of the public home page." />

      <div className="relative rounded-xl border border-slate-200 bg-white p-4">
        <p className="mb-4 text-[12px] text-slate-500">
          Best picture size is 1600 × 420 pixels. A picture with no heading is shown as it is. With a heading, a colour tint,
          your text, the feature list and the "Prepare For" box are drawn over it.
        </p>

        {!rows ? <p className="p-4 text-[12.5px] text-slate-500">Loading…</p> : <>
          {rows.length === 0 &&
            <div className="mb-4 rounded-lg border border-dashed border-slate-300 p-5 text-[12.5px] text-slate-600">
              The home page is showing the 3 built-in banners.
              <button type="button" onClick={() => change(() => DEFAULT_BANNERS.map(toRow))} className="ml-2 font-semibold text-primary hover:underline">Edit the built-in banners</button>
            </div>}

          <ul className="space-y-3">
            {rows.map((r, i) => (
              <li key={r.id} className="grid gap-4 rounded-lg border border-slate-200 p-3 lg:grid-cols-[320px_1fr]">
                <div>
                  <img src={r.preview || resolveAssetUrl(r.image)} alt={`Banner ${i + 1}`} className="mb-2 aspect-[1600/420] w-full rounded-md bg-slate-100 object-cover" />
                  {fileButton('Change picture', (e) => replace(r.id, e))}
                </div>
                <div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {FIELDS.map(([key, label, max, hint]) => (
                      <label key={key} className="block">
                        <span className="mb-1 block text-[11.5px] font-semibold text-navy-800">{label}</span>
                        <input type="text" maxLength={max} value={r[key]} placeholder={hint} onChange={(e) => patch(r.id, { [key]: e.target.value })} className={inputCls} />
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <label className="flex items-center gap-2 text-[12px] font-medium text-navy-800">
                      <input type="checkbox" checked={r.active} onChange={(e) => patch(r.id, { active: e.target.checked })} /> Show on home page
                    </label>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move banner ${i + 1} up`} className={`${iconBtn} ml-auto`}><ArrowUpIcon className="h-4 w-4" /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move banner ${i + 1} down`} className={iconBtn}><ArrowDownIcon className="h-4 w-4" /></button>
                    <button type="button" onClick={() => change((list) => list.filter((x) => x.id !== r.id))} aria-label={`Delete banner ${i + 1}`} className={`${iconBtn} text-danger`}><Trash2Icon className="h-4 w-4" /></button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {rows.length < MAX && fileButton('Add banner', add)}
            <button type="button" onClick={save} disabled={saving || !dirty} className="ml-auto flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
              {saving && <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />} {saving ? 'Saving…' : 'Save Banners'}
            </button>
          </div>
        </>}

        {status && <p role={status.ok ? 'status' : 'alert'} className={`mt-3 text-[12.5px] ${status.ok ? 'text-success' : 'text-danger'}`}>{status.msg}</p>}
      </div>
    </div>
  );
}
