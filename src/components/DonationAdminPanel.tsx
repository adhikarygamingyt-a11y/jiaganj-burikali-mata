import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  HeartHandshake,
  IndianRupee,
  LoaderCircle,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiBaseUrl } from '@/lib/supabase';
import { shrinkImage } from '@/lib/constants';
import {
  deleteDonationRecordFromFirestore,
  syncDonationRecordToFirestore,
  syncDonationSettingsToFirestore,
} from '@/firebase';

type DonationStatus = 'pending' | 'verified' | 'failed';
type PaymentApp = 'gpay' | 'phonepe' | 'paytm' | 'bhim' | 'upi_qr' | 'other';

interface DonationSettings {
  id: number;
  enabled: boolean;
  upiId: string;
  payeeName: string;
  description: string;
  customQrDataUrl: string | null;
  updatedAt: string;
}

interface DonationRecord {
  id: string;
  referenceCode: string;
  donorName: string;
  donorPhone: string;
  donorEmail: string;
  amount: number;
  utr: string;
  paymentApp: PaymentApp;
  donorNote: string;
  status: DonationStatus;
  adminNote: string;
  rejectionReason: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface DonationStats {
  totalVerifiedAmount: number;
  verifiedCount: number;
  pendingCount: number;
  pendingAmount: number;
  failedCount: number;
  totalCount: number;
}

function getAuthHeaders(withJson = true): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('bkm_auth_token') : null;
  const headers: Record<string, string> = {};
  if (withJson) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function formatIstDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function DonationAdminPanel({ notify }: { notify: (text: string) => void }) {
  const [settings, setSettings] = useState<DonationSettings>({
    id: 1,
    enabled: true,
    upiId: '8170847192@fam',
    payeeName: 'Shri Shri Buri Kali Mata',
    description: 'Donation for Maa Burikali Mata',
    customQrDataUrl: null,
    updatedAt: '',
  });
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [stats, setStats] = useState<DonationStats>({
    totalVerifiedAmount: 0,
    verifiedCount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    failedCount: 0,
    totalCount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | DonationStatus>('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/admin`, {
        credentials: 'include',
        headers: getAuthHeaders(false),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          settings: DonationSettings;
          donations: DonationRecord[];
          stats: DonationStats;
        };
        if (json.settings) setSettings(json.settings);
        if (Array.isArray(json.donations)) setDonations(json.donations);
        if (json.stats) setStats(json.stats);
      } else {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        notify(err.error || 'Could not load donations');
      }
    } catch {
      notify('Network error loading donation dashboard');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const es = new EventSource(`${apiBaseUrl}/api/realtime`);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as { table?: string };
        if (msg.table === 'donations') {
          void load();
        }
      } catch {
        // Ignore parse errors
      }
    };
    return () => es.close();
  }, [load]);

  const filteredDonations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donations.filter((d) => {
      if (filter !== 'all' && d.status !== filter) return false;
      if (!q) return true;
      return `${d.referenceCode} ${d.donorName} ${d.utr} ${d.donorPhone} ${d.donorEmail} ${d.paymentApp} ${d.donorNote}`
        .toLowerCase()
        .includes(q);
    });
  }, [donations, filter, search]);

  const saveSettings = async (override?: Partial<DonationSettings>) => {
    const next = { ...settings, ...override };
    setSavingSettings(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/admin/settings`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          enabled: next.enabled,
          upiId: next.upiId,
          payeeName: next.payeeName,
          description: next.description,
          customQrDataUrl: next.customQrDataUrl,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        settings?: DonationSettings;
      };
      if (!resp.ok || !json.settings) {
        notify(json.error || 'Could not save donation settings');
      } else {
        setSettings(json.settings);
        void syncDonationSettingsToFirestore(json.settings).catch(() => {});
        notify('Donation UPI settings saved');
      }
    } catch {
      notify('Network error saving donation settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQrUpload = async (file: File) => {
    try {
      const dataUrl = await shrinkImage(file, 520, 0.9);
      await saveSettings({ customQrDataUrl: dataUrl });
    } catch {
      notify('Could not process QR image');
    }
  };

  const updateStatus = async (rec: DonationRecord, nextStatus: DonationStatus) => {
    let rejectionReason = rec.rejectionReason;
    let adminNote = rec.adminNote;

    if (nextStatus === 'failed') {
      const reason = window.prompt(
        'Optional reason for marking this transaction as Failed / Unmatched:',
        rec.rejectionReason || 'UTR did not match bank/UPI credit statement.'
      );
      if (reason === null) return;
      rejectionReason = reason.trim();
    }

    setBusyId(rec.id);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/admin/${encodeURIComponent(rec.id)}/status`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          status: nextStatus,
          rejectionReason,
          adminNote,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        donation?: DonationRecord;
        stats?: DonationStats;
      };
      if (!resp.ok || !json.donation) {
        notify(json.error || 'Could not update donation status');
      } else {
        setDonations((prev) => prev.map((x) => (x.id === rec.id ? json.donation! : x)));
        if (json.stats) setStats(json.stats);
        void syncDonationRecordToFirestore(json.donation).catch(() => {});
        notify(`Donation ${json.donation.referenceCode} marked ${nextStatus.toUpperCase()}`);
      }
    } catch {
      notify('Network error updating donation');
    } finally {
      setBusyId(null);
    }
  };

  const deleteRecord = async (rec: DonationRecord) => {
    if (!window.confirm(`Delete donation record ${rec.referenceCode} (₹${rec.amount})?`)) return;
    setBusyId(rec.id);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/admin/${encodeURIComponent(rec.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(false),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        stats?: DonationStats;
      };
      if (!resp.ok) {
        notify(json.error || 'Could not delete donation record');
      } else {
        setDonations((prev) => prev.filter((x) => x.id !== rec.id));
        if (json.stats) setStats(json.stats);
        void deleteDonationRecordFromFirestore(rec.id).catch(() => {});
        notify('Donation record deleted');
      }
    } catch {
      notify('Network error deleting donation');
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = async () => {
    try {
      const resp = await fetch(`${apiBaseUrl}/api/donations/admin/export`, {
        credentials: 'include',
        headers: getAuthHeaders(false),
      });
      if (!resp.ok) {
        notify('Could not export donation report');
        return;
      }
      const csvText = await resp.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `burikali-donations-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Donation CSV report downloaded');
    } catch {
      notify('Failed to export CSV report');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">
            Online Temple Seva & UPI
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Donation Management
          </h1>
          <p className="mt-1 text-stone-500">
            Verify incoming UPI UTRs, configure official UPI ID & QR code, and export donation reports.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void saveSettings({ enabled: !settings.enabled })}
            disabled={savingSettings}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              settings.enabled
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border border-stone-300 bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {settings.enabled ? <Eye size={16} /> : <EyeOff size={16} />}
            {settings.enabled ? 'Donation Section: Visible' : 'Donation Section: Hidden'}
          </button>

          <button
            type="button"
            onClick={() => void exportCsv()}
            className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 hover:bg-stone-50"
          >
            <Download size={16} /> Export CSV
          </button>

          <button
            type="button"
            onClick={() => void load()}
            className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-bold text-stone-700 hover:bg-stone-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-emerald-200 bg-white p-5">
          <div className="flex items-center justify-between text-emerald-600">
            <IndianRupee size={22} />
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold">VERIFIED</span>
          </div>
          <p className="mt-3 text-sm text-stone-500">Total Verified Donations</p>
          <b className="text-3xl text-stone-900">₹{stats.totalVerifiedAmount.toLocaleString('en-IN')}</b>
          <p className="mt-1 text-xs text-stone-400">{stats.verifiedCount} confirmed transactions</p>
        </div>

        <div className="rounded-3xl border border-amber-200 bg-white p-5">
          <div className="flex items-center justify-between text-amber-600">
            <Clock size={22} />
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold">ACTION NEEDED</span>
          </div>
          <p className="mt-3 text-sm text-stone-500">Pending Verification</p>
          <b className="text-3xl text-stone-900">{stats.pendingCount}</b>
          <p className="mt-1 text-xs text-stone-400">
            ₹{stats.pendingAmount.toLocaleString('en-IN')} awaiting UTR check
          </p>
        </div>

        <div className="rounded-3xl border border-rose-200 bg-white p-5">
          <div className="flex items-center justify-between text-rose-600">
            <XCircle size={22} />
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold">FAILED</span>
          </div>
          <p className="mt-3 text-sm text-stone-500">Failed / Unmatched</p>
          <b className="text-3xl text-stone-900">{stats.failedCount}</b>
          <p className="mt-1 text-xs text-stone-400">Excluded from verified total</p>
        </div>

        <div className="rounded-3xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between text-orange-600">
            <HeartHandshake size={22} />
            <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-bold">ALL RECORDS</span>
          </div>
          <p className="mt-3 text-sm text-stone-500">Total Submissions</p>
          <b className="text-3xl text-stone-900">{stats.totalCount}</b>
          <p className="mt-1 text-xs text-stone-400">Active UPI: {settings.upiId}</p>
        </div>
      </div>

      {/* UPI & QR Configuration */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <QrCode size={18} className="text-orange-600" /> Official UPI ID & QR Configuration
        </h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-8">
            <label className="text-sm font-semibold">
              Official UPI ID
              <input
                value={settings.upiId}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                placeholder="8170847192@fam"
                className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-2.5 font-mono font-normal outline-none focus:border-orange-500"
              />
            </label>
            <label className="text-sm font-semibold">
              Payee Name (shown in UPI apps)
              <input
                value={settings.payeeName}
                onChange={(e) => setSettings({ ...settings, payeeName: e.target.value })}
                placeholder="Shri Shri Buri Kali Mata"
                className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-2.5 font-normal outline-none focus:border-orange-500"
              />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Default UPI Payment Description
              <input
                value={settings.description}
                onChange={(e) => setSettings({ ...settings, description: e.target.value })}
                placeholder="Donation for Maa Burikali Mata"
                className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-2.5 font-normal outline-none focus:border-orange-500"
              />
            </label>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void saveSettings()}
                disabled={savingSettings}
                className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {savingSettings ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}
                Save UPI Settings
              </button>
              <span className="text-xs text-stone-500">
                Dynamic scannable QR codes are generated automatically from your active UPI ID and the donor&apos;s entered amount.
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 lg:col-span-4">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Optional Static Temple QR Override
            </p>
            {settings.customQrDataUrl ? (
              <img
                src={settings.customQrDataUrl}
                alt="Custom Temple QR"
                className="h-32 w-32 rounded-xl border border-stone-200 bg-white object-contain p-1"
              />
            ) : (
              <div className="flex h-32 w-32 flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white text-center text-xs text-stone-400">
                <QrCode size={28} className="mb-1 text-stone-300" />
                Dynamic QR active
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-800 px-3 py-2 text-xs font-bold text-white hover:bg-stone-900">
                <Upload size={14} /> {settings.customQrDataUrl ? 'Replace QR' : 'Upload QR Image'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleQrUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              {settings.customQrDataUrl && (
                <button
                  type="button"
                  onClick={() => void saveSettings({ customQrDataUrl: null })}
                  className="flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={14} /> Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Donations Ledger */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(['all', 'pending', 'verified', 'failed'] as const).map((statusKey) => (
              <button
                key={statusKey}
                type="button"
                onClick={() => setFilter(statusKey)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition ${
                  filter === statusKey
                    ? 'bg-orange-600 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {statusKey}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 text-stone-400" size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search UTR, donor, ref ID..."
              className="w-full rounded-xl border border-stone-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-orange-500"
            />
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b border-stone-200 text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="p-3">Reference & Date</th>
                <th className="p-3">Donor</th>
                <th className="p-3">Amount</th>
                <th className="p-3">UTR / Transaction ID</th>
                <th className="p-3">Status</th>
                <th className="p-3">Verification Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDonations.map((rec) => (
                <tr key={rec.id} className="border-b border-stone-100 align-top">
                  <td className="p-3">
                    <b className="font-mono text-xs text-stone-900">{rec.referenceCode}</b>
                    <small className="mt-0.5 block text-xs text-stone-500">
                      {formatIstDateTime(rec.createdAt)} IST
                    </small>
                  </td>
                  <td className="p-3">
                    <b>{rec.donorName}</b>
                    {rec.donorPhone && <small className="block text-xs text-stone-500">{rec.donorPhone}</small>}
                    {rec.donorEmail && <small className="block text-xs text-stone-500">{rec.donorEmail}</small>}
                    {rec.donorNote && (
                      <small className="mt-1 block italic text-stone-500">&ldquo;{rec.donorNote}&rdquo;</small>
                    )}
                  </td>
                  <td className="p-3">
                    <b className="text-base text-stone-900">₹{rec.amount.toLocaleString('en-IN')}</b>
                    <small className="block uppercase text-stone-400">{rec.paymentApp}</small>
                  </td>
                  <td className="p-3">
                    <code className="rounded bg-stone-100 px-2 py-1 font-mono text-xs font-semibold text-stone-800">
                      {rec.utr}
                    </code>
                    {rec.verifiedBy && (
                      <small className="mt-1 block text-[11px] text-stone-500">
                        Checked by {rec.verifiedBy}
                      </small>
                    )}
                    {rec.status === 'failed' && rec.rejectionReason && (
                      <small className="mt-0.5 block text-[11px] text-rose-600">{rec.rejectionReason}</small>
                    )}
                  </td>
                  <td className="p-3">
                    {rec.status === 'verified' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                        <CheckCircle2 size={13} /> Verified
                      </span>
                    )}
                    {rec.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        <Clock size={13} /> Pending
                      </span>
                    )}
                    {rec.status === 'failed' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800">
                        <XCircle size={13} /> Failed
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {rec.status !== 'verified' && (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => void updateStatus(rec, 'verified')}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Verify
                        </button>
                      )}
                      {rec.status !== 'failed' && (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => void updateStatus(rec, 'failed')}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Mark Failed
                        </button>
                      )}
                      {rec.status !== 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => void updateStatus(rec, 'pending')}
                          className="rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-bold text-stone-600 hover:bg-stone-100 disabled:opacity-50"
                        >
                          Reset Pending
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() => void deleteRecord(rec)}
                        className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        aria-label="Delete donation record"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && filteredDonations.length === 0 && (
            <p className="p-6 text-center text-sm text-stone-500">
              No donation records match the selected filter.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
