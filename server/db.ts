import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DEFAULT_CONFIG, type SiteConfig, type GalleryItem, type FeedbackEntry } from '../src/lib/constants';
import type {
  AiBrainHealthCheck,
  AiBrainHistoryEntry,
  AiBrainIssue,
  AiBrainLog,
  AiBrainProposal,
  AiBrainResearchReport,
  AiBrainSettings,
} from './aiBrain';
import {
  DEFAULT_FESTIVAL_SETTINGS,
  type FestivalCalendarSnapshot,
  type FestivalOverrideRecord,
  type FestivalSettings,
} from './festivals';
import {
  DEFAULT_DONATION_SETTINGS,
  type DonationRecord,
  type DonationSettings,
} from './donations';

export interface OAuthIdentity {
  provider: 'google' | 'facebook' | 'apple';
  providerUid: string;
  email: string;
  isPrivateRelay?: boolean;
  linkedAt: string;
}

export interface PasswordResetTokenRecord {
  id: string;
  email: string;
  tokenHash: string;
  expiresAt: number;
  usedAt: string | null;
  createdAt: string;
}

export interface DbProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: 'user' | 'admin' | 'owner' | 'temple_staff';
  account_type?: 'user' | 'admin';
  status: 'active' | 'inactive';
  created_at: string;
  last_login_at: string | null;
  password_hash?: string | null;
  oauth_identities?: OAuthIdentity[];
}

export interface CustomBgmRecord {
  id: string;
  title: string;
  mime_type: string;
  file_name: string;
  size_bytes: number;
  data_base64: string;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
}

export interface DbState {
  site_config: { id: number; config: SiteConfig }[];
  site_logo: { id: number; data: string | null }[];
  gallery: GalleryItem[];
  feedback: FeedbackEntry[];
  profiles: DbProfile[];
  admins: { id: string; profile_id: string; role: 'admin' | 'owner'; created_by: string | null; created_at: string }[];
  admin_accounts: { email: string; role: 'owner' | 'admin'; created_by: string | null; created_at: string }[];
  temple_hours: { id: string; day_of_week: number; open_time: string | null; close_time: string | null; is_closed: boolean; updated_at: string }[];
  temple_special_hours: { id: string; date: string; label: string; open_time: string | null; close_time: string | null; is_closed: boolean; special_notice: string | null; created_by?: string | null; updated_at: string }[];
  website_sections: { id: string; title: string; slug: string; content: string; display_order: number; is_published: boolean; created_by?: string | null; updated_at: string }[];
  faq_entries: { id: string; question: string; answer: string; active: boolean; created_by?: string | null; created_at: string }[];
  social_updates: { id: string; platform: 'youtube' | 'facebook' | 'instagram'; title: string; post_url: string; expires_at: string; created_at: string }[];
  social_stats_cache: { platform: 'youtube' | 'facebook' | 'instagram'; follower_count: number; profile_url: string; last_updated: string }[];
  social_stats_history: { id: string; platform: 'youtube' | 'facebook' | 'instagram'; follower_count: number; captured_at: string; source: string; details: { views?: number; videos?: number } | null }[];
  social_api_settings: { platform: 'youtube' | 'facebook' | 'instagram'; enabled: boolean; handle_or_id: string | null; credential: string | null; last_status: string | null; last_error: string | null; last_synced_at: string | null; updated_at: string }[];
  chatbot_settings: {
    id: number;
    enabled: boolean;
    bot_name: string;
    welcome_message: string;
    fallback_message: string;
    contact_email: string;
    contact_phone: string;
    accent_color: string;
    language: 'auto' | 'en' | 'bn' | 'hi';
    allow_images: boolean;
    logo: string | null;
    logo_shape: 'circle' | 'rounded' | 'square';
    logo_size: number;
    ai_credential: string | null;
    updated_at: string;
  }[];
  chatbot_knowledge: { id: string; title: string; content: string; keywords: string; active: boolean; created_by?: string | null; created_at: string }[];
  chat_messages: { id: string; session_id: string; role: 'visitor' | 'bot'; content: string; has_image: boolean; created_at: string }[];
  site_visits: { id: string; path: string; visited_at: string }[];
  admin_activity: { id: string; actor_email: string; action: string; detail: string | null; created_at: string }[];
  login_history: { id: string; user_id: string; device_type: string; browser: string; os: string; location: string; ip: string; logged_in_at: string }[];
  admin_notifications: { id: string; type: string; message: string; actor_id: string | null; target_id: string | null; read: boolean; created_at: string }[];
  custom_bgm: CustomBgmRecord[];
  ai_brain_settings: AiBrainSettings;
  ai_brain_issues: AiBrainIssue[];
  ai_brain_proposals: AiBrainProposal[];
  ai_brain_history: AiBrainHistoryEntry[];
  ai_brain_research: AiBrainResearchReport[];
  ai_brain_health: AiBrainHealthCheck | null;
  ai_brain_logs: AiBrainLog[];
  festival_settings: FestivalSettings;
  festival_overrides: FestivalOverrideRecord[];
  festival_snapshot: FestivalCalendarSnapshot | null;
  donation_settings: DonationSettings;
  donations: DonationRecord[];
  password_reset_tokens: PasswordResetTokenRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'temple-db.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  ensureDir();
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function createInitialDb(): DbState {
  const now = new Date().toISOString();
  return {
    site_config: [{ id: 1, config: JSON.parse(JSON.stringify(DEFAULT_CONFIG)) }],
    site_logo: [{ id: 1, data: '/1791452453929.png' }],
    gallery: [],
    feedback: [],
    profiles: [],
    admins: [],
    admin_accounts: [
      { email: 'adhikarygamingyt@gmail.com', role: 'owner', created_by: null, created_at: now },
      { email: 'adhikaryprivetlimited@gmail.com', role: 'admin', created_by: null, created_at: now },
      { email: 'burikalimatabusiness@gmail.com', role: 'admin', created_by: null, created_at: now },
      { email: 'burikalimata2026@gmail.com', role: 'admin', created_by: null, created_at: now },
    ],
    temple_hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      id: `hours-${day}`,
      day_of_week: day,
      open_time: '05:00',
      close_time: '21:00',
      is_closed: false,
      updated_at: now,
    })),
    temple_special_hours: [
      {
        id: 'special-kali-puja-2026',
        date: '2026-11-08',
        label: 'Kali Puja 2026 · কালী পূজা',
        open_time: '04:00',
        close_time: '23:59',
        is_closed: false,
        special_notice: 'Midnight Nishita Kaal Kali Puja worship and all-night darshan.',
        created_by: null,
        updated_at: now,
      },
    ],
    website_sections: [],
    faq_entries: [
      {
        id: 'faq-1',
        question: 'What are the daily temple opening and aarti timings?',
        answer: 'The temple is open daily from 5:00 AM to 9:00 PM. Morning aarti takes place at 6:00 AM and evening aarti at 6:30 PM.',
        active: true,
        created_at: now,
      },
      {
        id: 'faq-2',
        question: 'Where is Shri Shri Buri Kali Mata Temple located?',
        answer: 'The temple is situated in Jiaganj (Baluchar), Murshidabad, West Bengal 742123, on the eastern bank of the Bhagirathi river.',
        active: true,
        created_at: now,
      },
      {
        id: 'faq-3',
        question: 'When is Amavasya puja and Kali Puja 2026?',
        answer: 'Amavasya puja is held every new-moon day. Kali Puja 2026 falls on Sunday, 8 November 2026 with main midnight Nishita Kaal worship.',
        active: true,
        created_at: now,
      },
    ],
    social_updates: [],
    social_stats_cache: [
      { platform: 'youtube', follower_count: 0, profile_url: DEFAULT_CONFIG.social.youtube, last_updated: now },
      { platform: 'instagram', follower_count: 0, profile_url: DEFAULT_CONFIG.social.instagram, last_updated: now },
      { platform: 'facebook', follower_count: 0, profile_url: DEFAULT_CONFIG.social.facebook, last_updated: now },
    ],
    social_stats_history: [],
    social_api_settings: [
      { platform: 'youtube', enabled: false, handle_or_id: '', credential: null, last_status: null, last_error: null, last_synced_at: null, updated_at: now },
      { platform: 'instagram', enabled: false, handle_or_id: '', credential: null, last_status: null, last_error: null, last_synced_at: null, updated_at: now },
      { platform: 'facebook', enabled: false, handle_or_id: '', credential: null, last_status: null, last_error: null, last_synced_at: null, updated_at: now },
    ],
    chatbot_settings: [
      {
        id: 1,
        enabled: true,
        bot_name: 'HELPER OF BURUKALIMATA',
        welcome_message: 'নমস্কার! 😊 জিয়াগঞ্জ শ্রীশ্রী বুড়ি কালী মাতা ওয়েবসাইটের AI সহায়ক-এ আপনাকে স্বাগতম। সাধারণ জ্ঞান, পড়াশোনা বা মন্দিরের যেকোনো তথ্য বাংলায় জিজ্ঞাসা করুন!',
        fallback_message: 'দুঃখিত, এই তথ্যটি বর্তমানে আমাদের কাছে উপলব্ধ নেই। সঠিক তথ্যের জন্য অনুগ্রহ করে মন্দিরের প্রশাসনের সঙ্গে যোগাযোগ করুন।',
        contact_email: DEFAULT_CONFIG.email,
        contact_phone: DEFAULT_CONFIG.phone,
        accent_color: '#d6212d',
        language: 'bn',
        allow_images: false,
        logo: '/1791452453929.png',
        logo_shape: 'circle',
        logo_size: 40,
        ai_credential: null,
        updated_at: now,
      },
    ],
    chatbot_knowledge: [
      {
        id: 'kb-1',
        title: 'Temple Priests & Offerings',
        content: `Main priest: ${DEFAULT_CONFIG.priest}. Assistant priest: ${DEFAULT_CONFIG.assistant}. Traditional offerings include red hibiscus (joba), sweets, and earthen lamps.`,
        keywords: 'priest, pujari, offering, hibiscus, joba',
        active: true,
        created_at: now,
      },
      {
        id: 'kb-2',
        title: 'How to Reach Jiaganj Temple',
        content: 'Jiaganj railway station is right in town on the Sealdah–Lalgola line. By road it is connected to Lalbagh, Berhampore, Lalgola, and Bhagabangola.',
        keywords: 'reach, train, station, address, directions, map',
        active: true,
        created_at: now,
      },
    ],
    chat_messages: [],
    site_visits: [],
    admin_activity: [],
    login_history: [],
    admin_notifications: [],
    custom_bgm: [],
    ai_brain_settings: {
      autoScanEnabled: true,
      autoSafeFixEnabled: false,
      lastAutoScanAt: null,
      lastScanStatus: null,
      lastScanSummary: null,
    },
    ai_brain_issues: [],
    ai_brain_proposals: [],
    ai_brain_history: [],
    ai_brain_research: [],
    ai_brain_health: null,
    ai_brain_logs: [],
    festival_settings: { ...DEFAULT_FESTIVAL_SETTINGS },
    festival_overrides: [],
    festival_snapshot: null,
    donation_settings: { ...DEFAULT_DONATION_SETTINGS, updatedAt: now },
    donations: [],
    password_reset_tokens: [],
  };
}

let cachedDb: DbState | null = null;

export function loadDb(): DbState {
  if (cachedDb) return cachedDb;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<DbState>;
      const base = createInitialDb();
      cachedDb = { ...base, ...parsed };
      if (!cachedDb.ai_brain_settings) cachedDb.ai_brain_settings = base.ai_brain_settings;
      if (!Array.isArray(cachedDb.custom_bgm)) cachedDb.custom_bgm = [];
      if (!Array.isArray(cachedDb.ai_brain_issues)) cachedDb.ai_brain_issues = [];
      if (!Array.isArray(cachedDb.ai_brain_proposals)) cachedDb.ai_brain_proposals = [];
      if (!Array.isArray(cachedDb.ai_brain_history)) cachedDb.ai_brain_history = [];
      if (!Array.isArray(cachedDb.ai_brain_research)) cachedDb.ai_brain_research = [];
      if (!Array.isArray(cachedDb.ai_brain_logs)) cachedDb.ai_brain_logs = [];
      if (!cachedDb.festival_settings) cachedDb.festival_settings = { ...DEFAULT_FESTIVAL_SETTINGS };
      if (!Array.isArray(cachedDb.festival_overrides)) cachedDb.festival_overrides = [];
      if (cachedDb.festival_snapshot === undefined) cachedDb.festival_snapshot = null;
      if (!cachedDb.donation_settings) {
        cachedDb.donation_settings = { ...DEFAULT_DONATION_SETTINGS, updatedAt: new Date().toISOString() };
      }
      if (!Array.isArray(cachedDb.donations)) cachedDb.donations = [];
      if (!Array.isArray(cachedDb.password_reset_tokens)) cachedDb.password_reset_tokens = [];

      let migrated = false;
      const sc = cachedDb.site_config?.[0]?.config;
      if (sc) {
        if (typeof sc.lead === 'string' && sc.lead.includes('মা কালীর')) {
          sc.lead = sc.lead.replace(/মা কালীর/g, 'বুড়িকালিকা মাতার');
          migrated = true;
        }
        if (Array.isArray(sc.bgm?.tracks)) {
          for (const t of sc.bgm.tracks) {
            if (typeof t.title === 'string' && t.title.includes('মা কালীর')) {
              t.title = 'বুড়িকালিকা মাতার ধ্যান ও ভক্তি সুর (Burikalika Mata Meditation)';
              migrated = true;
            }
          }
          if (typeof sc.bgm.title === 'string' && sc.bgm.title.includes('মা কালীর')) {
            sc.bgm.title = 'বুড়িকালিকা মাতার ধ্যান ও ভক্তি সুর (Burikalika Mata Meditation)';
            migrated = true;
          }
        }
      }
      const unifiedLogo = cachedDb.site_logo?.[0]?.data || '/1791452453929.png';
      if (cachedDb.chatbot_settings?.[0] && cachedDb.chatbot_settings[0].logo !== unifiedLogo) {
        cachedDb.chatbot_settings[0].logo = unifiedLogo;
        migrated = true;
      }
      if (migrated) saveDb(cachedDb);

      return cachedDb;
    } catch {
      // Fall back to fresh DB if file was corrupted
    }
  }
  cachedDb = createInitialDb();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DbState): void {
  ensureDir();
  cachedDb = db;
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}
