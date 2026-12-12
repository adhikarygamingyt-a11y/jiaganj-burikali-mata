import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  MapPin,
  Clock,
} from 'lucide-react';
import { apiBaseUrl } from '@/lib/supabase';
import { getIstClockSnapshot, toBnDigits } from '@/lib/istClock';

interface Transition {
  name: string;
  index: number;
  endTimeIst: string;
  endIso: string;
  nextName: string;
}

interface Festival {
  title: string;
  category: string;
  description: string;
  isTempleSpecial?: boolean;
}

export interface PanjikaDayDto {
  date: string;
  englishDateFormatted: string;
  weekdayEn: string;
  weekdayBn: string;
  bengaliYear: number;
  bengaliYearBn: string;
  bengaliMonthIndex: number;
  bengaliMonthBn: string;
  bengaliMonthEn: string;
  bengaliDay: number;
  bengaliDayBn: string;
  bengaliDateFull: string;
  seasonBn: string;
  lunarMonthBn: string;
  isAdhikMaas: boolean;
  pakshaBn: string;
  pakshaEn: string;
  tithi: Transition & { numberInPaksha: number };
  nakshatra: Transition;
  yoga: Transition;
  karana: Transition;
  sunriseIst: string;
  sunsetIst: string;
  moonriseIst: string;
  moonsetIst: string;
  festivals: Festival[];
  isAmavasya: boolean;
  isPurnima: boolean;
  isEkadashi: boolean;
  isSankranti: boolean;
  source: string;
  coordinates: string;
  timezone: string;
  lastUpdated: string;
}

interface UpcomingEventDto {
  date: string;
  bengaliDateFull: string;
  weekdayBn: string;
  tithiName: string;
  pakshaBn: string;
  sunriseIst: string;
  title: string;
  category: string;
  description: string;
  isTempleSpecial?: boolean;
}

interface YearMonthSummaryDto {
  monthIndex: number;
  monthBn: string;
  monthEn: string;
  gregorianLabel: string;
  bengaliYearBn: string;
  specialCount: number;
  highlights: { date: string; title: string; isTempleSpecial?: boolean }[];
}

const WEEKDAY_HEADERS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

const GREG_MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export function PanjikaSection({ compact = false }: { compact?: boolean }) {
  const istNow = getIstClockSnapshot();
  const [tab, setTab] = useState<'today' | 'month' | 'year' | 'upcoming'>('today');
  const [selectedDay, setSelectedDay] = useState<PanjikaDayDto | null>(null);
  const [todayDay, setTodayDay] = useState<PanjikaDayDto | null>(null);

  const [calYear, setCalYear] = useState<number>(() => Number(istNow.ymd.slice(0, 4)));
  const [calMonth, setCalMonth] = useState<number>(() => Number(istNow.ymd.slice(5, 7)));
  const [monthDays, setMonthDays] = useState<PanjikaDayDto[]>([]);

  const [yearTarget, setYearTarget] = useState<number>(() => Number(istNow.ymd.slice(0, 4)));
  const [yearSummary, setYearSummary] = useState<YearMonthSummaryDto[]>([]);

  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingEventDto[]>([]);
  const [eventFilter, setEventFilter] = useState<'all' | 'temple' | 'purnima' | 'ekadashi'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [todayRes, upRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/panjika/today`),
          fetch(`${apiBaseUrl}/api/panjika/upcoming?days=180`),
        ]);
        if (!cancelled && todayRes.ok) {
          const j = (await todayRes.json()) as { day?: PanjikaDayDto };
          if (j.day) {
            setTodayDay(j.day);
            setSelectedDay((prev) => prev || j.day!);
          }
        }
        if (!cancelled && upRes.ok) {
          const j = (await upRes.json()) as { events?: UpcomingEventDto[] };
          if (j.events) setUpcomingEvents(j.events);
        }
      } catch {
        // resilient
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [istNow.ymd]);

  useEffect(() => {
    if (tab !== 'month' && monthDays.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/api/panjika/month?year=${calYear}&month=${calMonth}`);
        if (!cancelled && res.ok) {
          const j = (await res.json()) as { days?: PanjikaDayDto[] };
          if (j.days) setMonthDays(j.days);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, calYear, calMonth]);

  useEffect(() => {
    if (tab !== 'year') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/api/panjika/year?year=${yearTarget}`);
        if (!cancelled && res.ok) {
          const j = (await res.json()) as { months?: YearMonthSummaryDto[] };
          if (j.months) setYearSummary(j.months);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, yearTarget]);

  const leadingEmptyDays = useMemo(() => {
    if (monthDays.length === 0) return 0;
    const first = monthDays[0];
    const [y, m, d] = first.date.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  }, [monthDays]);

  const filteredUpcoming = useMemo(() => {
    if (eventFilter === 'temple') {
      return upcomingEvents.filter((e) => e.isTempleSpecial || e.category === 'amavasya' || e.category === 'temple_puja');
    }
    if (eventFilter === 'purnima') return upcomingEvents.filter((e) => e.category === 'purnima');
    if (eventFilter === 'ekadashi') return upcomingEvents.filter((e) => e.category === 'ekadashi');
    return upcomingEvents;
  }, [upcomingEvents, eventFilter]);

  const activeDay = selectedDay || todayDay;

  const shiftMonth = (delta: number) => {
    let m = calMonth + delta;
    let y = calYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setCalYear(y);
    setCalMonth(m);
  };

  const renderDayCard = (day: PanjikaDayDto) => (
    <div className="space-y-4 rounded-2xl border border-[#3a2029] bg-[#150b0f] p-5" data-testid="panjika-day-detail">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#3a2029] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e6b250]/40 bg-[#e6b250]/10 px-3 py-0.5 text-xs font-semibold text-[#e6b250]">
            <Sparkles className="h-3.5 w-3.5" /> {day.seasonBn} ঋতু · চান্দ্র মাস: {day.lunarMonthBn}
          </div>
          <h3 className="mt-2 text-2xl font-bold text-[#f4e8d6] sm:text-3xl">{day.bengaliDateFull}</h3>
          <p className="mt-1 text-sm text-[#b9a495]">
            {day.weekdayBn} ({day.weekdayEn}) · {day.englishDateFormatted}
          </p>
        </div>

        <div className="rounded-xl border border-[#3a2029] bg-[#0b0608] px-4 py-2.5 text-right text-xs">
          <div className="font-semibold text-[#e6b250]">{day.pakshaBn}</div>
          <div className="mt-0.5 text-sm font-bold text-white">{day.tithi.name}</div>
          <div className="text-[#b9a495]">{day.tithi.endTimeIst}</div>
        </div>
      </div>

      {day.festivals.length > 0 && (
        <div className="space-y-2">
          {day.festivals.map((f, idx) => (
            <div
              key={idx}
              className={`rounded-xl border px-4 py-3 ${
                f.isTempleSpecial
                  ? 'border-[#d6212d]/60 bg-gradient-to-r from-[#2c0d14] to-[#1a0b10]'
                  : 'border-[#e6b250]/35 bg-[#e6b250]/10'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#f4e8d6]">{f.title}</span>
                {f.isTempleSpecial && (
                  <span className="rounded-full bg-[#d6212d] px-2 py-0.5 text-[10px] font-bold text-white">
                    মন্দিরের বিশেষ পূজা
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#e3d5c2]">{f.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Panchanga 5 Angas + Solar/Lunar Times */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#3a2029] bg-[#0e070a] p-3.5">
          <div className="text-xs text-[#e6b250]">তিথি (Tithi)</div>
          <div className="mt-1 text-base font-bold text-white">
            {day.pakshaBn} {day.tithi.name}
          </div>
          <div className="mt-0.5 text-xs text-[#b9a495]">{day.tithi.endTimeIst}</div>
          <div className="mt-1 text-[11px] text-[#8f7970]">পরে: {day.tithi.nextName}</div>
        </div>

        <div className="rounded-xl border border-[#3a2029] bg-[#0e070a] p-3.5">
          <div className="text-xs text-[#e6b250]">নক্ষত্র (Nakshatra)</div>
          <div className="mt-1 text-base font-bold text-white">{day.nakshatra.name}</div>
          <div className="mt-0.5 text-xs text-[#b9a495]">{day.nakshatra.endTimeIst}</div>
          <div className="mt-1 text-[11px] text-[#8f7970]">পরে: {day.nakshatra.nextName}</div>
        </div>

        <div className="rounded-xl border border-[#3a2029] bg-[#0e070a] p-3.5">
          <div className="text-xs text-[#e6b250]">যোগ (Yoga)</div>
          <div className="mt-1 text-base font-bold text-white">{day.yoga.name}</div>
          <div className="mt-0.5 text-xs text-[#b9a495]">{day.yoga.endTimeIst}</div>
          <div className="mt-1 text-[11px] text-[#8f7970]">পরে: {day.yoga.nextName}</div>
        </div>

        <div className="rounded-xl border border-[#3a2029] bg-[#0e070a] p-3.5">
          <div className="text-xs text-[#e6b250]">করণ (Karana)</div>
          <div className="mt-1 text-base font-bold text-white">{day.karana.name}</div>
          <div className="mt-0.5 text-xs text-[#b9a495]">{day.karana.endTimeIst}</div>
          <div className="mt-1 text-[11px] text-[#8f7970]">পরে: {day.karana.nextName}</div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border border-[#3a2029] bg-[#0e070a] px-3.5 py-2.5">
          <Sunrise className="h-5 w-5 text-amber-400" />
          <div>
            <div className="text-[11px] text-[#b9a495]">সূর্যোদয় (Sunrise)</div>
            <div className="text-sm font-bold text-white">{day.sunriseIst}</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#3a2029] bg-[#0e070a] px-3.5 py-2.5">
          <Sunset className="h-5 w-5 text-orange-400" />
          <div>
            <div className="text-[11px] text-[#b9a495]">সূর্যাস্ত (Sunset)</div>
            <div className="text-sm font-bold text-white">{day.sunsetIst}</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#3a2029] bg-[#0e070a] px-3.5 py-2.5">
          <Moon className="h-5 w-5 text-sky-300" />
          <div>
            <div className="text-[11px] text-[#b9a495]">চন্দ্রোদয় (Moonrise)</div>
            <div className="text-sm font-bold text-white">{day.moonriseIst}</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#3a2029] bg-[#0e070a] px-3.5 py-2.5">
          <Sun className="h-5 w-5 text-rose-300" />
          <div>
            <div className="text-[11px] text-[#b9a495]">চন্দ্রাস্ত (Moonset)</div>
            <div className="text-sm font-bold text-white">{day.moonsetIst}</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3a2029] pt-3 text-[11px] text-[#8f7970]">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-[#e6b250]" /> {day.coordinates} · {day.timezone}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-[#e6b250]" /> {day.source} · আপডেট:{' '}
          {new Date(day.lastUpdated).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-5" data-testid="smart-panjika-section">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'today', label: 'আজকের পঞ্জিকা' },
            { id: 'month', label: 'মাসিক ক্যালেন্ডার' },
            { id: 'year', label: 'বার্ষিক ক্যালেন্ডার' },
            { id: 'upcoming', label: 'আসন্ন পূজা ও উৎসব' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              data-testid={`panjika-tab-${item.id}`}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                tab === item.id
                  ? 'bg-[#d6212d] text-white shadow'
                  : 'border border-[#3a2029] bg-[#150b0f] text-[#e3d5c2] hover:border-[#e6b250]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {!compact && todayDay && activeDay && activeDay.date !== todayDay.date && (
          <button
            type="button"
            onClick={() => setSelectedDay(todayDay)}
            className="rounded-full border border-[#e6b250]/40 bg-[#e6b250]/10 px-3 py-1.5 text-xs font-semibold text-[#e6b250]"
          >
            আজকের তারিখে ফিরুন
          </button>
        )}
      </div>

      {loading && !activeDay && (
        <div className="rounded-2xl border border-[#3a2029] bg-[#150b0f] p-8 text-center text-sm text-[#b9a495]">
          পশ্চিমবঙ্গ পঞ্জিকা ও জ্যোতির্বৈজ্ঞানিক তিথি গণনা করা হচ্ছে...
        </div>
      )}

      {tab === 'today' && activeDay && renderDayCard(activeDay)}

      {tab === 'month' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#3a2029] bg-[#150b0f] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-[#e6b250]" />
                <h3 className="text-lg font-bold text-white">
                  {GREG_MONTHS_BN[calMonth - 1]} {toBnDigits(calYear)}
                </h3>
                {monthDays.length > 0 && (
                  <span className="rounded-full border border-[#3a2029] bg-[#0b0608] px-2.5 py-0.5 text-xs text-[#e6b250]">
                    {monthDays[0].bengaliMonthBn}
                    {monthDays[0].bengaliMonthBn !== monthDays[monthDays.length - 1].bengaliMonthBn
                      ? ` – ${monthDays[monthDays.length - 1].bengaliMonthBn}`
                      : ''}{' '}
                    {monthDays[monthDays.length - 1].bengaliYearBn}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="rounded-lg border border-[#3a2029] bg-[#0b0608] p-2 text-[#f4e8d6] hover:border-[#e6b250]"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalYear(Number(istNow.ymd.slice(0, 4)));
                    setCalMonth(Number(istNow.ymd.slice(5, 7)));
                    if (todayDay) setSelectedDay(todayDay);
                  }}
                  className="rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-1.5 text-xs text-[#e6b250] hover:border-[#e6b250]"
                >
                  চলতি মাস
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="rounded-lg border border-[#3a2029] bg-[#0b0608] p-2 text-[#f4e8d6] hover:border-[#e6b250]"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#e6b250]">
              {WEEKDAY_HEADERS_BN.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {Array.from({ length: leadingEmptyDays }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[68px] rounded-xl bg-black/15" />
              ))}
              {monthDays.map((day) => {
                const isToday = day.date === istNow.ymd;
                const isSelected = selectedDay?.date === day.date;
                const gDay = Number(day.date.slice(8, 10));
                const mainFest = day.festivals[0];
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`flex min-h-[72px] flex-col justify-between rounded-xl border p-1.5 text-left transition sm:p-2 ${
                      isSelected
                        ? 'border-[#e6b250] bg-[#e6b250]/15'
                        : isToday
                          ? 'border-[#d6212d] bg-[#d6212d]/15'
                          : 'border-[#3a2029] bg-[#0e070a] hover:border-[#704050]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-xs font-bold text-white sm:text-sm">{gDay}</span>
                      <span className="text-[11px] font-semibold text-[#e6b250]">{day.bengaliDayBn}</span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <div className="truncate text-[10px] text-[#b9a495]">{day.tithi.name}</div>
                      {mainFest && (
                        <div
                          className={`truncate rounded px-1 py-0.5 text-[9px] font-semibold ${
                            mainFest.isTempleSpecial
                              ? 'bg-[#d6212d]/80 text-white'
                              : 'bg-[#e6b250]/20 text-[#e6b250]'
                          }`}
                        >
                          {mainFest.title}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDay && renderDayCard(selectedDay)}
        </div>
      )}

      {tab === 'year' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-[#3a2029] bg-[#150b0f] px-5 py-3">
            <h3 className="text-base font-bold text-white">বার্ষিক পঞ্জিকা সারসংক্ষেপ · {toBnDigits(yearTarget)}</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setYearTarget((y) => y - 1)}
                className="rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-1 text-xs text-white hover:border-[#e6b250]"
              >
                {yearTarget - 1}
              </button>
              <button
                type="button"
                onClick={() => setYearTarget((y) => y + 1)}
                className="rounded-lg border border-[#3a2029] bg-[#0b0608] px-3 py-1 text-xs text-white hover:border-[#e6b250]"
              >
                {yearTarget + 1}
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {yearSummary.map((m) => (
              <div
                key={m.monthIndex}
                className="flex flex-col justify-between rounded-2xl border border-[#3a2029] bg-[#150b0f] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#e6b250]">{m.gregorianLabel}</span>
                    <span className="rounded bg-[#0b0608] px-2 py-0.5 text-[11px] text-[#b9a495]">
                      {m.bengaliYearBn} বঙ্গাব্দ
                    </span>
                  </div>
                  <div className="mt-1 text-base font-semibold text-white">{m.monthBn}</div>
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {m.highlights.slice(0, 5).map((h, i) => (
                      <li key={i} className="flex items-start justify-between gap-2 text-[#e3d5c2]">
                        <span className={h.isTempleSpecial ? 'font-semibold text-rose-300' : ''}>{h.title}</span>
                        <span className="shrink-0 font-mono text-[10px] text-[#8f7970]">{h.date.slice(5)}</span>
                      </li>
                    ))}
                    {m.highlights.length === 0 && <li className="text-[#8f7970]">নিয়মিত নিত্যপূজা</li>}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCalYear(yearTarget);
                    setCalMonth(m.monthIndex);
                    setTab('month');
                  }}
                  className="mt-4 w-full rounded-lg border border-[#3a2029] bg-[#0b0608] py-1.5 text-xs font-semibold text-[#e6b250] hover:border-[#e6b250]"
                >
                  মাসিক ক্যালেন্ডার দেখুন
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'upcoming' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'সকল তিথি ও উৎসব' },
              { id: 'temple', label: 'কালী পূজা ও অমাবস্যা' },
              { id: 'purnima', label: 'পূর্ণিমা' },
              { id: 'ekadashi', label: 'একাদশী' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setEventFilter(f.id as typeof eventFilter)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  eventFilter === f.id
                    ? 'bg-[#e6b250] text-black'
                    : 'border border-[#3a2029] bg-[#150b0f] text-[#b9a495] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {filteredUpcoming.slice(0, 30).map((ev, idx) => (
              <div
                key={`${ev.date}-${idx}`}
                className={`rounded-2xl border p-4 ${
                  ev.isTempleSpecial
                    ? 'border-[#d6212d]/50 bg-gradient-to-br from-[#260c13] to-[#14090d]'
                    : 'border-[#3a2029] bg-[#150b0f]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#e6b250]">
                      {ev.bengaliDateFull} · {ev.weekdayBn}
                    </div>
                    <h4 className="mt-1 text-base font-bold text-white">{ev.title}</h4>
                  </div>
                  <span className="shrink-0 rounded-lg border border-[#3a2029] bg-[#0b0608] px-2.5 py-1 font-mono text-xs text-[#f4e8d6]">
                    {ev.date}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#b9a495]">{ev.description}</p>
                <div className="mt-2.5 flex flex-wrap gap-3 text-[11px] text-[#8f7970]">
                  <span>
                    {ev.pakshaBn} {ev.tithiName}
                  </span>
                  <span>·</span>
                  <span>সূর্যোদয়: {ev.sunriseIst}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
