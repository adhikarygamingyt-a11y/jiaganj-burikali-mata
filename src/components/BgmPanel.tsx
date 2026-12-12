import { useRef, useState } from 'react';
import {
  Music,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat,
  Upload,
  Trash2,
  RefreshCw,
  Plus,
  Headphones,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { DEFAULT_CONFIG, safeAudioUrl, type BgmTrack, type SiteConfig } from '@/lib/constants';
import { apiBaseUrl } from '@/lib/supabase';

interface BgmPanelProps {
  config: SiteConfig;
  onConfigUpdated: (nextConfig: SiteConfig) => void;
  showToast: (msg: string) => void;
}

function getAuthHeaders(): Record<string, string> {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('bkm_auth_token') : null;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function BgmPanel({ config, onConfigUpdated, showToast }: BgmPanelProps) {
  const bgm = config.bgm ?? DEFAULT_CONFIG.bgm!;
  const [busy, setBusy] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [externalTitle, setExternalTitle] = useState('');
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  const pushControl = async (patch: Record<string, unknown>, successMsg?: string) => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/bgm/control`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(),
        body: JSON.stringify(patch),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string; bgm?: SiteConfig['bgm'] };
      if (!resp.ok || !json.bgm) {
        showToast(json.error || 'Failed to update BGM settings');
        return;
      }
      onConfigUpdated({ ...config, bgm: json.bgm });
      if (successMsg) showToast(successMsg);
    } catch {
      showToast('Network error updating BGM');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 7.5 * 1024 * 1024) {
      showToast('অডিও ফাইলটি সর্বোচ্চ 7.5 MB হতে পারবে।');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      try {
        const resp = await fetch(`${apiBaseUrl}/api/bgm/upload`, {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            title: customTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
            fileName: file.name,
            mimeType: file.type || 'audio/mpeg',
            dataBase64: reader.result,
            activateNow: true,
          }),
        });
        const json = (await resp.json().catch(() => ({}))) as { error?: string; bgm?: SiteConfig['bgm'] };
        if (!resp.ok || !json.bgm) {
          showToast(json.error || 'Upload failed');
          return;
        }
        onConfigUpdated({ ...config, bgm: json.bgm });
        setCustomTitle('');
        showToast('নতুন আবহ সঙ্গীত আপলোড ও চালু করা হয়েছে!');
      } catch {
        showToast('Failed to upload audio file');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReplaceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = replaceTargetId;
    setReplaceTargetId(null);
    if (!file || !targetId) return;
    if (file.size > 7.5 * 1024 * 1024) {
      showToast('অডিও ফাইলটি সর্বোচ্চ 7.5 MB হতে পারবে।');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      try {
        const resp = await fetch(`${apiBaseUrl}/api/bgm/replace/${encodeURIComponent(targetId)}`, {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'audio/mpeg',
            dataBase64: reader.result,
          }),
        });
        const json = (await resp.json().catch(() => ({}))) as { error?: string; bgm?: SiteConfig['bgm'] };
        if (!resp.ok || !json.bgm) {
          showToast(json.error || 'Replace failed');
          return;
        }
        onConfigUpdated({ ...config, bgm: json.bgm });
        showToast('অডিও ট্র্যাক প্রতিস্থাপন করা হয়েছে!');
      } catch {
        showToast('Failed to replace track');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteTrack = async (trackId: string) => {
    setBusy(true);
    try {
      const resp = await fetch(`${apiBaseUrl}/api/bgm/file/${encodeURIComponent(trackId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string; bgm?: SiteConfig['bgm'] };
      if (!resp.ok || !json.bgm) {
        showToast(json.error || 'Could not delete track');
        return;
      }
      onConfigUpdated({ ...config, bgm: json.bgm });
      showToast('ট্র্যাকটি মুছে ফেলা হয়েছে।');
    } catch {
      showToast('Failed to delete track');
    } finally {
      setBusy(false);
    }
  };

  const handleAddExternalUrl = async () => {
    const clean = safeAudioUrl(externalUrl);
    if (!clean) {
      showToast('সঠিক HTTPS বা /audio/ লিংক দিন।');
      return;
    }
    const id = `url-${Date.now().toString(36)}`;
    const title = externalTitle.trim() || 'মন্দিরের বিশেষ আবহ সঙ্গীত';
    const nextTracks: BgmTrack[] = [...bgm.tracks, { id, title, url: clean, source: 'url' }];
    await pushControl(
      {
        tracks: nextTracks,
        activeTrackId: id,
        title,
        url: clean,
      },
      'নতুন অডিও URL যুক্ত ও সক্রিয় করা হয়েছে!'
    );
    setExternalUrl('');
    setExternalTitle('');
  };

  const toggleLocalPreview = (track: BgmTrack) => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (previewTrackId === track.id && !el.paused) {
      el.pause();
      setPreviewTrackId(null);
      return;
    }
    el.src = track.url;
    el.volume = Math.max(0.1, bgm.volume);
    el.loop = false;
    setPreviewTrackId(track.id);
    void el.play().catch(() => {
      showToast('Could not preview audio track.');
      setPreviewTrackId(null);
    });
  };

  const volumePct = Math.round((bgm.volume ?? 0.45) * 100);

  return (
    <div className="space-y-6" data-testid="bgm-control-panel">
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewTrackId(null)}
        style={{ display: 'none' }}
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac"
        className="hidden"
        onChange={handleUploadFile}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac"
        className="hidden"
        onChange={handleReplaceFile}
      />

      <div className="rounded-xl border border-amber-500/25 bg-[#150b0f] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-rose-300">
              <Lock className="h-3 w-3" /> Admin-Only Global Audio System
            </div>
            <h2 className="mt-2 flex items-center gap-2 text-lg font-bold text-white">
              <Music className="h-5 w-5 text-amber-400" /> BACKGROUND MUSIC CONTROL
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              এখান থেকে আপনি পুরো ওয়েবসাইটের ব্যাকগ্রাউন্ড মিউজিক নিয়ন্ত্রণ করবেন। সাধারণ ভিজিটররা মিউজিক বন্ধ, পরিবর্তন বা নিয়ন্ত্রণ করতে পারবেন না।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                pushControl(
                  { enabled: !bgm.enabled },
                  !bgm.enabled ? 'গ্লোবাল BGM সিস্টেম চালু হয়েছে' : 'গ্লোবাল BGM সিস্টেম বন্ধ করা হয়েছে'
                )
              }
              data-testid="bgm-master-toggle"
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
                bgm.enabled
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'border border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              {bgm.enabled ? 'BGM: চালু (ON)' : 'BGM: বন্ধ (OFF)'}
            </button>
          </div>
        </div>

        {/* Live Status & Master Playback Controls */}
        <div className="mt-5 grid gap-4 rounded-xl border border-[#3a2029] bg-[#0d0709] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-[11px] text-stone-400">বর্তমান সক্রিয় ট্র্যাক</div>
            <div className="mt-1 truncate text-sm font-semibold text-amber-300" title={bgm.title}>
              {bgm.title || 'Temple BGM'}
            </div>
            <div className="mt-1 text-[11px] text-stone-500">
              {bgm.enabled ? (bgm.playbackState === 'playing' ? '▶ ওয়েবসাইটে বাজছে' : '⏸ পজ করা আছে') : '⏹ সিস্টেম বন্ধ'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !bgm.enabled}
              onClick={() =>
                pushControl(
                  { playbackState: bgm.playbackState === 'playing' ? 'paused' : 'playing' },
                  bgm.playbackState === 'playing' ? 'সঙ্গীত পজ করা হয়েছে' : 'সঙ্গীত প্লে করা হয়েছে'
                )
              }
              data-testid="bgm-play-pause-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#d6212d] px-3 py-2 text-xs font-semibold text-white hover:bg-[#b81b25] disabled:opacity-50"
            >
              {bgm.playbackState === 'playing' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {bgm.playbackState === 'playing' ? 'Pause (পজ)' : 'Play (চালান)'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                pushControl({ muted: !bgm.muted }, !bgm.muted ? 'সম্পূর্ণ সাইটে সাউন্ড মিউট করা হয়েছে' : 'সাউন্ড আনমিউট করা হয়েছে')
              }
              data-testid="bgm-mute-btn"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                bgm.muted
                  ? 'border-rose-500/40 bg-rose-500/20 text-rose-200'
                  : 'border-[#3a2029] bg-[#1a0d12] text-stone-200 hover:border-amber-500/40'
              }`}
            >
              {bgm.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {bgm.muted ? 'Unmute' : 'Mute'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => pushControl({ loop: !bgm.loop }, !bgm.loop ? 'লুপ মোড চালু' : 'লুপ মোড বন্ধ')}
              data-testid="bgm-loop-btn"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                bgm.loop
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-[#3a2029] bg-[#1a0d12] text-stone-400'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              Loop: {bgm.loop ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                pushControl({ autoPlay: !bgm.autoPlay }, !bgm.autoPlay ? 'Auto-Play চালু' : 'Auto-Play বন্ধ')
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                bgm.autoPlay
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#3a2029] bg-[#1a0d12] text-stone-400'
              }`}
            >
              Auto: {bgm.autoPlay ? 'ON' : 'OFF'}
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-stone-300">
              <span>ভলিউম (Volume)</span>
              <span className="font-mono font-bold text-amber-400" data-testid="bgm-volume-label">
                {volumePct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volumePct}
              disabled={busy}
              onChange={(e) => {
                const vol = Number(e.target.value) / 100;
                onConfigUpdated({ ...config, bgm: { ...bgm, volume: vol } });
              }}
              onMouseUp={(e) => void pushControl({ volume: Number((e.target as HTMLInputElement).value) / 100 })}
              onTouchEnd={(e) => void pushControl({ volume: Number((e.target as HTMLInputElement).value) / 100 })}
              className="mt-2 h-2 w-full cursor-pointer accent-[#e6b250]"
              data-testid="bgm-volume-slider"
            />
          </div>
        </div>
      </div>

      {/* Track Library */}
      <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-5">
        <h3 className="text-base font-semibold text-white">মিউজিক লাইব্রেরি (Switch / Preview / Replace / Delete)</h3>
        <div className="mt-4 space-y-2.5">
          {bgm.tracks.map((track) => {
            const isActive = bgm.activeTrackId === track.id || bgm.url === track.url;
            const isPreviewing = previewTrackId === track.id;
            return (
              <div
                key={track.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition ${
                  isActive
                    ? 'border-amber-500/50 bg-amber-500/10'
                    : 'border-[#3a2029] bg-[#0e070a] hover:border-[#593240]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-white">{track.title}</span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Active on Site
                      </span>
                    )}
                    <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-stone-400">
                      {track.source === 'custom' ? 'Uploaded' : track.source === 'url' ? 'URL' : 'Preset'}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-stone-500">{track.url}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleLocalPreview(track)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#3a2029] bg-[#1a0d12] px-2.5 py-1.5 text-xs text-stone-200 hover:border-amber-500/40"
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    {isPreviewing ? 'Stop Preview' : 'Preview'}
                  </button>

                  {!isActive && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        pushControl(
                          { activeTrackId: track.id, enabled: true, playbackState: 'playing' },
                          `এখন চলছে: ${track.title}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#d6212d] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b81b25]"
                    >
                      <Play className="h-3.5 w-3.5" /> সাইটে চালান
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setReplaceTargetId(track.id);
                      replaceInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-xs text-sky-300 hover:bg-sky-500/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Replace
                  </button>

                  {bgm.tracks.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteTrack(track.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upload & External URL */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Upload className="h-4 w-4 text-amber-400" /> নতুন মিউজিক আপলোড করুন (MP3 / WAV / OGG / M4A)
          </h3>
          <p className="mt-1 text-xs text-stone-400">সর্বোচ্চ ৭.৫ MB সাইজের ভক্তিমূলক অডিও ফাইল সরাসরি আপলোড করুন।</p>
          <div className="mt-3 space-y-3">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="সঙ্গীতের নাম লিখুন (যেমন: শ্যামা সঙ্গীত)"
              className="w-full rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" /> অডিও ফাইল বেছে নিন ও আপলোড করুন
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#3a2029] bg-[#150b0f] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Plus className="h-4 w-4 text-amber-400" /> অডিও লিংক (URL) থেকে যুক্ত করুন
          </h3>
          <p className="mt-1 text-xs text-stone-400">সরাসরি MP3/অডিও ফাইলের HTTPS লিংক যুক্ত করে চালাতে পারেন।</p>
          <div className="mt-3 space-y-2.5">
            <input
              type="text"
              value={externalTitle}
              onChange={(e) => setExternalTitle(e.target.value)}
              placeholder="ট্র্যাকের নাম"
              className="w-full rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-2 text-sm text-white"
            />
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://example.com/bhajan.mp3"
              className="w-full rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              disabled={busy || !externalUrl.trim()}
              onClick={() => void handleAddExternalUrl()}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> URL যুক্ত ও সক্রিয় করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
