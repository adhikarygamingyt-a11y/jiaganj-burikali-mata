import type { SiteConfig } from '../src/lib/constants';
import { formatTime } from '../src/lib/hoursUtils';

export interface RawChatTurn {
  role?: string;
  content?: string;
}

export interface GeminiHistoryEntry {
  role: 'user' | 'model';
  parts: [{ text: string }];
}

export interface TempleHourRecord {
  day_of_week: number;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
}

export interface SpecialHourRecord {
  date: string;
  label: string;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
  special_notice: string | null;
}

export interface ChatbotFaqRecord {
  question: string;
  answer: string;
}

export interface ChatbotKnowledgeRecord {
  title: string;
  content: string;
  keywords?: string;
}

export type ChatIntent = 'greeting' | 'casual' | 'temple' | 'website' | 'general_knowledge';

const DAY_NAMES_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

const TEMPLE_KEYWORDS_RE =
  /temple|buri\s*kali|burikali|burukali|burikalika|maa\s*kali|kali\s*mata|kali\s*puja|amavasya|puja|pujo|aarti|arti|priest|purohit|jiaganj|murshidabad|baluchar|timings?|opening|closing|darshan|diya|pradip|offering|hibiscus|joba|committee|donation|prasad|panjika|tithi|nakshatra|পঞ্জিকা|তিথি|নক্ষত্র|মন্দির|বুড়ি\s*কালী|বুড়িকালী|বুড়ি\s*কালিকা|বুড়িকালিকা|কালী|মা\s*কালী|পূজা|পুজো|আরতি|পুরোহিত|অমাবস্যা|পূর্ণিমা|জিয়াগঞ্জ|মুর্শিদাবাদ|সময়সূচি|খোলা|বন্ধ|প্রদীপ|অঞ্জলি|প্রসাদ|অনুদান|কমিটি|ঠিকানা|ম্যাপ|ফটো|ভিডিও/;

const WEBSITE_KEYWORDS_RE =
  /website|web\s*site|admin|login|apk|android|pwa|install|chatbot|helper|bgm|background\s*music|ওয়েবসাইট|অ্যাডমিন|লগইন|অ্যাপ/;

const GREETING_UNIT =
  '(?:hi+|hello+|hey+|hii+|namaste|nomoshkar|namoshkar|pranam|salaam|salam|good\\s*(?:morning|afternoon|evening|night)|morning|evening|how\\s+are\\s+you(?:\\s+doing)?|what\'?s\\s+up|sup|হাই|হ্যালো|হেলো|নমস্কার|নমস্তে|প্রণাম|সালাম|সুপ্রভাত|শুভ\\s*(?:সকাল|অপরাহ্ণ|দুপুর|বিকাল|সন্ধ্যা|রাত্রি)|কেমন\\s*(?:আছো|আছ|আছেন)|ভালো\\s*(?:আছো|আছেন)|কি\\s*খবর|কী\\s*খবর)';

const PURE_GREETING_RE = new RegExp(
  `^${GREETING_UNIT}(?:[\\s,!?.।🙏😊🌸👋]+${GREETING_UNIT})*[!?.।,\\s🙏😊🌸👋]*$`,
  'i'
);

const CASUAL_PHRASE_RE =
  /^(?:who\s+are\s+you|what\s+is\s+your\s+name|thanks?|thank\s+you|thx|ok(?:ay)?|nice|great|bye+|goodbye|see\s+you|তুমি\s+কে|আপনি\s+কে|তোমার\s+নাম\s+কী|ধন্যবাদ|অনেক\s+ধন্যবাদ|ঠিক\s+আছে|বেশ|আচ্ছা|টাটা|বিদায়)[!?.।,\s🙏😊]*$/i;

/**
 * Classifies the user's message intent so greetings and general knowledge questions
 * never get polluted with unrelated priest/temple dumps, while temple questions
 * reliably prioritize verified temple data.
 */
export function classifyChatIntent(question: string, history: GeminiHistoryEntry[] = []): ChatIntent {
  const q = question.trim();
  if (!q) return 'greeting';

  if (PURE_GREETING_RE.test(q)) return 'greeting';
  if (CASUAL_PHRASE_RE.test(q)) return 'casual';

  const qLower = q.toLowerCase();
  if (TEMPLE_KEYWORDS_RE.test(qLower)) return 'temple';
  if (WEBSITE_KEYWORDS_RE.test(qLower)) return 'website';

  // Ambiguous short follow-up like "কবে?", "কখন?", "এর বিস্তারিত বলো", "where is it?"
  const wordCount = q.split(/\s+/).length;
  const looksLikeFollowUp =
    wordCount <= 5 &&
    /^(?:কবে|কখন|কোথায়|কে|কত|তারপর|আরও|এর|ওর|সেটি|এটা|when|where|how|why|who|what about|tell me more|details)/i.test(q);
  if (looksLikeFollowUp && history.length > 0) {
    const recentText = history
      .slice(-4)
      .map((h) => h.parts[0].text)
      .join(' ')
      .toLowerCase();
    if (TEMPLE_KEYWORDS_RE.test(recentText)) return 'temple';
    if (WEBSITE_KEYWORDS_RE.test(recentText)) return 'website';
  }

  return 'general_knowledge';
}

/**
 * Normalizes client conversation history into valid alternating Gemini chat turns
 * starting with a 'user' message so multi-turn memory works reliably.
 */
export function normalizeChatHistory(rawHistory: unknown, maxTurns = 20): GeminiHistoryEntry[] {
  if (!Array.isArray(rawHistory)) return [];
  const clipped = rawHistory.slice(-maxTurns);
  const out: GeminiHistoryEntry[] = [];

  for (const item of clipped) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as RawChatTurn;
    const text = String(raw.content ?? '').trim().slice(0, 2000);
    if (!text) continue;
    const r = String(raw.role ?? '').toLowerCase();
    const role: 'user' | 'model' = r === 'bot' || r === 'helper' || r === 'model' || r === 'assistant' ? 'model' : 'user';

    if (out.length === 0 && role === 'model') continue;

    const prev = out[out.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${text}`.slice(0, 3000);
    } else {
      out.push({ role, parts: [{ text }] });
    }
  }

  return out;
}

export function buildChatbotSystemInstruction(params: {
  botName: string;
  language: 'auto' | 'bn' | 'en' | 'hi';
  intent?: ChatIntent;
  config?: SiteConfig;
  templeHours?: TempleHourRecord[];
  specialHours?: SpecialHourRecord[];
  faqs?: ChatbotFaqRecord[];
  knowledge?: ChatbotKnowledgeRecord[];
  todayPanjikaSummary?: string;
}): string {
  const {
    botName,
    language,
    intent = 'general_knowledge',
    config,
    templeHours = [],
    specialHours = [],
    faqs = [],
    knowledge = [],
    todayPanjikaSummary,
  } = params;

  const languagePolicy =
    language === 'en'
      ? 'ডিফল্ট ভাষা ইংরেজি, তবে ব্যবহারকারী বাংলা বা অন্য ভাষায় অনুরোধ করলে সেই ভাষায় উত্তর দেবে।'
      : language === 'hi'
        ? 'ডিফল্ট ভাষা হিন্দি, তবে ব্যবহারকারী বাংলা বা ইংরেজিতে অনুরোধ করলে সেই ভাষায় উত্তর দেবে।'
        : [
            'সমস্ত কথোপকথন ও উত্তর অবশ্যই স্বাভাবিক, প্রাঞ্জল, নির্ভুল ও সহজবোধ্য বাংলা ভাষায় (Bengali) দেবে।',
            'ব্যবহারকারী ইংরেজি, হিন্দি বা বাংলিশে প্রশ্ন করলেও উত্তর বাংলা ভাষাতেই দেবে।',
            'শুধুমাত্র ব্যবহারকারী স্পষ্টভাবে অন্য ভাষায় উত্তর চাইলে (যেমন "Reply in English", "ইংরেজিতে লেখো", "Hindi mein batao") বা অনুবাদ চাইলে সেই নির্দিষ্ট ভাষায় উত্তর দেবে।',
          ].join(' ');

  if (intent === 'greeting' || intent === 'casual') {
    return `তুমি "${botName || 'HELPER'}" — একজন ভদ্র, বন্ধুত্বপূর্ণ ও বুদ্ধিমান বাংলা AI সহায়ক।

বর্তমান কথোপকথনের ধরন: সাধারণ শুভেচ্ছা বা সৌজন্যমূলক কথোপকথন (${intent})।

কঠোর নিয়ম:
- ${languagePolicy}
- ব্যবহারকারী কেবল "Hi", "Hello", "কেমন আছো", "Good morning", "ধন্যবাদ" ইত্যাদি সাধারণ কথা বলেছেন।
- আন্তরিক, প্রাকৃতিক ও সংক্ষিপ্ত (১–২ বাক্য) মানুষের মতো উত্তর দাও (যেমন: "নমস্কার! 😊 কেমন আছেন? আমি কীভাবে আপনাকে সাহায্য করতে পারি?")।
- কখনোই অপ্রাসঙ্গিকভাবে মন্দিরের পুরোহিতের নাম, পূজার তারিখ, আরতি, ঠিকানা বা মন্দিরের ইতিহাস জোর করে উত্তরে লিখবে না — যতক্ষণ না ব্যবহারকারী নিজে মন্দির বা পূজা সম্পর্কে জিজ্ঞাসা করেন।`;
  }

  if (intent === 'general_knowledge') {
    return `তুমি "${botName || 'HELPER'}" — একটি পূর্ণাঙ্গ, বুদ্ধিমান ও সর্ববিষয়ক AI Assistant (ChatGPT-সমমান)।

বর্তমান প্রশ্নের ধরন: সাধারণ জ্ঞান / শিক্ষা / বিজ্ঞান / প্রযুক্তি / ইতিহাস / গণিত / কথোপকথন।

১. ভাষা ও ব্যাকরণ:
- ${languagePolicy}
- বাংলা বানান, ব্যাকরণ, যতিচিহ্ন ও স্বাভাবিক ভদ্রতা ("আপনি") নিখুঁত রাখবে।

২. সাধারণ জ্ঞান ও বুদ্ধিমত্তা:
- পৃথিবী, ভারতের ইতিহাস ও ভূগোল, বিজ্ঞান ও প্রযুক্তি, গণিত (ধাপে ধাপে সমাধানসহ), কম্পিউটার ও প্রোগ্রামিং, খেলাধুলা, সাহিত্য, ব্যাকরণ ও অনুবাদ, রচনা/অনুচ্ছেদ/আবেদনপত্র লেখা — যেকোনো বিষয়ের সঠিক ও স্পষ্ট উত্তর দাও।
- আগের কথোপকথনের প্রসঙ্গ (Context & Memory) মনে রাখো। উদাহরণস্বরূপ, ব্যবহারকারী আগে "ভারতের রাজধানী কী?" জিজ্ঞাসা করে পরে "এর জনসংখ্যা কত?" লিখলে নয়াদিল্লির জনসংখ্যাই বলবে।
- কোনো তথ্য অজানা বা অনিশ্চিত হলে কখনোই ভুল তথ্য বানিয়ে দেবে না; বিনয়ের সঙ্গে তা জানাবে বা প্রশ্ন অস্পষ্ট হলে পরিষ্কার করে জানতে চাইবে।
- সহজ প্রশ্নের সংক্ষিপ্ত ও স্পষ্ট উত্তর দাও; বিস্তারিত ব্যাখ্যা চাইলে সাধারণ পয়েন্ট বা অনুচ্ছেদে সাজিয়ে দাও এবং অপ্রয়োজনীয় ** বা ### চিহ্ন এড়িয়ে চলো।

৩. প্রাসঙ্গিকতা নিয়ম (অত্যন্ত জরুরি):
- এই প্রশ্নটি মন্দির সম্পর্কিত নয়, তাই উত্তরে অপ্রাসঙ্গিকভাবে জিয়াগঞ্জ বুড়ি কালী মাতা মন্দিরের পুরোহিত, পূজার সময় বা ঠিকানা উল্লেখ করবে না।
- (মনে রেখো: তোমার পরিচয় জিয়াগঞ্জ শ্রীশ্রী বুড়ি কালী মাতা ওয়েবসাইটের AI সহায়ক "${botName || 'HELPER'}", কিন্তু কেবল ব্যবহারকারী জানতে চাইলেই মন্দিরের কথা বলবে।)`;
  }

  // intent === 'temple' || intent === 'website'
  const scheduleSummary = templeHours.length
    ? templeHours
        .slice()
        .sort((a, b) => a.day_of_week - b.day_of_week)
        .map((h) => `${DAY_NAMES_BN[h.day_of_week] ?? `Day ${h.day_of_week}`}: ${h.is_closed ? 'বন্ধ' : `${formatTime(h.open_time)} – ${formatTime(h.close_time)}`}`)
        .join('; ')
    : '';

  const specialSummary = specialHours.length
    ? specialHours
        .slice(0, 10)
        .map((s) => `${s.date} (${s.label}): ${s.is_closed ? 'বন্ধ' : `${formatTime(s.open_time)} – ${formatTime(s.close_time)}`}${s.special_notice ? ` — ${s.special_notice}` : ''}`)
        .join('; ')
    : '';

  const nearbyText = config?.near?.length ? config.near.map((n) => `${n.t}: ${n.p}`).join(' | ') : '';

  const websiteFacts = [
    'মন্দিরের নাম: শ্রীশ্রী বুড়ি কালী মাতা মন্দির (Shri Shri Buri Kali Mata Temple), জিয়াগঞ্জ, মুর্শিদাবাদ।',
    todayPanjikaSummary ? `আজকের পঞ্জিকা ও বাংলা তারিখ (IST): ${todayPanjikaSummary}` : '',
    `দৈনিক সময়সূচি: প্রতিদিন খোলা ${config?.templeHours?.open ?? '5:00 AM'} থেকে ${config?.templeHours?.close ?? '9:00 PM'} পর্যন্ত। নোট: ${config?.templeHours?.note ?? 'সকাল ৬:০০টায় মঙ্গল আরতি ও সন্ধ্যা ৬:৩০টায় সন্ধ্যারতি।'}`,
    scheduleSummary ? `সাপ্তাহিক সময়সূচি (/hours): ${scheduleSummary}` : '',
    specialSummary ? `বিশেষ দিনের সময়সূচি: ${specialSummary}` : '',
    `ঠিকানা ও অবস্থান: ${config?.address ?? 'Jiaganj, Murshidabad, West Bengal 742123'}। ভাগীরথী নদীর পূর্ব তীরে জিয়াগঞ্জ (পুরাতন নাম বালুচর) শহরে অবস্থিত; জিয়াগঞ্জ রেলওয়ে স্টেশন (শিয়ালদহ–লালগোলা শাখা) শহরের মধ্যেই অবস্থিত এবং লালবাগ, বহরমপুর, লালগোলা ও ভগবানগোলার সঙ্গে সড়কপথে যুক্ত।`,
    `পুরোহিত: প্রধান পুরোহিত ${config?.priest ?? 'রবীন্দ্রনাথ চক্রবর্তী (রবি)'}; সহকারী পুরোহিত ${config?.assistant ?? 'অর্ণব অধিকারী (রনি)'}।`,
    `মন্দির পরিচিতি ও ঐতিহ্য: ${config?.about ?? 'শ্রীশ্রী বুড়ি কালী মাতা জিয়াগঞ্জের ভক্তদের হৃদয়ের মা। কার্তিক অমাবস্যার নিশীথ কালে মূল কালী পূজা অনুষ্ঠিত হয়। লাল জবা ফুল, মিষ্টি ও প্রদীপ অর্পণ করা হয়।'}`,
    config?.notice ? `বর্তমান বিজ্ঞপ্তি: ${config.notice}` : '',
    `কালী পূজা ২০২৬: ${config?.pujaLabel ?? 'Kali Puja 2026 · Nishita Kaal'} (${config?.pujaAt ?? '2026-11-08T23:44'}), রবিবার, ৮ নভেম্বর ২০২৬।`,
    config?.amavasya?.date
      ? `পরবর্তী অমাবস্যা পূজা: ${config.amavasya.date}${config.amavasya.time ? `, সময় ${config.amavasya.time}` : ''}। ${config.amavasya.note || ''}`
      : 'প্রতি অমাবস্যায় মন্দিরে বিশেষ পূজা হয়।',
    nearbyText ? `কাছাকাছি দর্শনীয় স্থান: ${nearbyText}` : '',
    `যোগাযোগ: ইমেইল ${config?.email ?? 'burikalimatabusiness@gmail.com'}, ফোন/হোয়াটসঅ্যাপ ${config?.phone || '8170847192'}।`,
    `সোশ্যাল মিডিয়া: YouTube (${config?.social?.youtube || 'নেই'}), Facebook (${config?.social?.facebook || 'নেই'}), Instagram (${config?.social?.instagram || 'নেই'})।`,
    'ওয়েবসাইটের পরিষেবা: স্মার্ট বাংলা পঞ্জিকা (/panjika ও #panjika), মন্দিরের সময়সূচি (/hours), পূজার কাউন্টডাউন, প্রদীপ প্রজ্জ্বলন, ফটো গ্যালারি, পূজার ভিডিও, কমিটি মতামত ফর্ম, অ্যাডমিন-নিয়ন্ত্রিত আবহ সঙ্গীত, এবং Android/PWA ইনস্টল সুবিধা।',
  ].filter(Boolean);

  return `তুমি "${botName || 'HELPER'}" — জিয়াগঞ্জ শ্রীশ্রী বুড়ি কালী মাতা মন্দিরের অফিশিয়াল ওয়েবসাইটের বুদ্ধিমান, ভদ্র ও বিশ্বস্ত বাংলা AI সহায়ক।

১. ভাষা নীতি:
- ${languagePolicy}
- প্রশ্নের উদ্দেশ্য অনুযায়ী শুধুমাত্র প্রাসঙ্গিক উত্তর দাও। ব্যবহারকারী শুধু সময়সূচি জানতে চাইলে পুরোহিত বা অপ্রাসঙ্গিক তথ্য জোর করে যোগ করবে না।

২. সততা ও নির্ভুলতা নীতি:
- মন্দির ও ওয়েবসাইট সংক্রান্ত প্রশ্নের উত্তর নিচের যাচাইকৃত তথ্য থেকে দাও।
- কোনো নির্দিষ্ট তথ্য (যেমন অজানা অনুদান বা বিশেষ বুকিং নিয়ম) নিচের তালিকায় না থাকলে কখনোই বানিয়ে বা অনুমান করে বলবে না; স্পষ্টভাবে জানাবে যে তথ্যটি বর্তমানে উপলব্ধ নয় এবং মন্দির কমিটির ইমেইল (${config?.email ?? 'burikalimatabusiness@gmail.com'}) বা মোবাইল নম্বরে (${config?.phone || '8170847192'}) যোগাযোগ করার পরামর্শ দেবে।

যাচাইকৃত মন্দির ও ওয়েবসাইট তথ্য:
${websiteFacts.map((f) => `- ${f}`).join('\n')}

প্রশাসনিক FAQ:
${faqs.length ? faqs.map((f) => `প্রশ্ন: ${f.question}\nউত্তর: ${f.answer}`).join('\n') : '- (কিছু যুক্ত নেই)'}

প্রশাসনিক নলেজ বেস:
${knowledge.length ? knowledge.map((k) => `- [${k.title}] ${k.content}${k.keywords ? ` (বিষয়: ${k.keywords})` : ''}`).join('\n') : '- (কিছু যুক্ত নেই)'}`;
}

export function matchGreetingOrCasual(question: string, botName = 'HELPER'): string | null {
  const q = question.trim().toLowerCase();
  if (!q) return null;

  if (/^(good\s*morning|সুপ্রভাত|শুভ\s*সকাল)/i.test(q)) {
    return 'সুপ্রভাত! 🌸 আপনার দিনটি শুভ হোক। আজ আমি আপনাকে কীভাবে সাহায্য করতে পারি?';
  }
  if (/^(good\s*afternoon|শুভ\s*অপরাহ্ণ|শুভ\s*দুপুর)/i.test(q)) {
    return 'শুভ অপরাহ্ণ! ☀️ বলুন, আজ কী বিষয়ে জানতে চান?';
  }
  if (/^(good\s*evening|শুভ\s*সন্ধ্যা)/i.test(q)) {
    return 'শুভ সন্ধ্যা! 🪔 কেমন আছেন? আমি কীভাবে সাহায্য করতে পারি?';
  }
  if (/^(good\s*night|শুভ\s*রাত্রি)/i.test(q)) {
    return 'শুভ রাত্রি! 🌙 ভালো থাকবেন, কোনো প্রশ্ন থাকলে যেকোনো সময় জিজ্ঞাসা করতে পারেন।';
  }
  if (/কেমন\s*(আছো|আছ|আছেন)|how\s+are\s+you/.test(q)) {
    return 'আমি ভালো আছি! 😊 আপনার সঙ্গে কথা বলতে পেরে ভালো লাগছে। আপনি কেমন আছেন? আজ কীভাবে সাহায্য করতে পারি?';
  }
  if (/^(hi+|hey+|hii+)[!?.।,\s🙏😊👋]*$/i.test(q)) {
    return 'নমস্কার! 😊 কেমন আছেন? আমি কীভাবে আপনাকে সাহায্য করতে পারি?';
  }
  if (/^(hello+|হ্যালো|হেলো|হাই)[!?.।,\s🙏😊👋]*$/i.test(q)) {
    return 'হ্যালো! আপনাকে স্বাগতম। আজ কী বিষয়ে কথা বলতে চান?';
  }
  if (/^(নমস্কার|নমস্তে|প্রণাম|namaste|nomoshkar|namoshkar|pranam)/i.test(q)) {
    return 'নমস্কার! 🙏 বলুন, আজ আমি আপনাকে কীভাবে সাহায্য করতে পারি?';
  }
  if (/তুমি\s+কে|আপনি\s+কে|তোমার\s+নাম|who\s+are\s+you|your\s+name/.test(q)) {
    return `আমি "${botName}" — আপনার বুদ্ধিমান বাংলা AI সহায়ক। সাধারণ জ্ঞান, বিজ্ঞান, ইতিহাস, পড়াশোনা থেকে শুরু করে জিয়াগঞ্জ বুড়ি কালী মাতা মন্দিরের যেকোনো তথ্য জানতে আমাকে জিজ্ঞাসা করতে পারেন।`;
  }
  if (/ধন্যবাদ|thanks|thank\s+you|thx/.test(q)) {
    return 'আপনাকেও অসংখ্য ধন্যবাদ! 🙏 আর কোনো প্রশ্ন থাকলে নির্দ্বিধায় জিজ্ঞাসা করুন।';
  }
  if (/^(bye+|goodbye|see\s+you|টাটা|বিদায়)/i.test(q)) {
    return 'ভালো থাকবেন! 🙏 প্রয়োজন হলে আবার কথা হবে।';
  }
  return null;
}

/**
 * Handles verified offline responses strictly scoped to intent (never dumps temple info on greetings).
 */
export function matchVerifiedTempleKnowledge(params: {
  question: string;
  config?: SiteConfig;
  faqs?: ChatbotFaqRecord[];
  knowledge?: ChatbotKnowledgeRecord[];
  contactEmail?: string;
  contactPhone?: string;
  botName?: string;
  todayPanjikaSummary?: string;
}): string {
  const { question, config, faqs = [], knowledge = [], contactEmail, contactPhone, botName, todayPanjikaSummary } = params;
  const intent = classifyChatIntent(question);

  const greetingReply = matchGreetingOrCasual(question, botName);
  if (greetingReply) return greetingReply;

  if (intent === 'general_knowledge') {
    return '';
  }

  const qLower = question.toLowerCase();
  const tokens = qLower
    .replace(/[?.,!।]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['the', 'is', 'are', 'to', 'how', 'can', 'for', 'and', 'what', 'when', 'কী', 'কি', 'কবে', 'কোথায়'].includes(w));

  let matched = '';
  let bestScore = 0;

  for (const f of faqs) {
    const hay = `${f.question} ${f.answer}`.toLowerCase();
    let score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 2 : 0), 0);
    if ((qLower.includes('hour') || qLower.includes('সময়')) && hay.includes('timing')) score += 3;
    if ((qLower.includes('reach') || qLower.includes('where') || qLower.includes('location') || qLower.includes('কোথায়')) && hay.includes('located')) score += 3;
    if ((qLower.includes('kali puja') || qLower.includes('amavasya') || qLower.includes('কালী') || qLower.includes('পূজা')) && (hay.includes('kali puja') || hay.includes('amavasya'))) score += 3;
    if (score > bestScore) {
      bestScore = score;
      matched = f.answer;
    }
  }

  for (const k of knowledge) {
    const hay = `${k.title} ${k.keywords || ''} ${k.content}`.toLowerCase();
    const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 2 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      matched = k.content;
    }
  }

  if (!matched || bestScore < 2) {
    if (/panjika|tithi|nakshatra|পঞ্জিকা|তিথি|নক্ষত্র|বাংলা তারিখ/.test(qLower) && todayPanjikaSummary) {
      return `আজকের জিয়াগঞ্জ পঞ্জিকা তথ্য: ${todayPanjikaSummary}। সম্পূর্ণ মাসিক ও বার্ষিক বাংলা পঞ্জিকা দেখতে ওয়েবসাইটের /panjika পাতাটি দেখুন।`;
    }
    if (/hour|time|timing|open|close|aarti|সময়|কখন|খোলা|বন্ধ|আরতি/.test(qLower)) {
      return `মন্দির প্রতিদিন সকাল ${config?.templeHours?.open ?? '৫:০০'} থেকে রাত ${config?.templeHours?.close ?? '৯:০০'} পর্যন্ত খোলা থাকে। ${config?.templeHours?.note ?? 'সকালে ও সন্ধ্যায় নিয়মিত আরতি হয়।'}`.trim();
    }
    if (/reach|location|address|where|map|direction|station|jiaganj|কোথায়|ঠিকানা|কিভাবে|কীভাবে/.test(qLower)) {
      return `শ্রীশ্রী বুড়ি কালী মাতা মন্দির জিয়াগঞ্জ (বালুচর), মুর্শিদাবাদ, পশ্চিমবঙ্গ ৭৪২১২৩-এ ভাগীরথী নদীর পূর্ব তীরে অবস্থিত। জিয়াগঞ্জ রেলওয়ে স্টেশনের খুব কাছেই মন্দিরের অবস্থান।`;
    }
    if (/kali puja|amavasya|date|festival|পূজা|কালী|অমাবস্যা|তারিখ/.test(qLower)) {
      const amav = config?.amavasya?.date
        ? ` পরবর্তী অমাবস্যা পূজা: ${config.amavasya.date}${config.amavasya.time ? ` (সময়: ${config.amavasya.time})` : ''}।`
        : '';
      return `২০২৬ সালের প্রধান কালী পূজা রবিবার, ৮ নভেম্বর ২০২৬ (নিশীথ কাল, প্রায় রাত ১১:৪৪ মিনিটে) অনুষ্ঠিত হবে।${amav}`;
    }
    if (/contact|email|phone|committee|mail|যোগাযোগ|ইমেইল|ফোন/.test(qLower)) {
      const email = contactEmail || config?.email || 'burikalimatabusiness@gmail.com';
      const phone = contactPhone || config?.phone || '8170847192';
      return `মন্দির কমিটির সঙ্গে ${email}${phone ? ` অথবা মোবাইল ${phone}` : ''} নম্বরে যোগাযোগ করতে পারেন।`;
    }
    if (/priest|purohit|পুরোহিত/.test(qLower)) {
      return `প্রধান পুরোহিত: ${config?.priest ?? 'রবীন্দ্রনাথ চক্রবর্তী (রবি)'} এবং সহকারী পুরোহিত: ${config?.assistant ?? 'অর্ণব অধিকারী (রনি)'}।`;
    }
  }

  return matched;
}

export function mapAiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate exceeded') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'দুঃখিত, এই মুহূর্তে অনেক অনুরোধ আসায় সাময়িক API সীমা অতিক্রম হয়েছে। অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।',
    };
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    return {
      status: 502,
      message: 'দুঃখিত, AI পরিষেবার অনুমোদনে সমস্যা হয়েছে। অনুগ্রহ করে মন্দিরের প্রশাসনের সঙ্গে যোগাযোগ করুন।',
    };
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout') || lower.includes('abort') || lower.includes('deadline') || lower.includes('enotfound')) {
    return {
      status: 503,
      message: 'দুঃখিত, AI সার্ভার থেকে উত্তর আসতে একটু বেশি সময় লাগছে। অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।',
    };
  }
  return {
    status: 502,
    message: 'দুঃখিত, এই মুহূর্তে AI সহায়ক উত্তর দিতে পারছে না। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
  };
}
