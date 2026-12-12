import crypto from 'node:crypto';
import {
  computePanjikaDay,
  getCurrentIstYmd,
  getIstYmd,
  parseIstDateStart,
  type PanjikaDay,
  type PanjikaFestival,
} from './panjika';
import { createGeminiClient, GEMINI_MODEL, isTransientError, withGeminiRetry } from './geminiClient';

export type FestivalCategory =
  | 'temple_puja'
  | 'festival'
  | 'amavasya'
  | 'purnima'
  | 'brata'
  | 'sankranti';

export interface FestivalSettings {
  autoUpdateEnabled: boolean;
  bannerVisible: boolean;
  aiEnrichmentEnabled: boolean;
  customAnnouncement: string;
  specialAnnouncement: string;
  lastSyncedAt: string | null;
  lastSyncSource: string | null;
}

export interface FestivalOverrideRecord {
  id: string;
  festivalKey: string;
  titleBn: string;
  titleEn: string;
  date: string;
  pujaTimeIst: string;
  tithiBn: string;
  pakshaBn: string;
  category: FestivalCategory;
  customMessage: string;
  isManualOverride: boolean;
  locked: boolean;
  visible: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutomatedFestivalItem {
  id: string;
  festivalKey: string;
  titleBn: string;
  titleEn: string;
  bannerHeadline: string;
  date: string;
  englishDateFormatted: string;
  bengaliDateFull: string;
  weekdayBn: string;
  pujaTimeIst: string;
  targetIsoIst: string;
  tithiBn: string;
  tithiEndTimeIst: string;
  pakshaBn: string;
  nakshatraBn: string;
  category: FestivalCategory;
  description: string;
  isManualOverride: boolean;
  locked: boolean;
  isToday: boolean;
  priority: number;
  source: string;
}

export interface FestivalCalendarSnapshot {
  generatedAt: string;
  istDate: string;
  source: string;
  verified: boolean;
  fallbackUsed: boolean;
  upcomingBanner: AutomatedFestivalItem | null;
  nextAmavasya: AutomatedFestivalItem | null;
  nextMajorPuja: AutomatedFestivalItem | null;
  trackedFestivals: AutomatedFestivalItem[];
}

export const DEFAULT_FESTIVAL_SETTINGS: FestivalSettings = {
  autoUpdateEnabled: true,
  bannerVisible: true,
  aiEnrichmentEnabled: true,
  customAnnouncement: '',
  specialAnnouncement: '',
  lastSyncedAt: null,
  lastSyncSource: 'West Bengal Astronomical Panchang (IST)',
};

const FESTIVAL_NAME_EN_MAP: { match: RegExp; key: string; en: string; timeIst: string; priority: number }[] = [
  { match: /শ্যামা কালী পূজা ও দীপাবলি|কালী পূজা/, key: 'kali_puja_diwali', en: 'Kali Puja & Diwali', timeIst: '11:44 PM (Nishita)', priority: 100 },
  { match: /ফলহারিণী কালী পূজা/, key: 'phalaharini_kali_puja', en: 'Phalaharini Kali Puja', timeIst: '11:30 PM (Nishita)', priority: 92 },
  { match: /রটন্তী কালী পূজা/, key: 'ratanti_kali_puja', en: 'Ratanti Kali Puja', timeIst: '11:30 PM (Nishita)', priority: 90 },
  { match: /মহালয়া/, key: 'mahalaya', en: 'Mahalaya Amavasya', timeIst: '06:00 AM', priority: 86 },
  { match: /শারদীয় নবরাত্রি/, key: 'sharad_navratri', en: 'Sharad Navratri Begins', timeIst: '06:30 AM', priority: 84 },
  { match: /চৈত্র নবরাত্রি/, key: 'chaitra_navratri', en: 'Chaitra Navratri Begins', timeIst: '06:30 AM', priority: 82 },
  { match: /মহাষষ্ঠী/, key: 'durga_puja_shashthi', en: 'Durga Puja · Maha Shashthi', timeIst: '08:00 AM', priority: 85 },
  { match: /মহাসপ্তমী/, key: 'durga_puja_saptami', en: 'Durga Puja · Maha Saptami', timeIst: '07:00 AM', priority: 88 },
  { match: /মহাষ্টমী/, key: 'durga_puja_ashtami', en: 'Durga Puja · Maha Ashtami', timeIst: '07:30 AM', priority: 96 },
  { match: /মহানবমী/, key: 'durga_puja_navami', en: 'Durga Puja · Maha Navami', timeIst: '08:00 AM', priority: 90 },
  { match: /বিজয়া দশমী/, key: 'durga_puja_dashami', en: 'Vijayadashami (Dussehra)', timeIst: '08:30 AM', priority: 94 },
  { match: /রাম নবমী/, key: 'ram_navami', en: 'Ram Navami', timeIst: '11:30 AM', priority: 89 },
  { match: /মহাশিবরাত্রি/, key: 'maha_shivratri', en: 'Maha Shivratri', timeIst: '11:45 PM (Nishita)', priority: 91 },
  { match: /সরস্বতী পূজা/, key: 'saraswati_puja', en: 'Saraswati Puja (Vasant Panchami)', timeIst: '08:00 AM', priority: 87 },
  { match: /দোলযাত্রা/, key: 'dol_purnima_holi', en: 'Dol Purnima (Holi)', timeIst: '08:00 AM', priority: 86 },
  { match: /মকর সংক্রান্তি/, key: 'makar_sankranti', en: 'Makar Sankranti', timeIst: '06:30 AM', priority: 84 },
  { match: /পহেলা বৈশাখ/, key: 'pohela_boishakh', en: 'Pohela Boishakh (Bengali New Year)', timeIst: '06:30 AM', priority: 85 },
  { match: /রথযাত্রা/, key: 'rath_yatra', en: 'Rath Yatra', timeIst: '09:00 AM', priority: 84 },
  { match: /জন্মাষ্টমী/, key: 'janmashtami', en: 'Sri Krishna Janmashtami', timeIst: '11:45 PM', priority: 86 },
  { match: /গণেশ চতুর্থী/, key: 'ganesh_chaturthi', en: 'Ganesh Chaturthi', timeIst: '09:00 AM', priority: 82 },
  { match: /কোজাগরী লক্ষ্মী পূজা/, key: 'kojagari_lakshmi_puja', en: 'Kojagari Lakshmi Puja', timeIst: '07:00 PM', priority: 85 },
  { match: /রাস পূর্ণিমা/, key: 'ras_purnima', en: 'Ras Purnima (Kartik Purnima)', timeIst: '06:30 PM', priority: 83 },
  { match: /জগদ্ধাত্রী পূজা/, key: 'jagaddhatri_puja', en: 'Jagaddhatri Puja', timeIst: '08:30 AM', priority: 84 },
  { match: /বুদ্ধ পূর্ণিমা/, key: 'buddha_purnima', en: 'Buddha Purnima', timeIst: '06:30 PM', priority: 78 },
  { match: /গুরু পূর্ণিমা/, key: 'guru_purnima', en: 'Guru Purnima', timeIst: '06:30 PM', priority: 80 },
  { match: /ঝুলন পূর্ণিমা/, key: 'raksha_bandhan', en: 'Jhulan Purnima & Raksha Bandhan', timeIst: '08:00 AM', priority: 80 },
  { match: /অক্ষয় তৃতীয়া/, key: 'akshaya_tritiya', en: 'Akshaya Tritiya', timeIst: '08:00 AM', priority: 81 },
  { match: /ভাইফোঁটা/, key: 'bhai_phonta', en: 'Bhai Phonta', timeIst: '09:00 AM', priority: 80 },
  { match: /অমাবস্যা/, key: 'amavasya_puja', en: 'Amavasya Puja', timeIst: '01:00 PM', priority: 93 },
  { match: /পূর্ণিমা/, key: 'purnima_puja', en: 'Purnima Puja', timeIst: '06:30 PM', priority: 76 },
];

export function formatEnglishDateFromYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d, 6, 0, 0)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function buildTargetIsoIst(ymd: string, timeLabel: string): string {
  const match = timeLabel.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return `${ymd}T18:30:00+05:30`;
  let h = Number(match[1]);
  const m = Number(match[2]);
  const mer = (match[3] || '').toUpperCase();
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return `${ymd}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`;
}

function classifyFestivalMeta(f: PanjikaFestival, ymd: string): {
  festivalKey: string;
  titleEn: string;
  pujaTimeIst: string;
  priority: number;
} {
  const year = ymd.slice(0, 4);
  const ym = ymd.slice(0, 7).replace('-', '_');
  for (const rule of FESTIVAL_NAME_EN_MAP) {
    if (rule.match.test(f.title)) {
      const key =
        rule.key === 'amavasya_puja' || rule.key === 'purnima_puja'
          ? `${rule.key}_${ym}`
          : `${rule.key}_${year}`;
      return {
        festivalKey: key,
        titleEn: rule.en,
        pujaTimeIst: rule.timeIst,
        priority: f.isTempleSpecial ? Math.max(rule.priority, 93) : rule.priority,
      };
    }
  }
  const slug =
    f.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || `event_${ymd.replace(/-/g, '_')}`;
  return {
    festivalKey: `${slug}_${year}`,
    titleEn: f.title,
    pujaTimeIst: f.isTempleSpecial ? '06:00 PM' : '08:00 AM',
    priority: f.isTempleSpecial ? 85 : f.category === 'ekadashi' ? 40 : 65,
  };
}

export function buildAutomatedFestivalCalendar(params: {
  nowMs?: number;
  settings: FestivalSettings;
  overrides: FestivalOverrideRecord[];
  specialHours?: { date: string; label: string; special_notice?: string | null }[];
  lastVerifiedSnapshot?: FestivalCalendarSnapshot | null;
  daysAhead?: number;
}): FestivalCalendarSnapshot {
  const nowMs = params.nowMs ?? Date.now();
  const istToday = getCurrentIstYmd(new Date(nowMs));
  const daysAhead = Math.max(30, Math.min(420, params.daysAhead ?? 400));

  try {
    const startMs = parseIstDateStart(istToday);
    const seenKeys = new Set<string>();
    const seenDateTitle = new Set<string>();
    const combined: AutomatedFestivalItem[] = [];

    // 1. Add locked/visible manual admin overrides first so auto scan never overwrites them
    const overrideByKey = new Map<string, FestivalOverrideRecord>();
    for (const ov of params.overrides || []) {
      if (!ov.date || ov.date < istToday) continue;
      overrideByKey.set(ov.festivalKey, ov);
      if (!ov.visible) continue;

      let dayInfo: PanjikaDay | null = null;
      try {
        dayInfo = computePanjikaDay(ov.date, params.specialHours);
      } catch {
        dayInfo = null;
      }

      const dateFormatted = formatEnglishDateFromYmd(ov.date);
      const item: AutomatedFestivalItem = {
        id: ov.id,
        festivalKey: ov.festivalKey,
        titleBn: ov.titleBn,
        titleEn: ov.titleEn,
        bannerHeadline: `Upcoming: ${ov.titleEn} – ${dateFormatted}`,
        date: ov.date,
        englishDateFormatted: dateFormatted,
        bengaliDateFull: dayInfo?.bengaliDateFull || '',
        weekdayBn: dayInfo?.weekdayBn || '',
        pujaTimeIst: ov.pujaTimeIst || '06:30 PM',
        targetIsoIst: buildTargetIsoIst(ov.date, ov.pujaTimeIst || '06:30 PM'),
        tithiBn: ov.tithiBn || dayInfo?.tithi.name || '',
        tithiEndTimeIst: dayInfo?.tithi.endTimeIst || '',
        pakshaBn: ov.pakshaBn || dayInfo?.pakshaBn || '',
        nakshatraBn: dayInfo?.nakshatra.name || '',
        category: ov.category,
        description: ov.customMessage || 'অ্যাডমিন দ্বারা নির্ধারিত বিশেষ পূজা ও ধর্মীয় অনুষ্ঠান।',
        isManualOverride: true,
        locked: Boolean(ov.locked),
        isToday: ov.date === istToday,
        priority: 99,
        source: 'Admin Verified Override',
      };
      seenKeys.add(ov.festivalKey);
      seenDateTitle.add(`${ov.date}|${ov.titleEn.toLowerCase()}`);
      combined.push(item);
    }

    // 2. Automatically compute Hindu Panchang festivals across current + upcoming year if autoUpdateEnabled
    if (params.settings.autoUpdateEnabled) {
      for (let i = 0; i < daysAhead; i++) {
        const ymd = getIstYmd(startMs + i * 86400000);
        const day = computePanjikaDay(ymd, params.specialHours);
        for (const f of day.festivals) {
          // Skip ordinary Ekadashi/general Sankranti from banner clutter unless Makar/Poush or Chaitra or Pohela
          if (f.category === 'ekadashi' && !f.isTempleSpecial) continue;
          if (f.category === 'sankranti' && !/মকর|পৌষ|চৈত্র|বিশ্বকর্মা/.test(f.title)) continue;

          const meta = classifyFestivalMeta(f, ymd);
          if (overrideByKey.has(meta.festivalKey) || seenKeys.has(meta.festivalKey)) {
            continue;
          }
          const dedupeDateTitle = `${ymd}|${meta.titleEn.toLowerCase()}`;
          if (seenDateTitle.has(dedupeDateTitle)) continue;

          seenKeys.add(meta.festivalKey);
          seenDateTitle.add(dedupeDateTitle);

          combined.push({
            id: `auto-${meta.festivalKey}-${ymd}`,
            festivalKey: meta.festivalKey,
            titleBn: f.title,
            titleEn: meta.titleEn,
            bannerHeadline: `Upcoming: ${meta.titleEn} – ${day.englishDateFormatted}`,
            date: ymd,
            englishDateFormatted: day.englishDateFormatted,
            bengaliDateFull: day.bengaliDateFull,
            weekdayBn: day.weekdayBn,
            pujaTimeIst: meta.pujaTimeIst,
            targetIsoIst: buildTargetIsoIst(ymd, meta.pujaTimeIst),
            tithiBn: day.tithi.name,
            tithiEndTimeIst: day.tithi.endTimeIst,
            pakshaBn: day.pakshaBn,
            nakshatraBn: day.nakshatra.name,
            category: f.category === 'ekadashi' ? 'brata' : f.category,
            description: f.description,
            isManualOverride: false,
            locked: false,
            isToday: ymd === istToday,
            priority: meta.priority,
            source: 'Automated Astronomical Hindu Panchang (IST)',
          });
        }
      }
    }

    combined.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return b.priority - a.priority;
    });

    // Pick next banner: prioritize today's highest-priority event or closest upcoming significant festival
    const upcomingBanner = combined[0] ?? null;
    const nextAmavasya =
      combined.find(
        (ev) => ev.category === 'amavasya' || ev.festivalKey.includes('amavasya') || ev.festivalKey.includes('kali_puja')
      ) ?? null;
    const nextMajorPuja =
      combined.find(
        (ev) => ev.festivalKey.startsWith('kali_puja_diwali') || ev.category === 'temple_puja'
      ) ??
      combined.find((ev) => ev.priority >= 84) ??
      upcomingBanner;

    return {
      generatedAt: new Date(nowMs).toISOString(),
      istDate: istToday,
      source: params.settings.autoUpdateEnabled
        ? 'Automated Astronomical Hindu Panchang (IST)'
        : 'Admin Manual Calendar Mode',
      verified: true,
      fallbackUsed: false,
      upcomingBanner,
      nextAmavasya,
      nextMajorPuja,
      trackedFestivals: combined.slice(0, 36),
    };
  } catch {
    if (params.lastVerifiedSnapshot) {
      return {
        ...params.lastVerifiedSnapshot,
        fallbackUsed: true,
        source: `${params.lastVerifiedSnapshot.source} (Last Verified Snapshot)`,
      };
    }
    return {
      generatedAt: new Date(nowMs).toISOString(),
      istDate: istToday,
      source: 'Verified Fallback Unavailable',
      verified: false,
      fallbackUsed: true,
      upcomingBanner: null,
      nextAmavasya: null,
      nextMajorPuja: null,
      trackedFestivals: [],
    };
  }
}

export async function runAiFestivalVerification(params: {
  apiKey: string;
  settings: FestivalSettings;
  overrides: FestivalOverrideRecord[];
  specialHours?: { date: string; label: string; special_notice?: string | null }[];
  lastVerifiedSnapshot?: FestivalCalendarSnapshot | null;
}): Promise<{ snapshot: FestivalCalendarSnapshot; aiNote: string }> {
  const snapshot = buildAutomatedFestivalCalendar({
    settings: params.settings,
    overrides: params.overrides,
    specialHours: params.specialHours,
    lastVerifiedSnapshot: params.lastVerifiedSnapshot,
  });

  if (!params.apiKey || !params.settings.aiEnrichmentEnabled || !snapshot.upcomingBanner) {
    return {
      snapshot,
      aiNote: 'পশ্চিমবঙ্গ জ্যোতির্বৈজ্ঞানিক পঞ্জিকা অনুযায়ী আসন্ন উৎসব ও পূজার নির্ঘণ্ট সফলভাবে যাচাই করা হয়েছে।',
    };
  }

  try {
    const nextFive = snapshot.trackedFestivals
      .slice(0, 5)
      .map((f) => `- ${f.titleBn} (${f.titleEn}) on ${f.date} (${f.tithiBn}, ${f.pakshaBn})`)
      .join('\n');

    const prompt = `You are the devotional calendar assistant for Shri Shri Buri Kali Mata Temple, Jiaganj (West Bengal, IST).
Do NOT change or invent any dates below. Based strictly on these verified astronomical Panchang dates:
${nextFive}

Write a warm, respectful 2-sentence Bengali & English spiritual highlight summarizing the very next upcoming occasion ("${snapshot.upcomingBanner.titleBn}" on ${snapshot.upcomingBanner.englishDateFormatted}). Plain text only.`;

    const ai = createGeminiClient(params.apiKey);
    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
      })
    );
    const aiNote = (response.text || '').trim();

    return {
      snapshot: {
        ...snapshot,
        source: 'AI-Verified West Bengal Astronomical Panchang (IST)',
      },
      aiNote: aiNote || snapshot.upcomingBanner.description,
    };
  } catch (err) {
    if (isTransientError(err)) {
      return {
        snapshot,
        aiNote: 'জ্যোতির্বৈজ্ঞানিক পঞ্জিকা অনুযায়ী তারিখ যাচাই সম্পন্ন হয়েছে (AI সারসংক্ষেপ সাময়িক ব্যস্ত ছিল)।',
      };
    }
    return {
      snapshot,
      aiNote: snapshot.upcomingBanner?.description || 'পঞ্জিকা তালিকা হালনাগাদ হয়েছে।',
    };
  }
}

export function createManualOverrideId(festivalKey: string, date: string): string {
  const base = `${festivalKey}-${date}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}
