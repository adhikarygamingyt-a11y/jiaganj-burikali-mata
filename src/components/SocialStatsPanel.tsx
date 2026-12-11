import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Facebook, Eye, Film, Instagram, KeyRound, LoaderCircle,
  RefreshCw, Save, TrendingDown, TrendingUp, Users, Youtube, PlugZap, History, CircleSlash,
} from 'lucide-react';
import { invokeEdgeFunction, supabase } from '@/lib/supabase';

type Platform = 'instagram' | 'facebook' | 'youtube';

type Hist = {
  id: string;
  platform: Platform;
  follower_count: number;
  captured_at: string;
  source: string;
  details: { views?: number; videos?: number } | null;
};

type SettingStatus = {
  platform: Platform;
  enabled: boolean;
  handle_or_id: string | null;
  last_status: string | null;
  last_error: string | null;
  last_synced_at: string | null;
  has_credential: boolean;
};

type Draft = { enabled: boolean; handle_or_id: string; credential: string };

const PLATFORMS: { key: Platform; label: string; icon: typeof Instagram; hint: string; idLabel: string; keyLabel: string; keyHint: string }[] = [
  {
    key: 'youtube',
    label: 'YouTube',
    icon: Youtube,
    hint: 'Subscribers, total views and video count.',
    idLabel: 'Channel ID or handle',
    keyLabel: 'YouTube Data API key',
    keyHint: 'Create one in Google Cloud Console (YouTube Data API v3), then paste it here.',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    icon: Instagram,
    hint: 'Follower count for a Business/Creator account.',
    idLabel: 'Instagram Business User ID',
    keyLabel: 'Instagram access token',
    keyHint: 'From a Meta developer app linked to your Instagram Business account.',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    icon: Facebook,
    hint: 'Page followers and page likes.',
    idLabel: 'Facebook Page ID',
    keyLabel: 'Facebook Page access token',
    keyHint: 'From a Meta developer app with Page permissions.',
  },
];

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) return 'just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return n.toLocaleString('en-IN');
}

function daysAgoIso(d: number): string {
  return new Date(Date.now() - d * 86400000).toISOString();
}

// The most recent snapshot that is at least `days` old, or the oldest snapshot available.
function valueAtLeastDaysOld(hist: Hist[], days: number): number | null {
  if (!hist.length) return null;
  const cutoff = daysAgoIso(days);
  const older = hist.find((h) => h.captured_at <= cutoff);
  if (older) return older.follower_count;
  const oldest = hist[hist.length - 1];
  return oldest.captured_at < cutoff ? oldest.follower_count : null;
}

function Growth({ current, previous }: { current: number | null; previous: number | null }) {
  if (current === null || previous === null) {
    return <span className="text-xs text-stone-400">Needs more history</span>;
  }
  const diff = current - previous;
  if (diff === 0) return <span className="text-xs text-stone-500">No change</span>;
  const up = diff > 0;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-bold ${up ? 'text-green-700' : 'text-red-700'}`}>
      {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      {up ? '+' : ''}{diff.toLocaleString('en-IN')}
    </span>
  );
}

function MiniChart({ hist }: { hist: Hist[] }) {
  const points = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const h of [...hist].reverse()) {
      byDay.set(h.captured_at.slice(0, 10), h.follower_count);
    }
    return Array.from(byDay.entries()).slice(-14);
  }, [hist]);

  if (points.length < 2) {
    return (
      <p className="mt-3 flex items-center gap-2 text-xs text-stone-400">
        <History size={13} /> A growth chart appears after statistics are synced on two or more days.
      </p>
    );
  }
  const min = Math.min(...points.map((p) => p[1]));
  const max = Math.max(...points.map((p) => p[1]));
  const span = max - min || 1;
  return (
    <div className="mt-3 flex h-16 items-end gap-1">
      {points.map(([day, value]) => (
        <div key={day} className="group relative flex-1" title={`${day}: ${fmt(value)}`}>
          <div
            className="w-full rounded-t bg-orange-200 transition-colors group-hover:bg-orange-500"
            style={{ height: `${Math.max(8, ((value - min) / span) * 60)}px` }}
          />
        </div>
      ))}
    </div>
  );
}

export function SocialStatsPanel({ notify }: { notify: (text: string) => void }) {
  const [history, setHistory] = useState<Hist[]>([]);
  const [settings, setSettings] = useState<SettingStatus[]>([]);
  const [drafts, setDrafts] = useState<Record<Platform, Draft>>({
    instagram: { enabled: false, handle_or_id: '', credential: '' },
    facebook: { enabled: false, handle_or_id: '', credential: '' },
    youtube: { enabled: false, handle_or_id: '', credential: '' },
  });
  const [profileUrls, setProfileUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState<Platform | 'all' | null>(null);
  const [saving, setSaving] = useState<Platform | null>(null);
  const [testing, setTesting] = useState<Platform | null>(null);
  const autoSynced = useRef(false);

  const load = useCallback(async () => {
    const [hist, cache] = await Promise.all([
      supabase.from('social_stats_history').select('*').order('captured_at', { ascending: false }).limit(500),
      supabase.from('social_stats_cache').select('platform, profile_url'),
    ]);
    if (hist.data) setHistory(hist.data as Hist[]);
    if (cache.data) {
      const urls: Record<string, string> = {};
      for (const row of cache.data as { platform: string; profile_url: string }[]) {
        urls[row.platform] = row.profile_url || '';
      }
      setProfileUrls(urls);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const resp = await invokeEdgeFunction<{ settings?: SettingStatus[] }>(
      'social-sync',
      { action: 'get_settings' },
      session.access_token
    );
    const body = resp.data;
    if (resp.ok && body?.settings) {
      const rows = body.settings;
      setSettings(rows);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const row of rows) {
          next[row.platform] = {
            enabled: row.enabled,
            handle_or_id: row.handle_or_id || '',
            credential: '',
          };
        }
        return next;
      });
    }
  }, []);

  useEffect(() => {
    (async () => {
      await Promise.all([load(), loadSettings()]);
      setLoading(false);
    })();
  }, [load, loadSettings]);

  const callSync = useCallback(async (platform?: Platform): Promise<Record<string, unknown> | null> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      notify('Sign in again to synchronize');
      return null;
    }
    const resp = await invokeEdgeFunction<Record<string, unknown> & { error?: string }>(
      'social-sync',
      { action: 'sync', ...(platform ? { platform } : {}) },
      session.access_token
    );
    const body = resp.data;
    if (!resp.ok) {
      notify(body?.error || 'Synchronization failed');
      return null;
    }
    return body;
  }, [notify]);

  const sync = useCallback(async (platform?: Platform, silent = false) => {
    setSyncing(platform || 'all');
    const body = await callSync(platform);
    if (body?.results) {
      const results = body.results as { platform: Platform; ok: boolean; error?: string; followers?: number }[];
      const failures = results.filter((r) => !r.ok);
      if (!silent) {
        if (failures.length === results.length && failures.length > 0) {
          notify(failures[0].error || 'Could not fetch statistics');
        } else if (failures.length > 0) {
          notify('Some platforms updated, some failed — see the status notes');
        } else {
          notify('Statistics updated from the platforms');
        }
      }
    }
    await Promise.all([load(), loadSettings()]);
    setSyncing(null);
  }, [callSync, load, loadSettings, notify]);

  // Automatic synchronization: every 30 minutes while this screen is open,
  // plus once shortly after the screen loads.
  useEffect(() => {
    if (loading) return;
    const first = window.setTimeout(() => {
      autoSynced.current = true;
      void sync(undefined, true);
    }, 4000);
    const interval = window.setInterval(() => void sync(undefined, true), 30 * 60 * 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const saveSetting = async (platform: Platform) => {
    setSaving(platform);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      notify('Sign in again to save settings');
      setSaving(null);
      return;
    }
    const draft = drafts[platform];
    const resp = await invokeEdgeFunction<{ error?: string }>(
      'social-sync',
      {
        action: 'save_setting',
        platform,
        enabled: draft.enabled,
        handle_or_id: draft.handle_or_id,
        ...(draft.credential.trim() ? { credential: draft.credential } : {}),
      },
      session.access_token
    );
    const body = resp.data;
    if (!resp.ok || body?.error) {
      notify(body?.error || 'Could not save settings');
    } else {
      notify('Connection settings saved');
      setDrafts((prev) => ({ ...prev, [platform]: { ...prev[platform], credential: '' } }));
      await loadSettings();
    }
    setSaving(null);
  };

  const testConnection = async (platform: Platform) => {
    setTesting(platform);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      notify('Sign in again to test connections');
      setTesting(null);
      return;
    }
    const resp = await invokeEdgeFunction<{ ok?: boolean; label?: string; followers?: number; error?: string }>(
      'social-sync',
      { action: 'test', platform },
      session.access_token
    );
    const body = resp.data;
    if (body?.ok) {
      notify(`Connection works — ${body.label || platform} reports ${fmt(body.followers)}`);
    } else {
      notify(body?.error || 'Connection test failed');
    }
    setTesting(null);
  };

  const saveProfileUrl = async (platform: string) => {
    const { error } = await supabase
      .from('social_stats_cache')
      .update({ profile_url: profileUrls[platform] || '' })
      .eq('platform', platform);
    notify(error ? 'Could not save the profile link' : 'Profile link saved');
  };

  const statusOf = (platform: Platform) => settings.find((s) => s.platform === platform);
  const histOf = useCallback((platform: Platform) => history.filter((h) => h.platform === platform), [history]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-8 text-stone-500">
        <LoaderCircle size={18} className="animate-spin" /> Loading social statistics…
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">Social media</p>
          <h1 className="mt-2 text-4xl font-black tracking-tight">Followers dashboard</h1>
          <p className="mt-2 text-stone-500">
            Live follower and subscriber numbers fetched from each platform's official API. Nothing here is typed in by hand.
          </p>
        </div>
        <button
          onClick={() => void sync()}
          disabled={syncing !== null}
          className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-3 font-bold text-white disabled:opacity-60"
        >
          {syncing === 'all' ? <LoaderCircle size={17} className="animate-spin" /> : <RefreshCw size={17} />}
          {syncing === 'all' ? 'Syncing…' : 'Sync all now'}
        </button>
      </div>

      {!settings.some((s) => s.enabled) && (
        <div className="mt-6 flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>
            No platform is connected yet. Save an API key and account ID for each platform in
            <b> API connections</b> below, switch it on, then press <b>Sync all now</b>. Until then the
            dashboard intentionally shows no numbers instead of showing zeros that are not real.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-5 xl:grid-cols-3">
        {PLATFORMS.map(({ key, label, icon: Icon, hint }) => {
          const hist = histOf(key);
          const current = hist[0]?.follower_count ?? null;
          const latest = hist[0];
          const setting = statusOf(key);
          const day1 = valueAtLeastDaysOld(hist, 1);
          const day7 = valueAtLeastDaysOld(hist, 7);
          const day30 = valueAtLeastDaysOld(hist, 30);
          const details = latest?.details;
          return (
            <div key={key} className="rounded-3xl border border-stone-200 bg-white p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Icon size={20} className={key === 'youtube' ? 'text-red-600' : 'text-orange-600'} />
                  <h2 className="text-xl font-bold">{label}</h2>
                </div>
                {setting?.last_status === 'ok' && <span title="Last sync succeeded"><CheckCircle2 size={18} className="text-green-600" /></span>}
                {setting?.last_status === 'error' && <span title={setting.last_error || 'Last sync failed'}><AlertTriangle size={18} className="text-red-600" /></span>}
                {!setting?.last_status && <span title="Not synced yet"><CircleSlash size={18} className="text-stone-300" /></span>}
              </div>

              {current === null ? (
                <p className="mt-4 text-sm text-stone-500">
                  No data yet. {setting?.has_credential
                    ? 'Press "Sync" to fetch the first numbers.'
                    : 'Connect the account in API connections below.'}
                </p>
              ) : (
                <>
                  <p className="mt-4 text-4xl font-black tracking-tight">{fmt(current)}</p>
                  <p className="text-sm text-stone-500">{key === 'youtube' ? 'subscribers' : 'followers'} · updated {relativeTime(latest?.captured_at)}</p>

                  <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-2xl bg-stone-50 p-3">
                      <dt className="text-stone-500">Daily</dt>
                      <dd><Growth current={current} previous={day1} /></dd>
                    </div>
                    <div className="rounded-2xl bg-stone-50 p-3">
                      <dt className="text-stone-500">Weekly</dt>
                      <dd><Growth current={current} previous={day7} /></dd>
                    </div>
                    <div className="rounded-2xl bg-stone-50 p-3">
                      <dt className="text-stone-500">Monthly</dt>
                      <dd><Growth current={current} previous={day30} /></dd>
                    </div>
                    <div className="rounded-2xl bg-stone-50 p-3">
                      <dt className="text-stone-500">Previous snapshot</dt>
                      <dd><b>{fmt(hist[1]?.follower_count)}</b></dd>
                    </div>
                  </dl>

                  {key === 'youtube' && details && (
                    <dl className="mt-3 flex flex-wrap gap-4 text-sm">
                      <span className="inline-flex items-center gap-1.5 text-stone-600"><Eye size={15} /> {fmt(details.views)} views</span>
                      <span className="inline-flex items-center gap-1.5 text-stone-600"><Film size={15} /> {fmt(details.videos)} videos</span>
                    </dl>
                  )}
                  {key !== 'youtube' && (
                    <p className="mt-3 text-xs text-stone-400">{hint}</p>
                  )}

                  <MiniChart hist={hist} />

                  {hist.length >= 2 && (
                    <p className="mt-2 text-xs text-stone-400">
                      {hist.length} snapshot{hist.length === 1 ? '' : 's'} kept · oldest {relativeTime(hist[hist.length - 1]?.captured_at)}
                    </p>
                  )}
                </>
              )}

              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-xs text-stone-500">
                  {setting?.last_synced_at ? `Last sync ${relativeTime(setting.last_synced_at)}` : 'Never synced'}
                </span>
                <button
                  onClick={() => void sync(key)}
                  disabled={syncing !== null || !setting?.has_credential}
                  className="flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-sm font-bold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                  title={!setting?.has_credential ? 'Save an API key first' : undefined}
                >
                  {syncing === key ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />} Sync
                </button>
              </div>
              {setting?.last_error && (
                <p className="mt-2 rounded-xl bg-red-50 p-2.5 text-xs text-red-700">{setting.last_error}</p>
              )}

              <label className="mt-4 block text-sm font-semibold">
                Public profile link
                <div className="mt-1 flex gap-2">
                  <input
                    value={profileUrls[key] ?? ''}
                    onChange={(e) => setProfileUrls({ ...profileUrls, [key]: e.target.value })}
                    placeholder={`https://${key === 'youtube' ? 'youtube.com/@' : key === 'instagram' ? 'instagram.com/' : 'facebook.com/'}...`}
                    className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 font-normal outline-none focus:border-orange-500"
                  />
                  <button onClick={() => void saveProfileUrl(key)} className="rounded-xl border border-stone-200 px-3 text-sm font-bold text-stone-700 hover:bg-stone-50">Save</button>
                </div>
              </label>
            </div>
          );
        })}
      </div>

      {/* API connections */}
      <section className="mt-10 rounded-3xl border border-stone-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <PlugZap size={20} className="text-orange-600" />
          <h2 className="text-xl font-bold">API connections</h2>
        </div>
        <p className="mt-1 text-sm text-stone-500">
          Keys and tokens are stored on the server only — they are never shown in the browser or included in the public website.
        </p>

        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {PLATFORMS.map(({ key, label, icon: Icon, idLabel, keyLabel, keyHint }) => {
            const setting = statusOf(key);
            const draft = drafts[key];
            const busy = saving === key || testing === key;
            return (
              <div key={key} className="rounded-2xl border border-stone-200 bg-stone-50 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon size={18} className={key === 'youtube' ? 'text-red-600' : 'text-orange-600'} />
                    <b>{label}</b>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${setting?.enabled ? 'bg-green-100 text-green-800' : 'bg-stone-200 text-stone-600'}`}>
                    {setting?.enabled ? 'Connected' : 'Off'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-500">{keyHint}</p>

                <div className="mt-4 grid gap-3">
                  <label className="text-sm font-semibold">
                    {idLabel}
                    <input
                      value={draft.handle_or_id}
                      onChange={(e) => setDrafts({ ...drafts, [key]: { ...draft, handle_or_id: e.target.value } })}
                      placeholder={key === 'youtube' ? 'UC… or @handle' : 'Numeric ID'}
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 font-normal outline-none focus:border-orange-500"
                    />
                  </label>
                  <label className="text-sm font-semibold">
                    {keyLabel}
                    <input
                      value={draft.credential}
                      onChange={(e) => setDrafts({ ...drafts, [key]: { ...draft, credential: e.target.value } })}
                      type="password"
                      autoComplete="off"
                      placeholder={setting?.has_credential ? 'Saved — leave empty to keep it' : 'Paste key or token'}
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 font-normal outline-none focus:border-orange-500"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) => setDrafts({ ...drafts, [key]: { ...draft, enabled: e.target.checked } })}
                    />
                    Automatic synchronization on
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => void saveSetting(key)} disabled={busy} className="flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                      {saving === key ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />} Save
                    </button>
                    <button onClick={() => void testConnection(key)} disabled={busy} className="flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2 text-sm font-bold text-stone-700 hover:bg-white disabled:opacity-60">
                      {testing === key ? <LoaderCircle size={15} className="animate-spin" /> : <KeyRound size={15} />} Test
                    </button>
                  </div>
                  {setting?.last_status === 'ok' && setting.last_synced_at && (
                    <p className="text-xs text-green-700">Last sync succeeded {relativeTime(setting.last_synced_at)}</p>
                  )}
                  {setting?.last_status === 'error' && setting.last_error && (
                    <p className="rounded-xl bg-red-50 p-2.5 text-xs text-red-700">{setting.last_error}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 rounded-2xl bg-stone-50 p-4 text-sm text-stone-600">
          <p className="font-bold">What each platform provides</p>
          <ul className="mt-2 grid gap-1 text-xs">
            <li>· <b>YouTube</b> — subscribers, total channel views, total videos (official YouTube Data API).</li>
            <li>· <b>Instagram</b> — follower count for Business/Creator accounts (official Instagram Graph API). Gained/lost breakdowns are only available to the account owner via Instagram's own insights, not through this public metric.</li>
            <li>· <b>Facebook</b> — page followers and page likes (official Facebook Graph API). Gained/lost breakdowns require Meta's paid marketing insights.</li>
            <li>· Growth (daily/weekly/monthly) is computed from the follower snapshots this dashboard records at every sync. It becomes meaningful after statistics have been collected on at least two different days.</li>
          </ul>
        </div>
      </section>

      {/* History */}
      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold">Synchronization history</h2>
        <p className="mt-1 text-sm text-stone-500">Every snapshot fetched from the platforms, newest first.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase tracking-wider text-stone-500">
              <tr><th className="p-3">When</th><th className="p-3">Platform</th><th className="p-3">Followers / subscribers</th><th className="p-3">Source</th></tr>
            </thead>
            <tbody>
              {history.slice(0, 40).map((h) => (
                <tr key={h.id} className="border-b border-stone-100">
                  <td className="p-3">{new Date(h.captured_at).toLocaleString('en-IN')}</td>
                  <td className="p-3 capitalize">{h.platform}</td>
                  <td className="p-3 font-bold">{fmt(h.follower_count)}</td>
                  <td className="p-3 capitalize text-stone-500">{h.source}</td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr><td colSpan={4} className="p-3 text-stone-500">No snapshots yet — connect a platform and press Sync.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="h-2" />
      <div className="flex items-center gap-2 text-xs text-stone-400">
        <Users size={13} /> Automatic sync runs every 30 minutes while this screen is open, and each time it loads.
      </div>
    </>
  );
}
