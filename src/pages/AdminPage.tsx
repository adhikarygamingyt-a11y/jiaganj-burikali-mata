import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Bot, Brain, CalendarDays, Camera, Check, Edit3, FileText, HeartHandshake, Image as ImageIcon, Inbox, Instagram, KeyRound, LayoutDashboard, LogOut, Mail, MapPin, Menu, Music, Plus, Save, Search, Shield, Smartphone, Sparkles, Trash2, User, UserCog, Users, Video, X, LoaderCircle, Eye, EyeOff } from 'lucide-react';
import { adminChangePassword, invokeEdgeFunction, supabase } from '@/lib/supabase';
import { useAuth, type Profile, type UserRole } from '@/context/AuthContext';
import { shrinkImage } from '@/lib/constants';
import { maskEmail, relativeTime } from '@/lib/userUtils';
import { SocialStatsPanel } from '@/components/SocialStatsPanel';
import { ChatbotPanel } from '@/components/ChatbotPanel';
import { ManageAdminsPanel } from '@/components/ManageAdminsPanel';
import { AboutPanel, ContactPanel, InboxPanel, NearbyPanel, PhotosPanel, SitePanel, VideosPanel, useSitePanels } from '@/components/SitePanels';
import { AndroidAppPanel } from '@/components/AndroidAppPanel';
import { LiveClockBanner } from '@/components/LiveClockBanner';
import { BgmPanel } from '@/components/BgmPanel';
import { AiBrainPanel } from '@/components/AiBrainPanel';
import { FestivalCalendarPanel } from '@/components/FestivalCalendarPanel';
import { DonationAdminPanel } from '@/components/DonationAdminPanel';
import { Toast } from '@/hooks/useToast';

type AdminRecord = { id: string; profile_id: string; role: 'admin' | 'owner'; created_at: string; profile?: Profile };
type LoginRecord = { id: string; user_id: string; logged_in_at: string; device_type: string; browser: string; os: string; location: string; ip: string };
type Section = { id?: string; title: string; slug: string; content: string; display_order: number; is_published: boolean };
type Faq = { id?: string; question: string; answer: string; active: boolean };
type Tab = 'overview' | 'site' | 'contact' | 'photos' | 'videos' | 'near' | 'about' | 'inbox' | 'donations' | 'users' | 'admins' | 'accounts' | 'content' | 'faq' | 'social' | 'chatbot' | 'bgm' | 'festivals' | 'ai-brain' | 'android' | 'settings';

export default function AdminPage() {
  const { user, profile, authKind, signOut, refreshProfile } = useAuth();
  const { config, logo, gallery, setConfig, saveConfig, saveLogo, deleteLogo } = useSitePanels();
  const [tab, setTab] = useState<Tab>('overview');
  const [openMenu, setOpenMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [users, setUsers] = useState<Profile[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [history, setHistory] = useState<LoginRecord[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const notify = (text: string) => { setToast(text); window.setTimeout(() => setToast(''), 3200); };

  const canManageAdmins = authKind === 'admin' && (profile?.role === 'owner' || profile?.role === 'admin');

  const load = async () => {
    setLoading(true);
    const [u, h, s, f] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('login_history').select('*').order('logged_in_at', { ascending: false }).limit(300),
      supabase.from('website_sections').select('*').order('display_order'),
      supabase.from('faq_entries').select('*').order('created_at'),
    ]);
    if (u.data) setUsers(u.data as Profile[]);
    if (h.data) setHistory(h.data as LoginRecord[]);
    if (s.data) setSections(s.data as Section[]);
    if (f.data) setFaqs(f.data as Faq[]);

    // Load admins with profile join
    if (canManageAdmins) {
      const { data: adminRows } = await supabase.from('admins').select('*').order('created_at');
      if (adminRows) {
        const enriched = await Promise.all((adminRows as AdminRecord[]).map(async (a) => {
          const { data: p } = await supabase.from('profiles').select('*').eq('id', a.profile_id).maybeSingle();
          return { ...a, profile: p as Profile | undefined };
        }));
        setAdmins(enriched);
      }
    }
    setLoading(false);
  };

  useEffect(() => { if (profile && authKind === 'admin') void load(); }, [profile, authKind, canManageAdmins]);

  const filteredUsers = useMemo(() => users.filter((item) => `${item.email} ${item.full_name ?? ''} ${item.role} ${item.status} ${history.find((h) => h.user_id === item.id)?.device_type ?? ''}`.toLowerCase().includes(query.toLowerCase())), [users, history, query]);

  const nav = [
    ['overview', 'Overview', LayoutDashboard],
    ['site', 'Site details', Sparkles],
    ['contact', 'Contact & social', Mail],
    ['photos', 'Photos & logo', ImageIcon],
    ['videos', 'Videos', Video],
    ['near', 'Nearby places', MapPin],
    ['about', 'About text', FileText],
    ['inbox', 'Feedback inbox', Inbox],
    ['donations', 'Donations', HeartHandshake],
    ['users', 'Users', Users],
    ...(canManageAdmins ? [['admins', 'Admins', Shield] as const] : []),
    ['accounts', 'Manage Admins', UserCog],
    ['content', 'Content', FileText],
    ['faq', 'HELPER FAQs', BarChart3],
    ['social', 'Social media', Instagram],
    ['chatbot', 'Chatbot', Bot],
    ['bgm', 'Background Music Control', Music],
    ['festivals', 'Festival Calendar', CalendarDays],
    ['ai-brain', 'AI Brain & Panjika', Brain],
    ['android', 'Android & APK', Smartphone],
    ['settings', 'Settings', User],
  ] as const;

  if (!profile || authKind !== 'admin') return null;

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-stone-900">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-stone-200 bg-white/95 px-4 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <button className="md:hidden" onClick={() => setOpenMenu(!openMenu)}><Menu /></button>
          <a href="/" className="flex items-center gap-2.5 text-xl font-black text-orange-700">
            <img src={logo} alt="Temple logo" data-testid="unified-temple-logo" className="h-8 w-8 rounded-full border border-orange-200 object-cover" />
            <span>Community Admin</span>
          </a>
          <span className="hidden rounded-full bg-orange-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-orange-700 sm:inline">{profile.role?.toUpperCase() || 'ADMIN'}</span>
        </div>
        <div className="flex items-center gap-3">
          <LiveClockBanner variant="compact" />
          <span className="hidden text-right sm:block">
            <b className="block text-sm">{profile?.full_name || user?.email}</b>
            <small className="text-stone-500">{maskEmail(user?.email || '')}</small>
          </span>
          <button onClick={() => void signOut()} className="rounded-xl p-2 text-stone-500 hover:bg-stone-100"><LogOut size={18} /></button>
        </div>
      </header>
      <div className="flex">
        <aside className={`${openMenu ? 'block' : 'hidden'} fixed inset-y-16 z-20 w-64 border-r border-stone-200 bg-white p-4 md:static md:block`}>
          <nav className="grid gap-1">
            {nav.map(([key, label, Icon]) => (
              <button key={key} onClick={() => { setTab(key as Tab); setOpenMenu(false); }} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold ${tab === key ? 'bg-orange-600 text-white' : 'text-stone-600 hover:bg-orange-50'}`}>
                <Icon size={17} />{label}
              </button>
            ))}
          </nav>
          <a href="/" className="mt-8 block rounded-xl border border-stone-200 px-3 py-3 text-center text-sm font-semibold text-stone-600">Open public website</a>
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <div className="mx-auto max-w-7xl">
            {tab === 'overview' && <Overview users={users} sections={sections} faqs={faqs} history={history} />}
            {tab === 'site' && <SitePanel config={config} saveConfig={saveConfig} notify={notify} />}
            {tab === 'contact' && <ContactPanel config={config} saveConfig={saveConfig} notify={notify} />}
            {tab === 'photos' && <PhotosPanel logo={logo} gallery={gallery} saveLogo={saveLogo} deleteLogo={deleteLogo} notify={notify} />}
            {tab === 'videos' && <VideosPanel config={config} saveConfig={saveConfig} notify={notify} />}
            {tab === 'near' && <NearbyPanel config={config} saveConfig={saveConfig} notify={notify} />}
            {tab === 'about' && <AboutPanel config={config} saveConfig={saveConfig} notify={notify} />}
            {tab === 'inbox' && <InboxPanel notify={notify} />}
            {tab === 'donations' && <DonationAdminPanel notify={notify} />}
            {tab === 'users' && <UsersPanel users={filteredUsers} history={history} query={query} setQuery={setQuery} />}
            {tab === 'admins' && canManageAdmins && <AdminsPanel admins={admins} onSaved={() => { void load(); }} notify={notify} />}
            {tab === 'accounts' && <ManageAdminsPanel notify={notify} />}
            {tab === 'content' && <ContentPanel sections={sections} setSections={setSections} userId={user?.id || ''} notify={notify} />}
            {tab === 'faq' && <FaqPanel faqs={faqs} setFaqs={setFaqs} userId={user?.id || ''} notify={notify} />}
            {tab === 'social' && <SocialStatsPanel notify={notify} />}
            {tab === 'chatbot' && <ChatbotPanel notify={notify} />}
            {tab === 'bgm' && <BgmPanel config={config} onConfigUpdated={(next) => setConfig(next)} showToast={notify} />}
            {tab === 'festivals' && <FestivalCalendarPanel notify={notify} />}
            {tab === 'ai-brain' && <AiBrainPanel showToast={notify} />}
            {tab === 'android' && <AndroidAppPanel />}
            {tab === 'settings' && <SettingsPanel profile={profile} user={user} notify={notify} onProfileUpdated={() => void refreshProfile()} />}
          </div>
        </main>
      </div>
      <Toast msg={toast} show={Boolean(toast)} />
    </div>
  );
}

function Overview({ users, sections, faqs, history }: { users: Profile[]; sections: Section[]; faqs: Faq[]; history: LoginRecord[] }) {
  const [visits, setVisits] = useState<{ total: number; today: number; week: number; month: number } | null>(null);
  const [activity, setActivity] = useState<{ id: string; actor_email: string; action: string; detail: string | null; created_at: string }[]>([]);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from('site_visits').select('visited_at');
      if (data) {
        const now = Date.now();
        const times = (data as { visited_at: string }[]).map((r) => new Date(r.visited_at).getTime());
        setVisits({
          total: times.length,
          today: times.filter((t) => now - t < 86400000).length,
          week: times.filter((t) => now - t < 7 * 86400000).length,
          month: times.filter((t) => now - t < 30 * 86400000).length,
        });
      }
      const { data: act } = await supabase.from('admin_activity').select('*').order('created_at', { ascending: false }).limit(10);
      if (act) setActivity(act as { id: string; actor_email: string; action: string; detail: string | null; created_at: string }[]);
    })();
  }, []);

  return (
    <>
      <div className="mb-6">
        <LiveClockBanner variant="admin" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total visitors" value={visits?.total ?? 0} icon={Users} />
        <Stat label="Visitors today" value={visits?.today ?? 0} icon={Eye} />
        <Stat label="This week" value={visits?.week ?? 0} icon={BarChart3} />
        <Stat label="This month" value={visits?.month ?? 0} icon={FileText} />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-stone-200 bg-white p-6">
          <h2 className="text-xl font-bold">Recent admin activity</h2>
          <p className="mt-1 text-sm text-stone-500">The latest content changes made from this panel.</p>
          <div className="mt-5 grid gap-2">
            {activity.map((item) => (
              <div key={item.id} className="rounded-2xl bg-stone-50 px-4 py-3 text-sm">
                <b>{item.action}</b>
                <p className="text-stone-500">{item.actor_email}{item.detail ? ` · ${item.detail}` : ''} · {relativeTime(item.created_at)}</p>
              </div>
            ))}
            {activity.length === 0 && <p className="text-sm text-stone-500">Content changes will appear here as administrators edit the website.</p>}
          </div>
        </section>
        <section className="rounded-3xl border border-stone-200 bg-white p-6">
          <h2 className="text-xl font-bold">Recent sign-ins</h2>
          <div className="mt-5 grid gap-2">
            {history.slice(0, 8).map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 px-4 py-3 text-sm">
                <div>
                  <b>{maskEmail(users.find((u) => u.id === entry.user_id)?.email || 'Unknown user')}</b>
                  <p className="text-stone-500">{entry.device_type} · {entry.browser} · {entry.os} · {entry.location}</p>
                </div>
                <span className="text-stone-500">{relativeTime(entry.logged_in_at)}</span>
              </div>
            ))}
            {history.length === 0 && <p className="text-sm text-stone-500">Login history will appear here after users sign in.</p>}
          </div>
        </section>
      </div>
    </>
  );
}

function PageTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">{eyebrow}</p>
      <h1 className="mt-2 text-4xl font-black tracking-tight">{title}</h1>
      <p className="mt-2 text-stone-500">{description}</p>
    </div>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Users }) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-5">
      <Icon className="text-orange-600" size={21} />
      <p className="mt-4 text-sm text-stone-500">{label}</p>
      <b className="text-3xl">{value}</b>
    </div>
  );
}

function UsersPanel({ users, history, query, setQuery }: { users: Profile[]; history: LoginRecord[]; query: string; setQuery: (value: string) => void }) {
  return (
    <>
      <PageTitle eyebrow="Community" title="All users" description="Search members and inspect their recent login context." />
      <div className="mt-8 rounded-3xl border border-stone-200 bg-white p-5">
        <div className="relative">
          <Search className="absolute left-3 top-3 text-stone-400" size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, role, device, or location" className="w-full rounded-xl border border-stone-200 py-3 pl-10 pr-4 outline-none focus:border-orange-500" />
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="p-3">User</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Last login</th><th className="p-3">Context</th>
              </tr>
            </thead>
            <tbody>
              {users.map((item) => {
                const login = history.find((entry) => entry.user_id === item.id);
                return (
                  <tr key={item.id} className="border-b border-stone-100">
                    <td className="p-3"><b>{item.full_name || 'Unnamed user'}</b><small className="block text-stone-500">{maskEmail(item.email)}</small></td>
                    <td className="p-3"><span className="rounded-full bg-orange-100 px-2 py-1 text-xs font-bold text-orange-800">{item.role.toUpperCase()}</span></td>
                    <td className="p-3">{item.status}</td>
                    <td className="p-3">{login ? relativeTime(login.logged_in_at) : 'No session'}</td>
                    <td className="p-3 text-stone-500">{login ? `${login.device_type} · ${login.location}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {users.length === 0 && <p className="p-5 text-sm text-stone-500">No matching users.</p>}
        </div>
      </div>
    </>
  );
}

function AdminsPanel({ admins, onSaved, notify }: { admins: AdminRecord[]; onSaved: () => void; notify: (text: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'admin' | 'owner'>('admin');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const create = async () => {
    if (!email.trim() || !password.trim()) {
      notify('Email and password are required');
      return;
    }
    if (password.length < 6) {
      notify('Password must be at least 6 characters');
      return;
    }
    setBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        notify('You must be signed in to create an admin');
        setBusy(false);
        return;
      }

      const response = await invokeEdgeFunction<{ error?: string }>(
        'create-admin',
        {
          email: email.trim().toLowerCase(),
          password,
          fullName: fullName.trim() || null,
          role,
        },
        session.access_token
      );

      const result = response.data;
      if (!response.ok) {
        notify(result?.error || 'Could not create admin account');
      } else {
        notify('Admin account created — they can now sign in');
        setEmail('');
        setPassword('');
        setFullName('');
        setRole('admin');
        onSaved();
      }
    } catch {
      notify('Network error — could not reach the server');
    }
    setBusy(false);
  };

  const remove = async (id: string) => {
    if (!window.confirm('Remove this admin assignment?')) return;
    const { error } = await supabase.from('admins').delete().eq('id', id);
    notify(error ? 'Could not remove administrator' : 'Administrator removed');
    if (!error) onSaved();
  };

  return (
    <>
      <PageTitle eyebrow="Access control" title="Admins list" description="Create new admin accounts with a custom password. New admins can sign in immediately." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Add a new admin</h2>
        <p className="mt-1 text-sm text-stone-500">The new admin will be able to sign in with this email and password right away.</p>
        <div className="mt-5 grid gap-3">
          <label className="text-sm font-semibold">Full name (optional)
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Arnab Adhikari" className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
          </label>
          <label className="text-sm font-semibold">Email
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="new.admin@gmail.com" className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
          </label>
          <label className="text-sm font-semibold">Password
            <div className="relative">
              <input value={password} onChange={(e) => setPassword(e.target.value)} type={showPassword ? 'text' : 'password'} minLength={6} placeholder="At least 6 characters" className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3.5 text-stone-400">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </label>
          <label className="text-sm font-semibold">Role
            <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'owner')} className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500">
              <option value="admin">ADMIN</option>
              <option value="owner">OWNER</option>
            </select>
          </label>
          <button onClick={() => void create()} disabled={busy} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white disabled:opacity-60">
            {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Plus size={17} />}
            {busy ? 'Creating…' : 'Create admin account'}
          </button>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Current administrators</h2>
        <div className="mt-5 grid gap-3">
          {admins.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4">
              <div>
                <b>{item.profile?.full_name || 'Unnamed admin'}</b>
                <p className="text-sm text-stone-500">{maskEmail(item.profile?.email || item.profile_id)}</p>
                <span className="mt-1 inline-block rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-800">{item.role.toUpperCase()}</span>
                <p className="mt-1 text-xs text-stone-400">Added {new Date(item.created_at).toLocaleDateString()}</p>
              </div>
              <button onClick={() => void remove(item.id)} className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50"><Trash2 size={17} /></button>
            </div>
          ))}
          {admins.length === 0 && <p className="text-sm text-stone-500">No administrators found.</p>}
        </div>
      </section>
    </>
  );
}

function ContentPanel({ sections, setSections, userId, notify }: { sections: Section[]; setSections: (items: Section[]) => void; userId: string; notify: (text: string) => void }) {
  const [draft, setDraft] = useState<Section | null>(null);
  const save = async () => {
    if (!draft?.title || !draft.slug) { notify('Title and slug are required'); return; }
    const { data, error } = await supabase.from('website_sections').upsert({ ...draft, created_by: userId }).select().maybeSingle();
    if (data) setSections([...sections.filter((x) => x.id !== data.id), data as Section].sort((a, b) => a.display_order - b.display_order));
    notify(error ? 'Could not save section' : 'Section saved');
    if (!error) setDraft(null);
  };
  const remove = async (id: string) => {
    if (!window.confirm('Delete this section?')) return;
    const { error } = await supabase.from('website_sections').delete().eq('id', id);
    if (!error) setSections(sections.filter((x) => x.id !== id));
    notify(error ? 'Could not delete section' : 'Section deleted');
  };
  return (
    <>
      <PageTitle eyebrow="Website builder" title="Content sections" description="Create, edit, reorder, and publish public sections." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <button onClick={() => setDraft({ title: '', slug: '', content: '', display_order: sections.length, is_published: false })} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white"><Plus size={17} /> New section</button>
        {draft && (
          <div className="mt-5 grid gap-3 rounded-2xl bg-orange-50 p-4">
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Section title" className="rounded-xl border border-stone-200 px-3 py-2" />
            <input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} placeholder="slug" className="rounded-xl border border-stone-200 px-3 py-2" />
            <textarea value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} placeholder="Content or markdown" className="min-h-36 rounded-xl border border-stone-200 px-3 py-2" />
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={draft.is_published} onChange={(e) => setDraft({ ...draft, is_published: e.target.checked })} /> Published</label>
            <div className="flex gap-2"><button onClick={() => void save()} className="rounded-xl bg-orange-600 px-4 py-2 font-bold text-white">Save</button><button onClick={() => setDraft(null)} className="rounded-xl border px-4 py-2 font-bold">Cancel</button></div>
          </div>
        )}
        <div className="mt-5 grid gap-3">
          {sections.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4">
              <div><b>{item.title}</b><p className="text-sm text-stone-500">/{item.slug} · {item.is_published ? 'Published' : 'Draft'}</p></div>
              <div className="flex gap-2"><button onClick={() => setDraft(item)} className="rounded-xl border p-2 text-orange-700"><Edit3 size={17} /></button><button onClick={() => item.id && void remove(item.id)} className="rounded-xl border p-2 text-red-600"><Trash2 size={17} /></button></div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function FaqPanel({ faqs, setFaqs, userId, notify }: { faqs: Faq[]; setFaqs: (items: Faq[]) => void; userId: string; notify: (text: string) => void }) {
  const [draft, setDraft] = useState<Faq | null>(null);
  const save = async () => {
    if (!draft?.question || !draft.answer) { notify('Question and answer are required'); return; }
    const { data, error } = await supabase.from('faq_entries').upsert({ ...draft, created_by: userId }).select().maybeSingle();
    if (data) setFaqs([...faqs.filter((x) => x.id !== data.id), data as Faq]);
    notify(error ? 'Could not save FAQ' : 'FAQ saved');
    if (!error) setDraft(null);
  };
  return (
    <>
      <PageTitle eyebrow="HELPER knowledge" title="FAQ entries" description="These answers power the public HELPER support widget." />
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <button onClick={() => setDraft({ question: '', answer: '', active: true })} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white"><Plus size={17} /> Add FAQ</button>
        {draft && (
          <div className="mt-5 grid gap-3 rounded-2xl bg-orange-50 p-4">
            <input value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} placeholder="Question" className="rounded-xl border border-stone-200 px-3 py-2" />
            <textarea value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} placeholder="Answer" className="min-h-28 rounded-xl border border-stone-200 px-3 py-2" />
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> Active</label>
            <div className="flex gap-2"><button onClick={() => void save()} className="rounded-xl bg-orange-600 px-4 py-2 font-bold text-white">Save</button><button onClick={() => setDraft(null)} className="rounded-xl border px-4 py-2 font-bold">Cancel</button></div>
          </div>
        )}
        <div className="mt-5 grid gap-3">
          {faqs.map((item) => (
            <div key={item.id} className="rounded-2xl bg-stone-50 p-4">
              <div className="flex justify-between gap-3"><b>{item.question}</b><button onClick={() => setDraft(item)} className="text-orange-700"><Edit3 size={17} /></button></div>
              <p className="mt-1 text-sm text-stone-600">{item.answer}</p>
              <span className="mt-2 inline-block text-xs font-bold text-stone-500">{item.active ? 'Active' : 'Hidden'}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function SettingsPanel({ profile, user, notify, onProfileUpdated }: { profile: Profile | null; user: { id: string; email?: string } | null; notify: (text: string) => void; onProfileUpdated: () => void }) {
  const [name, setName] = useState(profile?.full_name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? '');
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  const saveName = async () => {
    if (!user) return;
    setNameBusy(true);
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() || null }).eq('id', user.id);
    if (error) notify('Could not save display name');
    else { notify('Display name updated'); onProfileUpdated(); }
    setNameBusy(false);
  };

  const handleAvatarChange = async (file: File) => {
    if (!user) return;
    setAvatarBusy(true);
    try {
      const data = await shrinkImage(file, 256, 0.85);
      const { error } = await supabase.from('profiles').update({ avatar_url: data }).eq('id', user.id);
      if (error) notify('Could not update profile picture');
      else { setAvatarUrl(data); notify('Profile picture updated'); onProfileUpdated(); }
    } catch {
      notify('Could not process the image');
    }
    setAvatarBusy(false);
  };

  const removeAvatar = async () => {
    if (!user) return;
    setAvatarBusy(true);
    const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id);
    if (error) notify('Could not remove profile picture');
    else { setAvatarUrl(''); notify('Profile picture removed'); onProfileUpdated(); }
    setAvatarBusy(false);
  };

  const changePassword = async () => {
    if (!currentPassword) { notify('Enter your current password'); return; }
    if (newPassword.length < 8) { notify('New password must be at least 8 characters'); return; }
    if (newPassword !== confirmPassword) { notify('Passwords do not match'); return; }
    setPwBusy(true);
    const res = await adminChangePassword({ currentPassword, newPassword });
    if (!res.ok) notify(res.error || 'Could not change password');
    else {
      notify('Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
    setPwBusy(false);
  };

  return (
    <>
      <PageTitle eyebrow="Your account" title="Settings" description="Update your display name, profile picture, and password." />

      {/* Profile picture */}
      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Profile picture</h2>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          <div className="h-24 w-24 overflow-hidden rounded-2xl bg-orange-100 text-orange-700">
            {avatarUrl ? <img src={avatarUrl} alt="Profile" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center"><Camera size={28} /></div>}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700">
              {avatarBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Camera size={16} />}
              {avatarBusy ? 'Uploading…' : 'Upload new'}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleAvatarChange(f); e.target.value = ''; }} />
            </label>
            {avatarUrl && (
              <button onClick={() => void removeAvatar()} disabled={avatarBusy} className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-60">
                <Trash2 size={16} /> Remove
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Display name */}
      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Display name</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="min-w-[200px] flex-1 rounded-xl border border-stone-200 px-4 py-3 outline-none focus:border-orange-500" />
          <button onClick={() => void saveName()} disabled={nameBusy} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white disabled:opacity-60">
            {nameBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}
            Save name
          </button>
        </div>
      </section>

      {/* Change password */}
      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound size={18} className="text-orange-600" /> Change password</h2>
        <p className="mt-1 text-sm text-stone-500">Enter your current password and choose a new password (minimum 8 characters). You&apos;ll stay signed in after updating it.</p>
        <div className="mt-5 grid max-w-md gap-3">
          <label className="text-sm font-semibold">Current password
            <div className="relative">
              <input value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} type={showCurrent ? 'text' : 'password'} placeholder="Enter current password" className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 outline-none focus:border-orange-500" />
              <button type="button" onClick={() => setShowCurrent(!showCurrent)} className="absolute right-3 top-3.5 text-stone-400">{showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </label>
          <label className="text-sm font-semibold">New password
            <div className="relative">
              <input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type={showNew ? 'text' : 'password'} minLength={8} placeholder="At least 8 characters" className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 outline-none focus:border-orange-500" />
              <button type="button" onClick={() => setShowNew(!showNew)} className="absolute right-3 top-3.5 text-stone-400">{showNew ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </label>
          <label className="text-sm font-semibold">Confirm new password
            <div className="relative">
              <input value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} type={showConfirm ? 'text' : 'password'} minLength={8} placeholder="Re-enter the new password" className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 outline-none focus:border-orange-500" />
              <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-3.5 text-stone-400">{showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </label>
          <button onClick={() => void changePassword()} disabled={pwBusy} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white disabled:opacity-60">
            {pwBusy ? <LoaderCircle size={16} className="animate-spin" /> : <KeyRound size={16} />}
            {pwBusy ? 'Changing…' : 'Change password'}
          </button>
        </div>
      </section>
    </>
  );
}
