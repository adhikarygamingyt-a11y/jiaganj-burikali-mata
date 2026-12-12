// Astronomical West Bengal Smart Bangla Panjika Engine
// Reference location: Shri Shri Buri Kali Mata Temple, Jiaganj, Murshidabad, West Bengal
// Coordinates: 24.2333° N, 88.2667° E · Timezone: IST (UTC+05:30)

export const JIAGANJ_LAT = 24.2333;
export const JIAGANJ_LON = 88.2667;
export const IST_OFFSET_MIN = 330; // +05:30
export const IST_OFFSET_MS = IST_OFFSET_MIN * 60 * 1000;

export const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export const BENGALI_MONTHS = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
] as const;

export const BENGALI_MONTHS_EN = [
  'Boishakh',
  'Jaishtha',
  'Asharh',
  'Shrabon',
  'Bhadro',
  'Ashwin',
  'Kartik',
  'Agrahayan',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const BENGALI_SEASONS = [
  'গ্রীষ্ম',
  'গ্রীষ্ম',
  'বর্ষা',
  'বর্ষা',
  'শরৎ',
  'শরৎ',
  'হেমন্ত',
  'হেমন্ত',
  'শীত',
  'শীত',
  'বসন্ত',
  'বসন্ত',
] as const;

export const BENGALI_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

export const ENGLISH_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const TITHI_NAMES = [
  'প্রতিপদ',
  'দ্বিতীয়া',
  'তৃতীয়া',
  'চতুর্থী',
  'পঞ্চমী',
  'ষষ্ঠী',
  'সপ্তমী',
  'অষ্টমী',
  'নবমী',
  'দশমী',
  'একাদশী',
  'দ্বাদশী',
  'ত্রয়োদশী',
  'চতুর্দশী',
  'পূর্ণিমা',
  'প্রতিপদ',
  'দ্বিতীয়া',
  'তৃতীয়া',
  'চতুর্থী',
  'পঞ্চমী',
  'ষষ্ঠী',
  'সপ্তমী',
  'অষ্টমী',
  'নবমী',
  'দশমী',
  'একাদশী',
  'দ্বাদশী',
  'ত্রয়োদশী',
  'চতুর্দশী',
  'অমাবস্যা',
] as const;

export const NAKSHATRA_NAMES = [
  'অশ্বিনী',
  'ভরণী',
  'কৃত্তিকা',
  'রোহিণী',
  'মৃগশিরা',
  'আর্দ্রা',
  'পুনর্বসু',
  'পুষ্যা',
  'অশ্লেষা',
  'মঘা',
  'পূর্বফল্গুনী',
  'উত্তরফল্গুনী',
  'হস্তা',
  'চিত্রা',
  'স্বাতী',
  'বিশাখা',
  'অনুরাধা',
  'জ্যেষ্ঠা',
  'মূলা',
  'পূর্বাষাঢ়া',
  'উত্তরাষাঢ়া',
  'শ্রবণা',
  'ধনিষ্ঠা',
  'শতভিষা',
  'পূর্বভাদ্রপদ',
  'উত্তরভাদ্রপদ',
  'রেবতী',
] as const;

export const YOGA_NAMES = [
  'বিষকুম্ভ',
  'প্রীতি',
  'আয়ুষ্মান',
  'সৌভাগ্য',
  'শোভন',
  'অতিগণ্ড',
  'সুকর্মা',
  'ধৃতি',
  'শূল',
  'গণ্ড',
  'বৃদ্ধি',
  'ধ্রুব',
  'ব্যাঘাত',
  'হর্ষণ',
  'বজ্র',
  'সিদ্ধি',
  'ব্যতীপাত',
  'বরীয়ান',
  'পরিঘ',
  'শিব',
  'সিদ্ধ',
  'সাধ্য',
  'শুভ',
  'শুক্ল',
  'ব্রহ্ম',
  'ইন্দ্র',
  'বৈধৃতি',
] as const;

export const MOVABLE_KARANAS = [
  'বব',
  'বালব',
  'কৌলব',
  'তৈতিল',
  'গর',
  'বণিজ',
  'বিষ্টি (ভদ্রা)',
] as const;

export interface PanjikaTransition<T = string> {
  name: T;
  index: number;
  endTimeIst: string;
  endIso: string;
  nextName: T;
}

export interface PanjikaFestival {
  title: string;
  category: 'temple_puja' | 'festival' | 'brata' | 'amavasya' | 'purnima' | 'ekadashi' | 'sankranti';
  description: string;
  isTempleSpecial?: boolean;
}

export interface PanjikaDay {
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
  lunarMonthIndex: number;
  lunarMonthBn: string;
  isAdhikMaas: boolean;
  pakshaBn: 'শুক্লপক্ষ' | 'কৃষ্ণপক্ষ';
  pakshaEn: 'Shukla Paksha' | 'Krishna Paksha';
  tithi: PanjikaTransition<string> & { numberInPaksha: number };
  nakshatra: PanjikaTransition<string>;
  yoga: PanjikaTransition<string>;
  karana: PanjikaTransition<string>;
  sunriseIst: string;
  sunsetIst: string;
  moonriseIst: string;
  moonsetIst: string;
  festivals: PanjikaFestival[];
  isAmavasya: boolean;
  isPurnima: boolean;
  isEkadashi: boolean;
  isSankranti: boolean;
  source: string;
  coordinates: string;
  timezone: string;
  lastUpdated: string;
}

export interface PanjikaUpcomingEvent {
  date: string;
  bengaliDateFull: string;
  weekdayBn: string;
  tithiName: string;
  pakshaBn: string;
  sunriseIst: string;
  title: string;
  category: PanjikaFestival['category'];
  description: string;
  isTempleSpecial?: boolean;
}

export interface PanjikaYearMonthSummary {
  monthIndex: number;
  monthBn: string;
  monthEn: string;
  gregorianLabel: string;
  bengaliYearBn: string;
  specialCount: number;
  highlights: { date: string; title: string; isTempleSpecial?: boolean }[];
}

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function norm360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}
function sinD(d: number): number {
  return Math.sin(d * DEG);
}
function cosD(d: number): number {
  return Math.cos(d * DEG);
}
function tanD(d: number): number {
  return Math.tan(d * DEG);
}

export function toJulianDate(utcMs: number): number {
  return utcMs / 86400000 + 2440587.5;
}

export function lahiriAyanamsa(jd: number): number {
  const t = (jd - 2451545.0) / 36525;
  return 23.857092 + 1.396971 * t - 0.000308 * t * t;
}

export function getSunPosition(jd: number) {
  const n = jd - 2451545.0;
  const t = n / 36525;
  const L0 = norm360(280.46646 + 36000.76983 * t + 0.0003032 * t * t);
  const M = norm360(357.52911 + 35999.05029 * t - 0.0001537 * t * t);
  const C =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * sinD(M) +
    (0.019993 - 0.000101 * t) * sinD(2 * M) +
    0.000289 * sinD(3 * M);
  const trueLon = L0 + C;
  const omega = 125.04 - 1934.136 * t;
  const apparentLon = norm360(trueLon - 0.00569 - 0.00478 * sinD(omega));
  const obliq0 = 23.439291 - 0.0130042 * t;
  const obliq = obliq0 + 0.00256 * cosD(omega);

  const sinDec = sinD(obliq) * sinD(apparentLon);
  const declination = Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD;
  const raRad = Math.atan2(cosD(obliq) * sinD(apparentLon), cosD(apparentLon));
  const raDeg = norm360(raRad * RAD);

  let y = Math.tan((obliq * DEG) / 2);
  y *= y;
  const e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t;
  const eqRad =
    y * sinD(2 * L0) -
    2 * e * sinD(M) +
    4 * e * y * sinD(M) * cosD(2 * L0) -
    0.5 * y * y * sinD(4 * L0) -
    1.25 * e * e * sinD(2 * M);
  const eqOfTimeMin = 4 * eqRad * RAD;

  const siderealLon = norm360(apparentLon - lahiriAyanamsa(jd));
  return { tropicalLon: apparentLon, siderealLon, declination, raDeg, eqOfTimeMin };
}

export function getMoonPosition(jd: number) {
  const t = (jd - 2451545.0) / 36525;
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t3 * t;

  const Lp = norm360(218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538841 - t4 / 65194000);
  const D = norm360(297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545868 - t4 / 113065000);
  const M = norm360(357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000);
  const Mp = norm360(134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69699 - t4 / 14712000);
  const F = norm360(93.272095 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3526000 + t4 / 863310000);

  const A1 = norm360(119.75 + 131.849 * t);
  const A2 = norm360(53.09 + 479264.29 * t);
  const A3 = norm360(313.45 + 481266.484 * t);
  const E = 1 - 0.002516 * t - 0.0000074 * t2;
  const E2 = E * E;

  const lonTerms: [number, number, number, number, number, number][] = [
    [0, 0, 1, 0, 6288774, -20905355],
    [2, 0, -1, 0, 1274027, -3699111],
    [2, 0, 0, 0, 658314, -2955968],
    [0, 0, 2, 0, 213618, -569925],
    [0, 1, 0, 0, -185116, 48888],
    [0, 0, 0, 2, -114332, -3149],
    [2, 0, -2, 0, 58793, 246158],
    [2, -1, -1, 0, 57066, -152138],
    [2, 0, 1, 0, 53322, -170733],
    [2, -1, 0, 0, 45758, -204586],
    [0, 1, -1, 0, -40923, -129620],
    [1, 0, 0, 0, -34720, 108743],
    [0, 1, 1, 0, -30383, 104755],
    [2, 0, 0, -2, 15327, 10321],
    [0, 0, 1, 2, -12528, 0],
    [0, 0, 1, -2, 10980, 79661],
    [4, 0, -1, 0, 10675, -34782],
    [0, 0, 3, 0, 10034, -23210],
    [4, 0, -2, 0, 8548, -21636],
    [2, 1, -1, 0, -7888, 24208],
    [2, 1, 0, 0, -6766, 30824],
    [1, 0, -1, 0, -5163, -8379],
    [1, 1, 0, 0, 4987, -16675],
    [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445],
    [4, 0, 0, 0, 3861, -11650],
    [2, 0, -3, 0, 3665, 14403],
    [0, 1, -2, 0, -2689, -7003],
    [2, 0, -1, 2, -2602, 0],
    [2, -1, -2, 0, 2390, 10056],
    [1, 0, 1, 0, -2348, 6322],
    [2, -2, 0, 0, 2236, -9884],
  ];

  let sumL = 0;
  let sumR = 0;
  for (const [cD, cM, cMp, cF, coeffL, coeffR] of lonTerms) {
    const arg = cD * D + cM * M + cMp * Mp + cF * F;
    const scale = Math.abs(cM) === 1 ? E : Math.abs(cM) === 2 ? E2 : 1;
    sumL += coeffL * scale * sinD(arg);
    sumR += coeffR * scale * cosD(arg);
  }
  sumL += 3958 * sinD(A1) + 1962 * sinD(Lp - F) + 318 * sinD(A2);

  const latTerms: [number, number, number, number, number][] = [
    [0, 0, 0, 1, 5128122],
    [0, 0, 1, 1, 280602],
    [0, 0, 1, -1, 277693],
    [2, 0, 0, -1, 173237],
    [2, 0, -1, 1, 55413],
    [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573],
    [0, 0, 2, 1, 17198],
    [2, 0, 1, -1, 9266],
    [0, 0, 2, -1, 8822],
    [2, -1, 0, -1, 8216],
    [2, 0, -2, -1, 4324],
  ];
  let sumB = 0;
  for (const [cD, cM, cMp, cF, coeffB] of latTerms) {
    const arg = cD * D + cM * M + cMp * Mp + cF * F;
    const scale = Math.abs(cM) === 1 ? E : 1;
    sumB += coeffB * scale * sinD(arg);
  }
  sumB += -2235 * sinD(Lp) + 382 * sinD(A3) + 175 * sinD(A1 - F) + 175 * sinD(A1 + F);

  const omega = 125.04452 - 1934.136261 * t;
  const nutLon = -0.00478 * sinD(omega);
  const tropicalLon = norm360(Lp + sumL / 1e6 + nutLon);
  const latitude = sumB / 1e6;
  const distanceKm = 385000.56 + sumR / 1000;

  const obliq = 23.439291 - 0.0130042 * t + 0.00256 * cosD(omega);
  const sinDec = sinD(latitude) * cosD(obliq) + cosD(latitude) * sinD(obliq) * sinD(tropicalLon);
  const declination = Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD;
  const raDeg = norm360(
    Math.atan2(sinD(tropicalLon) * cosD(obliq) - tanD(latitude) * sinD(obliq), cosD(tropicalLon)) * RAD
  );

  const siderealLon = norm360(tropicalLon - lahiriAyanamsa(jd));
  return { tropicalLon, siderealLon, latitude, distanceKm, declination, raDeg };
}

export function formatIstClock(utcMs: number, useBengaliDigits = true): string {
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const hh = ist.getUTCHours();
  const mm = ist.getUTCMinutes();
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const raw = `${h12}:${String(mm).padStart(2, '0')} ${period}`;
  return useBengaliDigits ? toBengaliDigits(raw) : raw;
}

export function getIstYmd(utcMs: number): string {
  return new Date(utcMs + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function getCurrentIstYmd(now = new Date()): string {
  return getIstYmd(now.getTime());
}

export function parseIstDateStart(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0) - IST_OFFSET_MS;
}

export function getSunriseSunset(
  dateStr: string,
  lat = JIAGANJ_LAT,
  lon = JIAGANJ_LON
): { sunriseMs: number; sunsetMs: number } {
  const startMs = parseIstDateStart(dateStr);
  const noonMs = startMs + 12 * 3600 * 1000;

  const iterate = (isRise: boolean): number => {
    let estMs = noonMs + (isRise ? -6 : 6) * 3600 * 1000;
    for (let i = 0; i < 3; i++) {
      const sun = getSunPosition(toJulianDate(estMs));
      const cosH =
        cosD(90.833) / (cosD(lat) * cosD(sun.declination)) - tanD(lat) * tanD(sun.declination);
      const clamped = Math.max(-0.999, Math.min(0.999, cosH));
      const haDeg = Math.acos(clamped) * RAD;
      const offsetDeg = lon + (isRise ? haDeg : -haDeg);
      const solarMinUtc = 720 - 4 * offsetDeg - sun.eqOfTimeMin;
      estMs = startMs + IST_OFFSET_MS + solarMinUtc * 60 * 1000;
    }
    return estMs;
  };

  return {
    sunriseMs: iterate(true),
    sunsetMs: iterate(false),
  };
}

function moonApparentAltitude(utcMs: number, lat = JIAGANJ_LAT, lon = JIAGANJ_LON): number {
  const jd = toJulianDate(utcMs);
  const moon = getMoonPosition(jd);
  const t = (jd - 2451545.0) / 36525;
  const gmst = norm360(
    280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t - (t * t * t) / 38710000
  );
  const lst = norm360(gmst + lon);
  const ha = lst - moon.raDeg;
  const sinAlt = sinD(lat) * sinD(moon.declination) + cosD(lat) * cosD(moon.declination) * cosD(ha);
  const geomAlt = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * RAD;
  const parallaxDeg = Math.asin(6378.14 / moon.distanceKm) * RAD;
  return geomAlt - parallaxDeg + 0.833;
}

export function getMoonriseMoonset(
  dateStr: string,
  lat = JIAGANJ_LAT,
  lon = JIAGANJ_LON
): { moonriseIst: string; moonsetIst: string } {
  const startMs = parseIstDateStart(dateStr);
  const stepMs = 10 * 60 * 1000;
  let riseMs: number | null = null;
  let setMs: number | null = null;

  let prevMs = startMs;
  let prevAlt = moonApparentAltitude(prevMs, lat, lon);

  for (let t = startMs + stepMs; t <= startMs + 86400000; t += stepMs) {
    const alt = moonApparentAltitude(t, lat, lon);
    if (prevAlt < 0 && alt >= 0 && riseMs === null) {
      let lo = prevMs;
      let hi = t;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (moonApparentAltitude(mid, lat, lon) < 0) lo = mid;
        else hi = mid;
      }
      riseMs = (lo + hi) / 2;
    } else if (prevAlt >= 0 && alt < 0 && setMs === null) {
      let lo = prevMs;
      let hi = t;
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (moonApparentAltitude(mid, lat, lon) >= 0) lo = mid;
        else hi = mid;
      }
      setMs = (lo + hi) / 2;
    }
    prevMs = t;
    prevAlt = alt;
  }

  return {
    moonriseIst: riseMs !== null ? formatIstClock(riseMs) : 'উদয় নেই',
    moonsetIst: setMs !== null ? formatIstClock(setMs) : 'অস্ত নেই',
  };
}

function getElongationDeg(utcMs: number): number {
  const jd = toJulianDate(utcMs);
  const sun = getSunPosition(jd);
  const moon = getMoonPosition(jd);
  return norm360(moon.tropicalLon - sun.tropicalLon);
}

function findAngularCrossing(
  metricFn: (utcMs: number) => number,
  startMs: number,
  targetDeg: number,
  maxHours = 36
): number {
  const stepMs = 20 * 60 * 1000;
  let prevT = startMs;
  const distToTarget = (v: number) => {
    const d = norm360(targetDeg - v);
    return d === 0 ? 360 : d;
  };
  let prevRem = distToTarget(metricFn(prevT));

  for (let t = startMs + stepMs; t <= startMs + maxHours * 3600 * 1000; t += stepMs) {
    const val = metricFn(t);
    const rem = distToTarget(val);
    if (rem > prevRem + 180 || val === targetDeg) {
      let lo = prevT;
      let hi = t;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        const mRem = distToTarget(metricFn(mid));
        if (mRem <= prevRem && mRem < 180) lo = mid;
        else hi = mid;
      }
      return Math.round((lo + hi) / 2);
    }
    prevT = t;
    prevRem = rem;
  }
  return startMs + 24 * 3600 * 1000;
}

function getKaranaName(karanaIdx: number): string {
  if (karanaIdx === 0) return 'কিন্তুঘ্ন';
  if (karanaIdx === 57) return 'শকুনি';
  if (karanaIdx === 58) return 'চতুষ্পদ';
  if (karanaIdx === 59) return 'নাগ';
  return MOVABLE_KARANAS[(karanaIdx - 1) % 7];
}

function formatEndTimeLabel(endMs: number, dateStr: string): string {
  const endYmd = getIstYmd(endMs);
  const clk = formatIstClock(endMs);
  if (endYmd === dateStr) return `${clk} পর্যন্ত`;
  return `পরদিন ${clk} পর্যন্ত`;
}

function findPreviousAmavasya(utcMs: number): number {
  const stepMs = 6 * 3600 * 1000;
  let t = utcMs;
  let currEl = getElongationDeg(t);
  for (let i = 0; i < 140; i++) {
    const prevT = t - stepMs;
    const prevEl = getElongationDeg(prevT);
    if (prevEl > currEl + 180) {
      let lo = prevT;
      let hi = t;
      for (let k = 0; k < 20; k++) {
        const mid = (lo + hi) / 2;
        if (getElongationDeg(mid) > 180) lo = mid;
        else hi = mid;
      }
      return Math.round((lo + hi) / 2);
    }
    t = prevT;
    currEl = prevEl;
  }
  return utcMs - 15 * 86400000;
}

function findNextAmavasya(utcMs: number): number {
  const stepMs = 6 * 3600 * 1000;
  let t = utcMs;
  let currEl = getElongationDeg(t);
  for (let i = 0; i < 140; i++) {
    const nextT = t + stepMs;
    const nextEl = getElongationDeg(nextT);
    if (nextEl < currEl - 180) {
      let lo = t;
      let hi = nextT;
      for (let k = 0; k < 20; k++) {
        const mid = (lo + hi) / 2;
        if (getElongationDeg(mid) > 180) lo = mid;
        else hi = mid;
      }
      return Math.round((lo + hi) / 2);
    }
    t = nextT;
    currEl = nextEl;
  }
  return utcMs + 15 * 86400000;
}

export function getWestBengalSolarDate(
  dateStr: string,
  sunriseMs: number
): {
  bengaliYear: number;
  bengaliMonthIndex: number;
  bengaliDay: number;
  isSankranti: boolean;
} {
  const sunAtSunrise = getSunPosition(toJulianDate(sunriseMs));
  const monthIdx = Math.floor(sunAtSunrise.siderealLon / 30) % 12;

  let firstDayStr = dateStr;
  const cursorMs = parseIstDateStart(dateStr);
  for (let back = 1; back <= 34; back++) {
    const prevDate = getIstYmd(cursorMs - back * 86400000);
    const { sunriseMs: prevSunrise } = getSunriseSunset(prevDate);
    const prevRashi = Math.floor(getSunPosition(toJulianDate(prevSunrise)).siderealLon / 30) % 12;
    if (prevRashi !== monthIdx) break;
    firstDayStr = prevDate;
  }

  const startDayMs = parseIstDateStart(firstDayStr);
  const bengaliDay = Math.round((cursorMs - startDayMs) / 86400000) + 1;

  const nextDate = getIstYmd(cursorMs + 86400000);
  const { sunriseMs: nextSunrise } = getSunriseSunset(nextDate);
  const nextRashi = Math.floor(getSunPosition(toJulianDate(nextSunrise)).siderealLon / 30) % 12;
  const isSankranti = nextRashi !== monthIdx;

  const gregYear = Number(dateStr.slice(0, 4));
  const gregMonth = Number(dateStr.slice(5, 7));
  let bengaliYear = gregYear - 593;
  if (gregMonth < 4 || (gregMonth === 4 && monthIdx === 11)) {
    bengaliYear = gregYear - 594;
  }

  return {
    bengaliYear,
    bengaliMonthIndex: monthIdx,
    bengaliDay,
    isSankranti,
  };
}

function getBengalLunarMonth(sunriseMs: number, tithiIdx0to29: number) {
  const prevAmavasya = findPreviousAmavasya(sunriseMs);
  const nextAmavasya = findNextAmavasya(sunriseMs);
  const rashiStart = Math.floor(getSunPosition(toJulianDate(prevAmavasya + 1800000)).siderealLon / 30) % 12;
  const rashiEnd = Math.floor(getSunPosition(toJulianDate(nextAmavasya - 1800000)).siderealLon / 30) % 12;
  const isAdhikMaas = rashiStart === rashiEnd;
  const isKrishna = tithiIdx0to29 >= 15;
  const lunarMonthIndex = isAdhikMaas ? rashiStart : isKrishna ? rashiEnd : rashiStart;
  return { lunarMonthIndex, isAdhikMaas };
}

function detectFestivals(params: {
  bengaliMonthIndex: number;
  bengaliDay: number;
  isSankranti: boolean;
  lunarMonthIndex: number;
  isAdhikMaas: boolean;
  tithiNum: number;
  prevTithiNum: number;
  eveningTithiNum: number;
  nightTithiNum: number;
  prevNightTithiNum: number;
  specialHours?: { date: string; label: string; special_notice?: string | null }[];
  date: string;
}): PanjikaFestival[] {
  const list: PanjikaFestival[] = [];
  const {
    bengaliMonthIndex,
    bengaliDay,
    isSankranti,
    lunarMonthIndex,
    isAdhikMaas,
    tithiNum,
    prevTithiNum,
    nightTithiNum,
    prevNightTithiNum,
    specialHours,
    date,
  } = params;

  const isFirstDayOfTithi = (target: number) => tithiNum === target && prevTithiNum !== target;
  const isFirstNishitaOfTithi = (target: number) =>
    (nightTithiNum === target && prevNightTithiNum !== target) ||
    (isFirstDayOfTithi(target) && prevNightTithiNum !== target);

  for (const sp of specialHours || []) {
    if (sp.date === date) {
      list.push({
        title: sp.label,
        category: 'temple_puja',
        description: sp.special_notice || 'শ্রীশ্রী বুড়ি কালী মাতা মন্দিরের বিশেষ পূজা ও সময়সূচি।',
        isTempleSpecial: true,
      });
    }
  }

  if (bengaliMonthIndex === 0 && bengaliDay === 1) {
    list.push({ title: 'পহেলা বৈশাখ · বাংলা নববর্ষ', category: 'festival', description: 'শুভ বাংলা নববর্ষ সূচনা। মন্দিরে বিশেষ মঙ্গল আরতি ও ভক্ত সমাগম।' });
  }
  if (isSankranti && bengaliMonthIndex === 4) {
    list.push({ title: 'ভাদ্র সংক্রান্তি · বিশ্বকর্মা পূজা', category: 'sankranti', description: 'ভাদ্র মাসের শেষ দিন ও সংক্রান্তি পার্বণ।' });
  } else if (isSankranti && bengaliMonthIndex === 8) {
    list.push({ title: 'পৌষ সংক্রান্তি (মকর সংক্রান্তি)', category: 'sankranti', description: 'ভাগীরথী তীরে পুণ্যস্নান ও নবান্ন উৎসব।' });
  } else if (isSankranti && bengaliMonthIndex === 11) {
    list.push({ title: 'চৈত্র সংক্রান্তি · চড়ক ও গাজন উৎসব', category: 'sankranti', description: 'বাংলা বর্ষের অন্তিম দিবস ও চৈত্র সংক্রান্তি ব্রত।' });
  } else if (isSankranti) {
    list.push({ title: `${BENGALI_MONTHS[bengaliMonthIndex]} সংক্রান্তি`, category: 'sankranti', description: `${BENGALI_MONTHS[bengaliMonthIndex]} মাসের সংক্রান্তি পার্বণ।` });
  }

  if (!isAdhikMaas) {
    if (lunarMonthIndex === 0 && isFirstDayOfTithi(3)) list.push({ title: 'অক্ষয় তৃতীয়া', category: 'festival', description: 'শুক্লা তৃতীয়া — শুভ কার্য ও হালখাতার পুণ্যতিথি।' });
    if (lunarMonthIndex === 0 && isFirstDayOfTithi(15)) list.push({ title: 'বুদ্ধ পূর্ণিমা', category: 'purnima', description: 'বৈশাখী পূর্ণিমা ও পুণ্যতিথি।' });
    if (lunarMonthIndex === 1 && isFirstNishitaOfTithi(30)) {
      list.push({ title: 'ফলহারিণী কালী পূজা ও অমাবস্যা', category: 'temple_puja', description: 'জ্যৈষ্ঠ অমাবস্যায় শ্রীশ্রী ফলহারিণী কালী মাতার বিশেষ পূজা।', isTempleSpecial: true });
    }
    if (lunarMonthIndex === 1 && isFirstDayOfTithi(10)) list.push({ title: 'দশহরা · গঙ্গাপূজা', category: 'brata', description: 'জ্যৈষ্ঠ শুক্লা দশমী — মা গঙ্গার আবির্ভাব তিথি।' });
    if (lunarMonthIndex === 1 && isFirstDayOfTithi(15)) list.push({ title: 'স্নানযাত্রা ও জ্যৈষ্ঠ পূর্ণিমা', category: 'purnima', description: 'মহাপ্রভু জগন্নাথদেবের স্নানযাত্রা তিথি।' });
    if (lunarMonthIndex === 2 && isFirstDayOfTithi(2)) list.push({ title: 'রথযাত্রা মহোৎসব', category: 'festival', description: 'আষাঢ় শুক্লা দ্বিতীয়া — শ্রীজগন্নাথদেবের রথযাত্রা।' });
    if (lunarMonthIndex === 2 && isFirstDayOfTithi(15)) list.push({ title: 'গুরু পূর্ণিমা', category: 'purnima', description: 'আষাঢ়ী পূর্ণিমা ও গুরু বন্দনা।' });
    if (lunarMonthIndex === 3 && isFirstDayOfTithi(15)) list.push({ title: 'ঝুলন পূর্ণিমা ও রাখী বন্ধন', category: 'purnima', description: 'শ্রাবণী পূর্ণিমা, ঝুলন সমাপ্তি ও রাখী উৎসব।' });
    if (lunarMonthIndex === 4 && isFirstDayOfTithi(23)) list.push({ title: 'শ্রীকৃষ্ণ জন্মাষ্টমী', category: 'festival', description: 'ভাদ্র কৃষ্ণা অষ্টমী — শ্রীকৃষ্ণের জন্মোৎসব।' });
    if (lunarMonthIndex === 4 && isFirstDayOfTithi(4)) list.push({ title: 'শ্রীগণেশ চতুর্থী', category: 'festival', description: 'ভাদ্র শুক্লা চতুর্থী — সিদ্ধিদাতা শ্রীগণেশের পূজা।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(30)) list.push({ title: 'মহালয়া · পিতৃপক্ষ সমাপ্তি', category: 'amavasya', description: 'মহালয়া অমাবস্যা ও দেবীপক্ষের প্রাক্কাল। মন্দিরে বিশেষ তর্পণ ও চণ্ডীপাঠ।', isTempleSpecial: true });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(1)) list.push({ title: 'শারদীয় নবরাত্রি ও দেবীপক্ষ সূচনা · প্রতিপদ', category: 'festival', description: 'শারদীয় নবরাত্রি ও দেবীপক্ষের প্রথম দিবস (ঘটস্থাপন)।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(6)) list.push({ title: 'দুর্গাপূজা · মহাষষ্ঠী', category: 'festival', description: 'দেবী দুর্গার বোধন, আমন্ত্রণ ও অধিবাস।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(7)) list.push({ title: 'দুর্গাপূজা · মহাসপ্তমী', category: 'festival', description: 'নবপত্রিকা প্রবেশ ও সপ্তমী বিহিত পূজা।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(8)) list.push({ title: 'দুর্গাপূজা · মহাষ্টমী ও সন্ধিপূজা', category: 'festival', description: 'মহাষ্টমী অঞ্জলি ও সন্ধিপূজার পুণ্যতিথি।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(9)) list.push({ title: 'দুর্গাপূজা · মহানবমী', category: 'festival', description: 'মহানবমী হোম ও বিহিত পূজা।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(10)) list.push({ title: 'বিজয়া দশমী', category: 'festival', description: 'দশমী বিহিত পূজা, সিঁদুর খেলা ও শুভ বিজয়া।' });
    if (lunarMonthIndex === 5 && isFirstDayOfTithi(15)) list.push({ title: 'কোজাগরী লক্ষ্মী পূজা ও শারদ পূর্ণিমা', category: 'purnima', description: 'শারদ পূর্ণিমায় শ্রীশ্রী লক্ষ্মী দেবীর আরাধনা।' });
    if (lunarMonthIndex === 6 && isFirstDayOfTithi(29)) list.push({ title: 'ভূতেচতুর্দশী', category: 'brata', description: 'চৌদ্দ শাক ও চৌদ্দ প্রদীপ প্রজ্বালনের তিথি।' });
    if (lunarMonthIndex === 6 && isFirstNishitaOfTithi(30)) {
      list.push({ title: 'শ্রীশ্রী শ্যামা কালী পূজা ও দীপাবলি', category: 'temple_puja', description: 'কার্তিক অমাবস্যায় নিশীথ কালে শ্রীশ্রী বুড়ি কালী মাতার মহাসমারোহ পূজা ও দীপোৎসব।', isTempleSpecial: true });
    }
    if (lunarMonthIndex === 6 && isFirstDayOfTithi(2)) list.push({ title: 'ভ্রাতৃদ্বিতীয়া (ভাইফোঁটা)', category: 'festival', description: 'কার্তিক শুক্লা দ্বিতীয়া — ভ্রাতৃ-ভগিনীর পুণ্য পার্বণ।' });
    if (lunarMonthIndex === 6 && isFirstDayOfTithi(9)) list.push({ title: 'জগদ্ধাত্রী পূজা (মহা নবমী)', category: 'festival', description: 'কার্তিক শুক্লা নবমীতে শ্রীশ্রী জগদ্ধাত্রী মাতার পূজা।' });
    if (lunarMonthIndex === 6 && isFirstDayOfTithi(15)) list.push({ title: 'রাস পূর্ণিমা (রাসযাত্রা)', category: 'purnima', description: 'কার্তিকী পূর্ণিমা ও শ্রীকৃষ্ণের রাস উৎসব।' });
    if (lunarMonthIndex === 9 && isFirstNishitaOfTithi(29)) list.push({ title: 'রটন্তী কালী পূজা', category: 'temple_puja', description: 'মাঘ কৃষ্ণা চতুর্দশীর নিশীথ কালে শ্রীশ্রী রটন্তী কালী পূজা।', isTempleSpecial: true });
    if (lunarMonthIndex === 9 && isFirstDayOfTithi(5)) list.push({ title: 'সরস্বতী পূজা (বসন্ত পঞ্চমী)', category: 'festival', description: 'মাঘ শুক্লা পঞ্চমী — বিদ্যা ও সংগীতের দেবী সরস্বতী পূজা।' });
    if (lunarMonthIndex === 9 && isFirstDayOfTithi(15)) list.push({ title: 'মাঘী পূর্ণিমা', category: 'purnima', description: 'মাঘ মাসের পুণ্য পূর্ণিমা ও গঙ্গাস্নান।' });
    if (lunarMonthIndex === 10 && isFirstNishitaOfTithi(29)) list.push({ title: 'মহাশিবরাত্রি', category: 'brata', description: 'ফাল্গুন কৃষ্ণা চতুর্দশী — দেবাদিদেব মহাদেবের পুণ্য রাত্রি ও ব্রত।' });
    if (lunarMonthIndex === 10 && isFirstDayOfTithi(15)) list.push({ title: 'দোলযাত্রা (দোল পূর্ণিমা ও হোলি)', category: 'purnima', description: 'ফাল্গুনী পূর্ণিমা, গৌর পূর্ণিমা ও আবির উৎসব।' });
    if (lunarMonthIndex === 11 && isFirstDayOfTithi(1)) list.push({ title: 'চৈত্র নবরাত্রি ও বাসন্তী পূজা সূচনা', category: 'festival', description: 'চৈত্র শুক্লা প্রতিপদ — বাসন্তী নবরাত্রি উৎসব সূচনা।' });
    if (lunarMonthIndex === 11 && isFirstDayOfTithi(8)) list.push({ title: 'অন্নপূর্ণা পূজা ও বাসন্তী মহাষ্টমী', category: 'festival', description: 'চৈত্র শুক্লা অষ্টমীতে দেবী অন্নপূর্ণা ও বাসন্তী পূজা।' });
    if (lunarMonthIndex === 11 && isFirstDayOfTithi(9)) list.push({ title: 'রাম নবমী', category: 'festival', description: 'চৈত্র শুক্লা নবমী — মর্যাদা পুরুষোত্তম শ্রীভগবান রামের জন্মোৎসব।' });
  }

  if (isFirstDayOfTithi(30) && !list.some((x) => x.category === 'amavasya' || x.category === 'temple_puja')) {
    list.push({
      title: `${BENGALI_MONTHS[lunarMonthIndex]} অমাবস্যা · কালী মাতার বিশেষ পূজা`,
      category: 'amavasya',
      description: 'প্রতি অমাবস্যায় শ্রীশ্রী বুড়ি কালী মাতা মন্দিরে বিশেষ পূজা, পুষ্পাঞ্জলি ও আরতি অনুষ্ঠিত হয়।',
      isTempleSpecial: true,
    });
  } else if (isFirstDayOfTithi(15) && !list.some((x) => x.category === 'purnima')) {
    list.push({ title: `${BENGALI_MONTHS[lunarMonthIndex]} পূর্ণিমা · সত্যনারায়ণ পূজা`, category: 'purnima', description: 'পুণ্য পূর্ণিমা তিথি ও সন্ধ্যায় বিশেষ আরতি।' });
  } else if ((tithiNum === 11 || tithiNum === 26) && prevTithiNum !== tithiNum) {
    list.push({
      title: tithiNum === 11 ? `${BENGALI_MONTHS[lunarMonthIndex]} শুক্লা একাদশী` : `${BENGALI_MONTHS[lunarMonthIndex]} কৃষ্ণা একাদশী`,
      category: 'ekadashi',
      description: 'শ্রীহরি উপবাস ও একাদশী ব্রত।',
    });
  }

  return list;
}

const dayCache = new Map<string, { day: PanjikaDay; specialHash: string }>();

export function computePanjikaDay(
  dateStr: string,
  specialHours?: { date: string; label: string; special_notice?: string | null }[]
): PanjikaDay {
  const specialHash = (specialHours || [])
    .filter((s) => s.date === dateStr)
    .map((s) => `${s.label}|${s.special_notice || ''}`)
    .join(';');
  const cached = dayCache.get(dateStr);
  if (cached && cached.specialHash === specialHash) {
    return cached.day;
  }

  const { sunriseMs, sunsetMs } = getSunriseSunset(dateStr);
  const { moonriseIst, moonsetIst } = getMoonriseMoonset(dateStr);

  const jdSunrise = toJulianDate(sunriseMs);
  const sun = getSunPosition(jdSunrise);
  const moon = getMoonPosition(jdSunrise);

  const elongation = norm360(moon.tropicalLon - sun.tropicalLon);

  const tithiIdx = Math.floor(elongation / 12) % 30;
  const tithiEndTarget = ((tithiIdx + 1) * 12) % 360;
  const tithiEndMs = findAngularCrossing(getElongationDeg, sunriseMs, tithiEndTarget);

  const nakStep = 360 / 27;
  const nakIdx = Math.floor(moon.siderealLon / nakStep) % 27;
  const nakEndTarget = ((nakIdx + 1) * nakStep) % 360;
  const nakEndMs = findAngularCrossing((ms) => getMoonPosition(toJulianDate(ms)).siderealLon, sunriseMs, nakEndTarget);

  const yogaAngle = norm360(sun.siderealLon + moon.siderealLon);
  const yogaIdx = Math.floor(yogaAngle / nakStep) % 27;
  const yogaEndTarget = ((yogaIdx + 1) * nakStep) % 360;
  const yogaEndMs = findAngularCrossing(
    (ms) => {
      const j = toJulianDate(ms);
      return norm360(getSunPosition(j).siderealLon + getMoonPosition(j).siderealLon);
    },
    sunriseMs,
    yogaEndTarget
  );

  const karIdx = Math.floor(elongation / 6) % 60;
  const karEndTarget = ((karIdx + 1) * 6) % 360;
  const karEndMs = findAngularCrossing(getElongationDeg, sunriseMs, karEndTarget);

  const solar = getWestBengalSolarDate(dateStr, sunriseMs);
  const { lunarMonthIndex, isAdhikMaas } = getBengalLunarMonth(sunriseMs, tithiIdx);

  const [gy, gm, gd] = dateStr.split('-').map(Number);
  const dow = new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay();
  const englishDateFormatted = new Date(Date.UTC(gy, gm - 1, gd, 6, 0, 0)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const isKrishna = tithiIdx >= 15;
  const tithiNum = tithiIdx + 1;
  const numberInPaksha = isKrishna ? tithiIdx - 14 : tithiIdx + 1;

  // Yesterday's sunrise tithi for deduplicating two-sunrise tithis
  const prevYmd = getIstYmd(parseIstDateStart(dateStr) - 86400000);
  const { sunriseMs: prevSunriseMs } = getSunriseSunset(prevYmd);
  const prevTithiNum = (Math.floor(getElongationDeg(prevSunriseMs) / 12) % 30) + 1;

  // Evening (~18:30 IST) and Nishita Kaal (~23:45 IST) tithis
  const eveningMs = parseIstDateStart(dateStr) + 18.5 * 3600 * 1000;
  const eveningTithiNum = (Math.floor(getElongationDeg(eveningMs) / 12) % 30) + 1;
  const nishitaMs = parseIstDateStart(dateStr) + 23.75 * 3600 * 1000;
  const prevNishitaMs = nishitaMs - 86400000;
  const nightTithiNum = Math.floor(getElongationDeg(nishitaMs) / 12) % 30 + 1;
  const prevNightTithiNum = Math.floor(getElongationDeg(prevNishitaMs) / 12) % 30 + 1;

  const festivals = detectFestivals({
    bengaliMonthIndex: solar.bengaliMonthIndex,
    bengaliDay: solar.bengaliDay,
    isSankranti: solar.isSankranti,
    lunarMonthIndex,
    isAdhikMaas,
    tithiNum,
    prevTithiNum,
    eveningTithiNum,
    nightTithiNum,
    prevNightTithiNum,
    specialHours,
    date: dateStr,
  });

  const bengaliDayBn = toBengaliDigits(solar.bengaliDay);
  const bengaliYearBn = toBengaliDigits(solar.bengaliYear);
  const bengaliMonthBn = BENGALI_MONTHS[solar.bengaliMonthIndex];

  const day: PanjikaDay = {
    date: dateStr,
    englishDateFormatted,
    weekdayEn: ENGLISH_WEEKDAYS[dow],
    weekdayBn: BENGALI_WEEKDAYS[dow],
    bengaliYear: solar.bengaliYear,
    bengaliYearBn,
    bengaliMonthIndex: solar.bengaliMonthIndex,
    bengaliMonthBn,
    bengaliMonthEn: BENGALI_MONTHS_EN[solar.bengaliMonthIndex],
    bengaliDay: solar.bengaliDay,
    bengaliDayBn,
    bengaliDateFull: `${bengaliDayBn} ${bengaliMonthBn} ${bengaliYearBn} বঙ্গাব্দ`,
    seasonBn: BENGALI_SEASONS[solar.bengaliMonthIndex],
    lunarMonthIndex,
    lunarMonthBn: `${isAdhikMaas ? 'অধিক ' : ''}${BENGALI_MONTHS[lunarMonthIndex]}`,
    isAdhikMaas,
    pakshaBn: isKrishna ? 'কৃষ্ণপক্ষ' : 'শুক্লপক্ষ',
    pakshaEn: isKrishna ? 'Krishna Paksha' : 'Shukla Paksha',
    tithi: {
      name: TITHI_NAMES[tithiIdx],
      index: tithiNum,
      numberInPaksha,
      endTimeIst: formatEndTimeLabel(tithiEndMs, dateStr),
      endIso: new Date(tithiEndMs).toISOString(),
      nextName: TITHI_NAMES[(tithiIdx + 1) % 30],
    },
    nakshatra: {
      name: NAKSHATRA_NAMES[nakIdx],
      index: nakIdx + 1,
      endTimeIst: formatEndTimeLabel(nakEndMs, dateStr),
      endIso: new Date(nakEndMs).toISOString(),
      nextName: NAKSHATRA_NAMES[(nakIdx + 1) % 27],
    },
    yoga: {
      name: YOGA_NAMES[yogaIdx],
      index: yogaIdx + 1,
      endTimeIst: formatEndTimeLabel(yogaEndMs, dateStr),
      endIso: new Date(yogaEndMs).toISOString(),
      nextName: YOGA_NAMES[(yogaIdx + 1) % 27],
    },
    karana: {
      name: getKaranaName(karIdx),
      index: karIdx + 1,
      endTimeIst: formatEndTimeLabel(karEndMs, dateStr),
      endIso: new Date(karEndMs).toISOString(),
      nextName: getKaranaName((karIdx + 1) % 60),
    },
    sunriseIst: formatIstClock(sunriseMs),
    sunsetIst: formatIstClock(sunsetMs),
    moonriseIst,
    moonsetIst,
    festivals,
    isAmavasya: tithiNum === 30,
    isPurnima: tithiNum === 15,
    isEkadashi: tithiNum === 11 || tithiNum === 26,
    isSankranti: solar.isSankranti,
    source: 'দৃকসিদ্ধান্ত ও সূর্যসিদ্ধান্ত জ্যোতির্বৈজ্ঞানিক গণনা (লাহিড়ী অয়নাংশ · পশ্চিমবঙ্গ পঞ্জিকা নিয়ম)',
    coordinates: '২৪.২৩° উ., ৮৮.২৭° পূ. (জিয়াগঞ্জ, মুর্শিদাবাদ, পশ্চিমবঙ্গ)',
    timezone: 'IST (UTC+05:30)',
    lastUpdated: new Date().toISOString(),
  };

  if (dayCache.size > 400) dayCache.clear();
  dayCache.set(dateStr, { day, specialHash });
  return day;
}

export function getMonthDays(
  year: number,
  month1to12: number,
  specialHours?: { date: string; label: string; special_notice?: string | null }[]
): PanjikaDay[] {
  const daysInMonth = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  const out: PanjikaDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month1to12).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    out.push(computePanjikaDay(dateStr, specialHours));
  }
  return out;
}

export function getUpcomingEvents(
  fromDateStr: string,
  daysAhead = 180,
  specialHours?: { date: string; label: string; special_notice?: string | null }[]
): PanjikaUpcomingEvent[] {
  const startMs = parseIstDateStart(fromDateStr);
  const events: PanjikaUpcomingEvent[] = [];
  for (let i = 0; i < daysAhead; i++) {
    const dateStr = getIstYmd(startMs + i * 86400000);
    const day = computePanjikaDay(dateStr, specialHours);
    for (const f of day.festivals) {
      events.push({
        date: day.date,
        bengaliDateFull: day.bengaliDateFull,
        weekdayBn: day.weekdayBn,
        tithiName: day.tithi.name,
        pakshaBn: day.pakshaBn,
        sunriseIst: day.sunriseIst,
        title: f.title,
        category: f.category,
        description: f.description,
        isTempleSpecial: f.isTempleSpecial,
      });
    }
  }
  return events;
}

export function getYearSummary(
  year: number,
  specialHours?: { date: string; label: string; special_notice?: string | null }[]
): PanjikaYearMonthSummary[] {
  const gregMonthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const summaries: PanjikaYearMonthSummary[] = [];
  for (let m = 1; m <= 12; m++) {
    const days = getMonthDays(year, m, specialHours);
    const highlights: { date: string; title: string; isTempleSpecial?: boolean }[] = [];
    for (const d of days) {
      for (const f of d.festivals) {
        if (f.category !== 'ekadashi' || f.isTempleSpecial) {
          highlights.push({ date: d.date, title: f.title, isTempleSpecial: f.isTempleSpecial });
        }
      }
    }
    const first = days[0];
    const last = days[days.length - 1];
    const monthLabelBn =
      first.bengaliMonthBn === last.bengaliMonthBn
        ? first.bengaliMonthBn
        : `${first.bengaliMonthBn} – ${last.bengaliMonthBn}`;
    summaries.push({
      monthIndex: m,
      monthBn: monthLabelBn,
      monthEn: `${gregMonthNames[m - 1]} ${year}`,
      gregorianLabel: `${gregMonthNames[m - 1]} ${year}`,
      bengaliYearBn: first.bengaliYearBn === last.bengaliYearBn ? first.bengaliYearBn : `${first.bengaliYearBn}/${last.bengaliYearBn}`,
      specialCount: highlights.length,
      highlights,
    });
  }
  return summaries;
}
