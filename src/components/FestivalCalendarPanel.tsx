import { useEffect, useState } from 'react';
import {
  Calendar,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiBaseUrl } from '@/lib/supabase';
import {
  deleteFestivalOverrideFromFirestore,
  syncFestivalOverrideToFirestore,
  syncFestivalSettingsToFirestore,
} from '@/firebase';
import type {
  AutomatedFestivalItemDto,
  FestivalCalendarSnapshotDto,
  FestivalCategory,
  FestivalOverrideDto,
  FestivalSettingsDto,
} from '@/hooks/useFestivalCalendar';

function getAuthHeaders(): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('bkm_auth_token') : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

const EMPTY_FORM = {
  id: '',
  festivalKey: '',
  titleBn: '',
  titleEn: '',
  date: '',
  pujaTimeIst: '06:30 PM',
  tithiBn: '',
  pakshaBn: '',
  category: 'temple_puja' as FestivalCategory,
  customMessage: '',
  locked: true,
  visible: true,
};

export function FestivalCalendarPanel({ notify }: { notify: (text: string) => void }) {
  const [settings, setSettings] = useState<FestivalSettingsDto>({
    autoUpdateEnabled: true,
    bannerVisible: true,
    aiEnrichmentEnabled: true,
    customAnnouncement: '',
    specialAnnouncement: '',
    lastSyncedAt: null,
    lastSyncSource: null,
  });
  const [overrides, setOverrides] = useState<FestivalOverrideDto[]>([]);
  const [calendar, setCalendar] = useState<FestivalCalendarSnapshotDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [aiNote, setAiNote] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/upcoming`);
      if (resp.ok) {
        const data = (await resp.json()) as {
          settings: FestivalSettingsDto;
          overrides: FestivalOverrideDto[];
          calendar: FestivalCalendarSnapshotDto;
        };
        setSettings(data.settings);
        setOverrides(data.overrides || []);
        setCalendar(data.calendar);
      }
    } catch {
      notify('Could not load festival automation data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveSettings = async (next: FestivalSettingsDto) => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/settings`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(next),
      });
      const json = (await resp.json()) as {
        error?: string;
        settings?: FestivalSettingsDto;
        calendar?: FestivalCalendarSnapshotDto;
      };
      if (!resp.ok) {
        notify(json.error || 'Could not update settings');
      } else {
        if (json.settings) {
          setSettings(json.settings);
          void syncFestivalSettingsToFirestore(json.settings).catch(() => {});
        }
        if (json.calendar) setCalendar(json.calendar);
        notify('Festival calendar settings updated');
      }
    } catch {
      notify('Network error saving festival settings');
    } finally {
      setBusy(false);
    }
  };

  const triggerAiSync = async () => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/sync`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json()) as {
        error?: string;
        settings?: FestivalSettingsDto;
        calendar?: FestivalCalendarSnapshotDto;
        aiNote?: string;
      };
      if (!resp.ok) {
        notify(json.error || 'AI festival verification failed');
      } else {
        if (json.settings) {
          setSettings(json.settings);
          void syncFestivalSettingsToFirestore(json.settings).catch(() => {});
        }
        if (json.calendar) setCalendar(json.calendar);
        if (json.aiNote) setAiNote(json.aiNote);
        notify('Panchang & AI festival calendar verified');
      }
    } catch {
      notify('Network error running AI calendar verification');
    } finally {
      setBusy(false);
    }
  };

  const submitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.date || !form.titleBn.trim()) {
      notify('Date (YYYY-MM-DD) and festival title are required');
      return;
    }
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/override`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          ...form,
          titleEn: form.titleEn.trim() || form.titleBn.trim(),
        }),
      });
      const json = (await resp.json()) as {
        error?: string;
        override?: FestivalOverrideDto;
        overrides?: FestivalOverrideDto[];
        calendar?: FestivalCalendarSnapshotDto;
      };
      if (!resp.ok) {
        notify(json.error || 'Could not save override');
      } else {
        if (json.override) {
          void syncFestivalOverrideToFirestore(json.override).catch(() => {});
        }
        if (json.overrides) setOverrides(json.overrides);
        if (json.calendar) setCalendar(json.calendar);
        setForm(EMPTY_FORM);
        setShowForm(false);
        notify('Festival override saved and locked');
      }
    } catch {
      notify('Network error saving festival override');
    } finally {
      setBusy(false);
    }
  };

  const quickToggleOverride = async (ov: FestivalOverrideDto, field: 'locked' | 'visible') => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/override`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          ...ov,
          [field]: !ov[field],
        }),
      });
      const json = (await resp.json()) as {
        override?: FestivalOverrideDto;
        overrides?: FestivalOverrideDto[];
        calendar?: FestivalCalendarSnapshotDto;
      };
      if (resp.ok) {
        if (json.override) void syncFestivalOverrideToFirestore(json.override).catch(() => {});
        if (json.overrides) setOverrides(json.overrides);
        if (json.calendar) setCalendar(json.calendar);
        notify(
          field === 'visible'
            ? !ov.visible
              ? 'Festival visible on website'
              : 'Festival hidden from banner'
            : !ov.locked
              ? 'Festival locked from auto overwrites'
              : 'Festival unlocked'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteOverride = async (id: string) => {
    if (!window.confirm('Remove this manual override and restore automatic Panchang tracking?')) return;
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/override/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json()) as {
        overrides?: FestivalOverrideDto[];
        calendar?: FestivalCalendarSnapshotDto;
      };
      if (resp.ok) {
        void deleteFestivalOverrideFromFirestore(id).catch(() => {});
        if (json.overrides) setOverrides(json.overrides);
        if (json.calendar) setCalendar(json.calendar);
        notify('Override deleted');
      }
    } finally {
      setBusy(false);
    }
  };

  const editFromAuto = (item: AutomatedFestivalItemDto) => {
    setForm({
      id: item.isManualOverride ? item.id : '',
      festivalKey: item.festivalKey,
      titleBn: item.titleBn,
      titleEn: item.titleEn,
      date: item.date,
      pujaTimeIst: item.pujaTimeIst,
      tithiBn: item.tithiBn,
      pakshaBn: item.pakshaBn,
      category: item.category,
      customMessage: item.description,
      locked: true,
      visible: true,
    });
    setShowForm(true);
  };

  return (
    <div className="space-y-6" data-testid="festival-calendar-admin-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">
            Automated Panchang · IST (Asia/Kolkata)
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-stone-900">
            Hindu Festival &amp; Puja Calendar
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Automatically updates Amavasya, Kali Puja, Durga Puja, Diwali, Navratri, Ram Navami, Purnima &amp; Shivratri annually.
            Manual overrides remain locked so automation never overwrites admin decisions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void triggerAiSync()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
          Verify &amp; Refresh Panchang
        </button>
      </div>

      {/* Live Preview */}
      {calendar?.upcomingBanner && (
        <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-orange-50 to-amber-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-orange-700">
                Active Homepage Banner Preview · {calendar.source}
              </span>
              <h2 className="mt-1 text-xl font-black text-stone-900">
                {calendar.upcomingBanner.bannerHeadline} ({calendar.upcomingBanner.titleBn})
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                {calendar.upcomingBanner.bengaliDateFull} · {calendar.upcomingBanner.pakshaBn}{' '}
                {calendar.upcomingBanner.tithiBn} · {calendar.upcomingBanner.pujaTimeIst} IST
              </p>
            </div>
            <span className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-stone-700 border border-orange-200">
              {settings.bannerVisible ? 'Banner Visible on Homepage' : 'Banner Hidden'}
            </span>
          </div>
          {aiNote && (
            <p className="mt-3 rounded-xl bg-white/80 p-3 text-sm text-stone-700 border border-amber-200">
              <strong className="text-orange-700">AI Panchang Note: </strong>
              {aiNote}
            </p>
          )}
        </div>
      )}

      {/* Settings & Announcements */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-bold text-stone-900">Automation &amp; Banner Controls</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4">
            <div>
              <b className="block text-sm">Auto Annual Updates</b>
              <small className="text-xs text-stone-500">Roll over dates automatically in IST</small>
            </div>
            <input
              type="checkbox"
              checked={settings.autoUpdateEnabled}
              onChange={(e) => setSettings({ ...settings, autoUpdateEnabled: e.target.checked })}
              className="h-5 w-5 accent-orange-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4">
            <div>
              <b className="block text-sm">Homepage Festival Banner</b>
              <small className="text-xs text-stone-500">Show or hide top homepage banner</small>
            </div>
            <input
              type="checkbox"
              checked={settings.bannerVisible}
              onChange={(e) => setSettings({ ...settings, bannerVisible: e.target.checked })}
              className="h-5 w-5 accent-orange-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4">
            <div>
              <b className="block text-sm">AI Spiritual Highlights</b>
              <small className="text-xs text-stone-500">Verify summaries during Panchang sync</small>
            </div>
            <input
              type="checkbox"
              checked={settings.aiEnrichmentEnabled}
              onChange={(e) => setSettings({ ...settings, aiEnrichmentEnabled: e.target.checked })}
              className="h-5 w-5 accent-orange-600"
            />
          </label>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-stone-700">
            Custom Banner Announcement (Optional)
            <input
              type="text"
              value={settings.customAnnouncement}
              onChange={(e) => setSettings({ ...settings, customAnnouncement: e.target.value })}
              placeholder="e.g. ভোগ ও অঞ্জলি সকাল ৯:৩০ মিনিটে শুরু হবে"
              className="mt-1.5 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-orange-500"
            />
          </label>
          <label className="text-sm font-semibold text-stone-700">
            Special Temple Committee Notice (Optional)
            <input
              type="text"
              value={settings.specialAnnouncement}
              onChange={(e) => setSettings({ ...settings, specialAnnouncement: e.target.value })}
              placeholder="e.g. বিশেষ নিশি পূজা ও প্রসাদ বিতরণ ঘোষণা"
              className="mt-1.5 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-orange-500"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-400">
            {settings.lastSyncedAt
              ? `Last verified: ${new Date(settings.lastSyncedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`
              : 'Synced continuously with Astronomical Panchang engine'}
          </span>
          <button
            type="button"
            onClick={() => void saveSettings(settings)}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4" /> Save Settings &amp; Announcements
          </button>
        </div>
      </section>

      {/* Manual Overrides */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900">Manual Puja Overrides &amp; Custom Events</h2>
            <p className="text-sm text-stone-500">
              Add special Jiaganj temple pujas or override an auto-computed festival date. Locked events are never altered automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setShowForm(!showForm);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
          >
            <Plus className="h-4 w-4" /> Add / Override Event
          </button>
        </div>

        {showForm && (
          <form onSubmit={(e) => void submitOverride(e)} className="mt-5 grid gap-3 rounded-2xl border border-orange-200 bg-orange-50/70 p-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Bengali Title *
              <input
                required
                value={form.titleBn}
                onChange={(e) => setForm({ ...form, titleBn: e.target.value })}
                placeholder="e.g. বিশেষ অমাবস্যা পূজা"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              English Title
              <input
                value={form.titleEn}
                onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                placeholder="e.g. Special Amavasya Puja"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Date (IST) *
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Puja Time (IST)
              <input
                value={form.pujaTimeIst}
                onChange={(e) => setForm({ ...form, pujaTimeIst: e.target.value })}
                placeholder="e.g. 11:30 PM (Nishita)"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold">
              Category
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as FestivalCategory })}
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              >
                <option value="temple_puja">Temple Special Puja</option>
                <option value="amavasya">Amavasya</option>
                <option value="festival">Major Hindu Festival</option>
                <option value="purnima">Purnima</option>
                <option value="brata">Brata / Ekadashi</option>
                <option value="sankranti">Sankranti</option>
              </select>
            </label>
            <label className="text-sm font-semibold">
              Tithi / Paksha Note (Optional)
              <input
                value={form.tithiBn}
                onChange={(e) => setForm({ ...form, tithiBn: e.target.value })}
                placeholder="Auto-detected from Panchang if left blank"
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Custom Banner Description
              <textarea
                value={form.customMessage}
                onChange={(e) => setForm({ ...form, customMessage: e.target.value })}
                placeholder="Details displayed on homepage banner and countdown..."
                className="mt-1 min-h-[70px] w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-normal"
              />
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.locked}
                  onChange={(e) => setForm({ ...form, locked: e.target.checked })}
                />
                Lock from auto overwrite
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.visible}
                  onChange={(e) => setForm({ ...form, visible: e.target.checked })}
                />
                Visible on website
              </label>
              <div className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-bold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white"
                >
                  Save Override
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="mt-5 grid gap-3">
          {overrides.map((ov) => (
            <div
              key={ov.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-stone-900">{ov.titleBn}</b>
                  <span className="text-sm text-stone-500">({ov.titleEn})</span>
                  {ov.locked && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                      Locked
                    </span>
                  )}
                  {!ov.visible && (
                    <span className="rounded-md bg-stone-200 px-2 py-0.5 text-xs font-bold text-stone-700">
                      Hidden
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone-600">
                  {ov.date} · {ov.pujaTimeIst} IST · Key: {ov.festivalKey}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void quickToggleOverride(ov, 'visible')}
                  title={ov.visible ? 'Hide from website' : 'Show on website'}
                  className="rounded-xl border border-stone-200 bg-white p-2 text-stone-700 hover:bg-stone-100"
                >
                  {ov.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => void quickToggleOverride(ov, 'locked')}
                  title={ov.locked ? 'Unlock' : 'Lock'}
                  className="rounded-xl border border-stone-200 bg-white p-2 text-stone-700 hover:bg-stone-100"
                >
                  {ov.locked ? <Lock className="h-4 w-4 text-amber-600" /> : <Unlock className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => void deleteOverride(ov.id)}
                  title="Delete override"
                  className="rounded-xl border border-red-200 bg-white p-2 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          {!loading && overrides.length === 0 && (
            <p className="text-sm text-stone-500">
              No manual overrides active. All Hindu festivals below update automatically from the Astronomical Panchang.
            </p>
          )}
        </div>
      </section>

      {/* Automated Yearly Calendar Table */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-orange-600" />
          <h2 className="text-lg font-bold text-stone-900">
            Upcoming Verified Hindu Festivals &amp; Pujas ({calendar?.trackedFestivals.length || 0})
          </h2>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="p-3">Occasion</th>
                <th className="p-3">IST Date</th>
                <th className="p-3">Bangla Date &amp; Tithi</th>
                <th className="p-3">Source</th>
                <th className="p-3 text-right">Customize</th>
              </tr>
            </thead>
            <tbody>
              {(calendar?.trackedFestivals || []).map((ev) => (
                <tr key={ev.id} className="border-b border-stone-100 hover:bg-orange-50/40">
                  <td className="p-3">
                    <div className="font-bold text-stone-900">{ev.titleBn}</div>
                    <div className="text-xs text-stone-500">{ev.titleEn}</div>
                  </td>
                  <td className="p-3 font-medium">
                    <div>{ev.englishDateFormatted}</div>
                    <div className="text-xs text-orange-700">{ev.pujaTimeIst}</div>
                  </td>
                  <td className="p-3 text-xs text-stone-600">
                    <div>{ev.bengaliDateFull || 'Custom Date'}</div>
                    <div>
                      {ev.pakshaBn} · {ev.tithiBn}
                    </div>
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                        ev.isManualOverride
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {ev.isManualOverride ? 'Admin Override' : 'Auto Panchang'}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => editFromAuto(ev)}
                      className="rounded-lg border border-stone-200 px-3 py-1 text-xs font-bold text-stone-700 hover:bg-stone-100"
                    >
                      Edit / Override
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
