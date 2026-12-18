import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import {
  loadDb,
  saveDb,
  getSessionSecret,
  hashPassword,
  verifyPassword,
  type DbProfile,
  type DbState,
} from './server/db';
import {
  buildChatbotSystemInstruction,
  classifyChatIntent,
  mapAiErrorMessage,
  matchVerifiedTempleKnowledge,
  normalizeChatHistory,
} from './server/chatPrompt';
import {
  FAST_CHAT_MODEL,
  GEMINI_MODEL,
  buildCandidateApiKeys,
  checkAndRecordThrottle,
  dedupeInFlight,
  fetchWithRetry,
  generateFastChatReply,
  getGeminiUsageSnapshot,
  testGoogleAiStudioConnection,
} from './server/geminiClient';
import {
  computePanjikaDay,
  getCurrentIstYmd,
  getMonthDays,
  getUpcomingEvents,
  getYearSummary,
} from './server/panjika';
import {
  appendAiLog,
  applyProposalChange,
  rollbackHistoryChange,
  runAiResearch,
  runWebsiteHealthCheck,
  runWebsiteScan,
} from './server/aiBrain';
import {
  buildAutomatedFestivalCalendar,
  createManualOverrideId,
  DEFAULT_FESTIVAL_SETTINGS,
  runAiFestivalVerification,
  type FestivalCategory,
} from './server/festivals';
import {
  DEFAULT_DONATION_SETTINGS,
  buildDonationsCsv,
  computeDonationStats,
  generateDonationReferenceCode,
  isDuplicateActiveUtr,
  normalizeAndValidateUtr,
  sanitizePublicDonationConfig,
  validateDonationAmount,
  validateUpiId,
  type DonationRecord,
  type DonationStatus,
  type PaymentApp,
} from './server/donations';
import { DEFAULT_CONFIG, safeAudioUrl } from './src/lib/constants';
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  findAuthorizedAdminEntry,
  isApplePrivateRelayEmail,
  isAuthorizedAdminSession,
  isValidEmail,
  normalizeEmail,
  resolveOrCreateOAuthUser,
  sanitizeUserProfile,
  signSessionToken,
  validateStrongAdminPassword,
  verifySessionToken,
  type OAuthProviderName,
  type SessionTokenKind,
} from './server/auth';
import {
  OAUTH_STATE_COOKIE_NAME,
  buildAppleClientSecretJwt,
  consumeOAuthState,
  createOAuthState,
  getAppUrl,
  getOAuthRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
} from './server/oauthHelpers';
import firebaseAppletConfig from './firebase-applet-config.json';

const PORT = Number(process.env.PORT || 3000);
const GRAPH_VERSION = 'v21.0';
const SESSION_SECRET = getSessionSecret();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!resp.ok) throw new Error('Failed to fetch Firebase public keys');
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + Math.max(60, maxAgeSec) * 1000 };
  return certs;
}

function mapFirebaseSignInProvider(rawProvider?: string): OAuthProviderName {
  const lower = String(rawProvider || '').toLowerCase();
  if (lower.includes('facebook')) return 'facebook';
  if (lower.includes('apple')) return 'apple';
  return 'google';
}

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
  provider: OAuthProviderName;
  isPrivateRelay: boolean;
}> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Malformed Firebase token');
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: { sign_in_provider?: string };
  };
  const projectId = firebaseAppletConfig.projectId;
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.sub || payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase token audience or issuer mismatch');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase token has expired');
  }

  const provider = mapFirebaseSignInProvider(payload.firebase?.sign_in_provider);

  let verified = false;
  if (header.alg === 'RS256' && header.kid) {
    try {
      const certs = await getGoogleSecureTokenCerts();
      const pem = certs[header.kid];
      if (pem) {
        const verifier = crypto.createVerify('RSA-SHA256');
        verifier.update(`${headerB64}.${payloadB64}`);
        verified = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
      }
    } catch {
      verified = false;
    }
  }

  if (!verified && firebaseAppletConfig.apiKey) {
    const lookupResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseAppletConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (lookupResp.ok) {
      const lookupData = (await lookupResp.json()) as {
        users?: {
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
          photoUrl?: string;
          providerUserInfo?: { providerId?: string }[];
        }[];
      };
      const u = lookupData.users?.[0];
      if (u && u.localId === payload.sub) {
        const lookupEmail = normalizeEmail(u.email || payload.email || '');
        const resolvedProvider =
          mapFirebaseSignInProvider(payload.firebase?.sign_in_provider || u.providerUserInfo?.[0]?.providerId);
        // Facebook Graph API does not always flag email_verified=true in Firebase claims when email permission is granted
        const emailVerified = Boolean(u.emailVerified || (resolvedProvider === 'facebook' && Boolean(lookupEmail)));
        return {
          uid: u.localId,
          email: lookupEmail,
          emailVerified,
          name: u.displayName || payload.name || null,
          picture: u.photoUrl || payload.picture || null,
          provider: resolvedProvider,
          isPrivateRelay: isApplePrivateRelayEmail(lookupEmail),
        };
      }
    }
  }

  if (!verified) {
    throw new Error('Could not verify Firebase ID token signature');
  }

  const email = normalizeEmail(payload.email || '');
  const emailVerified = Boolean(payload.email_verified || (provider === 'facebook' && Boolean(email)));
  return {
    uid: payload.sub,
    email,
    emailVerified,
    name: payload.name || null,
    picture: payload.picture || null,
    provider,
    isPrivateRelay: isApplePrivateRelayEmail(email),
  };
}

type RealtimeClient = { id: string; res: Response };
const sseClients = new Map<string, RealtimeClient>();

function broadcastRealtime(table: string, event: 'INSERT' | 'UPDATE' | 'DELETE', row: unknown, oldRow?: unknown) {
  const payload = JSON.stringify({ table, event, new: row, old: oldRow ?? null });
  for (const client of sseClients.values()) {
    try {
      client.res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(client.id);
    }
  }
}

function signToken(payload: {
  sub: string;
  email: string;
  kind: SessionTokenKind;
  authMethod: 'password' | OAuthProviderName;
  exp?: number;
}): string {
  return signSessionToken(payload, SESSION_SECRET);
}

function verifyToken(token: string) {
  return verifySessionToken(token, SESSION_SECRET);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getAuthUser(
  req: Request
): {
  profile: DbProfile;
  email: string;
  tokenKind: SessionTokenKind;
  authMethod: 'password' | OAuthProviderName;
} | null {
  const auth = req.headers.authorization;
  let token = '';
  if (auth && auth.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  } else {
    token = parseCookies(req)['bkm_session'] || '';
  }
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded) return null;
  const db = loadDb();
  const profile = db.profiles.find((p) => p.id === decoded.sub);
  if (!profile || profile.status !== 'active') return null;
  return {
    profile,
    email: profile.email.toLowerCase(),
    tokenKind: decoded.kind,
    authMethod: decoded.authMethod,
  };
}

function sanitizeProfile(p: DbProfile, viewerIsAdmin = false) {
  return sanitizeUserProfile(p, viewerIsAdmin);
}

function isAuthorizedAdmin(
  db: DbState,
  profile: DbProfile | null,
  tokenKind?: SessionTokenKind | null
): { authorized: boolean; role: 'owner' | 'admin' | null } {
  return isAuthorizedAdminSession(db, profile, tokenKind);
}

function isStaffOrAdmin(
  db: DbState,
  profile: DbProfile | null,
  tokenKind?: SessionTokenKind | null
): boolean {
  if (!profile || profile.status !== 'active') return false;
  if (tokenKind === 'admin' && profile.role === 'temple_staff') return true;
  return isAuthorizedAdmin(db, profile, tokenKind).authorized;
}

function isSecureRequest(req: Request): boolean {
  return Boolean(
    req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      process.env['NODE_ENV'] === 'production' ||
      (process.env['APP_URL'] || '').startsWith('https://')
  );
}

function getSessionCookieOptions(req: Request) {
  const secure = isSecureRequest(req);
  return {
    httpOnly: true,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    secure,
    path: '/',
  };
}

function setSessionCookie(res: Response, req: Request, token: string) {
  res.cookie('bkm_session', token, {
    ...getSessionCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

async function fetchYoutube(handleOrId: string, apiKey: string) {
  if (!apiKey) throw new Error('No YouTube API key is saved. Add one in API Settings.');
  if (!handleOrId) throw new Error('No YouTube channel ID or handle is saved. Add one in API Settings.');
  const param = handleOrId.startsWith('UC')
    ? `id=${encodeURIComponent(handleOrId)}`
    : `forHandle=${encodeURIComponent(handleOrId.replace(/^@/, ''))}`;
  const url = `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&${param}&key=${encodeURIComponent(apiKey)}`;
  const resp = await fetchWithRetry(url);
  const data = (await resp.json().catch(() => null)) as {
    error?: { message?: string };
    items?: { statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string }; snippet?: { title?: string } }[];
  } | null;
  if (!resp.ok) {
    throw new Error(data?.error?.message || `YouTube API returned status ${resp.status}`);
  }
  const ch = data?.items?.[0];
  if (!ch) throw new Error(`No YouTube channel found for "${handleOrId}". Check the channel ID or @handle.`);
  return {
    ok: true,
    followers: Number(ch.statistics?.subscriberCount ?? 0),
    details: {
      views: Number(ch.statistics?.viewCount ?? 0),
      videos: Number(ch.statistics?.videoCount ?? 0),
    },
    label: ch.snippet?.title || handleOrId,
  };
}

async function fetchInstagram(igUserId: string, token: string) {
  if (!token) throw new Error('No Instagram access token is saved. Connect an account in API Settings.');
  if (!igUserId) throw new Error('No Instagram Business User ID is saved. Add one in API Settings.');
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}?fields=followers_count,username&access_token=${encodeURIComponent(token)}`;
  const resp = await fetchWithRetry(url);
  const data = (await resp.json().catch(() => null)) as {
    error?: { code?: number; message?: string };
    followers_count?: number;
    username?: string;
  } | null;
  if (!resp.ok) {
    if (data?.error?.code === 190) {
      throw new Error('The Instagram access token has expired or is invalid. Reconnect the account in API Settings.');
    }
    throw new Error(data?.error?.message || `Instagram API returned status ${resp.status}`);
  }
  if (typeof data?.followers_count !== 'number') {
    throw new Error('Instagram did not return a follower count. Make sure this is a Business/Creator account linked to a Facebook page.');
  }
  return {
    ok: true,
    followers: data.followers_count,
    label: data.username ? `@${data.username}` : 'Instagram',
  };
}

async function fetchFacebook(pageId: string, token: string) {
  if (!token) throw new Error('No Facebook access token is saved. Connect a page in API Settings.');
  if (!pageId) throw new Error('No Facebook Page ID is saved. Add one in API Settings.');
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=followers_count,fan_count,name&access_token=${encodeURIComponent(token)}`;
  const resp = await fetchWithRetry(url);
  const data = (await resp.json().catch(() => null)) as {
    error?: { code?: number; message?: string };
    followers_count?: number;
    fan_count?: number;
    name?: string;
  } | null;
  if (!resp.ok) {
    if (data?.error?.code === 190) {
      throw new Error('The Facebook access token has expired or is invalid. Reconnect the account in API Settings.');
    }
    throw new Error(data?.error?.message || `Facebook API returned status ${resp.status}`);
  }
  if (typeof data?.followers_count !== 'number' && typeof data?.fan_count !== 'number') {
    throw new Error('Facebook did not return a follower count for this page.');
  }
  return {
    ok: true,
    followers: Number(data.followers_count ?? data.fan_count ?? 0),
    label: data.name || 'Facebook',
  };
}

function logAdminActivity(db: DbState, actorEmail: string, action: string, detail?: string | null) {
  db.admin_activity.unshift({
    id: crypto.randomUUID(),
    actor_email: actorEmail,
    action,
    detail: detail ?? null,
    created_at: new Date().toISOString(),
  });
  if (db.admin_activity.length > 200) db.admin_activity.length = 200;
}

export async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Client-Info, Apikey');
    }
    if (req.method === 'OPTIONS') {
      res.status(200).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'express', timestamp: new Date().toISOString() });
  });

  app.get('/api/realtime', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    const id = crypto.randomUUID();
    sseClients.set(id, { id, res });
    res.write('event: connected\ndata: {}\n\n');
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(id);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(id);
    });
  });

  // ─── Auth Routes (Strictly Separated User vs Private Admin) ─────────────────
  app.get('/api/auth/session', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    const adminCheck = auth ? isAuthorizedAdmin(db, auth.profile, auth.tokenKind) : { authorized: false, role: null };
    res.json({
      user: auth
        ? {
            id: auth.profile.id,
            email: auth.profile.email,
            user_metadata: {
              full_name: auth.profile.full_name,
              avatar_url: auth.profile.avatar_url,
            },
          }
        : null,
      profile: auth ? sanitizeProfile(auth.profile, adminCheck.authorized) : null,
      authKind: auth ? auth.tokenKind : null,
    });
  });

  app.get('/api/auth/user/providers', (_req, res) => {
    const hasFacebookServer = Boolean(
      process.env['FACEBOOK_APP_ID']?.trim() && process.env['FACEBOOK_APP_SECRET']?.trim()
    );
    const hasAppleServer = Boolean(
      process.env['APPLE_CLIENT_ID']?.trim() &&
        process.env['APPLE_TEAM_ID']?.trim() &&
        process.env['APPLE_KEY_ID']?.trim() &&
        process.env['APPLE_PRIVATE_KEY']?.trim()
    );
    res.json({
      google: true,
      facebook: { mode: hasFacebookServer ? 'server' : 'firebase' },
      apple: { mode: hasAppleServer ? 'server' : 'firebase' },
    });
  });

  app.get('/api/auth/admin/setup-status', (_req, res) => {
    const db = loadDb();
    const hasAnyAdminPassword = db.profiles.some(
      (p) =>
        p.account_type !== 'user' &&
        (p.role === 'owner' || p.role === 'admin') &&
        Boolean(p.password_hash)
    );
    res.json({ setupRequired: !hasAnyAdminPassword });
  });

  app.post('/api/auth/admin/bootstrap-owner', (req, res) => {
    const db = loadDb();
    const hasAnyAdminPassword = db.profiles.some(
      (p) =>
        p.account_type !== 'user' &&
        (p.role === 'owner' || p.role === 'admin') &&
        Boolean(p.password_hash)
    );
    if (hasAnyAdminPassword) {
      res.status(403).json({ error: 'Administrator setup is already completed. Sign in with email and password.' });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim().slice(0, 120) || 'Temple Administrator';
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const adminEntry = findAuthorizedAdminEntry(db, email);
    if (!adminEntry) {
      res.status(403).json({ error: 'Invalid credentials or insufficient permissions.' });
      return;
    }
    const pwCheck = validateStrongAdminPassword(password);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }
    const now = new Date().toISOString();
    const assignedRole = adminEntry.role;
    if (!db.admin_accounts.some((a) => a.email.toLowerCase() === email)) {
      db.admin_accounts.push({ email, role: assignedRole, created_by: null, created_at: now });
    }
    let profile = db.profiles.find((p) => p.email.toLowerCase() === email && p.account_type !== 'user');
    if (!profile) {
      const id = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      profile = {
        id,
        email,
        full_name: fullName,
        avatar_url: null,
        role: assignedRole,
        account_type: 'admin',
        status: 'active',
        created_at: now,
        last_login_at: now,
        password_hash: hashPassword(password),
      };
      db.profiles.push(profile);
    } else {
      profile.role = assignedRole;
      profile.account_type = 'admin';
      profile.password_hash = hashPassword(password);
      profile.last_login_at = now;
    }
    if (!db.admins.some((a) => a.profile_id === profile!.id)) {
      db.admins.push({ id: crypto.randomUUID(), profile_id: profile.id, role: assignedRole, created_by: null, created_at: now });
    }
    logAdminActivity(db, email, `Completed initial ${assignedRole} password setup`);
    saveDb(db);
    const token = signToken({ sub: profile.id, email, kind: 'admin', authMethod: 'password' });
    setSessionCookie(res, req, token);
    res.json({
      session: {
        access_token: token,
        user: { id: profile.id, email, user_metadata: { full_name: profile.full_name } },
      },
      user: { id: profile.id, email, user_metadata: { full_name: profile.full_name } },
      profile: sanitizeProfile(profile, true),
    });
  });

  // Private Admin Login — STRICTLY Email & Password ONLY (OAuth cannot log in here)
  app.post('/api/auth/admin/login', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = loadDb();
    const adminEntry = findAuthorizedAdminEntry(db, email);
    const profile = db.profiles.find(
      (p) => p.email.toLowerCase() === email && p.account_type !== 'user'
    );

    // Generic rejection so callers cannot enumerate whether an email is an admin account
    if (
      !adminEntry ||
      !profile ||
      profile.status !== 'active' ||
      !profile.password_hash ||
      !verifyPassword(password, profile.password_hash)
    ) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    profile.role = adminEntry.role;
    profile.account_type = 'admin';
    profile.last_login_at = new Date().toISOString();
    logAdminActivity(db, email, 'Admin signed in via Email & Password');
    saveDb(db);

    const token = signToken({ sub: profile.id, email, kind: 'admin', authMethod: 'password' });
    setSessionCookie(res, req, token);
    res.json({
      session: {
        access_token: token,
        user: {
          id: profile.id,
          email: profile.email,
          user_metadata: { full_name: profile.full_name, avatar_url: profile.avatar_url },
        },
      },
      user: {
        id: profile.id,
        email: profile.email,
        user_metadata: { full_name: profile.full_name, avatar_url: profile.avatar_url },
      },
      profile: sanitizeProfile(profile, true),
    });
  });

  app.post('/api/auth/admin/forgot-password', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const db = loadDb();
    const adminEntry = findAuthorizedAdminEntry(db, email);
    if (adminEntry) {
      const { rawToken } = createPasswordResetToken(db, email);
      saveDb(db);
      const resetLink = `${getAppUrl()}/login?resetToken=${encodeURIComponent(rawToken)}`;
      const resendKey = process.env['RESEND_API_KEY']?.trim();
      if (resendKey) {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendKey}`,
          },
          body: JSON.stringify({
            from: process.env['RESEND_FROM_EMAIL']?.trim() || 'onboarding@resend.dev',
            to: [email],
            subject: 'Admin Portal Password Reset — Shri Shri Buri Kali Mata',
            text: `Use this single-use link within 15 minutes to set your Admin Portal password:\n\n${resetLink}\n\nIf you did not request this, ignore this email.`,
          }),
        }).catch(() => {});
      } else {
        console.info(`[ADMIN PASSWORD RESET] Issued 15-minute reset link for authorized admin (${email}): ${resetLink}`);
      }
    }
    // Always return non-enumerating generic confirmation
    res.json({
      ok: true,
      message:
        'If this email belongs to an authorized administrator account, password reset instructions have been issued.',
    });
  });

  app.post('/api/auth/admin/reset-password', (req, res) => {
    const rawToken = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const pwCheck = validateStrongAdminPassword(newPassword);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }

    const db = loadDb();
    const consumed = consumePasswordResetToken(db, rawToken);
    if (!consumed.ok) {
      res.status(400).json({ error: consumed.error });
      return;
    }

    const adminEntry = findAuthorizedAdminEntry(db, consumed.email);
    if (!adminEntry) {
      res.status(403).json({ error: 'This reset token is no longer valid.' });
      return;
    }

    const now = new Date().toISOString();
    if (!db.admin_accounts.some((a) => a.email.toLowerCase() === consumed.email)) {
      db.admin_accounts.push({ email: consumed.email, role: adminEntry.role, created_by: null, created_at: now });
    }

    let profile = db.profiles.find(
      (p) => p.email.toLowerCase() === consumed.email && p.account_type !== 'user'
    );
    if (!profile) {
      const id = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      profile = {
        id,
        email: consumed.email,
        full_name: 'Temple Administrator',
        avatar_url: null,
        role: adminEntry.role,
        account_type: 'admin',
        status: 'active',
        created_at: now,
        last_login_at: null,
        password_hash: hashPassword(newPassword),
      };
      db.profiles.push(profile);
      db.admins.push({ id: crypto.randomUUID(), profile_id: id, role: adminEntry.role, created_by: null, created_at: now });
    } else {
      profile.role = adminEntry.role;
      profile.account_type = 'admin';
      profile.password_hash = hashPassword(newPassword);
    }

    logAdminActivity(db, consumed.email, 'Completed admin password reset');
    saveDb(db);
    res.json({ success: true, message: 'Password updated successfully. You may now sign in.' });
  });

  app.post('/api/auth/admin/change-password', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const adminCheck = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
    if (!adminCheck.authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (auth.profile.password_hash && !verifyPassword(currentPassword, auth.profile.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const pwCheck = validateStrongAdminPassword(newPassword);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }
    auth.profile.password_hash = hashPassword(newPassword);
    logAdminActivity(db, auth.email, 'Changed admin account password');
    saveDb(db);
    res.json({ success: true, message: 'Admin password changed successfully.' });
  });

  // Regular User Login (Devotee Email & Password — strictly role: 'user')
  app.post('/api/auth/login', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = loadDb();
    const profile = db.profiles.find(
      (p) => p.email.toLowerCase() === email && p.account_type !== 'admin' && p.role === 'user'
    );
    if (!profile || !profile.password_hash || !verifyPassword(password, profile.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (profile.status !== 'active') {
      res.status(403).json({ error: 'This account is currently inactive.' });
      return;
    }
    profile.last_login_at = new Date().toISOString();
    saveDb(db);
    const token = signToken({ sub: profile.id, email, kind: 'user', authMethod: 'password' });
    setSessionCookie(res, req, token);
    res.json({
      session: {
        access_token: token,
        user: {
          id: profile.id,
          email: profile.email,
          user_metadata: { full_name: profile.full_name, avatar_url: profile.avatar_url },
        },
      },
      user: {
        id: profile.id,
        email: profile.email,
        user_metadata: { full_name: profile.full_name, avatar_url: profile.avatar_url },
      },
      profile: sanitizeProfile(profile, false),
    });
  });

  // Regular User Sign Up — NEVER grants admin or owner role regardless of email
  app.post('/api/auth/signup', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim().slice(0, 120) || null;
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password should be at least 6 characters.' });
      return;
    }
    const db = loadDb();
    if (db.profiles.some((p) => p.email.toLowerCase() === email && p.account_type !== 'admin')) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const profile: DbProfile = {
      id,
      email,
      full_name: fullName,
      avatar_url: null,
      role: 'user',
      account_type: 'user',
      status: 'active',
      created_at: now,
      last_login_at: now,
      password_hash: hashPassword(password),
      oauth_identities: [],
    };
    db.profiles.push(profile);
    saveDb(db);
    const token = signToken({ sub: id, email, kind: 'user', authMethod: 'password' });
    setSessionCookie(res, req, token);
    res.json({
      session: { access_token: token, user: { id, email, user_metadata: { full_name: fullName } } },
      user: { id, email, user_metadata: { full_name: fullName } },
      profile: sanitizeProfile(profile, false),
    });
  });

  // Regular User Firebase OAuth Login (Google, Facebook, Apple — strictly role: 'user', NEVER Admin)
  app.post('/api/auth/firebase-login', async (req, res) => {
    try {
      const idToken = String(req.body?.idToken || '').trim();
      if (!idToken) {
        res.status(400).json({ error: 'Authentication token is required.' });
        return;
      }
      const fb = await verifyFirebaseIdToken(idToken);
      const db = loadDb();
      const resolved = resolveOrCreateOAuthUser(db, {
        provider: fb.provider,
        providerUid: fb.uid,
        email: fb.email,
        emailVerified: fb.emailVerified,
        fullName: fb.name,
        avatarUrl: fb.picture,
        isPrivateRelay: fb.isPrivateRelay,
      });

      if (!resolved.ok) {
        res.status(resolved.status).json({ error: resolved.error });
        return;
      }

      saveDb(db);
      const profile = resolved.profile;
      const token = signToken({
        sub: profile.id,
        email: profile.email,
        kind: 'user',
        authMethod: fb.provider,
      });
      setSessionCookie(res, req, token);
      res.json({
        session: {
          access_token: token,
          user: {
            id: profile.id,
            email: profile.email,
            user_metadata: { full_name: profile.full_name, avatar_url: profile.avatar_url },
          },
        },
        user: {
          id: profile.id,
          email: profile.email,
          user_metadata: { full_name: profile.full_name, avatar_url: profile.avatar_url },
        },
        profile: sanitizeProfile(profile, false),
      });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Social sign-in failed.' });
    }
  });

  // Direct Server-Side Facebook OAuth 2.0 (when FACEBOOK_APP_ID & FACEBOOK_APP_SECRET are set)
  app.get('/api/auth/oauth/facebook/url', (req, res) => {
    const clientId = process.env['FACEBOOK_APP_ID']?.trim();
    if (!clientId) {
      res.status(501).json({ error: 'Facebook direct OAuth is not configured on the server.' });
      return;
    }
    const { state, nonce } = createOAuthState('facebook');
    const cookieOpts = getSessionCookieOptions(req);
    res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
      ...cookieOpts,
      path: '/auth/callback/facebook',
      maxAge: 10 * 60 * 1000,
    });
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getOAuthRedirectUri('facebook'),
      state,
      scope: 'email,public_profile',
      response_type: 'code',
    });
    res.json({ url: `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params.toString()}` });
  });

  app.get(['/auth/callback/facebook', '/auth/callback/facebook/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = parseCookies(req)[OAUTH_STATE_COOKIE_NAME];
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, { ...getSessionCookieOptions(req), path: '/auth/callback/facebook' });

    if (error || !code || !consumeOAuthState('facebook', state, stateNonce)) {
      res.status(400).type('html').send(
        renderOAuthCallbackHtml({
          success: false,
          provider: 'facebook',
          errorMessage: error || 'Invalid or expired Facebook login state.',
        })
      );
      return;
    }

    try {
      const clientId = process.env['FACEBOOK_APP_ID']?.trim() || '';
      const clientSecret = process.env['FACEBOOK_APP_SECRET']?.trim() || '';
      const tokenUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
      tokenUrl.searchParams.set('client_id', clientId);
      tokenUrl.searchParams.set('client_secret', clientSecret);
      tokenUrl.searchParams.set('redirect_uri', getOAuthRedirectUri('facebook'));
      tokenUrl.searchParams.set('code', code);

      const tokenResp = await fetch(tokenUrl.toString());
      const tokenJson = (await tokenResp.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } };
      if (!tokenResp.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error?.message || 'Facebook token exchange failed.');
      }

      const meUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me`);
      meUrl.searchParams.set('fields', 'id,name,email,picture.type(large)');
      meUrl.searchParams.set('access_token', tokenJson.access_token);
      const meResp = await fetch(meUrl.toString());
      const me = (await meResp.json().catch(() => ({}))) as {
        id?: string;
        name?: string;
        email?: string;
        picture?: { data?: { url?: string } };
      };
      if (!meResp.ok || !me.id || !me.email) {
        throw new Error('Could not retrieve verified Facebook email address.');
      }

      const db = loadDb();
      const resolved = resolveOrCreateOAuthUser(db, {
        provider: 'facebook',
        providerUid: me.id,
        email: me.email,
        emailVerified: true,
        fullName: me.name || null,
        avatarUrl: me.picture?.data?.url || null,
      });
      if (!resolved.ok) throw new Error(resolved.error);
      saveDb(db);

      const token = signToken({
        sub: resolved.profile.id,
        email: resolved.profile.email,
        kind: 'user',
        authMethod: 'facebook',
      });
      setSessionCookie(res, req, token);
      res.type('html').send(renderOAuthCallbackHtml({ success: true, provider: 'facebook' }));
    } catch (err) {
      res.status(500).type('html').send(
        renderOAuthCallbackHtml({
          success: false,
          provider: 'facebook',
          errorMessage: err instanceof Error ? err.message : 'Facebook login failed.',
        })
      );
    }
  });

  // Direct Server-Side Sign in with Apple (when APPLE_CLIENT_ID / TEAM_ID / KEY_ID / PRIVATE_KEY are set)
  app.get('/api/auth/oauth/apple/url', (req, res) => {
    const clientId = process.env['APPLE_CLIENT_ID']?.trim();
    if (!clientId || !buildAppleClientSecretJwt()) {
      res.status(501).json({ error: 'Apple direct OAuth is not configured on the server.' });
      return;
    }
    const { state, nonce } = createOAuthState('apple');
    res.cookie(OAUTH_STATE_COOKIE_NAME, nonce, {
      ...getSessionCookieOptions(req),
      path: '/auth/callback/apple',
      maxAge: 10 * 60 * 1000,
    });
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getOAuthRedirectUri('apple'),
      response_type: 'code',
      response_mode: 'form_post',
      scope: 'name email',
      state,
    });
    res.json({ url: `https://appleid.apple.com/auth/authorize?${params.toString()}` });
  });

  app.all(['/auth/callback/apple', '/auth/callback/apple/'], async (req, res) => {
    const error = String(req.body?.error || req.query['error'] || '').trim() || undefined;
    const code = String(req.body?.code || req.query['code'] || '').trim() || undefined;
    const state = String(req.body?.state || req.query['state'] || '').trim() || undefined;
    const rawUser = typeof req.body?.user === 'string' ? req.body.user : undefined;
    const stateNonce = parseCookies(req)[OAUTH_STATE_COOKIE_NAME];
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, { ...getSessionCookieOptions(req), path: '/auth/callback/apple' });

    if (error || !code || !consumeOAuthState('apple', state, stateNonce)) {
      res.status(400).type('html').send(
        renderOAuthCallbackHtml({
          success: false,
          provider: 'apple',
          errorMessage: error || 'Invalid or expired Apple sign-in state.',
        })
      );
      return;
    }

    try {
      const clientId = process.env['APPLE_CLIENT_ID']?.trim() || '';
      const clientSecret = buildAppleClientSecretJwt();
      if (!clientId || !clientSecret) throw new Error('Apple Sign-In credentials missing on server.');

      const tokenResp = await fetch('https://appleid.apple.com/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: getOAuthRedirectUri('apple'),
        }),
      });
      const tokenJson = (await tokenResp.json().catch(() => ({}))) as { id_token?: string; error?: string };
      if (!tokenResp.ok || !tokenJson.id_token) {
        throw new Error(tokenJson.error || 'Apple token exchange failed.');
      }

      const [headerB64, payloadB64, sigB64] = tokenJson.id_token.split('.');
      if (!headerB64 || !payloadB64 || !sigB64) throw new Error('Malformed Apple identity token.');
      const appleHeader = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as { kid?: string; alg?: string };
      const applePayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        iss?: string;
        aud?: string;
        sub?: string;
        exp?: number;
        email?: string;
        email_verified?: boolean | string;
        is_private_email?: boolean | string;
      };

      const jwksResp = await fetch('https://appleid.apple.com/auth/keys');
      const jwks = (await jwksResp.json()) as { keys?: Array<Record<string, unknown> & { kid?: string }> };
      const jwk = jwks.keys?.find((k) => k.kid === appleHeader.kid);
      if (!jwk) throw new Error('Could not find matching Apple public key.');

      const pubKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${headerB64}.${payloadB64}`);
      const sigOk = verifier.verify(pubKey, Buffer.from(sigB64, 'base64url'));
      if (!sigOk) throw new Error('Apple identity token signature verification failed.');

      const nowSec = Math.floor(Date.now() / 1000);
      if (
        applePayload.iss !== 'https://appleid.apple.com' ||
        applePayload.aud !== clientId ||
        !applePayload.sub ||
        !applePayload.exp ||
        applePayload.exp <= nowSec
      ) {
        throw new Error('Apple token claims mismatch or expired.');
      }

      let fullName: string | null = null;
      if (rawUser) {
        try {
          const parsedUser = JSON.parse(rawUser) as { name?: { firstName?: string; lastName?: string } };
          const combined = [parsedUser.name?.firstName, parsedUser.name?.lastName].filter(Boolean).join(' ').trim();
          if (combined) fullName = combined;
        } catch {
          // ignore optional first-login name parse failure
        }
      }

      const appleEmail = normalizeEmail(applePayload.email || '');
      const emailVerified =
        applePayload.email_verified === true || applePayload.email_verified === 'true';
      const isPrivateRelay =
        applePayload.is_private_email === true ||
        applePayload.is_private_email === 'true' ||
        isApplePrivateRelayEmail(appleEmail);

      const db = loadDb();
      const resolved = resolveOrCreateOAuthUser(db, {
        provider: 'apple',
        providerUid: applePayload.sub,
        email: appleEmail,
        emailVerified,
        fullName,
        avatarUrl: null,
        isPrivateRelay,
      });
      if (!resolved.ok) throw new Error(resolved.error);
      saveDb(db);

      const token = signToken({
        sub: resolved.profile.id,
        email: resolved.profile.email,
        kind: 'user',
        authMethod: 'apple',
      });
      setSessionCookie(res, req, token);
      res.type('html').send(renderOAuthCallbackHtml({ success: true, provider: 'apple' }));
    } catch (err) {
      res.status(500).type('html').send(
        renderOAuthCallbackHtml({
          success: false,
          provider: 'apple',
          errorMessage: err instanceof Error ? err.message : 'Apple Sign-In failed.',
        })
      );
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    res.clearCookie('bkm_session', getSessionCookieOptions(req));
    res.json({ success: true });
  });

  app.post('/api/auth/update-user', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const p = db.profiles.find((x) => x.id === auth.profile.id);
    if (!p) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const password = String(req.body?.password || '');
    if (p.password_hash && !verifyPassword(currentPassword, p.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (auth.tokenKind === 'admin') {
      const pwCheck = validateStrongAdminPassword(password);
      if (!pwCheck.ok) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }
    } else if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    p.password_hash = hashPassword(password);
    if (auth.tokenKind === 'admin') {
      logAdminActivity(db, auth.email, 'Updated administrator password');
    }
    saveDb(db);
    res.json({ user: { id: p.id, email: p.email } });
  });

  app.post('/api/auth/reset-password', (_req, res) => {
    res.status(400).json({
      error: 'Regular accounts use Google, Facebook, or Apple Sign-In. Administrators should use /api/auth/admin/forgot-password.',
    });
  });

  // ─── Edge Function Mirrors ──────────────────────────────────────────────────
  app.post('/api/functions/admin-auth', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const check = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
    const action = String(req.body?.action || '');

    if (action === 'whoami') {
      if (!check.authorized) {
        res.status(403).json({
          authorized: false,
          error: 'Invalid credentials or insufficient permissions.',
        });
        return;
      }
      res.json({ authorized: true, email: auth.email, role: check.role });
      return;
    }

    if (check.role !== 'owner') {
      res.status(403).json({ error: 'Only the website Owner can manage admin accounts.' });
      return;
    }

    if (action === 'list') {
      res.json({
        accounts: [...db.admin_accounts].sort((a, b) => a.created_at.localeCompare(b.created_at)),
      });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid administrator email address.' });
      return;
    }

    if (action === 'add') {
      const role = req.body?.role === 'owner' ? 'owner' : 'admin';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const existingProfile = db.profiles.find(
        (x) => x.email.toLowerCase() === email && x.account_type !== 'user'
      );
      if (!existingProfile?.password_hash && !password) {
        res.status(400).json({ error: 'Set an initial password (minimum 8 characters) for the new admin account.' });
        return;
      }
      if (password) {
        const pwCheck = validateStrongAdminPassword(password);
        if (!pwCheck.ok) {
          res.status(400).json({ error: pwCheck.error });
          return;
        }
      }

      const existing = db.admin_accounts.find((a) => a.email.toLowerCase() === email);
      const now = new Date().toISOString();
      if (existing) {
        existing.role = role;
      } else {
        db.admin_accounts.push({
          email,
          role,
          created_by: auth.profile.id,
          created_at: now,
        });
      }

      if (existingProfile) {
        existingProfile.role = role;
        existingProfile.account_type = 'admin';
        if (password) existingProfile.password_hash = hashPassword(password);
      } else {
        const id = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
        const p: DbProfile = {
          id,
          email,
          full_name: null,
          avatar_url: null,
          role,
          account_type: 'admin',
          status: 'active',
          created_at: now,
          last_login_at: null,
          password_hash: hashPassword(password),
        };
        db.profiles.push(p);
        db.admins.push({ id: crypto.randomUUID(), profile_id: id, role, created_by: auth.profile.id, created_at: now });
      }
      logAdminActivity(db, auth.email, 'Authorized admin account', `${email} (${role})`);
      saveDb(db);
      res.json({ success: true });
      return;
    }

    if (action === 'set_password') {
      const password = String(req.body?.password || '');
      const pwCheck = validateStrongAdminPassword(password);
      if (!pwCheck.ok) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }
      const entry = findAuthorizedAdminEntry(db, email);
      if (!entry) {
        res.status(404).json({ error: 'Authorized admin account not found.' });
        return;
      }
      const now = new Date().toISOString();
      let p = db.profiles.find((x) => x.email.toLowerCase() === email && x.account_type !== 'user');
      if (!p) {
        const id = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
        p = {
          id,
          email,
          full_name: null,
          avatar_url: null,
          role: entry.role,
          account_type: 'admin',
          status: 'active',
          created_at: now,
          last_login_at: null,
          password_hash: hashPassword(password),
        };
        db.profiles.push(p);
        db.admins.push({ id: crypto.randomUUID(), profile_id: id, role: entry.role, created_by: auth.profile.id, created_at: now });
      } else {
        p.account_type = 'admin';
        p.role = entry.role;
        p.password_hash = hashPassword(password);
      }
      logAdminActivity(db, auth.email, 'Updated admin login password', email);
      saveDb(db);
      res.json({ success: true });
      return;
    }

    if (action === 'set_role') {
      const role = req.body?.role === 'owner' ? 'owner' : 'admin';
      const current = db.admin_accounts.find((a) => a.email.toLowerCase() === email);
      if (!current) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      if (current.role === 'owner' && role !== 'owner') {
        const owners = db.admin_accounts.filter((a) => a.role === 'owner').length;
        if (owners <= 1) {
          res.status(400).json({ error: 'Cannot demote the last Owner.' });
          return;
        }
      }
      current.role = role;
      const p = db.profiles.find((x) => x.email.toLowerCase() === email && x.account_type !== 'user');
      if (p) p.role = role;
      logAdminActivity(db, auth.email, 'Changed admin role', `${email} → ${role}`);
      saveDb(db);
      res.json({ success: true });
      return;
    }

    if (action === 'remove') {
      if (email === auth.email) {
        res.status(400).json({ error: 'You cannot remove your own Owner account.' });
        return;
      }
      const idx = db.admin_accounts.findIndex((a) => a.email.toLowerCase() === email);
      if (idx === -1) {
        res.status(404).json({ error: 'Account is not authorized.' });
        return;
      }
      if (db.admin_accounts[idx].role === 'owner') {
        const owners = db.admin_accounts.filter((a) => a.role === 'owner').length;
        if (owners <= 1) {
          res.status(400).json({ error: 'Cannot remove the last Owner.' });
          return;
        }
      }
      db.admin_accounts.splice(idx, 1);
      const p = db.profiles.find((x) => x.email.toLowerCase() === email && x.account_type !== 'user');
      if (p) {
        p.role = 'user';
        p.account_type = 'user';
      }
      db.admins = db.admins.filter((a) => a.profile_id !== p?.id);
      logAdminActivity(db, auth.email, 'Removed admin account', email);
      saveDb(db);
      res.json({ success: true });
      return;
    }

    res.status(400).json({ error: 'Unknown action' });
  });

  app.post('/api/functions/create-admin', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const check = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
    if (!check.authorized) {
      res.status(403).json({ error: 'Only administrators can create new admin accounts.' });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    const fullName = req.body?.fullName ? String(req.body.fullName).trim().slice(0, 120) : null;
    const role: 'admin' | 'owner' = req.body?.role === 'owner' && check.role === 'owner' ? 'owner' : 'admin';
    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }
    const pwCheck = validateStrongAdminPassword(password);
    if (!pwCheck.ok) {
      res.status(400).json({ error: pwCheck.error });
      return;
    }
    if (db.profiles.some((p) => p.email.toLowerCase() === email && p.account_type !== 'user')) {
      res.status(409).json({ error: 'An admin account with this email already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const profile: DbProfile = {
      id,
      email,
      full_name: fullName,
      avatar_url: null,
      role,
      account_type: 'admin',
      status: 'active',
      created_at: now,
      last_login_at: null,
      password_hash: hashPassword(password),
    };
    db.profiles.push(profile);
    db.admins.push({ id: crypto.randomUUID(), profile_id: id, role, created_by: auth.profile.id, created_at: now });
    if (!db.admin_accounts.some((a) => a.email.toLowerCase() === email)) {
      db.admin_accounts.push({ email, role, created_by: auth.profile.id, created_at: now });
    }
    logAdminActivity(db, auth.email, 'Created admin account', `${email} (${role})`);
    saveDb(db);
    res.json({ success: true, message: 'Admin account created successfully.' });
  });

  app.post('/api/functions/chat-ai', async (req, res) => {
    try {
      const db = loadDb();
      const action = String(req.body?.action || '');

      if (action === 'save_key') {
        const auth = getAuthUser(req);
        if (!auth) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
        }
        const check = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
        if (!check.authorized) {
          res.status(403).json({ error: 'Only administrators can change chatbot settings.' });
          return;
        }
        const key = String(req.body?.key || '').trim();
        if (!key || key.length > 200) {
          res.status(400).json({ error: 'Provide a valid API key.' });
          return;
        }
        db.chatbot_settings[0].ai_credential = key;
        db.chatbot_settings[0].updated_at = new Date().toISOString();
        logAdminActivity(db, auth.email, 'Updated chatbot AI API key');
        saveDb(db);
        res.json({ success: true });
        return;
      }

      if (action === 'status') {
        const settingsRow = db.chatbot_settings[0];
        const hasAdminKey = Boolean(settingsRow?.ai_credential?.trim());
        const hasEnvKey = Boolean(process.env.GEMINI_API_KEY?.trim());
        const candidates = buildCandidateApiKeys(settingsRow?.ai_credential, process.env.GEMINI_API_KEY);
        const usage = getGeminiUsageSnapshot();
        const source =
          hasAdminKey && hasEnvKey
            ? 'both'
            : hasEnvKey
              ? 'aistudio_env'
              : hasAdminKey
                ? 'admin_key'
                : 'none';
        const connected = candidates.length > 0;
        const sourceLabelBn =
          source === 'both'
            ? 'Google AI Studio API + অ্যাডমিন কী সংযুক্ত'
            : source === 'aistudio_env'
              ? 'Google AI Studio API (সার্ভার) সংযুক্ত'
              : source === 'admin_key'
                ? 'Google AI Studio (অ্যাডমিন কী) সংযুক্ত'
                : 'Google AI Studio API সংযুক্ত নয় (অফলাইন মোড)';

        res.json({
          connected,
          enabled: Boolean(settingsRow?.enabled),
          source,
          sourceLabelBn,
          primaryModel: FAST_CHAT_MODEL,
          fallbackModel: GEMINI_MODEL,
          lastVerifiedAt: usage.lastVerifiedAt,
          lastLatencyMs: usage.lastLatencyMs,
          lastModelUsed: usage.lastModelUsed,
          lastStatusOk: usage.lastStatusOk,
          lastError: usage.lastError,
        });
        return;
      }

      if (action === 'test_connection') {
        const auth = getAuthUser(req);
        if (!auth) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
        }
        const check = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
        if (!check.authorized) {
          res.status(403).json({ error: 'Only administrators can test the AI connection.' });
          return;
        }
        const settingsRow = db.chatbot_settings[0];
        const candidates = buildCandidateApiKeys(settingsRow?.ai_credential, process.env.GEMINI_API_KEY);
        const testRes = await testGoogleAiStudioConnection(candidates);
        res.json(testRes);
        return;
      }

      if (action === 'ask') {
        const requestStartedAt = Date.now();
        const settingsRow = db.chatbot_settings[0];
        if (!settingsRow?.enabled) {
          res.status(503).json({ error: 'দুঃখিত, এই মুহূর্তে AI চ্যাটবট সাময়িকভাবে বন্ধ রয়েছে।' });
          return;
        }
        const question = String(req.body?.question || '').slice(0, 2000).trim();
        if (!question) {
          res.status(400).json({ error: 'অনুগ্রহ করে আপনার প্রশ্নটি লিখুন।' });
          return;
        }
        const sessionId = String(req.body?.sessionId || '').slice(0, 64) || 'anon';
        const clientIp = (req.ip || req.socket.remoteAddress || 'local').slice(0, 64);
        const history = normalizeChatHistory(req.body?.history, 20);
        const intent = classifyChatIntent(question, history);

        const cfg = db.site_config[0]?.config;
        const faqs = db.faq_entries.filter((f) => f.active).slice(0, 50);
        const kb = db.chatbot_knowledge.filter((k) => k.active).slice(0, 100);
        const fallback =
          settingsRow.fallback_message ||
          'দুঃখিত, এই তথ্যটি বর্তমানে আমাদের কাছে উপলব্ধ নেই। সঠিক তথ্যের জন্য অনুগ্রহ করে মন্দিরের প্রশাসনের সঙ্গে যোগাযোগ করুন।';
        const contactInfo = {
          email: settingsRow.contact_email || cfg?.email || '',
          phone: settingsRow.contact_phone || cfg?.phone || '',
        };

        const todayDay = computePanjikaDay(getCurrentIstYmd(), db.temple_special_hours);
        const todayPanjikaSummary = `${todayDay.bengaliDateFull}, ${todayDay.weekdayBn}, ${todayDay.pakshaBn}, তিথি: ${todayDay.tithi.name} (${todayDay.tithi.endTimeIst}), নক্ষত্র: ${todayDay.nakshatra.name} (${todayDay.nakshatra.endTimeIst}), সূর্যোদয় ${todayDay.sunriseIst}, সূর্যাস্ত ${todayDay.sunsetIst}${
          todayDay.festivals.length ? `, উৎসব/বিশেষ তিথি: ${todayDay.festivals.map((f) => f.title).join(', ')}` : ''
        }`;

        db.chat_messages.unshift({
          id: crypto.randomUUID(),
          session_id: sessionId,
          role: 'visitor',
          content: question,
          has_image: false,
          created_at: new Date().toISOString(),
        });

        const candidateKeys = buildCandidateApiKeys(settingsRow.ai_credential, process.env.GEMINI_API_KEY);
        const aiConnected = candidateKeys.length > 0;

        // Fast-path & offline path for deterministic greeting/casual or verified temple FAQ without burning Gemini quota when absent
        const offlineMatched = matchVerifiedTempleKnowledge({
          question,
          config: cfg,
          faqs,
          knowledge: kb,
          contactEmail: contactInfo.email,
          contactPhone: contactInfo.phone,
          botName: settingsRow.bot_name || 'HELPER OF BURUKALIMATA',
          todayPanjikaSummary,
        });

        // For pure short greetings/casual messages, return a warm Bengali conversational reply immediately
        if ((intent === 'greeting' || intent === 'casual') && offlineMatched && settingsRow.language !== 'en' && settingsRow.language !== 'hi') {
          db.chat_messages.unshift({
            id: crypto.randomUUID(),
            session_id: sessionId,
            role: 'bot',
            content: offlineMatched,
            has_image: false,
            created_at: new Date().toISOString(),
          });
          if (db.chat_messages.length > 500) db.chat_messages.length = 500;
          saveDb(db);
          res.json({
            reply: offlineMatched,
            fallback: false,
            intent,
            contact: contactInfo,
            aiConnected,
            provider: 'fast_local',
            model: null,
            latencyMs: Date.now() - requestStartedAt,
          });
          return;
        }

        if (!aiConnected) {
          if (intent === 'general_knowledge') {
            const noAiMsg =
              'দুঃখিত, সাধারণ জ্ঞান ও বিস্তৃত প্রশ্নের উত্তর দিতে অ্যাডমিন প্যানেলে Google AI Studio (Gemini) API সংযুক্ত করা প্রয়োজন। তবে মন্দিরের সময়সূচি, পঞ্জিকা বা পূজা সংক্রান্ত যেকোনো প্রশ্ন আমাকে করতে পারেন!';
            db.chat_messages.unshift({
              id: crypto.randomUUID(),
              session_id: sessionId,
              role: 'bot',
              content: noAiMsg,
              has_image: false,
              created_at: new Date().toISOString(),
            });
            if (db.chat_messages.length > 500) db.chat_messages.length = 500;
            saveDb(db);
            res.json({
              reply: noAiMsg,
              fallback: true,
              intent,
              contact: contactInfo,
              aiConnected: false,
              provider: 'offline_fallback',
              model: null,
              latencyMs: Date.now() - requestStartedAt,
            });
            return;
          }
          const finalReply = offlineMatched || fallback;
          const isFallback = !offlineMatched;
          db.chat_messages.unshift({
            id: crypto.randomUUID(),
            session_id: sessionId,
            role: 'bot',
            content: finalReply,
            has_image: false,
            created_at: new Date().toISOString(),
          });
          if (db.chat_messages.length > 500) db.chat_messages.length = 500;
          saveDb(db);
          res.json({
            reply: finalReply,
            fallback: isFallback,
            intent,
            contact: contactInfo,
            aiConnected: false,
            provider: 'offline_fallback',
            model: null,
            latencyMs: Date.now() - requestStartedAt,
          });
          return;
        }

        // Per-session & IP rate-limit protection BEFORE calling Gemini
        const throttleKey = `chat:${sessionId}:${clientIp}`;
        const throttle = checkAndRecordThrottle(throttleKey, {
          windowMs: 20_000,
          maxRequests: 8,
          minSpacingMs: 500,
        });
        if (!throttle.allowed) {
          saveDb(db);
          res.status(429).json({
            error: 'দুঃখিত, খুব দ্রুত একাধিক বার্তা পাঠানো হয়েছে। অনুগ্রহ করে কয়েক সেকেন্ড অপেক্ষা করে আবার চেষ্টা করুন।',
            retryAfterMs: throttle.retryAfterMs,
            intent,
            contact: contactInfo,
          });
          return;
        }

        const systemInstruction = buildChatbotSystemInstruction({
          botName: settingsRow.bot_name || 'HELPER OF BURUKALIMATA',
          language: settingsRow.language || 'bn',
          intent,
          config: cfg,
          templeHours: db.temple_hours,
          specialHours: db.temple_special_hours,
          faqs,
          knowledge: kb,
          todayPanjikaSummary,
        });

        const dedupeKey = `ask:${sessionId}:${intent}:${question.toLowerCase()}`;
        let reply = '';
        let modelUsed: string | null = null;
        let providerUsed: 'google_ai_studio' | 'offline_fallback' = 'google_ai_studio';
        let aiError: unknown = null;

        try {
          const aiRes = await dedupeInFlight(dedupeKey, () =>
            generateFastChatReply({
              apiKeys: candidateKeys,
              history,
              systemInstruction,
              question,
              totalDeadlineMs: 45_000,
            })
          );
          reply = aiRes.text;
          modelUsed = aiRes.model;
          providerUsed = 'google_ai_studio';
        } catch (err) {
          aiError = err;
          reply = '';
        }

        if (!reply && aiError) {
          const mapped = mapAiErrorMessage(aiError);
          if ((intent === 'temple' || intent === 'website') && offlineMatched && mapped.status !== 429) {
            reply = offlineMatched;
            providerUsed = 'offline_fallback';
            modelUsed = null;
          } else if (mapped.status === 429) {
            saveDb(db);
            res.status(429).json({
              error: mapped.message,
              intent,
              contact: contactInfo,
              aiConnected,
            });
            return;
          } else {
            saveDb(db);
            res.status(mapped.status).json({
              error: mapped.message,
              intent,
              contact: contactInfo,
              aiConnected,
            });
            return;
          }
        }

        if (!reply) {
          reply = offlineMatched || fallback;
          providerUsed = 'offline_fallback';
          modelUsed = null;
        }

        const isFallback = reply.includes(fallback.slice(0, 30));
        db.chat_messages.unshift({
          id: crypto.randomUUID(),
          session_id: sessionId,
          role: 'bot',
          content: reply,
          has_image: false,
          created_at: new Date().toISOString(),
        });
        if (db.chat_messages.length > 500) db.chat_messages.length = 500;
        saveDb(db);

        res.json({
          reply,
          fallback: isFallback,
          intent,
          contact: contactInfo,
          aiConnected,
          provider: providerUsed,
          model: modelUsed,
          latencyMs: Date.now() - requestStartedAt,
        });
        return;
      }

      res.status(400).json({ error: 'Unknown action' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Internal server error' });
    }
  });

  // ─── Admin-Only Global Background Music (BGM) APIs ──────────────────────────
  function getEffectiveBgmConfig(db: DbState) {
    const base = JSON.parse(JSON.stringify(DEFAULT_CONFIG.bgm!));
    const current = db.site_config[0]?.config?.bgm;
    if (current) {
      if (typeof current.enabled === 'boolean') base.enabled = current.enabled;
      if (current.playbackState === 'playing' || current.playbackState === 'paused') base.playbackState = current.playbackState;
      if (typeof current.muted === 'boolean') base.muted = current.muted;
      if (typeof current.loop === 'boolean') base.loop = current.loop;
      if (typeof current.autoPlay === 'boolean') base.autoPlay = current.autoPlay;
      if (typeof current.volume === 'number') base.volume = Math.max(0, Math.min(1, current.volume));
      if (current.activeTrackId) base.activeTrackId = current.activeTrackId;
      if (current.title) base.title = current.title;
      if (current.url) base.url = current.url;
      if (Array.isArray(current.tracks) && current.tracks.length > 0) base.tracks = current.tracks;
    }
    return base;
  }

  app.get('/api/bgm/state', (_req, res) => {
    const db = loadDb();
    res.json({ bgm: getEffectiveBgmConfig(db) });
  });

  app.get('/api/bgm/custom', (_req, res) => {
    const db = loadDb();
    const list = db.custom_bgm.map(({ data_base64: _b64, ...meta }) => ({
      ...meta,
      url: `/api/bgm/file/${meta.id}`,
    }));
    res.json({ tracks: list });
  });

  app.get('/api/bgm/file/:id', (req, res) => {
    const db = loadDb();
    const rec = db.custom_bgm.find((c) => c.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Audio track not found' });
      return;
    }
    const buf = Buffer.from(rec.data_base64, 'base64');
    res.setHeader('Content-Type', rec.mime_type || 'audio/mpeg');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  });

  app.post('/api/bgm/control', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const check = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
    if (!check.authorized) {
      res.status(403).json({ error: 'Only administrators can control website background music.' });
      return;
    }

    const bgm = getEffectiveBgmConfig(db);
    const body = req.body || {};

    if (typeof body.enabled === 'boolean') bgm.enabled = body.enabled;
    if (body.playbackState === 'playing' || body.playbackState === 'paused') {
      bgm.playbackState = body.playbackState;
    }
    if (typeof body.muted === 'boolean') bgm.muted = body.muted;
    if (typeof body.loop === 'boolean') bgm.loop = body.loop;
    if (typeof body.autoPlay === 'boolean') bgm.autoPlay = body.autoPlay;
    if (typeof body.volume === 'number' && Number.isFinite(body.volume)) {
      bgm.volume = Math.max(0, Math.min(1, body.volume));
    }

    if (Array.isArray(body.tracks) && body.tracks.length > 0) {
      bgm.tracks = body.tracks
        .filter((t: unknown): t is { id: string; title: string; url: string; source?: 'preset' | 'custom' | 'url'; mimeType?: string } => {
          const item = t as Record<string, unknown>;
          return Boolean(item && typeof item.id === 'string' && typeof item.url === 'string' && safeAudioUrl(item.url));
        })
        .map((t: { id: string; title: string; url: string; source?: 'preset' | 'custom' | 'url'; mimeType?: string }) => ({
          id: t.id,
          title: String(t.title || 'Temple BGM').slice(0, 120),
          url: safeAudioUrl(t.url),
          source: t.source || 'url',
          mimeType: t.mimeType,
        }));
    }

    if (typeof body.activeTrackId === 'string' && body.activeTrackId.trim()) {
      const found = bgm.tracks.find((t: { id: string }) => t.id === body.activeTrackId);
      if (found) {
        bgm.activeTrackId = found.id;
        bgm.title = found.title;
        bgm.url = found.url;
      }
    }
    if (typeof body.title === 'string' && body.title.trim()) {
      bgm.title = body.title.trim().slice(0, 120);
    }
    if (typeof body.url === 'string' && safeAudioUrl(body.url)) {
      bgm.url = safeAudioUrl(body.url);
    }

    if (!db.site_config[0]) {
      db.site_config.push({ id: 1, config: { ...DEFAULT_CONFIG, bgm } });
    } else {
      db.site_config[0].config = { ...db.site_config[0].config, bgm };
    }

    logAdminActivity(db, auth.email, 'Updated Global BGM', `${bgm.title} (${bgm.enabled ? bgm.playbackState : 'disabled'}, ${Math.round(bgm.volume * 100)}%)`);
    saveDb(db);
    broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    res.json({ success: true, bgm });
  });

  app.post('/api/bgm/upload', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Only administrators can upload BGM files.' });
      return;
    }

    const title = String(req.body?.title || '').trim().slice(0, 120);
    const fileName = String(req.body?.fileName || 'custom-bgm.mp3').trim().slice(0, 140);
    const mimeType = String(req.body?.mimeType || 'audio/mpeg').trim();
    const dataUrl = String(req.body?.dataBase64 || '').trim();
    const activateNow = Boolean(req.body?.activateNow);

    const allowedMimes = new Set(['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/webm']);
    const normalizedMime = mimeType.split(';')[0].toLowerCase();
    if (!allowedMimes.has(normalizedMime)) {
      res.status(400).json({ error: 'Unsupported audio format. Please upload MP3, WAV, OGG, or M4A audio.' });
      return;
    }

    const b64 = dataUrl.includes('base64,') ? dataUrl.split('base64,')[1] : dataUrl;
    if (!b64) {
      res.status(400).json({ error: 'Audio data is missing.' });
      return;
    }
    const buf = Buffer.from(b64, 'base64');
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'Audio file must be smaller than 8 MB.' });
      return;
    }

    const now = new Date().toISOString();
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const trackTitle = title || fileName.replace(/\.[^.]+$/, '') || 'Custom Temple Audio';

    db.custom_bgm.unshift({
      id,
      title: trackTitle,
      mime_type: normalizedMime,
      file_name: fileName,
      size_bytes: buf.length,
      data_base64: b64,
      uploaded_by: auth.email,
      created_at: now,
      updated_at: now,
    });

    const bgm = getEffectiveBgmConfig(db);
    const trackUrl = `/api/bgm/file/${id}`;
    bgm.tracks.push({ id, title: trackTitle, url: trackUrl, source: 'custom', mimeType: normalizedMime });
    if (activateNow) {
      bgm.activeTrackId = id;
      bgm.title = trackTitle;
      bgm.url = trackUrl;
    }
    db.site_config[0].config = { ...db.site_config[0].config, bgm };

    logAdminActivity(db, auth.email, 'Uploaded BGM track', `${trackTitle} (${Math.round(buf.length / 1024)} KB)`);
    saveDb(db);
    broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    res.json({ success: true, track: { id, title: trackTitle, url: trackUrl, source: 'custom', mimeType: normalizedMime }, bgm });
  });

  app.post('/api/bgm/replace/:id', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Only administrators can replace BGM tracks.' });
      return;
    }

    const trackId = req.params.id;
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const fileName = String(req.body?.fileName || 'replaced-bgm.mp3').trim().slice(0, 140);
    const mimeType = String(req.body?.mimeType || 'audio/mpeg').trim().split(';')[0].toLowerCase();
    const dataUrl = String(req.body?.dataBase64 || '').trim();
    const b64 = dataUrl.includes('base64,') ? dataUrl.split('base64,')[1] : dataUrl;
    if (!b64) {
      res.status(400).json({ error: 'Audio data is missing.' });
      return;
    }
    const buf = Buffer.from(b64, 'base64');
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'Audio file must be smaller than 8 MB.' });
      return;
    }

    const now = new Date().toISOString();
    const bgm = getEffectiveBgmConfig(db);
    const existingCustom = db.custom_bgm.find((c) => c.id === trackId);
    const existingTrack = bgm.tracks.find((t: { id: string }) => t.id === trackId);

    const newTitle = title || existingTrack?.title || fileName.replace(/\.[^.]+$/, '');
    const customId = existingCustom ? existingCustom.id : `custom-${trackId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const newUrl = `/api/bgm/file/${customId}`;

    if (existingCustom) {
      existingCustom.title = newTitle;
      existingCustom.mime_type = mimeType;
      existingCustom.file_name = fileName;
      existingCustom.size_bytes = buf.length;
      existingCustom.data_base64 = b64;
      existingCustom.updated_at = now;
    } else {
      db.custom_bgm.unshift({
        id: customId,
        title: newTitle,
        mime_type: mimeType,
        file_name: fileName,
        size_bytes: buf.length,
        data_base64: b64,
        uploaded_by: auth.email,
        created_at: now,
        updated_at: now,
      });
    }

    bgm.tracks = bgm.tracks.map((t: { id: string; title: string; url: string; source?: string; mimeType?: string }) =>
      t.id === trackId ? { ...t, title: newTitle, url: newUrl, mimeType } : t
    );
    if (bgm.activeTrackId === trackId) {
      bgm.title = newTitle;
      bgm.url = newUrl;
    }
    db.site_config[0].config = { ...db.site_config[0].config, bgm };

    logAdminActivity(db, auth.email, 'Replaced BGM track', newTitle);
    saveDb(db);
    broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    res.json({ success: true, bgm });
  });

  app.delete('/api/bgm/file/:id', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Only administrators can delete BGM tracks.' });
      return;
    }

    const trackId = req.params.id;
    const bgm = getEffectiveBgmConfig(db);
    if (bgm.tracks.length <= 1) {
      res.status(400).json({ error: 'At least one BGM track must remain available.' });
      return;
    }

    const idx = db.custom_bgm.findIndex((c) => c.id === trackId);
    if (idx >= 0) db.custom_bgm.splice(idx, 1);

    bgm.tracks = bgm.tracks.filter((t: { id: string }) => t.id !== trackId);
    if (bgm.activeTrackId === trackId && bgm.tracks[0]) {
      bgm.activeTrackId = bgm.tracks[0].id;
      bgm.title = bgm.tracks[0].title;
      bgm.url = bgm.tracks[0].url;
    }
    db.site_config[0].config = { ...db.site_config[0].config, bgm };

    logAdminActivity(db, auth.email, 'Deleted BGM track', trackId);
    saveDb(db);
    broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    res.json({ success: true, bgm });
  });

  // ─── Smart Bangla Panjika & Astronomical Calendar APIs (IST) ─────────────────
  app.get('/api/panjika/today', (_req, res) => {
    const db = loadDb();
    const ymd = getCurrentIstYmd();
    const day = computePanjikaDay(ymd, db.temple_special_hours);
    res.json({ day });
  });

  app.get('/api/panjika/day', (req, res) => {
    const dateStr = String(req.query.date || getCurrentIstYmd()).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      res.status(400).json({ error: 'Invalid date parameter. Expected YYYY-MM-DD.' });
      return;
    }
    const db = loadDb();
    const day = computePanjikaDay(dateStr, db.temple_special_hours);
    res.json({ day });
  });

  app.get('/api/panjika/month', (req, res) => {
    const today = getCurrentIstYmd();
    const year = Number(req.query.year || today.slice(0, 4));
    const month = Number(req.query.month || today.slice(5, 7));
    if (!Number.isInteger(year) || year < 1900 || year > 2150 || !Number.isInteger(month) || month < 1 || month > 12) {
      res.status(400).json({ error: 'Invalid year or month parameter.' });
      return;
    }
    const db = loadDb();
    const days = getMonthDays(year, month, db.temple_special_hours);
    res.json({ year, month, days });
  });

  app.get('/api/panjika/year', (req, res) => {
    const today = getCurrentIstYmd();
    const year = Number(req.query.year || today.slice(0, 4));
    if (!Number.isInteger(year) || year < 1900 || year > 2150) {
      res.status(400).json({ error: 'Invalid year parameter.' });
      return;
    }
    const db = loadDb();
    const months = getYearSummary(year, db.temple_special_hours);
    res.json({ year, months });
  });

  app.get('/api/panjika/upcoming', (req, res) => {
    const today = getCurrentIstYmd();
    const daysAhead = Math.min(366, Math.max(1, Number(req.query.days || 180) || 180));
    const db = loadDb();
    const events = getUpcomingEvents(today, daysAhead, db.temple_special_hours);
    res.json({ fromDate: today, daysAhead, events });
  });

  // ─── AI-Powered Hindu Festival & Puja Calendar Automation APIs ──────────────
  app.get('/api/festivals/upcoming', (_req, res) => {
    const db = loadDb();
    const settings = db.festival_settings || { ...DEFAULT_FESTIVAL_SETTINGS };
    const snapshot = buildAutomatedFestivalCalendar({
      settings,
      overrides: db.festival_overrides || [],
      specialHours: db.temple_special_hours,
      lastVerifiedSnapshot: db.festival_snapshot,
    });
    if (snapshot.verified && !snapshot.fallbackUsed) {
      db.festival_snapshot = snapshot;
    }
    res.json({
      settings,
      overrides: db.festival_overrides || [],
      calendar: snapshot,
    });
  });

  app.post('/api/festivals/settings', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const body = req.body || {};
    const next = { ...(db.festival_settings || DEFAULT_FESTIVAL_SETTINGS) };
    if (typeof body.autoUpdateEnabled === 'boolean') next.autoUpdateEnabled = body.autoUpdateEnabled;
    if (typeof body.bannerVisible === 'boolean') next.bannerVisible = body.bannerVisible;
    if (typeof body.aiEnrichmentEnabled === 'boolean') next.aiEnrichmentEnabled = body.aiEnrichmentEnabled;
    if (typeof body.customAnnouncement === 'string') {
      next.customAnnouncement = body.customAnnouncement.trim().slice(0, 500);
    }
    if (typeof body.specialAnnouncement === 'string') {
      next.specialAnnouncement = body.specialAnnouncement.trim().slice(0, 1000);
    }
    db.festival_settings = next;
    const calendar = buildAutomatedFestivalCalendar({
      settings: next,
      overrides: db.festival_overrides || [],
      specialHours: db.temple_special_hours,
      lastVerifiedSnapshot: db.festival_snapshot,
    });
    if (calendar.verified && !calendar.fallbackUsed) {
      db.festival_snapshot = calendar;
    }
    logAdminActivity(
      db,
      auth.email,
      'Updated Hindu festival automation settings',
      `Auto: ${next.autoUpdateEnabled ? 'ON' : 'OFF'}, Banner: ${next.bannerVisible ? 'Visible' : 'Hidden'}`
    );
    saveDb(db);
    broadcastRealtime('festival_settings', 'UPDATE', { settings: next, calendar });
    res.json({ success: true, settings: next, calendar });
  });

  app.post('/api/festivals/override', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const body = req.body || {};
    const date = String(body.date || '').trim();
    const titleBn = String(body.titleBn || '').trim().slice(0, 160);
    const titleEn = String(body.titleEn || titleBn).trim().slice(0, 160);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !titleBn) {
      res.status(400).json({ error: 'Provide a valid YYYY-MM-DD date and Bengali/English festival title.' });
      return;
    }
    const allowedCats = new Set(['temple_puja', 'festival', 'amavasya', 'purnima', 'brata', 'sankranti']);
    const category = allowedCats.has(String(body.category))
      ? (String(body.category) as FestivalCategory)
      : 'temple_puja';
    const rawKey = String(body.festivalKey || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const festivalKey = rawKey || `custom_${date.replace(/-/g, '_')}`;
    const now = new Date().toISOString();
    const id = String(body.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '') || createManualOverrideId(festivalKey, date);

    const existingIdx = (db.festival_overrides || []).findIndex((o) => o.id === id);
    const record = {
      id,
      festivalKey,
      titleBn,
      titleEn,
      date,
      pujaTimeIst: String(body.pujaTimeIst || '06:30 PM').trim().slice(0, 32),
      tithiBn: String(body.tithiBn || '').trim().slice(0, 120),
      pakshaBn: String(body.pakshaBn || '').trim().slice(0, 60),
      category,
      customMessage: String(body.customMessage || '').trim().slice(0, 600),
      isManualOverride: true,
      locked: body.locked !== false,
      visible: body.visible !== false,
      createdBy: existingIdx >= 0 ? db.festival_overrides[existingIdx].createdBy : auth.email,
      createdAt: existingIdx >= 0 ? db.festival_overrides[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (!Array.isArray(db.festival_overrides)) db.festival_overrides = [];
    if (existingIdx >= 0) {
      db.festival_overrides[existingIdx] = record;
    } else {
      db.festival_overrides.unshift(record);
    }

    const calendar = buildAutomatedFestivalCalendar({
      settings: db.festival_settings || DEFAULT_FESTIVAL_SETTINGS,
      overrides: db.festival_overrides,
      specialHours: db.temple_special_hours,
      lastVerifiedSnapshot: db.festival_snapshot,
    });
    db.festival_snapshot = calendar;
    logAdminActivity(db, auth.email, 'Saved manual festival/puja override', `${titleEn} (${date})`);
    saveDb(db);
    broadcastRealtime('festival_overrides', 'UPDATE', { override: record, calendar });
    res.json({ success: true, override: record, overrides: db.festival_overrides, calendar });
  });

  app.delete('/api/festivals/override/:id', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const id = req.params.id;
    const before = (db.festival_overrides || []).length;
    db.festival_overrides = (db.festival_overrides || []).filter((o) => o.id !== id);
    if (db.festival_overrides.length === before) {
      res.status(404).json({ error: 'Festival override not found.' });
      return;
    }
    const calendar = buildAutomatedFestivalCalendar({
      settings: db.festival_settings || DEFAULT_FESTIVAL_SETTINGS,
      overrides: db.festival_overrides,
      specialHours: db.temple_special_hours,
      lastVerifiedSnapshot: db.festival_snapshot,
    });
    db.festival_snapshot = calendar;
    logAdminActivity(db, auth.email, 'Deleted manual festival override', id);
    saveDb(db);
    broadcastRealtime('festival_overrides', 'DELETE', { calendar });
    res.json({ success: true, overrides: db.festival_overrides, calendar });
  });

  app.post('/api/festivals/sync', async (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const apiKey = (db.chatbot_settings[0]?.ai_credential || process.env.GEMINI_API_KEY || '').trim();
    const settings = db.festival_settings || { ...DEFAULT_FESTIVAL_SETTINGS };
    const { snapshot, aiNote } = await runAiFestivalVerification({
      apiKey,
      settings,
      overrides: db.festival_overrides || [],
      specialHours: db.temple_special_hours,
      lastVerifiedSnapshot: db.festival_snapshot,
    });
    settings.lastSyncedAt = new Date().toISOString();
    settings.lastSyncSource = snapshot.source;
    db.festival_settings = settings;
    if (snapshot.verified && !snapshot.fallbackUsed) {
      db.festival_snapshot = snapshot;
    }
    logAdminActivity(db, auth.email, 'AI verified & synced Hindu festival calendar', snapshot.source);
    saveDb(db);
    broadcastRealtime('festival_settings', 'UPDATE', { settings, calendar: snapshot });
    res.json({ success: true, settings, calendar: snapshot, aiNote });
  });

  // ─── Online Donation System APIs (Public Config / UTR Submit + Admin Dashboard) ───
  app.get('/api/donations/config', (_req, res) => {
    const db = loadDb();
    const settings = db.donation_settings || { ...DEFAULT_DONATION_SETTINGS };
    const donations = Array.isArray(db.donations) ? db.donations : [];
    res.json({ config: sanitizePublicDonationConfig(settings, donations) });
  });

  app.post('/api/donations/submit-utr', (req, res) => {
    const db = loadDb();
    const settings = db.donation_settings || { ...DEFAULT_DONATION_SETTINGS };
    if (settings.enabled === false) {
      res.status(503).json({
        error: 'অনলাইন অনুদান গ্রহণ সাময়িকভাবে বন্ধ রাখা হয়েছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।',
      });
      return;
    }

    const amountCheck = validateDonationAmount(req.body?.amount);
    if (!amountCheck.ok) {
      res.status(400).json({ error: amountCheck.error });
      return;
    }

    const utrCheck = normalizeAndValidateUtr(req.body?.utr);
    if (!utrCheck.ok) {
      res.status(400).json({ error: utrCheck.error });
      return;
    }

    if (!Array.isArray(db.donations)) db.donations = [];
    if (isDuplicateActiveUtr(db.donations, utrCheck.utr)) {
      res.status(409).json({
        error: 'এই UTR / Transaction ID ইতিমধ্যেই জমা দেওয়া হয়েছে। অনুগ্রহ করে সঠিক নতুন Transaction ID দিন অথবা স্টেটাস যাচাই করুন।',
      });
      return;
    }

    const allowedApps = new Set<PaymentApp>(['gpay', 'phonepe', 'paytm', 'bhim', 'upi_qr', 'other']);
    const rawApp = String(req.body?.paymentApp || 'upi_qr').trim() as PaymentApp;
    const paymentApp: PaymentApp = allowedApps.has(rawApp) ? rawApp : 'upi_qr';

    const donorName = String(req.body?.donorName || '').trim().slice(0, 80) || 'ভক্ত (Devotee)';
    const donorPhone = String(req.body?.donorPhone || '').trim().slice(0, 24);
    const donorEmail = String(req.body?.donorEmail || '').trim().slice(0, 120);
    const donorNote = String(req.body?.donorNote || '').trim().slice(0, 240);

    const rawRef = String(req.body?.referenceCode || '').trim().toUpperCase();
    const referenceCode = /^BKM-[0-9]{8}-[A-Z0-9]{4,10}$/.test(rawRef)
      ? rawRef
      : generateDonationReferenceCode(new Date(), crypto.randomBytes(3).toString('hex').toUpperCase());

    const now = new Date().toISOString();
    const record: DonationRecord = {
      id: `don_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      referenceCode,
      donorName,
      donorPhone,
      donorEmail,
      amount: amountCheck.amount,
      utr: utrCheck.utr,
      paymentApp,
      donorNote,
      status: 'pending',
      adminNote: '',
      rejectionReason: '',
      verifiedBy: null,
      verifiedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    db.donations.unshift(record);
    db.admin_notifications.unshift({
      id: crypto.randomUUID(),
      type: 'donation_submitted',
      message: `New ₹${record.amount.toFixed(2)} UPI donation awaiting verification (Ref: ${record.referenceCode}, UTR: ${record.utr})`,
      actor_id: null,
      target_id: record.id,
      read: false,
      created_at: now,
    });
    if (db.admin_notifications.length > 200) db.admin_notifications.length = 200;

    saveDb(db);
    broadcastRealtime('donation_settings', 'UPDATE', sanitizePublicDonationConfig(settings, db.donations));
    broadcastRealtime('donations', 'INSERT', { id: record.id, status: 'pending' });

    res.status(201).json({
      success: true,
      donation: {
        id: record.id,
        referenceCode: record.referenceCode,
        amount: record.amount,
        utr: record.utr,
        paymentApp: record.paymentApp,
        status: record.status,
        createdAt: record.createdAt,
      },
      message: 'আপনার UTR / Transaction ID জমা হয়েছে। মন্দির প্রশাসক যাচাই করার পর অনুদানটি নিশ্চিত করা হবে।',
    });
  });

  app.post('/api/donations/check-status', (req, res) => {
    const db = loadDb();
    const ref = String(req.body?.referenceCode || '').trim().toUpperCase();
    const utrClean = String(req.body?.utr || '').trim().replace(/[\s-]+/g, '').toUpperCase();
    if (!ref || !utrClean) {
      res.status(400).json({ error: 'অনুগ্রহ করে Reference ID এবং UTR নম্বর উভয়ই লিখুন।' });
      return;
    }
    const found = (db.donations || []).find(
      (d) => d.referenceCode.toUpperCase() === ref && d.utr.toUpperCase() === utrClean
    );
    if (!found) {
      res.status(404).json({ error: 'প্রদত্ত Reference ID এবং UTR-এর সাথে কোনো অনুদানের তথ্য পাওয়া যায়নি।' });
      return;
    }
    res.json({
      found: true,
      donation: {
        referenceCode: found.referenceCode,
        amount: found.amount,
        status: found.status,
        paymentApp: found.paymentApp,
        verifiedAt: found.verifiedAt,
        rejectionReason: found.rejectionReason || '',
        createdAt: found.createdAt,
        updatedAt: found.updatedAt,
      },
    });
  });

  app.get('/api/donations/admin', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const settings = db.donation_settings || { ...DEFAULT_DONATION_SETTINGS };
    const donations = Array.isArray(db.donations) ? db.donations : [];
    res.json({
      settings,
      donations,
      stats: computeDonationStats(donations),
    });
  });

  app.post('/api/donations/admin/settings', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const current = db.donation_settings || { ...DEFAULT_DONATION_SETTINGS };
    const body = req.body || {};

    let upiId = current.upiId;
    if (body.upiId !== undefined) {
      const check = validateUpiId(body.upiId);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      upiId = check.upiId;
    }

    const enabled = typeof body.enabled === 'boolean' ? body.enabled : current.enabled;
    const payeeName =
      typeof body.payeeName === 'string' && body.payeeName.trim()
        ? body.payeeName.trim().slice(0, 80)
        : current.payeeName;
    const description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 80)
        : current.description;

    let customQrDataUrl = current.customQrDataUrl;
    if (body.customQrDataUrl === null || body.customQrDataUrl === '') {
      customQrDataUrl = null;
    } else if (typeof body.customQrDataUrl === 'string') {
      const qr = body.customQrDataUrl.trim();
      if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(qr) || qr.length > 500_000) {
        res.status(400).json({ error: 'Custom QR image must be a valid PNG/JPG/WEBP under 500 KB.' });
        return;
      }
      customQrDataUrl = qr;
    }

    db.donation_settings = {
      id: 1,
      enabled,
      upiId,
      payeeName,
      description,
      customQrDataUrl,
      updatedAt: new Date().toISOString(),
    };

    logAdminActivity(
      db,
      auth.email,
      'Updated Online Donation settings',
      `UPI: ${upiId}, Section: ${enabled ? 'Enabled' : 'Disabled'}`
    );
    saveDb(db);
    const pub = sanitizePublicDonationConfig(db.donation_settings, db.donations || []);
    broadcastRealtime('donation_settings', 'UPDATE', pub);
    res.json({ success: true, settings: db.donation_settings, publicConfig: pub });
  });

  app.post('/api/donations/admin/:id/status', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const rec = (db.donations || []).find((d) => d.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Donation record not found.' });
      return;
    }

    const nextStatus = String(req.body?.status || '').trim() as DonationStatus;
    if (!['pending', 'verified', 'failed'].includes(nextStatus)) {
      res.status(400).json({ error: 'Status must be pending, verified, or failed.' });
      return;
    }

    const now = new Date().toISOString();
    rec.status = nextStatus;
    rec.updatedAt = now;
    if (typeof req.body?.adminNote === 'string') {
      rec.adminNote = req.body.adminNote.trim().slice(0, 300);
    }

    if (nextStatus === 'verified') {
      rec.verifiedBy = auth.email;
      rec.verifiedAt = now;
      rec.rejectionReason = '';
    } else if (nextStatus === 'failed') {
      rec.verifiedBy = auth.email;
      rec.verifiedAt = null;
      rec.rejectionReason =
        typeof req.body?.rejectionReason === 'string' && req.body.rejectionReason.trim()
          ? req.body.rejectionReason.trim().slice(0, 300)
          : 'Transaction could not be matched in bank/UPI statement.';
    } else {
      rec.verifiedBy = null;
      rec.verifiedAt = null;
      rec.rejectionReason = '';
    }

    logAdminActivity(
      db,
      auth.email,
      `Marked donation ${nextStatus.toUpperCase()}`,
      `Ref ${rec.referenceCode} · ₹${rec.amount.toFixed(2)} · UTR ${rec.utr}`
    );
    saveDb(db);
    const settings = db.donation_settings || { ...DEFAULT_DONATION_SETTINGS };
    broadcastRealtime('donation_settings', 'UPDATE', sanitizePublicDonationConfig(settings, db.donations));
    broadcastRealtime('donations', 'UPDATE', { id: rec.id, status: rec.status });

    res.json({
      success: true,
      donation: rec,
      stats: computeDonationStats(db.donations),
    });
  });

  app.delete('/api/donations/admin/:id', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const idx = (db.donations || []).findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Donation record not found.' });
      return;
    }
    const [removed] = db.donations.splice(idx, 1);
    logAdminActivity(
      db,
      auth.email,
      'Deleted donation record',
      `Ref ${removed.referenceCode} · ₹${removed.amount.toFixed(2)}`
    );
    saveDb(db);
    const settings = db.donation_settings || { ...DEFAULT_DONATION_SETTINGS };
    broadcastRealtime('donation_settings', 'UPDATE', sanitizePublicDonationConfig(settings, db.donations));
    broadcastRealtime('donations', 'DELETE', { id: removed.id });

    res.json({ success: true, stats: computeDonationStats(db.donations) });
  });

  app.get('/api/donations/admin/export', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const csv = buildDonationsCsv(db.donations || []);
    logAdminActivity(db, auth.email, 'Exported donation CSV report', `${(db.donations || []).length} records`);
    saveDb(db);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="burikali-donations-report.csv"');
    res.send(csv);
  });

  // ─── AI Website Brain Endpoints (Admin Only) ─────────────────────────────────
  app.get('/api/ai-brain/status', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    res.json({
      settings: db.ai_brain_settings,
      issues: db.ai_brain_issues,
      proposals: db.ai_brain_proposals,
      history: db.ai_brain_history,
      research: db.ai_brain_research,
      health: db.ai_brain_health,
      logs: db.ai_brain_logs,
      notifications: db.admin_notifications.slice(0, 30),
    });
  });

  app.post('/api/ai-brain/settings', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    if (typeof req.body?.autoScanEnabled === 'boolean') {
      db.ai_brain_settings.autoScanEnabled = req.body.autoScanEnabled;
    }
    if (typeof req.body?.autoSafeFixEnabled === 'boolean') {
      db.ai_brain_settings.autoSafeFixEnabled = req.body.autoSafeFixEnabled;
    }
    appendAiLog(db, 'info', 'AI Brain Settings Updated', `AutoScan=${db.ai_brain_settings.autoScanEnabled}, SafeAutoFix=${db.ai_brain_settings.autoSafeFixEnabled} (${auth.email})`);
    logAdminActivity(db, auth.email, 'Updated AI Website Brain settings');
    saveDb(db);
    res.json({ success: true, settings: db.ai_brain_settings });
  });

  app.post('/api/ai-brain/scan', async (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const apiKey = (db.chatbot_settings[0]?.ai_credential || process.env.GEMINI_API_KEY || '').trim();
    const result = await runWebsiteScan(db, apiKey, auth.email);
    saveDb(db);
    if (result.autoAppliedCount > 0 && db.site_config[0]) {
      broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    }
    res.json({ success: true, ...result, issues: db.ai_brain_issues, proposals: db.ai_brain_proposals, settings: db.ai_brain_settings });
  });

  app.post('/api/ai-brain/health', async (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const apiKey = (db.chatbot_settings[0]?.ai_credential || process.env.GEMINI_API_KEY || '').trim();
    const health = await runWebsiteHealthCheck(db, PORT, apiKey);
    saveDb(db);
    res.json({ success: true, health });
  });

  app.post('/api/ai-brain/research', async (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const topic = String(req.body?.topic || '');
    const apiKey = (db.chatbot_settings[0]?.ai_credential || process.env.GEMINI_API_KEY || '').trim();
    const out = await runAiResearch(db, topic, apiKey, auth.email);
    saveDb(db);
    if (!out.ok) {
      res.status(400).json({ error: out.error });
      return;
    }
    res.json({ success: true, report: out.report, research: db.ai_brain_research });
  });

  app.post('/api/ai-brain/proposals/:id/approve', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const proposal = db.ai_brain_proposals.find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found.' });
      return;
    }
    if (proposal.status !== 'pending') {
      res.status(400).json({ error: 'Proposal has already been decided.' });
      return;
    }
    const result = applyProposalChange(db, proposal, auth.email, 'approved');
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    logAdminActivity(db, auth.email, 'Approved AI Brain proposal', proposal.title);
    saveDb(db);
    if (proposal.targetType === 'site_config' && db.site_config[0]) {
      broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    } else if (proposal.targetType === 'faq_entry') {
      const row = db.faq_entries.find((f) => f.id === proposal.targetId);
      if (row) broadcastRealtime('faq_entries', 'UPDATE', row);
    } else if (proposal.targetType === 'website_section') {
      const row = db.website_sections.find((s) => s.id === proposal.targetId);
      if (row) broadcastRealtime('website_sections', 'UPDATE', row);
    } else if (proposal.targetType === 'chatbot_knowledge') {
      const row = db.chatbot_knowledge.find((k) => k.id === proposal.targetId);
      if (row) broadcastRealtime('chatbot_knowledge', 'UPDATE', row);
    }
    res.json({ success: true, proposal, historyEntry: result.historyEntry });
  });

  app.post('/api/ai-brain/proposals/:id/reject', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const proposal = db.ai_brain_proposals.find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found.' });
      return;
    }
    proposal.status = 'rejected';
    proposal.decidedAt = new Date().toISOString();
    proposal.decidedBy = auth.email;
    appendAiLog(db, 'info', 'Proposal Rejected', `${proposal.title} (${auth.email})`);
    logAdminActivity(db, auth.email, 'Rejected AI Brain proposal', proposal.title);
    saveDb(db);
    res.json({ success: true, proposal });
  });

  app.post('/api/ai-brain/rollback/:historyId', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!isAuthorizedAdmin(db, auth.profile, auth.tokenKind).authorized) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const entry = db.ai_brain_history.find((h) => h.id === req.params.historyId);
    const out = rollbackHistoryChange(db, req.params.historyId, auth.email);
    if (!out.ok) {
      res.status(400).json({ error: out.error });
      return;
    }
    logAdminActivity(db, auth.email, 'Rolled back AI Brain change', entry?.title || req.params.historyId);
    saveDb(db);
    if (entry?.targetType === 'site_config' && db.site_config[0]) {
      broadcastRealtime('site_config', 'UPDATE', db.site_config[0]);
    } else if (entry?.targetType === 'faq_entry') {
      const row = db.faq_entries.find((f) => f.id === entry.targetId);
      if (row) broadcastRealtime('faq_entries', 'UPDATE', row);
    } else if (entry?.targetType === 'website_section') {
      const row = db.website_sections.find((s) => s.id === entry.targetId);
      if (row) broadcastRealtime('website_sections', 'UPDATE', row);
    } else if (entry?.targetType === 'chatbot_knowledge') {
      const row = db.chatbot_knowledge.find((k) => k.id === entry.targetId);
      if (row) broadcastRealtime('chatbot_knowledge', 'UPDATE', row);
    }
    res.json({ success: true, history: db.ai_brain_history, proposals: db.ai_brain_proposals });
  });

  app.post('/api/functions/social-sync', async (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const check = isAuthorizedAdmin(db, auth.profile, auth.tokenKind);
    if (!check.authorized) {
      res.status(403).json({ error: 'Only administrators can manage social media synchronization.' });
      return;
    }
    const action = String(req.body?.action || '');

    if (action === 'get_settings') {
      const settings = db.social_api_settings.map((r) => {
        const { credential, ...rest } = r;
        return { ...rest, has_credential: typeof credential === 'string' && credential.trim() !== '' };
      });
      res.json({ success: true, settings });
      return;
    }

    if (action === 'save_setting') {
      const platform = req.body?.platform as 'youtube' | 'facebook' | 'instagram';
      if (!['youtube', 'facebook', 'instagram'].includes(platform)) {
        res.status(400).json({ error: 'Unknown platform' });
        return;
      }
      let row = db.social_api_settings.find((s) => s.platform === platform);
      if (!row) {
        row = {
          platform,
          enabled: false,
          handle_or_id: null,
          credential: null,
          last_status: null,
          last_error: null,
          last_synced_at: null,
          updated_at: new Date().toISOString(),
        };
        db.social_api_settings.push(row);
      }
      row.enabled = !!req.body?.enabled;
      if (typeof req.body?.handle_or_id === 'string') {
        row.handle_or_id = req.body.handle_or_id.trim();
      }
      if (typeof req.body?.credential === 'string' && req.body.credential.trim() !== '') {
        row.credential = req.body.credential.trim();
      }
      row.updated_at = new Date().toISOString();
      logAdminActivity(db, auth.email, `Updated ${platform} API settings`);
      saveDb(db);
      res.json({ success: true });
      return;
    }

    if (action === 'test') {
      const platform = req.body?.platform as 'youtube' | 'facebook' | 'instagram';
      const setting = db.social_api_settings.find((s) => s.platform === platform);
      if (!setting) {
        res.json({ ok: false, error: `No settings saved for ${platform} yet.` });
        return;
      }
      try {
        const result =
          platform === 'youtube'
            ? await fetchYoutube(setting.handle_or_id || '', setting.credential || '')
            : platform === 'instagram'
              ? await fetchInstagram(setting.handle_or_id || '', setting.credential || '')
              : await fetchFacebook(setting.handle_or_id || '', setting.credential || '');
        res.json({ ok: true, label: result.label, followers: result.followers });
      } catch (err) {
        res.json({ ok: false, error: err instanceof Error ? err.message : 'Connection test failed' });
      }
      return;
    }

    if (action === 'sync') {
      const platforms: ('youtube' | 'facebook' | 'instagram')[] = req.body?.platform
        ? [req.body.platform]
        : ['instagram', 'facebook', 'youtube'];
      const results = [];
      for (const platform of platforms) {
        const setting = db.social_api_settings.find((s) => s.platform === platform);
        if (!setting || !setting.enabled) {
          results.push({ platform, ok: false, error: `${platform} sync is not enabled. Connect the account in API Settings first.` });
          continue;
        }
        try {
          const result =
            platform === 'youtube'
              ? await fetchYoutube(setting.handle_or_id || '', setting.credential || '')
              : platform === 'instagram'
                ? await fetchInstagram(setting.handle_or_id || '', setting.credential || '')
                : await fetchFacebook(setting.handle_or_id || '', setting.credential || '');
          const now = new Date().toISOString();
          db.social_stats_history.unshift({
            id: crypto.randomUUID(),
            platform,
            follower_count: result.followers,
            captured_at: now,
            source: 'api',
            details: 'details' in result ? (result.details ?? null) : null,
          });
          const cache = db.social_stats_cache.find((c) => c.platform === platform);
          if (cache) {
            cache.follower_count = result.followers;
            cache.last_updated = now;
          } else {
            db.social_stats_cache.push({ platform, follower_count: result.followers, profile_url: '', last_updated: now });
          }
          setting.last_status = 'ok';
          setting.last_error = null;
          setting.last_synced_at = now;
          setting.updated_at = now;
          results.push({ platform, ...result });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Synchronization failed';
          const now = new Date().toISOString();
          setting.last_status = 'error';
          setting.last_error = message;
          setting.updated_at = now;
          results.push({ platform, ok: false, error: message });
        }
      }
      saveDb(db);
      broadcastRealtime('social_stats_cache', 'UPDATE', db.social_stats_cache);
      res.json({ success: true, results });
      return;
    }

    res.status(400).json({ error: 'Unknown action' });
  });

  // ─── Generic Table Query / Mutation API (RLS-enforced) ──────────────────────
  app.post('/api/db/:table', (req, res) => {
    const table = req.params.table as keyof DbState;
    const db = loadDb();
    if (!(table in db)) {
      res.status(404).json({ error: 'Unknown table' });
      return;
    }
    if (
      table === 'admin_accounts' ||
      table === 'password_reset_tokens' ||
      table === 'social_api_settings' ||
      table === 'custom_bgm' ||
      table === 'donations' ||
      table === 'donation_settings' ||
      table.startsWith('ai_brain_')
    ) {
      res.status(403).json({ error: 'Direct client access to this table is forbidden.' });
      return;
    }

    const auth = getAuthUser(req);
    const adminCheck = isAuthorizedAdmin(db, auth?.profile ?? null, auth?.tokenKind);
    const staffOrAdmin = isStaffOrAdmin(db, auth?.profile ?? null, auth?.tokenKind);
    if (table === 'admins' && !adminCheck.authorized) {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }

    const op = String(req.body?.op || 'select') as 'select' | 'insert' | 'upsert' | 'update' | 'delete';
    const filters = Array.isArray(req.body?.filters) ? (req.body.filters as { type: string; col: string; val: unknown }[]) : [];
    const orderBy = req.body?.orderBy as { col: string; ascending: boolean } | undefined;
    const limit = typeof req.body?.limit === 'number' ? req.body.limit : undefined;
    const maybeSingle = !!req.body?.maybeSingle;
    const payload = req.body?.payload;
    const onConflict = req.body?.onConflict as string | undefined;

    // Access rules per table & operation
    const publicSelectTables = new Set([
      'site_config',
      'site_logo',
      'gallery',
      'temple_hours',
      'temple_special_hours',
      'website_sections',
      'faq_entries',
      'social_updates',
      'social_stats_cache',
      'chatbot_settings',
      'chatbot_knowledge',
    ]);
    const publicInsertTables = new Set(['feedback', 'site_visits', 'chat_messages']);

    if (op === 'select') {
      if (!publicSelectTables.has(table)) {
        if (!auth) {
          res.status(401).json({ error: 'Authentication required' });
          return;
        }
        if (table === 'profiles') {
          // Non-admin can only view their own profile
        } else if (table === 'login_history') {
          // Non-admin can only view their own login history
        } else if (!staffOrAdmin) {
          res.status(403).json({ error: 'Admin access required' });
          return;
        }
      }
    } else if (op === 'insert' && publicInsertTables.has(table)) {
      // Allowed for anon & authenticated
    } else if (table === 'login_history' && op === 'insert' && auth) {
      // Authenticated user recording own login
    } else if (table === 'profiles' && op === 'update' && auth) {
      // Allow self profile update (name/avatar) or admin update
    } else if (
      (table === 'temple_hours' || table === 'temple_special_hours' || table === 'admin_notifications') &&
      staffOrAdmin
    ) {
      // Staff/Admin allowed
    } else if (!adminCheck.authorized) {
      res.status(403).json({ error: 'Administrator permission required' });
      return;
    }

    let rows = (db[table] as unknown as Record<string, unknown>[]).map((r) => ({ ...r }));

    // Row-level sanitization & scoping
    if (table === 'chatbot_settings') {
      rows = rows.map(({ ai_credential: _secret, ...rest }) => rest);
    }
    if (table === 'profiles') {
      rows = rows.map(
        (r) =>
          sanitizeProfile(r as unknown as DbProfile, adminCheck.authorized) as unknown as Record<string, unknown>
      );
      if (!adminCheck.authorized && auth) {
        rows = rows.filter((r) => r.id === auth.profile.id);
      }
    }
    if (table === 'login_history' && !adminCheck.authorized && auth) {
      rows = rows.filter((r) => r.user_id === auth.profile.id);
    }

    const matches = (row: Record<string, unknown>) =>
      filters.every((f) => {
        const v = row[f.col];
        if (f.type === 'eq') return v === f.val;
        if (f.type === 'neq') return v !== f.val;
        if (f.type === 'gt') return String(v ?? '') > String(f.val ?? '');
        if (f.type === 'gte') return String(v ?? '') >= String(f.val ?? '');
        if (f.type === 'lt') return String(v ?? '') < String(f.val ?? '');
        if (f.type === 'lte') return String(v ?? '') <= String(f.val ?? '');
        if (f.type === 'in' && Array.isArray(f.val)) return f.val.includes(v);
        return true;
      });

    if (op === 'select') {
      let result = rows.filter(matches);
      if (orderBy?.col) {
        result.sort((a, b) => {
          const av = a[orderBy.col];
          const bv = b[orderBy.col];
          if (typeof av === 'number' && typeof bv === 'number') {
            return orderBy.ascending ? av - bv : bv - av;
          }
          const cmp = String(av ?? '').localeCompare(String(bv ?? ''));
          return orderBy.ascending ? cmp : -cmp;
        });
      }
      if (limit && limit > 0) result = result.slice(0, limit);
      res.json({ data: maybeSingle ? (result[0] ?? null) : result, error: null });
      return;
    }

    const tableArr = db[table] as unknown as Record<string, unknown>[];

    if (op === 'insert') {
      const items = (Array.isArray(payload) ? payload : [payload]) as Record<string, unknown>[];
      const inserted: Record<string, unknown>[] = [];
      for (const item of items) {
        const row: Record<string, unknown> = { ...item };
        if (!row.id && table !== 'site_config' && table !== 'site_logo' && table !== 'chatbot_settings') {
          row.id = crypto.randomUUID();
        }
        if (table === 'gallery' || table === 'feedback') {
          if (!row.created_at) row.created_at = Date.now();
        } else if (!row.created_at && ['faq_entries', 'social_updates', 'chatbot_knowledge', 'chat_messages', 'admin_activity', 'admin_notifications', 'admins'].includes(table)) {
          row.created_at = new Date().toISOString();
        }
        if (table === 'site_visits' && !row.visited_at) row.visited_at = new Date().toISOString();
        if (table === 'login_history' && !row.logged_in_at) row.logged_in_at = new Date().toISOString();
        if (table === 'temple_special_hours' || table === 'website_sections') row.updated_at = new Date().toISOString();
        tableArr.unshift(row);
        inserted.push(row);
        broadcastRealtime(table, 'INSERT', row);
      }
      if (adminCheck.authorized && auth) {
        if (table === 'gallery') logAdminActivity(db, auth.email, 'Uploaded gallery photo');
        if (table === 'website_sections') logAdminActivity(db, auth.email, 'Saved website section');
        if (table === 'faq_entries') logAdminActivity(db, auth.email, 'Added FAQ entry');
        if (table === 'chatbot_knowledge') logAdminActivity(db, auth.email, 'Added chatbot knowledge');
      }
      saveDb(db);
      res.json({ data: maybeSingle ? inserted[0] : inserted, error: null });
      return;
    }

    if (op === 'upsert') {
      const items = (Array.isArray(payload) ? payload : [payload]) as Record<string, unknown>[];
      const keyCol = onConflict || 'id';
      const upserted: Record<string, unknown>[] = [];
      for (const item of items) {
        const row: Record<string, unknown> = { ...item };
        const idx = row[keyCol] !== undefined ? tableArr.findIndex((r) => r[keyCol] === row[keyCol]) : -1;
        if (idx >= 0) {
          const updated = { ...tableArr[idx], ...row, updated_at: new Date().toISOString() };
          tableArr[idx] = updated;
          upserted.push(updated);
          broadcastRealtime(table, 'UPDATE', updated);
        } else {
          if (!row.id && keyCol === 'id' && table !== 'site_config' && table !== 'site_logo' && table !== 'chatbot_settings') {
            row.id = crypto.randomUUID();
          }
          if (!row.created_at && ['faq_entries', 'chatbot_knowledge'].includes(table)) {
            row.created_at = new Date().toISOString();
          }
          row.updated_at = new Date().toISOString();
          tableArr.push(row);
          upserted.push(row);
          broadcastRealtime(table, 'INSERT', row);
        }
        if (table === 'site_logo') {
          const unifiedLogo =
            typeof row.data === 'string' && row.data.trim() ? row.data.trim() : '/1791452453929.png';
          row.data = unifiedLogo;
          if (db.chatbot_settings[0]) {
            db.chatbot_settings[0].logo = unifiedLogo;
            db.chatbot_settings[0].updated_at = new Date().toISOString();
            broadcastRealtime('chatbot_settings', 'UPDATE', db.chatbot_settings[0]);
          }
        }
      }
      if (adminCheck.authorized && auth) {
        if (table === 'site_config') logAdminActivity(db, auth.email, 'Updated site settings');
        if (table === 'site_logo') logAdminActivity(db, auth.email, 'Updated temple logo');
        if (table === 'website_sections') logAdminActivity(db, auth.email, 'Updated website section');
        if (table === 'faq_entries') logAdminActivity(db, auth.email, 'Updated FAQ entry');
        if (table === 'chatbot_knowledge') logAdminActivity(db, auth.email, 'Updated chatbot knowledge');
        if (table === 'temple_special_hours') logAdminActivity(db, auth.email, 'Updated special temple hours');
      }
      saveDb(db);
      res.json({ data: maybeSingle ? upserted[0] : upserted, error: null });
      return;
    }

    if (op === 'update') {
      const patch = { ...(payload as Record<string, unknown>) };
      if (table === 'profiles' && !adminCheck.authorized && auth) {
        // Non-admin can only update their own name/avatar, never role/status/credentials/links
        delete patch.role;
        delete patch.status;
        delete patch.account_type;
        delete patch.password_hash;
        delete patch.oauth_identities;
        if (!filters.some((f) => f.col === 'id' && f.val === auth.profile.id)) {
          res.status(403).json({ error: 'Cannot edit other users.' });
          return;
        }
      }
      if (table === 'chatbot_settings') {
        delete patch.ai_credential;
        delete patch.logo;
        patch.logo = db.site_logo[0]?.data || '/1791452453929.png';
      }
      const updatedRows: Record<string, unknown>[] = [];
      for (let i = 0; i < tableArr.length; i++) {
        if (matches(tableArr[i])) {
          tableArr[i] = { ...tableArr[i], ...patch };
          updatedRows.push(tableArr[i]);
          broadcastRealtime(table, 'UPDATE', tableArr[i]);
        }
      }
      if (adminCheck.authorized && auth) {
        if (table === 'chatbot_settings') logAdminActivity(db, auth.email, 'Updated chatbot settings');
        if (table === 'temple_hours') logAdminActivity(db, auth.email, 'Updated weekly temple hours');
      }
      saveDb(db);
      res.json({ data: maybeSingle ? (updatedRows[0] ?? null) : updatedRows, error: null });
      return;
    }

    if (op === 'delete') {
      const deleted: Record<string, unknown>[] = [];
      for (let i = tableArr.length - 1; i >= 0; i--) {
        if (matches(tableArr[i])) {
          const [removed] = tableArr.splice(i, 1);
          deleted.push(removed);
          broadcastRealtime(table, 'DELETE', null, removed);
        }
      }
      if (table === 'site_logo') {
        const fallbackLogo = '/1791452453929.png';
        if (db.site_logo.length === 0) {
          db.site_logo = [{ id: 1, data: fallbackLogo }];
          broadcastRealtime('site_logo', 'UPDATE', db.site_logo[0]);
        }
        if (db.chatbot_settings[0]) {
          db.chatbot_settings[0].logo = db.site_logo[0]?.data || fallbackLogo;
          db.chatbot_settings[0].updated_at = new Date().toISOString();
          broadcastRealtime('chatbot_settings', 'UPDATE', db.chatbot_settings[0]);
        }
      }
      if (adminCheck.authorized && auth && deleted.length > 0) {
        if (table === 'site_logo') logAdminActivity(db, auth.email, 'Reset temple logo');
        if (table === 'gallery') logAdminActivity(db, auth.email, 'Deleted gallery photo');
        if (table === 'feedback') logAdminActivity(db, auth.email, 'Deleted feedback entry');
      }
      saveDb(db);
      res.json({ data: deleted, error: null });
      return;
    }

    res.status(400).json({ error: 'Unsupported operation' });
  });

  // ─── Vite / Static Middleware ───────────────────────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          /const createWebSocketModuleRunnerTransport\s*=\s*\(options\)\s*=>\s*\{/,
          'const createWebSocketModuleRunnerTransport = () => ({ connect: () => {}, disconnect: () => {}, send: () => {} });\nconst _disabledCreateWebSocketModuleRunnerTransport = (options) => {'
        );
        res.setHeader('Cache-Control', 'no-store');
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  // Background 24-hour Smart Panjika & AI Brain Scheduler
  const runDailyAutomation = async () => {
    try {
      const db = loadDb();
      const todayYmd = getCurrentIstYmd();
      computePanjikaDay(todayYmd, db.temple_special_hours);
      const settings = db.festival_settings || { ...DEFAULT_FESTIVAL_SETTINGS };
      if (settings.autoUpdateEnabled) {
        const snapshot = buildAutomatedFestivalCalendar({
          settings,
          overrides: db.festival_overrides || [],
          specialHours: db.temple_special_hours,
          lastVerifiedSnapshot: db.festival_snapshot,
        });
        if (snapshot.verified && !snapshot.fallbackUsed) {
          db.festival_snapshot = snapshot;
          settings.lastSyncedAt = new Date().toISOString();
          settings.lastSyncSource = snapshot.source;
          db.festival_settings = settings;
        }
      }
      appendAiLog(db, 'info', 'Daily Panjika Refresh', `Smart Panjika & Hindu Festival Calendar verified for ${todayYmd} (IST).`);
      if (db.ai_brain_settings.autoScanEnabled) {
        const apiKey = (db.chatbot_settings[0]?.ai_credential || process.env.GEMINI_API_KEY || '').trim();
        await runWebsiteScan(db, apiKey, 'ai-brain@scheduler');
      }
      saveDb(db);
    } catch {
      // Keep scheduler resilient
    }
  };
  const dailyTimer = setInterval(() => {
    void runDailyAutomation();
  }, 24 * 60 * 60 * 1000);
  dailyTimer.unref?.();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shri Shri Buri Kali Mata server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
