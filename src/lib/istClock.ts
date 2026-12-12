// Pure Asia/Kolkata (IST, UTC+05:30) Live Clock & Bengali/English Formatting Utility
// Resilient to wrong visitor device/OS timezones; includes error & anomaly detection.

export const IST_TIMEZONE = 'Asia/Kolkata';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

const WEEKDAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'] as const;
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

const MONTHS_BN = [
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
] as const;

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export interface IstClockSnapshot {
  ymd: string; // YYYY-MM-DD in IST
  hour24: number;
  minute: number;
  second: number;
  time12En: string;
  time12Bn: string;
  weekdayIndex: number;
  weekdayBn: string;
  weekdayEn: string;
  englishDateBn: string; // e.g. শুক্রবার, ১১ ডিসেম্বর ২০২৬
  englishDateEn: string; // e.g. Friday, 11 December 2026
  greetingBn: string;
  greetingEn: string;
  greetingEmoji: string;
  hasTimezoneError: boolean;
  errorReason: string | null;
}

export function toBnDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function getGreetingForIstHour(hour24: number): {
  greetingBn: string;
  greetingEn: string;
  greetingEmoji: string;
} {
  if (hour24 >= 5 && hour24 < 12) {
    return { greetingBn: 'সুপ্রভাত!', greetingEn: 'Good Morning', greetingEmoji: '🌸' };
  }
  if (hour24 >= 12 && hour24 < 17) {
    return { greetingBn: 'শুভ অপরাহ্ণ!', greetingEn: 'Good Afternoon', greetingEmoji: '☀️' };
  }
  if (hour24 >= 17 && hour24 < 21) {
    return { greetingBn: 'শুভ সন্ধ্যা!', greetingEn: 'Good Evening', greetingEmoji: '🪔' };
  }
  return { greetingBn: 'শুভ রাত্রি!', greetingEn: 'Good Night', greetingEmoji: '🌙' };
}

function getPartsViaOffsetFallback(utcMs: number) {
  const shifted = new Date(utcMs + 330 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour24: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekdayIndex: shifted.getUTCDay(),
  };
}

export function getIstClockSnapshot(now: Date = new Date()): IstClockSnapshot {
  const ts = now.getTime();
  let year: number;
  let month: number;
  let day: number;
  let hour24: number;
  let minute: number;
  let second: number;
  let weekdayIndex: number;
  let hasTimezoneError = false;
  let errorReason: string | null = null;

  if (!Number.isFinite(ts)) {
    const safe = getPartsViaOffsetFallback(Date.now());
    ({ year, month, day, hour24, minute, second, weekdayIndex } = safe);
    hasTimezoneError = true;
    errorReason = 'Invalid Date instance; reverted to system IST clock.';
  } else {
    try {
      const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: IST_TIMEZONE,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        weekday: 'short',
      });
      const resolvedTz = dtf.resolvedOptions().timeZone;
      if (resolvedTz && resolvedTz !== 'Asia/Kolkata' && resolvedTz !== 'Asia/Calcutta') {
        throw new Error(`Unexpected resolved timezone: ${resolvedTz}`);
      }
      const parts = dtf.formatToParts(now);
      const map: Record<string, string> = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
      }
      year = Number(map.year);
      month = Number(map.month);
      day = Number(map.day);
      hour24 = Number(map.hour) % 24;
      minute = Number(map.minute);
      second = Number(map.second);
      const wMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      weekdayIndex = wMap[map.weekday || 'Sun'] ?? getPartsViaOffsetFallback(ts).weekdayIndex;

      if (
        !Number.isInteger(year) ||
        month < 1 ||
        month > 12 ||
        day < 1 ||
        day > 31 ||
        hour24 < 0 ||
        hour24 > 23
      ) {
        throw new Error('Malformed Intl date parts');
      }
    } catch (err) {
      hasTimezoneError = true;
      errorReason = err instanceof Error ? err.message : 'Timezone lookup fallback active';
      ({ year, month, day, hour24, minute, second, weekdayIndex } = getPartsViaOffsetFallback(ts));
    }
  }

  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const hhStr = String(h12).padStart(2, '0');
  const mmStr = String(minute).padStart(2, '0');
  const ssStr = String(second).padStart(2, '0');
  const time12En = `${hhStr}:${mmStr}:${ssStr} ${period}`;
  const time12Bn = `${toBnDigits(hhStr)}:${toBnDigits(mmStr)}:${toBnDigits(ssStr)} ${period}`;

  const weekdayBn = WEEKDAYS_BN[weekdayIndex] ?? WEEKDAYS_BN[0];
  const weekdayEn = WEEKDAYS_EN[weekdayIndex] ?? WEEKDAYS_EN[0];
  const monthBn = MONTHS_BN[month - 1] ?? MONTHS_BN[0];
  const monthEn = MONTHS_EN[month - 1] ?? MONTHS_EN[0];

  const ymd = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const englishDateBn = `${weekdayBn}, ${toBnDigits(day)} ${monthBn} ${toBnDigits(year)}`;
  const englishDateEn = `${weekdayEn}, ${day} ${monthEn} ${year}`;

  const { greetingBn, greetingEn, greetingEmoji } = getGreetingForIstHour(hour24);

  return {
    ymd,
    hour24,
    minute,
    second,
    time12En,
    time12Bn,
    weekdayIndex,
    weekdayBn,
    weekdayEn,
    englishDateBn,
    englishDateEn,
    greetingBn,
    greetingEn,
    greetingEmoji,
    hasTimezoneError,
    errorReason,
  };
}
