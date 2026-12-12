import { Calendar, Clock, Megaphone, Sparkles } from 'lucide-react';
import { useCountdown } from '@/hooks/useCountdown';
import type { AutomatedFestivalItemDto, FestivalSettingsDto } from '@/hooks/useFestivalCalendar';

interface Props {
  settings: FestivalSettingsDto;
  upcoming: AutomatedFestivalItemDto | null;
  verified?: boolean;
  onViewCalendar?: () => void;
}

export function FestivalBanner({ settings, upcoming, verified = true, onViewCalendar }: Props) {
  const targetIso = upcoming?.targetIsoIst || '';
  const countdown = useCountdown(targetIso);

  if (!settings.bannerVisible) return null;
  if (!upcoming && !settings.customAnnouncement && !settings.specialAnnouncement) return null;

  const pad = (n: number) => String(n).padStart(2, '0');
  const headline = upcoming
    ? upcoming.isToday
      ? `Today: ${upcoming.titleEn} – ${upcoming.englishDateFormatted}`
      : upcoming.bannerHeadline || `Upcoming: ${upcoming.titleEn} – ${upcoming.englishDateFormatted}`
    : 'মন্দিরের আসন্ন উৎসব ও বিশেষ ঘোষণা';

  return (
    <section
      aria-label="Upcoming Hindu Festival and Puja Banner"
      data-testid="homepage-festival-banner"
      className="mt-4 rounded-2xl border border-[#e6b250]/35 bg-gradient-to-r from-[#240d15] via-[#1a0a10] to-[#240f12] p-4 shadow-xl sm:px-6 sm:py-4"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#e6b250]/40 bg-[#d6212d]/25 px-2.5 py-0.5 font-semibold tracking-wider text-[#e6b250] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              {upcoming?.isToday ? 'আজকের পবিত্র তিথি' : 'Upcoming Hindu Occasion'}
            </span>
            {upcoming?.bengaliDateFull && (
              <span className="text-[#d9c7b6]">{upcoming.bengaliDateFull}</span>
            )}
            {upcoming?.tithiBn && (
              <span className="text-[#e6b250]/90">
                {upcoming.pakshaBn ? `${upcoming.pakshaBn} · ` : ''}{upcoming.tithiBn}
              </span>
            )}
            {verified && (
              <span className="text-[11px] font-medium text-emerald-300/90">IST Verified</span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              className="text-lg font-semibold tracking-tight text-white sm:text-xl"
              data-testid="festival-banner-headline"
            >
              {headline}
            </h2>
            {upcoming?.titleBn && (
              <span className="text-base font-semibold text-[#e6b250]">
                ({upcoming.titleBn})
              </span>
            )}
          </div>

          {upcoming && (
            <p className="text-xs leading-relaxed text-[#cbb9aa] sm:text-sm">
              <span className="inline-flex items-center gap-1 text-[#f4e8d6]">
                <Clock className="h-3.5 w-3.5 text-[#e6b250]" />
                {upcoming.pujaTimeIst} IST
              </span>
              {' · '}
              {upcoming.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {upcoming && countdown.valid && (
            <div
              className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#e6b250]/25 bg-[#0b0608]/80 px-3 py-2 text-center"
              aria-label="Countdown to upcoming festival"
            >
              <div>
                <b className="block font-mono text-base font-bold text-[#e6b250] tabular-nums">
                  {countdown.d}
                </b>
                <small className="block text-[10px] text-[#b9a495]">দিন</small>
              </div>
              <div>
                <b className="block font-mono text-base font-bold text-white tabular-nums">
                  {pad(countdown.h)}
                </b>
                <small className="block text-[10px] text-[#b9a495]">ঘণ্টা</small>
              </div>
              <div>
                <b className="block font-mono text-base font-bold text-white tabular-nums">
                  {pad(countdown.m)}
                </b>
                <small className="block text-[10px] text-[#b9a495]">মিনিট</small>
              </div>
              <div>
                <b className="block font-mono text-base font-bold text-white tabular-nums">
                  {pad(countdown.s)}
                </b>
                <small className="block text-[10px] text-[#b9a495]">সেকেন্ড</small>
              </div>
            </div>
          )}

          <a
            href="#panjika"
            onClick={(e) => {
              if (onViewCalendar) {
                e.preventDefault();
                onViewCalendar();
              }
            }}
            className="btn small"
            style={{ borderColor: '#e6b250', fontSize: '0.84rem' }}
          >
            <Calendar className="h-3.5 w-3.5" /> পঞ্জিকা ও উৎসব তালিকা
          </a>
        </div>
      </div>

      {(settings.customAnnouncement || settings.specialAnnouncement) && (
        <div className="mt-3 flex flex-col gap-1.5 border-t border-[#e6b250]/20 pt-2.5 text-xs sm:text-sm">
          {settings.customAnnouncement && (
            <div className="flex items-start gap-2 text-[#f4e8d6]">
              <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#e6b250]" />
              <span>{settings.customAnnouncement}</span>
            </div>
          )}
          {settings.specialAnnouncement && (
            <div className="rounded-lg border border-rose-500/30 bg-[#d6212d]/15 px-3 py-1.5 text-rose-100">
              <strong className="text-[#e6b250]">বিশেষ ঘোষণা: </strong>
              {settings.specialAnnouncement}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
