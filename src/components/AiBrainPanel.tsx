import { useEffect, useState } from 'react';
import {
  Brain,
  Check,
  X,
  RotateCcw,
  ShieldAlert,
  Activity,
  Search,
  Sparkles,
  FileWarning,
  Terminal,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { apiBaseUrl } from '@/lib/supabase';

interface AiBrainSettings {
  autoScanEnabled: boolean;
  autoSafeFixEnabled: boolean;
  lastAutoScanAt: string | null;
  lastScanStatus: 'ok' | 'warning' | 'error' | null;
  lastScanSummary: string | null;
}

interface AiIssue {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: string;
  title: string;
  description: string;
  targetField: string;
  isProtected: boolean;
  detectedAt: string;
}

interface AiProposal {
  id: string;
  targetType: string;
  fieldPath: string;
  title: string;
  reason: string;
  beforeValue: string;
  afterValue: string;
  isProtected: boolean;
  protectedCategory?: string;
  status: 'pending' | 'approved' | 'rejected' | 'auto_applied' | 'rolled_back';
  createdAt: string;
  decidedAt?: string | null;
  decidedBy?: string | null;
}

interface AiHistory {
  id: string;
  proposalId: string;
  title: string;
  fieldPath: string;
  beforeValue: string;
  afterValue: string;
  appliedBy: string;
  appliedAt: string;
  rolledBackAt: string | null;
  rolledBackBy: string | null;
}

interface AiResearch {
  id: string;
  topic: string;
  summary: string;
  sources: { title: string; url: string }[];
  createdAt: string;
  requestedBy: string;
}

interface AiHealth {
  checkedAt: string;
  overallStatus: 'healthy' | 'degraded';
  checks: { name: string; status: 'ok' | 'warn' | 'error'; latencyMs: number | null; detail: string }[];
  geminiRateTelemetry: {
    totalRequests: number;
    retries: number;
    rateLimitHits: number;
    throttledCount: number;
    dedupedCount: number;
    activeInFlight: number;
  };
}

interface AiLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  action: string;
  detail: string;
  createdAt: string;
}

function getAuthHeaders(): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('bkm_auth_token') : null;
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export function AiBrainPanel({ showToast }: { showToast: (msg: string) => void }) {
  const [subTab, setSubTab] = useState<'proposals' | 'issues' | 'history' | 'health' | 'research' | 'logs'>('proposals');
  const [settings, setSettings] = useState<AiBrainSettings>({
    autoScanEnabled: true,
    autoSafeFixEnabled: false,
    lastAutoScanAt: null,
    lastScanStatus: null,
    lastScanSummary: null,
  });
  const [issues, setIssues] = useState<AiIssue[]>([]);
  const [proposals, setProposals] = useState<AiProposal[]>([]);
  const [history, setHistory] = useState<AiHistory[]>([]);
  const [research, setResearch] = useState<AiResearch[]>([]);
  const [health, setHealth] = useState<AiHealth | null>(null);
  const [logs, setLogs] = useState<AiLog[]>([]);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStatus = async () => {
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/status`, {
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      if (!resp.ok) return;
      const json = (await resp.json()) as {
        settings: AiBrainSettings;
        issues: AiIssue[];
        proposals: AiProposal[];
        history: AiHistory[];
        research: AiResearch[];
        health: AiHealth | null;
        logs: AiLog[];
      };
      setSettings(json.settings);
      setIssues(json.issues || []);
      setProposals(json.proposals || []);
      setHistory(json.history || []);
      setResearch(json.research || []);
      setHealth(json.health || null);
      setLogs(json.logs || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleScan = async () => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/scan`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json().catch(() => ({}))) as { summary?: string; error?: string };
      if (!resp.ok) {
        showToast(json.error || 'Scan failed');
        return;
      }
      showToast(json.summary || 'AI ওয়েবসাইট স্ক্যান সম্পন্ন হয়েছে!');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const handleHealthCheck = async () => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/health`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json().catch(() => ({}))) as { health?: AiHealth; error?: string };
      if (!resp.ok || !json.health) {
        showToast(json.error || 'Health check failed');
        return;
      }
      setHealth(json.health);
      setSubTab('health');
      showToast(`সিস্টেম হেলথ চেক সম্পন্ন: ${json.health.overallStatus === 'healthy' ? 'Healthy' : 'Degraded'}`);
      await loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const updateSettings = async (patch: Partial<AiBrainSettings>) => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/settings`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify(patch),
      });
      const json = (await resp.json().catch(() => ({}))) as { settings?: AiBrainSettings; error?: string };
      if (!resp.ok || !json.settings) {
        showToast(json.error || 'Could not save settings');
        return;
      }
      setSettings(json.settings);
      showToast('AI Brain সেটিংস আপডেট হয়েছে');
    } finally {
      setBusy(false);
    }
  };

  const decideProposal = async (id: string, action: 'approve' | 'reject') => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/proposals/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        showToast(json.error || 'Action failed');
        return;
      }
      showToast(action === 'approve' ? 'সংশোধন অনুমোদিত ও প্রয়োগ করা হয়েছে!' : 'প্রস্তাবটি বাতিল করা হয়েছে।');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (historyId: string) => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/rollback/${encodeURIComponent(historyId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        showToast(json.error || 'Rollback failed');
        return;
      }
      showToast('পূর্বের অবস্থা সফলভাবে রোলব্যাক করা হয়েছে!');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const handleResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/ai-brain/research`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify({ topic }),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        showToast(json.error || 'Research failed');
        return;
      }
      setTopic('');
      setSubTab('research');
      showToast('AI রিসার্চ রিপোর্ট তৈরি হয়েছে!');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = proposals.filter((p) => p.status === 'pending').length;

  return (
    <div className="space-y-6" data-testid="ai-brain-panel">
      {/* Top Control Header */}
      <div className="rounded-xl border border-amber-500/25 bg-[#150b0f] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Brain className="h-5 w-5 text-amber-400" /> AI Website Brain & Smart Monitor
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              স্বয়ংক্রিয় ওয়েবসাইট স্ক্যান, পুরোনো তারিখ শনাক্তকরণ, বানান পরীক্ষা, হেলথ চেক, গুগল সার্চ রিসার্চ ও ১-ক্লিক রোলব্যাক।
            </p>
            {settings.lastScanSummary && (
              <div className="mt-2 text-xs text-amber-300">সর্বশেষ ফলাফল: {settings.lastScanSummary}</div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleScan()}
              data-testid="ai-brain-scan-btn"
              className="inline-flex items-center gap-2 rounded-lg bg-[#d6212d] px-4 py-2 text-xs font-bold text-white hover:bg-[#b81b25] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" /> Manual AI Scan
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleHealthCheck()}
              data-testid="ai-brain-health-btn"
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
            >
              <Activity className="h-4 w-4" /> Health Check
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void loadStatus()}
              className="rounded-lg border border-[#3a2029] bg-[#0b0608] p-2 text-stone-300 hover:text-white"
              aria-label="Refresh AI Brain"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* KPI Cards + Toggles */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#3a2029] bg-[#0d0709] p-3.5">
            <div className="text-xs text-stone-400">শনাক্তকৃত ত্রুটি / পর্যবেক্ষণ</div>
            <div className="mt-1 text-2xl font-bold text-white">{issues.length}</div>
          </div>
          <div className="rounded-xl border border-[#3a2029] bg-[#0d0709] p-3.5">
            <div className="text-xs text-stone-400">অনুমোদনের অপেক্ষায় (Proposals)</div>
            <div className="mt-1 text-2xl font-bold text-amber-400">{pendingCount}</div>
          </div>
          <div className="rounded-xl border border-[#3a2029] bg-[#0d0709] p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">২৪ ঘণ্টা Auto-Scan</span>
              <input
                type="checkbox"
                checked={settings.autoScanEnabled}
                onChange={(e) => void updateSettings({ autoScanEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#e6b250]"
              />
            </label>
            <p className="mt-1 text-[11px] text-stone-500">প্রতি ২৪ ঘণ্টায় স্বয়ংক্রিয়ভাবে ওয়েবসাইট ও পঞ্জিকা যাচাই করবে।</p>
          </div>
          <div className="rounded-xl border border-[#3a2029] bg-[#0d0709] p-3.5">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Safe Auto-Fix (অ-সুরক্ষিত)</span>
              <input
                type="checkbox"
                checked={settings.autoSafeFixEnabled}
                onChange={(e) => void updateSettings({ autoSafeFixEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#e6b250]"
              />
            </label>
            <p className="mt-1 text-[11px] text-stone-500">সুরক্ষিত তথ্য (ইতিহাস, পূজা, পুরোহিত) সর্বদা লক থাকে।</p>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'proposals', label: `Proposals (${pendingCount})` },
          { id: 'issues', label: `Issues (${issues.length})` },
          { id: 'history', label: `History & Rollback (${history.length})` },
          { id: 'health', label: 'System Health & Rate Limits' },
          { id: 'research', label: 'AI Research (Google Search)' },
          { id: 'logs', label: 'AI Logs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subTab === t.id
                ? 'bg-amber-500 text-black'
                : 'border border-[#3a2029] bg-[#150b0f] text-stone-300 hover:border-amber-500/40'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Proposals */}
      {subTab === 'proposals' && (
        <div className="space-y-3">
          {proposals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#3a2029] p-6 text-center text-sm text-stone-400">
              এখনও কোনো সংশোধন প্রস্তাব তৈরি হয়নি। উপরে &ldquo;Manual AI Scan&rdquo; বোতামে ক্লিক করুন।
            </div>
          ) : (
            proposals.map((p) => (
              <div key={p.id} className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{p.title}</span>
                      {p.isProtected && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          <ShieldAlert className="h-3 w-3" /> Protected ({p.protectedCategory || 'locked'})
                        </span>
                      )}
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-stone-300">
                        {p.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-400">{p.reason}</p>
                  </div>

                  {p.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decideProposal(p.id, 'approve')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void decideProposal(p.id, 'reject')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-rose-500/20 bg-rose-950/20 p-2.5">
                    <div className="text-[10px] uppercase text-rose-300">Before ({p.fieldPath})</div>
                    <div className="mt-1 whitespace-pre-wrap text-stone-300">{p.beforeValue || '—'}</div>
                  </div>
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-2.5">
                    <div className="text-[10px] uppercase text-emerald-300">After (Proposed)</div>
                    <div className="mt-1 whitespace-pre-wrap text-white">{p.afterValue || '—'}</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Issues */}
      {subTab === 'issues' && (
        <div className="space-y-2.5">
          {issues.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#3a2029] p-6 text-center text-sm text-stone-400">
              স্ক্যানে কোনো সমস্যা পাওয়া যায়নি।
            </div>
          ) : (
            issues.map((issue) => (
              <div key={issue.id} className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-white">
                    <FileWarning className="h-4 w-4 text-amber-400" /> {issue.title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      issue.severity === 'critical'
                        ? 'bg-rose-500/20 text-rose-300'
                        : issue.severity === 'warning'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {issue.severity} · {issue.category}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-400">{issue.description}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* History & Rollback */}
      {subTab === 'history' && (
        <div className="space-y-3">
          {history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#3a2029] p-6 text-center text-sm text-stone-400">
              এখনও কোনো পরিবর্তন প্রয়োগ করা হয়নি। অনুমোদিত পরিবর্তনের স্ন্যাপশট এখানে সংরক্ষিত থাকবে।
            </div>
          ) : (
            history.map((h) => (
              <div key={h.id} className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-white">{h.title}</div>
                    <div className="text-[11px] text-stone-400">
                      Applied by {h.appliedBy} · {new Date(h.appliedAt).toLocaleString()}
                    </div>
                  </div>
                  {h.rolledBackAt ? (
                    <span className="rounded-full bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                      Rolled Back ({new Date(h.rolledBackAt).toLocaleTimeString()})
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRollback(h.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> ১-ক্লিক Rollback
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* System Health & Gemini Rate Telemetry */}
      {subTab === 'health' && (
        <div className="space-y-4">
          {!health ? (
            <div className="rounded-xl border border-dashed border-[#3a2029] p-6 text-center text-sm text-stone-400">
              লাইভ হেলথ চেক চালাতে উপরে &ldquo;Health Check&rdquo; বোতামে ক্লিক করুন।
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-3.5">
                  <div className="text-xs text-stone-400">Gemini API Calls</div>
                  <div className="mt-1 text-xl font-bold text-white">{health.geminiRateTelemetry.totalRequests}</div>
                </div>
                <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-3.5">
                  <div className="text-xs text-stone-400">Auto-Retries (Backoff)</div>
                  <div className="mt-1 text-xl font-bold text-amber-300">{health.geminiRateTelemetry.retries}</div>
                </div>
                <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-3.5">
                  <div className="text-xs text-stone-400">Rate Limit (429) Hits</div>
                  <div className="mt-1 text-xl font-bold text-rose-300">{health.geminiRateTelemetry.rateLimitHits}</div>
                </div>
                <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-3.5">
                  <div className="text-xs text-stone-400">Deduped / Throttled</div>
                  <div className="mt-1 text-xl font-bold text-emerald-300">
                    {health.geminiRateTelemetry.dedupedCount} / {health.geminiRateTelemetry.throttledCount}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {health.checks.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl border border-[#3a2029] bg-[#150b0f] px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-white">{c.name}</div>
                      <div className="text-xs text-stone-400">{c.detail}</div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                        c.status === 'ok'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : c.status === 'warn'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Google Search Grounded Research */}
      {subTab === 'research' && (
        <div className="space-y-4">
          <form onSubmit={handleResearch} className="flex flex-wrap gap-2 rounded-xl border border-[#3a2029] bg-[#150b0f] p-4">
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="গবেষণার বিষয় লিখুন (যেমন: কালী পূজা ২০২৬ বিশুদ্ধ সিদ্ধান্ত পঞ্জিকা সময়)"
              className="min-w-[240px] flex-1 rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-2 text-sm text-white"
            />
            <button
              type="submit"
              disabled={busy || !topic.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50"
            >
              <Search className="h-4 w-4" /> Google Search রিসার্চ
            </button>
          </form>

          <div className="space-y-3">
            {research.map((r) => (
              <div key={r.id} className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-4">
                <div className="text-sm font-bold text-amber-300">{r.topic}</div>
                <div className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#e3d5c2]">{r.summary}</div>
                {r.sources.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#3a2029] pt-2.5">
                    {r.sources.map((s, idx) => (
                      <a
                        key={idx}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#3a2029] bg-[#0b0608] px-2.5 py-1 text-[11px] text-sky-300 hover:border-amber-500/40"
                      >
                        <ExternalLink className="h-3 w-3" /> {s.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Logs */}
      {subTab === 'logs' && (
        <div className="space-y-2 rounded-xl border border-[#3a2029] bg-[#150b0f] p-4">
          {logs.length === 0 ? (
            <div className="text-center text-xs text-stone-400">কোনো লগ রেকর্ড নেই।</div>
          ) : (
            logs.slice(0, 40).map((l) => (
              <div key={l.id} className="flex items-start gap-2.5 border-b border-[#3a2029]/60 pb-2 text-xs">
                <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <div className="min-w-0 flex-1">
                  <span className="font-semibold text-white">{l.action}</span>{' '}
                  <span className="text-stone-400">— {l.detail}</span>
                </div>
                <span className="shrink-0 text-[10px] text-stone-500">{new Date(l.createdAt).toLocaleTimeString()}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
