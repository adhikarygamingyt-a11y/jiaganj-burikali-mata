import { useCallback, useEffect, useState } from 'react';
import {
  Bot, Edit3, EyeOff, Eye, LoaderCircle, MessageSquare, Plus, Save, Trash2, History,
} from 'lucide-react';
import { invokeEdgeFunction, supabase } from '@/lib/supabase';
import { useSiteData } from '@/hooks/useSiteData';

type Knowledge = {
  id?: string;
  title: string;
  content: string;
  keywords: string;
  active: boolean;
};

type ChatMessage = {
  id: string;
  session_id: string;
  role: 'visitor' | 'bot';
  content: string;
  has_image: boolean;
  created_at: string;
};

type Settings = {
  enabled: boolean;
  bot_name: string;
  welcome_message: string;
  fallback_message: string;
  contact_email: string;
  contact_phone: string;
  accent_color: string;
  language: 'en' | 'bn' | 'hi' | 'auto';
  allow_images: boolean;
  logo: string | null;
  logo_shape: 'circle' | 'rounded' | 'square';
  logo_size: number;
};

const FALLBACK_BN =
  'দুঃখিত, এই তথ্যটি বর্তমানে আমাদের কাছে উপলব্ধ নেই। সঠিক তথ্যের জন্য অনুগ্রহ করে মন্দিরের প্রশাসনের সঙ্গে যোগাযোগ করুন।';

export function ChatbotPanel({ notify }: { notify: (text: string) => void }) {
  const { logo: unifiedLogo } = useSiteData();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [knowledge, setKnowledge] = useState<Knowledge[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState<Knowledge | null>(null);
  const [aiKey, setAiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [aiStatus, setAiStatus] = useState<{
    connected: boolean;
    sourceLabelBn?: string;
    primaryModel?: string;
    fallbackModel?: string;
    lastVerifiedAt?: string | null;
    lastLatencyMs?: number | null;
    lastStatusOk?: boolean | null;
    lastError?: string | null;
  } | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    latencyMs: number;
    model: string | null;
    reply?: string;
    error?: string;
  } | null>(null);
  const [tab, setTab] = useState<'settings' | 'knowledge' | 'history'>('settings');

  const load = useCallback(async () => {
    const [s, k, m, st] = await Promise.all([
      supabase
        .from('chatbot_settings')
        .select('enabled, bot_name, welcome_message, fallback_message, contact_email, contact_phone, accent_color, language, allow_images, logo, logo_shape, logo_size')
        .eq('id', 1)
        .maybeSingle(),
      supabase.from('chatbot_knowledge').select('*').order('created_at', { ascending: false }),
      supabase.from('chat_messages').select('*').order('created_at', { ascending: false }).limit(200),
      invokeEdgeFunction<{
        connected: boolean;
        sourceLabelBn?: string;
        primaryModel?: string;
        fallbackModel?: string;
        lastVerifiedAt?: string | null;
        lastLatencyMs?: number | null;
        lastStatusOk?: boolean | null;
        lastError?: string | null;
      }>('chat-ai', { action: 'status' }),
    ]);
    if (s.data) setSettings(s.data as unknown as Settings);
    if (k.data) setKnowledge(k.data as Knowledge[]);
    if (m.data) setMessages(m.data as ChatMessage[]);
    if (st.ok && st.data) setAiStatus(st.data);
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (!settings) {
    return (
      <div className="flex items-center gap-2 p-8 text-stone-500">
        <LoaderCircle size={18} className="animate-spin" /> Loading chatbot settings…
      </div>
    );
  }

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setSettings({ ...settings, [key]: value });

  const saveSettings = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('chatbot_settings')
      .update({ ...settings, updated_at: new Date().toISOString() })
      .eq('id', 1);
    notify(error ? 'Could not save chatbot settings' : 'Chatbot settings saved — changes are live immediately');
    setSaving(false);
  };

  const saveAiKey = async () => {
    if (!aiKey.trim()) return;
    setSavingKey(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      notify('Sign in again to save the key');
      setSavingKey(false);
      return;
    }
    const resp = await invokeEdgeFunction<{ error?: string; success?: boolean }>(
      'chat-ai',
      { action: 'save_key', key: aiKey.trim() },
      session.access_token
    );
    const body = resp.data;
    if (!resp.ok || body?.error) {
      notify(body?.error || 'Could not save the AI key');
    } else {
      notify('AI key saved — the chatbot now uses real AI answers');
      setAiKey('');
      await load();
    }
    setSavingKey(false);
  };

  const testAiConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      notify('Sign in again to test the connection');
      setTestingConnection(false);
      return;
    }
    const resp = await invokeEdgeFunction<{
      ok: boolean;
      connected: boolean;
      latencyMs: number;
      model: string | null;
      reply?: string;
      error?: string;
    }>('chat-ai', { action: 'test_connection' }, session.access_token);
    if (resp.data) {
      setTestResult({
        ok: Boolean(resp.data.ok),
        latencyMs: resp.data.latencyMs ?? 0,
        model: resp.data.model ?? null,
        reply: resp.data.reply,
        error: resp.data.error,
      });
      await load();
      notify(
        resp.data.ok
          ? `Google AI Studio API সংযোগ সফল (${(resp.data.latencyMs / 1000).toFixed(1)}s)`
          : 'Google AI Studio API সংযোগ পরীক্ষা ব্যর্থ হয়েছে'
      );
    } else {
      notify('Could not reach connection check endpoint');
    }
    setTestingConnection(false);
  };

  const saveKnowledge = async () => {
    if (!draft?.title.trim() || !draft.content.trim()) {
      notify('Title and content are required');
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('chatbot_knowledge')
      .upsert({ ...draft, created_by: user?.id })
      .select()
      .maybeSingle();
    if (data) {
      setKnowledge((prev) => [data as Knowledge, ...prev.filter((x) => x.id !== (data as Knowledge).id)]);
    }
    notify(error ? 'Could not save knowledge entry' : 'Knowledge saved — the chatbot can use it now');
    if (!error) setDraft(null);
  };

  const removeKnowledge = async (id: string) => {
    if (!window.confirm('Delete this knowledge entry?')) return;
    const { error } = await supabase.from('chatbot_knowledge').delete().eq('id', id);
    if (!error) setKnowledge((prev) => prev.filter((k) => k.id !== id));
    notify(error ? 'Could not delete entry' : 'Entry deleted');
  };

  const clearHistory = async () => {
    if (!window.confirm('Delete all recorded conversations? This cannot be undone.')) return;
    const { error } = await supabase.from('chat_messages').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (!error) setMessages([]);
    notify(error ? 'Could not clear history' : 'History cleared');
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">Chatbot</p>
          <h1 className="mt-2 text-4xl font-black tracking-tight">Chatbot management</h1>
          <p className="mt-2 text-stone-500">Control the visitor assistant: appearance, knowledge, and conversations.</p>
        </div>
        <div className="flex gap-2 rounded-2xl border border-stone-200 bg-white p-1">
          {([['settings', 'Settings'], ['knowledge', 'Knowledge'], ['history', 'History']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === key ? 'bg-orange-600 text-white' : 'text-stone-600 hover:bg-orange-50'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'settings' && (
        <section className="mt-8 grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border border-stone-200 bg-white p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold"><Bot size={18} className="text-orange-600" /> Appearance & behavior</h2>
            <div className="mt-5 grid gap-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={settings.enabled} onChange={(e) => update('enabled', e.target.checked)} />
                Chatbot enabled (visible to visitors)
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={settings.allow_images} onChange={(e) => update('allow_images', e.target.checked)} />
                Allow visitors to upload images
              </label>
              <label className="text-sm font-semibold">Bot name
                <input value={settings.bot_name} onChange={(e) => update('bot_name', e.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
              </label>
              <label className="text-sm font-semibold">Welcome message
                <textarea value={settings.welcome_message} onChange={(e) => update('welcome_message', e.target.value)} className="mt-1 min-h-20 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
              </label>
              <label className="text-sm font-semibold">Fallback message (shown when the bot cannot answer)
                <textarea value={settings.fallback_message} onChange={(e) => update('fallback_message', e.target.value)} placeholder={FALLBACK_BN} className="mt-1 min-h-20 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
              </label>
            </div>
          </div>

          <div className="grid gap-5">
            <div className="rounded-3xl border border-stone-200 bg-white p-6">
              <h2 className="text-lg font-bold">Contact administration button</h2>
              <p className="mt-1 text-sm text-stone-500">Shown inside the chat when the bot cannot answer.</p>
              <div className="mt-4 grid gap-3">
                <label className="text-sm font-semibold">Contact email
                  <input type="email" value={settings.contact_email} onChange={(e) => update('contact_email', e.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
                </label>
                <label className="text-sm font-semibold">Contact phone (optional)
                  <input value={settings.contact_phone} onChange={(e) => update('contact_phone', e.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
                </label>
              </div>
            </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-6" data-testid="chatbot-unified-logo-info">
            <h2 className="text-lg font-bold">Chatbot logo (Synced with Temple Logo)</h2>
            <p className="mt-1 text-sm text-stone-500">
              Automatically uses the single Temple Logo. To replace the logo everywhere (website, pages, and chatbot), update it once under <b>Photos &amp; logo</b>.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-5">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden bg-orange-100 text-orange-700" style={{ borderRadius: settings.logo_shape === 'circle' ? '9999px' : settings.logo_shape === 'square' ? '0.5rem' : '1rem' }}>
                {unifiedLogo
                  ? <img src={unifiedLogo} alt="Unified temple logo preview" className="h-full w-full object-cover" />
                  : <Bot size={30} />}
              </div>
              <div className="text-xs text-stone-500">
                <p className="font-semibold text-stone-700">Single logo mode active</p>
                <p className="mt-1">Adjust shape and size below if needed.</p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Shape
                <select value={settings.logo_shape} onChange={(e) => update('logo_shape', e.target.value as Settings['logo_shape'])} className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500">
                  <option value="circle">Circle</option>
                  <option value="rounded">Rounded square</option>
                  <option value="square">Square</option>
                </select>
              </label>
              <label className="text-sm font-semibold">Size ({settings.logo_size}px)
                <input type="range" min={24} max={64} step={4} value={settings.logo_size} onChange={(e) => update('logo_size', Number(e.target.value))} className="mt-3 w-full accent-orange-600" />
              </label>
            </div>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-6">
            <h2 className="text-lg font-bold">Colors & language</h2>
              <div className="mt-4 grid gap-3">
                <label className="text-sm font-semibold">Accent color
                  <div className="mt-1 flex gap-2">
                    <input type="color" value={settings.accent_color} onChange={(e) => update('accent_color', e.target.value)} className="h-11 w-16 rounded-xl border border-stone-200" />
                    <input value={settings.accent_color} onChange={(e) => update('accent_color', e.target.value)} className="min-w-0 flex-1 rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500" />
                  </div>
                </label>
                <label className="text-sm font-semibold">Response language
                  <select value={settings.language} onChange={(e) => update('language', e.target.value as Settings['language'])} className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500">
                    <option value="bn">বাংলা / Bengali (ডিফল্ট)</option>
                    <option value="auto">Automatic (ব্যবহারকারীর ভাষায়)</option>
                    <option value="en">English</option>
                    <option value="hi">হিন্দি / Hindi</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Google AI Studio API সংযোগ</h2>
                <p className="mt-1 text-sm text-stone-500">
                  এখান থেকে সরাসরি দেখতে পারবেন চ্যাটবট Google AI Studio-র সাথে সংযুক্ত আছে কি না। দ্রুত উত্তরের জন্য প্রাইমারি মডেল <b>{aiStatus?.primaryModel || 'gemini-3.5-flash-lite'}</b> ব্যবহৃত হচ্ছে।
                </p>
              </div>
              <button
                type="button"
                data-testid="test-ai-connection-btn"
                onClick={() => void testAiConnection()}
                disabled={testingConnection}
                className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-700 hover:bg-orange-100 disabled:opacity-60"
              >
                {testingConnection ? <LoaderCircle size={15} className="animate-spin" /> : null}
                {testingConnection ? 'পরীক্ষা চলছে…' : 'লাইভ সংযোগ পরীক্ষা করুন'}
              </button>
            </div>

            {aiStatus && (
              <div
                data-testid="admin-ai-status-card"
                className={`mt-4 rounded-2xl border p-4 text-sm ${
                  aiStatus.connected
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${aiStatus.connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {aiStatus.sourceLabelBn || (aiStatus.connected ? 'Google AI Studio API সংযুক্ত' : 'সংযুক্ত নয়')}
                  </b>
                  {aiStatus.lastLatencyMs ? (
                    <span className="text-xs font-semibold">শেষ উত্তরের সময়: {(aiStatus.lastLatencyMs / 1000).toFixed(2)} সেকেন্ড</span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs opacity-80">
                  প্রাইমারি মডেল: {aiStatus.primaryModel || 'gemini-3.5-flash-lite'} · ব্যাকআপ: {aiStatus.fallbackModel || 'gemini-4-hydrogen'}
                  {aiStatus.lastVerifiedAt ? ` · সর্বশেষ যাচাই: ${new Date(aiStatus.lastVerifiedAt).toLocaleTimeString('en-IN')}` : ''}
                </p>
              </div>
            )}

            {testResult && (
              <div
                data-testid="admin-ai-test-result"
                className={`mt-3 rounded-2xl border p-3 text-xs ${
                  testResult.ok
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                {testResult.ok
                  ? `✅ সংযোগ সফল! মডেল: ${testResult.model} · সময় লেগেছে: ${(testResult.latencyMs / 1000).toFixed(2)} সেকেন্ড (${testResult.reply || 'OK'})`
                  : `❌ সংযোগ ব্যর্থ (${(testResult.latencyMs / 1000).toFixed(1)}s): ${testResult.error || 'Unknown error'}`}
              </div>
            )}

            <p className="mt-4 text-xs text-stone-500">
              চাইলে বিকল্প Google Gemini API কী নিচে যুক্ত করতে পারেন (সার্ভারে নিরাপদভাবে সংরক্ষিত থাকে, ব্রাউজারে কখনো দেখানো হয় না)।
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                type="password"
                autoComplete="off"
                value={aiKey}
                onChange={(e) => setAiKey(e.target.value)}
                placeholder="Paste Gemini API key"
                className="min-w-[240px] flex-1 rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
              />
              <button onClick={() => void saveAiKey()} disabled={savingKey || !aiKey.trim()} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white disabled:opacity-60">
                {savingKey ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save key
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <button onClick={() => void saveSettings()} disabled={saving} className="flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-3 font-bold text-white disabled:opacity-60">
              {saving ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />}
              {saving ? 'Saving…' : 'Save all settings'}
            </button>
          </div>
        </section>
      )}

      {tab === 'knowledge' && (
        <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
          <button onClick={() => setDraft({ title: '', content: '', keywords: '', active: true })} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white">
            <Plus size={17} /> Add knowledge
          </button>
          {draft && (
            <div className="mt-5 grid gap-3 rounded-2xl bg-orange-50 p-4">
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Title (e.g. Kali Puja 2026 schedule)" className="rounded-xl border border-stone-200 px-3 py-2" />
              <textarea value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} placeholder="The verified information the chatbot may tell visitors" className="min-h-28 rounded-xl border border-stone-200 px-3 py-2" />
              <input value={draft.keywords} onChange={(e) => setDraft({ ...draft, keywords: e.target.value })} placeholder="Keywords (comma separated, optional)" className="rounded-xl border border-stone-200 px-3 py-2" />
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} /> Active
              </label>
              <div className="flex gap-2">
                <button onClick={() => void saveKnowledge()} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 font-bold text-white"><Save size={15} /> Save</button>
                <button onClick={() => setDraft(null)} className="rounded-xl border px-4 py-2 font-bold">Cancel</button>
              </div>
            </div>
          )}
          <div className="mt-5 grid gap-3">
            {knowledge.map((item) => (
              <div key={item.id} className="rounded-2xl bg-stone-50 p-4">
                <div className="flex justify-between gap-3">
                  <b>{item.title}</b>
                  <div className="flex gap-2">
                    <button onClick={() => setDraft(item)} className="text-orange-700"><Edit3 size={16} /></button>
                    <button onClick={() => item.id && void removeKnowledge(item.id)} className="text-red-600"><Trash2 size={16} /></button>
                  </div>
                </div>
                <p className="mt-1 text-sm text-stone-600">{item.content}</p>
                <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-stone-500">
                  {item.active ? <Eye size={12} /> : <EyeOff size={12} />} {item.active ? 'Active' : 'Hidden'}
                </span>
              </div>
            ))}
            {knowledge.length === 0 && <p className="text-sm text-stone-500">No knowledge entries yet. Add verified facts the chatbot should know.</p>}
          </div>
        </section>
      )}

      {tab === 'history' && (
        <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold"><MessageSquare size={18} className="text-orange-600" /> Visitor conversations</h2>
            <button onClick={() => void clearHistory()} className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2 text-sm font-bold text-red-600 hover:bg-red-50">
              <Trash2 size={15} /> Clear history
            </button>
          </div>
          <p className="mt-1 text-sm text-stone-500">Questions visitors asked and how the bot answered. Uploaded images are never stored.</p>
          <div className="mt-5 grid gap-2">
            {messages.map((m) => (
              <div key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-stone-50 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-xs font-bold ${m.role === 'visitor' ? 'bg-stone-200 text-stone-700' : 'bg-orange-100 text-orange-800'}`}>
                    {m.role === 'visitor' ? 'Visitor' : 'Bot'}
                  </span>
                  {m.has_image && <span className="mr-2 inline-flex items-center gap-1 text-xs text-stone-400"><History size={11} /> with image</span>}
                  <span className="text-stone-700">{m.content}</span>
                </div>
                <span className="text-xs text-stone-400">{new Date(m.created_at).toLocaleString('en-IN')}</span>
              </div>
            ))}
            {messages.length === 0 && <p className="text-sm text-stone-500">No conversations recorded yet.</p>}
          </div>
        </section>
      )}
    </>
  );
}
