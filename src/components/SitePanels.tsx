import { useEffect, useState } from 'react';
import {
  Clock, Mail, MapPin, Phone, Image as ImageIcon, Video, MapPin as MapIcon,
  FileText, Inbox, Save, Plus, Trash2, LoaderCircle, ExternalLink, MessageSquare,
} from 'lucide-react';
import { supabase, type SiteConfig, type FeedbackEntry, type GalleryItem } from '@/lib/supabase';
import { safeUrl, shrinkImage } from '@/lib/constants';
import { useSiteData } from '@/hooks/useSiteData';

function PageTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">{eyebrow}</p>
      <h1 className="mt-2 text-4xl font-black tracking-tight">{title}</h1>
      <p className="mt-2 text-stone-500">{description}</p>
    </div>
  );
}

const fieldCls = 'mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500';
const labelCls = 'text-sm font-semibold';

/* ---------- Site Panel ---------- */

export function SitePanel({ config, saveConfig, notify }: { config: SiteConfig; saveConfig: (c: SiteConfig) => Promise<void>; notify: (t: string) => void }) {
  const [form, setForm] = useState<SiteConfig>(config);
  const [busy, setBusy] = useState(false);

  const upd = <K extends keyof SiteConfig>(key: K, val: SiteConfig[K]) => setForm({ ...form, [key]: val });
  const updHours = (key: keyof SiteConfig['templeHours'], val: string) => setForm({ ...form, templeHours: { ...form.templeHours, [key]: val } });
  const updAmavasya = (key: keyof SiteConfig['amavasya'], val: string) => setForm({ ...form, amavasya: { ...form.amavasya, [key]: val } });

  const save = async () => {
    setBusy(true);
    try { await saveConfig(form); notify('Site details saved'); }
    catch { notify('Could not save site details'); }
    setBusy(false);
  };

  return (
    <>
      <PageTitle eyebrow="Temple info" title="Site details" description="Edit temple hours, top notice, hero text, puja countdown, and priest names." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Clock size={18} className="text-orange-600" /> Temple hours</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelCls}>Opening time<input value={form.templeHours.open} onChange={(e) => updHours('open', e.target.value)} className={fieldCls} placeholder="5:00 AM" /></label>
          <label className={labelCls}>Closing time<input value={form.templeHours.close} onChange={(e) => updHours('close', e.target.value)} className={fieldCls} placeholder="9:00 PM" /></label>
          <label className={`${labelCls} sm:col-span-2`}>Hours note<textarea value={form.templeHours.note} onChange={(e) => updHours('note', e.target.value)} rows={2} className={fieldCls} /></label>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Homepage text</h2>
        <div className="mt-4 grid gap-3">
          <label className={labelCls}>Top notice / banner<textarea value={form.notice} onChange={(e) => upd('notice', e.target.value)} rows={2} className={fieldCls} /></label>
          <label className={labelCls}>Hero lead text<textarea value={form.lead} onChange={(e) => upd('lead', e.target.value)} rows={3} className={fieldCls} /></label>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Puja countdown</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelCls}>Puja label<input value={form.pujaLabel} onChange={(e) => upd('pujaLabel', e.target.value)} className={fieldCls} /></label>
          <label className={labelCls}>Puja date & time (datetime-local)<input type="datetime-local" value={form.pujaAt} onChange={(e) => upd('pujaAt', e.target.value)} className={fieldCls} /></label>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Amavasya details</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelCls}>Amavasya date<input type="date" value={form.amavasya.date} onChange={(e) => updAmavasya('date', e.target.value)} className={fieldCls} /></label>
          <label className={labelCls}>Amavasya time<input value={form.amavasya.time} onChange={(e) => updAmavasya('time', e.target.value)} className={fieldCls} /></label>
          <label className={`${labelCls} sm:col-span-2`}>Amavasya note<textarea value={form.amavasya.note} onChange={(e) => updAmavasya('note', e.target.value)} rows={2} className={fieldCls} /></label>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Priest & assistant</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelCls}>Priest name<input value={form.priest} onChange={(e) => upd('priest', e.target.value)} className={fieldCls} /></label>
          <label className={labelCls}>Assistant name<input value={form.assistant} onChange={(e) => upd('assistant', e.target.value)} className={fieldCls} /></label>
        </div>
      </section>

      <div className="mt-6">
        <button onClick={() => void save()} disabled={busy} className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />} Save site details
        </button>
      </div>
    </>
  );
}

/* ---------- Contact Panel ---------- */

export function ContactPanel({ config, saveConfig, notify }: { config: SiteConfig; saveConfig: (c: SiteConfig) => Promise<void>; notify: (t: string) => void }) {
  const [form, setForm] = useState<SiteConfig>(config);
  const [busy, setBusy] = useState(false);

  const upd = (key: keyof Pick<SiteConfig, 'email' | 'phone' | 'address' | 'mapUrl'>, val: string) => setForm({ ...form, [key]: val });
  const updSocial = (key: keyof SiteConfig['social'], val: string) => setForm({ ...form, social: { ...form.social, [key]: val } });

  const save = async () => {
    setBusy(true);
    try { await saveConfig(form); notify('Contact details saved'); }
    catch { notify('Could not save contact details'); }
    setBusy(false);
  };

  const socials: { key: keyof SiteConfig['social']; label: string }[] = [
    { key: 'facebook', label: 'Facebook' },
    { key: 'youtube', label: 'YouTube' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'whatsapp', label: 'WhatsApp' },
    { key: 'telegram', label: 'Telegram' },
    { key: 'x', label: 'X (Twitter)' },
  ];

  return (
    <>
      <PageTitle eyebrow="Reach us" title="Contact & social" description="Update email, phone, address, map link, and social media URLs." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Mail size={18} className="text-orange-600" /> Contact info</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelCls}><Mail size={14} className="mr-1 inline" /> Email<input value={form.email} onChange={(e) => upd('email', e.target.value)} className={fieldCls} /></label>
          <label className={labelCls}><Phone size={14} className="mr-1 inline" /> Phone<input value={form.phone} onChange={(e) => upd('phone', e.target.value)} className={fieldCls} /></label>
          <label className={`${labelCls} sm:col-span-2`}><MapPin size={14} className="mr-1 inline" /> Address<input value={form.address} onChange={(e) => upd('address', e.target.value)} className={fieldCls} /></label>
          <label className={`${labelCls} sm:col-span-2`}>Google Maps URL<input value={form.mapUrl} onChange={(e) => upd('mapUrl', e.target.value)} className={fieldCls} /></label>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Social media links</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {socials.map(({ key, label }) => (
            <label key={key} className={labelCls}>{label}<input value={form.social[key]} onChange={(e) => updSocial(key, e.target.value)} className={fieldCls} placeholder={`https://${label.toLowerCase()}.com/…`} /></label>
          ))}
        </div>
      </section>

      <div className="mt-6">
        <button onClick={() => void save()} disabled={busy} className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />} Save contact details
        </button>
      </div>
    </>
  );
}

/* ---------- Photos Panel ---------- */

export function PhotosPanel({ logo, gallery, saveLogo, deleteLogo, notify }: {
  logo: string; gallery: GalleryItem[];
  saveLogo: (d: string) => Promise<void>; deleteLogo: () => Promise<void>;
  notify: (t: string) => void;
}) {
  const [logoBusy, setLogoBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [caption, setCaption] = useState('');

  const handleLogo = async (file: File) => {
    setLogoBusy(true);
    try { const d = await shrinkImage(file, 640, 0.85); await saveLogo(d); notify('Logo updated'); }
    catch { notify('Could not process logo image'); }
    setLogoBusy(false);
  };

  const handlePhoto = async (file: File) => {
    setPhotoBusy(true);
    try {
      const d = await shrinkImage(file, 1200, 0.8);
      const { error } = await supabase.from('gallery').insert({ title: caption.trim() || 'Gallery photo', data: d });
      if (error) notify('Could not upload photo');
      else { notify('Photo added to gallery'); setCaption(''); }
    } catch { notify('Could not process image'); }
    setPhotoBusy(false);
  };

  const deletePhoto = async (id: string) => {
    if (!window.confirm('Delete this photo?')) return;
    const { error } = await supabase.from('gallery').delete().eq('id', id);
    notify(error ? 'Could not delete photo' : 'Photo deleted');
  };

  const editCaption = async (item: GalleryItem, newTitle: string) => {
    const { error } = await supabase.from('gallery').update({ title: newTitle }).eq('id', item.id);
    notify(error ? 'Could not update caption' : 'Caption updated');
  };

  return (
    <>
      <PageTitle eyebrow="Visual identity" title="Photos & logo" description="Upload the single temple logo (automatically updates everywhere) and manage the public gallery." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ImageIcon size={18} className="text-orange-600" /> Temple &amp; App Logo (একক লোগো)</h2>
        <p className="mt-1 text-sm text-stone-500">
          Changing this single logo automatically updates the Navbar, Hero, Panjika, Temple Hours, Login pages, Donation fallback, Browser Tab Icon, and Chatbot.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-5">
          <div className="h-24 w-24 overflow-hidden rounded-2xl border border-stone-200 bg-orange-50">
            {logo ? <img src={logo} alt="Logo" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-orange-300"><ImageIcon size={28} /></div>}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700" data-testid="single-logo-upload-btn">
              {logoBusy ? <LoaderCircle size={16} className="animate-spin" /> : <ImageIcon size={16} />}
              {logoBusy ? 'Uploading…' : 'Change logo'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleLogo(f); e.target.value = ''; }} />
            </label>
            <button onClick={() => void deleteLogo()} className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50"><Trash2 size={16} /> Restore default</button>
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Gallery</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Photo caption (optional)" className="rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-500" />
          <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white hover:bg-orange-700">
            {photoBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}
            {photoBusy ? 'Uploading…' : 'Add photo'}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handlePhoto(f); e.target.value = ''; }} />
          </label>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {gallery.map((item) => (
            <div key={item.id} className="group relative overflow-hidden rounded-2xl border border-stone-200">
              <img src={item.data} alt={item.title} className="aspect-square w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2">
                <input defaultValue={item.title} onBlur={(e) => { if (e.target.value !== item.title) void editCaption(item, e.target.value); }} className="w-full rounded bg-white/20 px-2 py-1 text-xs text-white placeholder-white/60 outline-none backdrop-blur" />
              </div>
              <button onClick={() => void deletePhoto(item.id)} className="absolute right-2 top-2 rounded-lg bg-black/50 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100"><Trash2 size={14} /></button>
            </div>
          ))}
          {gallery.length === 0 && <p className="col-span-full py-6 text-center text-sm text-stone-500">No photos in the gallery yet.</p>}
        </div>
      </section>
    </>
  );
}

/* ---------- Videos Panel ---------- */

export function VideosPanel({ config, saveConfig, notify }: { config: SiteConfig; saveConfig: (c: SiteConfig) => Promise<void>; notify: (t: string) => void }) {
  const [videos, setVideos] = useState(config.videos);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const add = () => {
    const u = safeUrl(url.trim());
    if (!u) { notify('Please enter a valid video URL'); return; }
    setVideos([...videos, { title: title.trim() || 'Video', url: u }]);
    setTitle(''); setUrl('');
  };
  const remove = (i: number) => setVideos(videos.filter((_, idx) => idx !== i));

  const save = async () => {
    setBusy(true);
    try { await saveConfig({ ...config, videos }); notify('Video list saved'); }
    catch { notify('Could not save videos'); }
    setBusy(false);
  };

  return (
    <>
      <PageTitle eyebrow="Media" title="Videos" description="Add, remove, and reorder the videos shown on the public site." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Video size={18} className="text-orange-600" /> Add a video</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Video title" className="rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-500" />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtube.com/watch?v=…" className="rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-500" />
          <button onClick={add} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white hover:bg-orange-700"><Plus size={16} /> Add</button>
        </div>
        <div className="mt-5 grid gap-3">
          {videos.map((v, i) => (
            <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4">
              <div className="min-w-0 flex-1">
                <b className="block truncate text-sm">{v.title}</b>
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-orange-600 hover:underline"><ExternalLink size={12} /> {v.url}</a>
              </div>
              <button onClick={() => remove(i)} className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>
            </div>
          ))}
          {videos.length === 0 && <p className="text-sm text-stone-500">No videos added yet.</p>}
        </div>
        <button onClick={() => void save()} disabled={busy} className="mt-5 flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />} Save video list
        </button>
      </section>
    </>
  );
}

/* ---------- Nearby Panel ---------- */

export function NearbyPanel({ config, saveConfig, notify }: { config: SiteConfig; saveConfig: (c: SiteConfig) => Promise<void>; notify: (t: string) => void }) {
  const [near, setNear] = useState(config.near);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);

  const add = () => {
    if (!title.trim()) { notify('Place name is required'); return; }
    setNear([...near, { t: title.trim(), p: desc.trim() }]);
    setTitle(''); setDesc('');
  };
  const remove = (i: number) => setNear(near.filter((_, idx) => idx !== i));
  const updField = (i: number, field: 't' | 'p', val: string) => setNear(near.map((item, idx) => idx === i ? { ...item, [field]: val } : item));

  const save = async () => {
    setBusy(true);
    try { await saveConfig({ ...config, near }); notify('Nearby places saved'); }
    catch { notify('Could not save nearby places'); }
    setBusy(false);
  };

  return (
    <>
      <PageTitle eyebrow="Local info" title="Nearby places" description="Add places of interest near the temple shown on the public site." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><MapIcon size={18} className="text-orange-600" /> Add a place</h2>
        <div className="mt-4 grid gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Place name" className="rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-500" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Short description" className="rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-500" />
          <button onClick={add} className="flex w-fit items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white hover:bg-orange-700"><Plus size={16} /> Add place</button>
        </div>
        <div className="mt-5 grid gap-3">
          {near.map((item, i) => (
            <div key={i} className="grid gap-2 rounded-2xl bg-stone-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <input value={item.t} onChange={(e) => updField(i, 't', e.target.value)} className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm font-semibold outline-none focus:border-orange-500" />
                <button onClick={() => remove(i)} className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>
              </div>
              <textarea value={item.p} onChange={(e) => updField(i, 'p', e.target.value)} rows={2} className="rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500" />
            </div>
          ))}
          {near.length === 0 && <p className="text-sm text-stone-500">No nearby places added.</p>}
        </div>
        <button onClick={() => void save()} disabled={busy} className="mt-5 flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />} Save nearby places
        </button>
      </section>
    </>
  );
}

/* ---------- About Panel ---------- */

export function AboutPanel({ config, saveConfig, notify }: { config: SiteConfig; saveConfig: (c: SiteConfig) => Promise<void>; notify: (t: string) => void }) {
  const [text, setText] = useState(config.about);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try { await saveConfig({ ...config, about: text }); notify('About text saved'); }
    catch { notify('Could not save about text'); }
    setBusy(false);
  };

  return (
    <>
      <PageTitle eyebrow="Temple story" title="About" description="Edit the about text shown on the public site. Supports Bengali and English." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><FileText size={18} className="text-orange-600" /> About the temple</h2>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} className="mt-4 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal leading-relaxed outline-none focus:border-orange-500" />
        <button onClick={() => void save()} disabled={busy} className="mt-4 flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-60">
          {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />} Save about text
        </button>
      </section>
    </>
  );
}

/* ---------- Inbox Panel ---------- */

export function InboxPanel({ notify }: { notify: (t: string) => void }) {
  const [items, setItems] = useState<FeedbackEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data } = await supabase.from('feedback').select('*').order('created_at', { ascending: false }).limit(200);
    if (data) setItems(data as FeedbackEntry[]);
    setLoading(false);
  };

  useState(() => { void load(); });

  const remove = async (id: string) => {
    if (!window.confirm('Delete this feedback?')) return;
    const { error } = await supabase.from('feedback').delete().eq('id', id);
    if (error) notify('Could not delete feedback');
    else { setItems(items.filter((x) => x.id !== id)); notify('Feedback deleted'); }
  };

  return (
    <>
      <PageTitle eyebrow="Devotee messages" title="Feedback inbox" description="Read and manage messages submitted by visitors through the feedback form." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Inbox size={18} className="text-orange-600" /> Recent messages</h2>
        <div className="mt-5 grid gap-3">
          {loading && <div className="flex items-center gap-2 text-stone-500"><LoaderCircle size={18} className="animate-spin" /> Loading…</div>}
          {!loading && items.length === 0 && <p className="text-sm text-stone-500">No feedback messages yet.</p>}
          {items.map((item) => (
            <div key={item.id} className="rounded-2xl bg-stone-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <b className="text-sm">{item.name || 'Anonymous'}</b>
                  {item.rating > 0 && <span className="ml-2 text-xs font-bold text-orange-600">{'★'.repeat(item.rating)}</span>}
                  <p className="mt-1 text-sm text-stone-600">{item.message}</p>
                  <div className="mt-2 flex items-center gap-3 text-xs text-stone-400">
                    <span>{new Date(item.created_at).toLocaleString()}</span>
                    {item.contact && (
                      <a href={`mailto:${item.contact}`} className="flex items-center gap-1 text-orange-600 hover:underline"><MessageSquare size={12} /> {item.contact}</a>
                    )}
                  </div>
                </div>
                <button onClick={() => void remove(item.id)} className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* ---------- Hook wrapper for AdminPage ---------- */

export function useSitePanels() {
  return useSiteData();
}
