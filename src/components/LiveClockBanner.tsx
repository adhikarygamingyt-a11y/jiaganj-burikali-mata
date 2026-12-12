import { useEffect, useState } from 'react';
import { Calendar, Clock, AlertTriangle, Sparkles } from 'lucide-react';
import { apiBaseUrl } from '@/lib/supabase';
import { getIstClockSnapshot, type IstClockSnapshot } from '@/lib/istClock';

interface PanjikaSummaryDay {
  date: string;
  bengaliDateFull: string;
  weekdayBn: string;
  pakshaBn: string;
  seasonBn: string;
  tithi: { name: string; endTimeIst: string };
  nakshatra: { name: string };
  sunriseIst: string;
  sunsetIst: string;
  festivals: { title: string; isTempleSpecial?: boolean }[];
}

interface UpcomingEventLite {
  date: string;
  bengaliDateFull: string;
  title: string;
  isTempleSpecial?: boolean;
}

interface Props {
  variant?: 'admin' | 'public' | 'compact';
  onOpenPanjika?: () => void;
}

export function LiveClockBanner({ variant = 'public', onOpenPanjika }: Props) {
  const [clock, setClock] = useState<IstClockSnapshot>(() => getIstClockSnapshot());
  const [todayPanjika, setTodayPanjika] = useState<PanjikaSummaryDay | null>(null);
  const [nextFestival, setNextFestival] = useState<UpcomingEventLite | null>(null);

  // Pure 1-second local IST ticker (no 1s server polling)
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(getIstClockSnapshot());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Fetch astronomical Panjika summary only on mount and if IST calendar day rolls over at midnight
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [todayResp, upResp] = await Promise.all([
          fetch(`${apiBaseUrl}/api/panjika/today`),
          fetch(`${apiBaseUrl}/api/panjika/upcoming?days=60`),
        ]);
        if (!cancelled && todayResp.ok) {
          const json = (await todayResp.json()) as { day?: PanjikaSummaryDay };
          if (json.day) setTodayPanjika(json.day);
        }
        if (!cancelled && upResp.ok) {
          const json = (await upResp.json()) as { events?: UpcomingEventLite[] };
          const list = json.events || [];
          const preferred = list.find((e) => e.isTempleSpecial) || list[0] || null;
          setNextFestival(preferred);
        }
      } catch {
        // Resilient fallback if offline
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clock.ymd]);

  if (variant === 'compact') {
    return (
      <div
        className="hidden items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs text-stone-700 md:flex"
        data-testid="admin-header-ist-clock"
      >
        <Clock className="h-3.5 w-3.5 text-orange-600" />
        <span className="font-mono font-bold tabular-nums text-stone-900">{clock.time12En}</span>
        <span className="font-semibold text-orange-700">IST</span>
        <span className="text-stone-400">·</span>
        <span className="font-medium text-stone-700">{todayPanjika?.bengaliDateFull || clock.englishDateBn}</span>
      </div>
    );
  }

  if (variant === 'admin') {
    return (
      <div
        className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-[#1f0d13] via-[#150b0f] to-[#12090d] p-5 text-[#f4e8d6]"
        data-testid="admin-live-clock-card"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Live IST (UTC+05:30)
              </span>
              {clock.hasTimezoneError && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-300"
                  title={clock.errorReason || undefined}
                >
                  <AlertTriangle className="h-3 w-3" /> Auto IST Correction Active
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold text-white" data-testid="admin-ist-greeting">
              {clock.greetingBn} {clock.greetingEmoji}{' '}
              <span className="text-base font-normal text-amber-300/90">· {clock.greetingEn}</span>
            </h2>
            <p className="text-sm text-[#e3d5c2]">
              {clock.englishDateBn} <span className="text-[#8a756c]">({clock.englishDateEn})</span>
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/20 bg-black/35 px-4 py-2.5 text-right">
            <div className="text-[11px] uppercase tracking-widest text-amber-400">বর্তমান সময় · India</div>
            <div className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums" data-testid="admin-live-time">
              {clock.time12En}
            </div>
            <div className="text-xs text-[#b9a495]">{clock.time12Bn}</div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 border-t border-[#3a2029]/80 pt-3.5 sm:grid-cols-3">
          <div className="rounded-lg border border-[#3a2029] bg-black/25 px-3 py-2">
            <div className="text-[11px] text-[#b9a495]">বাংলা তারিখ ও বঙ্গাব্দ</div>
            <div className="mt-0.5 text-sm font-semibold text-amber-300">
              {todayPanjika ? `${todayPanjika.bengaliDateFull} (${todayPanjika.seasonBn})` : 'গণনা হচ্ছে...'}
            </div>
          </div>
          <div className="rounded-lg border border-[#3a2029] bg-black/25 px-3 py-2">
            <div className="text-[11px] text-[#b9a495]">আজকের তিথি ও সূর্যোদয়</div>
            <div className="mt-0.5 text-sm font-semibold text-white">
              {todayPanjika
                ? `${todayPanjika.pakshaBn} ${todayPanjika.tithi.name} · ☀ ${todayPanjika.sunriseIst}`
                : 'গণনা হচ্ছে...'}
            </div>
          </div>
          <div className="rounded-lg border border-[#3a2029] bg-black/25 px-3 py-2">
            <div className="text-[11px] text-[#b9a495]">পরবর্তী বিশেষ পূজা / উৎসব</div>
            <div className="mt-0.5 truncate text-sm font-semibold text-rose-300">
              {nextFestival ? `${nextFestival.title} (${nextFestival.date})` : 'কোনো আসন্ন উৎসব নেই'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Public website live bar
  return (
    <div
      className="mb-5 rounded-2xl border border-[#e6b250]/30 bg-gradient-to-r from-[#1a0a0f] via-[#220d14] to-[#16090e] p-4 shadow-lg"
      data-testid="public-live-clock-banner"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e6b250]/40 bg-[#d6212d]/20 text-[#e6b250]">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#e6b250]">
              <span>
                {clock.greetingBn} {clock.greetingEmoji}
              </span>
              <span>·</span>
              <span>{clock.englishDateBn}</span>
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[#f4e8d6] sm:text-base">
              {todayPanjika ? (
                <>
                  {todayPanjika.bengaliDateFull} · {todayPanjika.pakshaBn} {todayPanjika.tithi.name}{' '}
                  <span className="text-xs font-normal text-[#b9a495]">({todayPanjika.tithi.endTimeIst})</span>
                </>
              ) : (
                clock.englishDateEn
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-[#3a2029] bg-[#0b0608]/80 px-3 py-1.5 text-right">
            <div className="font-mono text-base font-bold text-[#e6b250] tabular-nums" data-testid="public-live-time">
              {clock.time12En} <span className="text-[11px] font-normal text-[#b9a495]">IST</span>
            </div>
            <div className="text-[11px] text-[#b9a495]">{clock.time12Bn}</div>
          </div>

          {onOpenPanjika && (
            <button
              type="button"
              onClick={onOpenPanjika}
              className="btn small"
              style={{ borderColor: '#e6b250', fontSize: '0.82rem' }}
            >
              <Sparkles className="h-3.5 w-3.5" /> সম্পূর্ণ পঞ্জিকা
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
