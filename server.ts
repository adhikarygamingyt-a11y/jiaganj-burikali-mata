import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import {
  loadDb,
  saveDb,
  getSessionSecret,
  hashPassword,
  verifyPassword,
  type DbProfile,
  type DbState,
} from './server/db';
import { ADMIN_EMAILS } from './src/lib/constants';

const PORT = Number(process.env.PORT || 3000);
const GRAPH_VERSION = 'v21.0';
const SESSION_SECRET = getSessionSecret();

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

function signToken(payload: { sub: string; email: string; exp: number }): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): { sub: string; email: string; exp: number } | null {
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      sub: string;
      email: string;
      exp: number;
    };
    if (!decoded?.sub || !decoded?.exp || Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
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

function getAuthUser(req: Request): { profile: DbProfile; email: string } | null {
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
  return { profile, email: profile.email.toLowerCase() };
}

function sanitizeProfile(p: DbProfile) {
  const { password_hash: _ignored, ...rest } = p;
  return rest;
}

function isAuthorizedAdmin(db: DbState, profile: DbProfile | null): { authorized: boolean; role: 'owner' | 'admin' | null } {
  if (!profile || profile.status !== 'active') return { authorized: false, role: null };
  const email = profile.email.toLowerCase();
  const acc = db.admin_accounts.find((a) => a.email.toLowerCase() === email);
  if (acc) return { authorized: true, role: acc.role };
  if (profile.role === 'owner') return { authorized: true, role: 'owner' };
  if (profile.role === 'admin') return { authorized: true, role: 'admin' };
  if (ADMIN_EMAILS.includes(email)) {
    return { authorized: true, role: email === 'adhikarygamingyt@gmail.com' ? 'owner' : 'admin' };
  }
  return { authorized: false, role: null };
}

function isStaffOrAdmin(db: DbState, profile: DbProfile | null): boolean {
  if (!profile || profile.status !== 'active') return false;
  if (profile.role === 'temple_staff') return true;
  return isAuthorizedAdmin(db, profile).authorized;
}

function setSessionCookie(res: Response, token: string) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('bkm_session', token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

async function fetchYoutube(handleOrId: string, apiKey: string) {
  if (!apiKey) throw new Error('No YouTube API key is saved. Add one in API Settings.');
  if (!handleOrId) throw new Error('No YouTube channel ID or handle is saved. Add one in API Settings.');
  const param = handleOrId.startsWith('UC')
    ? `id=${encodeURIComponent(handleOrId)}`
    : `forHandle=${encodeURIComponent(handleOrId.replace(/^@/, ''))}`;
  const url = `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&${param}&key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(url);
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
  const resp = await fetch(url);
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
  const resp = await fetch(url);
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

  // ─── Auth Routes ────────────────────────────────────────────────────────────
  app.get('/api/auth/session', (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    const hasAnyPasswordAccount = db.profiles.some((p) => Boolean(p.password_hash));
    res.json({
      user: auth ? { id: auth.profile.id, email: auth.profile.email, user_metadata: { full_name: auth.profile.full_name, avatar_url: auth.profile.avatar_url } } : null,
      profile: auth ? sanitizeProfile(auth.profile) : null,
      needsOwnerSetup: !hasAnyPasswordAccount,
    });
  });

  app.post('/api/auth/bootstrap-owner', (req, res) => {
    const db = loadDb();
    const hasAnyPasswordAccount = db.profiles.some((p) => Boolean(p.password_hash));
    if (hasAnyPasswordAccount) {
      res.status(403).json({ error: 'Owner account is already initialized. Please sign in.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim() || 'Temple Owner';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const isSeededOwner =
      db.admin_accounts.some((a) => a.email.toLowerCase() === email && a.role === 'owner') ||
      email === 'adhikarygamingyt@gmail.com' ||
      email === 'adhikaryprivetlimited@gmail.com';
    if (!isSeededOwner) {
      res.status(403).json({ error: 'Only an authorized Owner email can perform initial setup.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const acc = db.admin_accounts.find((a) => a.email.toLowerCase() === email);
    if (!acc) {
      db.admin_accounts.push({ email, role: 'owner', created_by: null, created_at: now });
    } else {
      acc.role = 'owner';
    }
    const profile: DbProfile = {
      id,
      email,
      full_name: fullName,
      avatar_url: null,
      role: 'owner',
      status: 'active',
      created_at: now,
      last_login_at: now,
      password_hash: hashPassword(password),
    };
    db.profiles.push(profile);
    db.admins.push({ id: crypto.randomUUID(), profile_id: id, role: 'owner', created_by: null, created_at: now });
    saveDb(db);
    const token = signToken({ sub: id, email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
    setSessionCookie(res, token);
    res.json({
      session: { access_token: token, user: { id, email, user_metadata: { full_name: fullName } } },
      user: { id, email, user_metadata: { full_name: fullName } },
      profile: sanitizeProfile(profile),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = loadDb();
    const profile = db.profiles.find((p) => p.email.toLowerCase() === email);
    if (!profile || !profile.password_hash || !verifyPassword(password, profile.password_hash)) {
      res.status(401).json({ error: 'Invalid login credentials' });
      return;
    }
    if (profile.status !== 'active') {
      res.status(403).json({ error: 'This account is currently inactive.' });
      return;
    }
    profile.last_login_at = new Date().toISOString();
    saveDb(db);
    const token = signToken({ sub: profile.id, email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
    setSessionCookie(res, token);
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
      profile: sanitizeProfile(profile),
    });
  });

  app.post('/api/auth/signup', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim() || null;
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password should be at least 6 characters.' });
      return;
    }
    const db = loadDb();
    if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'User already registered' });
      return;
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const authEntry = db.admin_accounts.find((a) => a.email.toLowerCase() === email);
    const role: DbProfile['role'] = authEntry ? authEntry.role : 'user';
    const profile: DbProfile = {
      id,
      email,
      full_name: fullName,
      avatar_url: null,
      role,
      status: 'active',
      created_at: now,
      last_login_at: now,
      password_hash: hashPassword(password),
    };
    db.profiles.push(profile);
    if (authEntry) {
      db.admins.push({ id: crypto.randomUUID(), profile_id: id, role: authEntry.role, created_by: null, created_at: now });
    }
    saveDb(db);
    const token = signToken({ sub: id, email, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
    setSessionCookie(res, token);
    res.json({
      session: { access_token: token, user: { id, email, user_metadata: { full_name: fullName } } },
      user: { id, email, user_metadata: { full_name: fullName } },
      profile: sanitizeProfile(profile),
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie('bkm_session', { path: '/' });
    res.json({ success: true });
  });

  app.post('/api/auth/update-user', (req, res) => {
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const db = loadDb();
    const p = db.profiles.find((x) => x.id === auth.profile.id);
    if (!p) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    p.password_hash = hashPassword(password);
    saveDb(db);
    res.json({ user: { id: p.id, email: p.email } });
  });

  app.post('/api/auth/reset-password', (_req, res) => {
    res.status(400).json({
      error: 'Email password-reset links require external SMTP/Supabase Auth configuration. An Owner can update accounts in the Admin Panel.',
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
    const check = isAuthorizedAdmin(db, auth.profile);
    const action = String(req.body?.action || '');

    if (action === 'whoami') {
      if (!check.authorized) {
        res.status(403).json({
          authorized: false,
          error: 'Access Denied. Your Google account is not authorized to access the Admin Panel. Please contact the website Owner.',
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

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid Gmail / email address.' });
      return;
    }

    if (action === 'add') {
      const role = req.body?.role === 'owner' ? 'owner' : 'admin';
      const existing = db.admin_accounts.find((a) => a.email.toLowerCase() === email);
      if (existing) {
        existing.role = role;
      } else {
        db.admin_accounts.push({
          email,
          role,
          created_by: auth.profile.id,
          created_at: new Date().toISOString(),
        });
      }
      const p = db.profiles.find((x) => x.email.toLowerCase() === email);
      if (p) p.role = role;
      logAdminActivity(db, auth.email, 'Authorized admin account', `${email} (${role})`);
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
      const p = db.profiles.find((x) => x.email.toLowerCase() === email);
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
      const p = db.profiles.find((x) => x.email.toLowerCase() === email);
      if (p) p.role = 'user';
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
    const check = isAuthorizedAdmin(db, auth.profile);
    if (!check.authorized) {
      res.status(403).json({ error: 'Only administrators can create new admin accounts.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = req.body?.fullName ? String(req.body.fullName).trim() : null;
    const role: 'admin' | 'owner' = req.body?.role === 'owner' && check.role === 'owner' ? 'owner' : 'admin';
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const profile: DbProfile = {
      id,
      email,
      full_name: fullName,
      avatar_url: null,
      role,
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
        const check = isAuthorizedAdmin(db, auth.profile);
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

      if (action === 'ask') {
        const settingsRow = db.chatbot_settings[0];
        if (!settingsRow?.enabled) {
          res.status(503).json({ error: 'The chatbot is currently disabled.' });
          return;
        }
        const question = String(req.body?.question || '').slice(0, 2000).trim();
        if (!question) {
          res.status(400).json({ error: 'Please enter a question.' });
          return;
        }
        const sessionId = String(req.body?.sessionId || '').slice(0, 64);
        const history = Array.isArray(req.body?.history)
          ? (req.body.history as { role?: string; content?: string }[]).slice(-8).map((t) => ({
              role: t.role === 'bot' ? 'bot' : 'visitor',
              content: String(t.content ?? '').slice(0, 1000),
            }))
          : [];

        db.chat_messages.unshift({
          id: crypto.randomUUID(),
          session_id: sessionId,
          role: 'visitor',
          content: question,
          has_image: false,
          created_at: new Date().toISOString(),
        });

        const apiKey = (settingsRow.ai_credential || process.env.GEMINI_API_KEY || '').trim();
        const cfg = db.site_config[0]?.config;
        const faqs = db.faq_entries.filter((f) => f.active).slice(0, 50);
        const kb = db.chatbot_knowledge.filter((k) => k.active).slice(0, 100);
        const fallback =
          settingsRow.fallback_message ||
          'দুঃখিত, এই তথ্যটি বর্তমানে আমাদের কাছে উপলব্ধ নেই। সঠিক তথ্যের জন্য অনুগ্রহ করে মন্দিরের প্রশাসনের সঙ্গে যোগাযোগ করুন।';

        const matchTempleKnowledge = (): string => {
          const qLower = question.toLowerCase();
          let matched = '';
          const tokens = qLower
            .replace(/[?.,!।]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 2 && !['the', 'is', 'are', 'to', 'how', 'can', 'for', 'and', 'what', 'when'].includes(w));

          let bestScore = 0;
          for (const f of faqs) {
            const hay = f.question.toLowerCase();
            let score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 2 : 0), 0);
            if (qLower.includes('hour') && hay.includes('timing')) score += 3;
            if ((qLower.includes('reach') || qLower.includes('where') || qLower.includes('location') || qLower.includes('কোথায়')) && (hay.includes('located') || hay.includes('where'))) score += 3;
            if ((qLower.includes('kali puja') || qLower.includes('amavasya') || qLower.includes('date')) && (hay.includes('kali puja') || hay.includes('amavasya'))) score += 3;
            if (score > bestScore) {
              bestScore = score;
              matched = f.answer;
            }
          }

          for (const k of kb) {
            const hay = `${k.title} ${k.keywords || ''} ${k.content}`.toLowerCase();
            const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 2 : 0), 0);
            if (score > bestScore) {
              bestScore = score;
              matched = k.content;
            }
          }

          if (!matched || bestScore < 2) {
            if (/hour|time|timing|open|close|aarti|সময়|কখন|খোলা|বন্ধ|আরতি/.test(qLower)) {
              matched = `The temple is open daily from ${cfg?.templeHours?.open ?? '5:00 AM'} to ${cfg?.templeHours?.close ?? '9:00 PM'}. ${cfg?.templeHours?.note ?? ''}`.trim();
            } else if (/reach|location|address|where|map|direction|station|jiaganj|কোথায়|ঠিকানা|কিভাবে/.test(qLower)) {
              matched = `Shri Shri Buri Kali Mata Temple is located at ${cfg?.address ?? 'Jiaganj, Murshidabad, West Bengal 742123'} on the eastern bank of the Bhagirathi river near Jiaganj railway station.`;
            } else if (/kali puja|amavasya|date|festival|পূজা|কালী|অমাবস্যা|তারিখ/.test(qLower)) {
              const amavInfo = cfg?.amavasya?.date ? ` Next Amavasya puja: ${cfg.amavasya.date}${cfg.amavasya.time ? ` at ${cfg.amavasya.time}` : ''}.` : '';
              matched = `${cfg?.pujaLabel ?? 'Kali Puja 2026'} is scheduled for 8 November 2026 (${cfg?.pujaAt ?? '2026-11-08T23:44'}).${amavInfo}`;
            } else if (/contact|email|phone|committee|mail|যোগাযোগ|ইমেইল|ফোন/.test(qLower)) {
              const contactEmail = settingsRow.contact_email || cfg?.email || 'burikalimata2026@gmail.com';
              const contactPhone = settingsRow.contact_phone || cfg?.phone;
              matched = `You can reach the temple committee at ${contactEmail}${contactPhone ? ` or ${contactPhone}` : ''}.`;
            } else if (/priest|purohit|পুরোহিত/.test(qLower)) {
              matched = `Main priest: ${cfg?.priest ?? 'Rabindra Nath Chakroborty (Robi)'}. Assistant priest: ${cfg?.assistant ?? 'Arnab Adhikari (Roni)'}.`;
            }
          }
          return matched;
        };

        if (!apiKey) {
          const matched = matchTempleKnowledge();
          const finalReply = matched || fallback;
          const isFallback = !matched;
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
            contact: { email: settingsRow.contact_email || cfg?.email || '', phone: settingsRow.contact_phone || cfg?.phone || '' },
          });
          return;
        }

        const langRule =
          settingsRow.language === 'auto'
            ? 'Reply in the same language the visitor used (Bengali, Hindi, or English).'
            : `Always reply in ${settingsRow.language === 'bn' ? 'Bengali' : settingsRow.language === 'hi' ? 'Hindi' : 'English'}.`;

        const websiteFacts = [
          `Temple open hours: ${cfg?.templeHours?.open ?? 'not listed'} to ${cfg?.templeHours?.close ?? 'not listed'} daily. ${cfg?.templeHours?.note ?? ''}`,
          `Address: ${cfg?.address ?? 'Jiaganj, Murshidabad, West Bengal 742123'}.`,
          `Contact email: ${cfg?.email ?? 'not listed'}.`,
          `Phone: ${cfg?.phone || 'not listed'}.`,
          `Main priest: ${cfg?.priest ?? 'not listed'}; assistant priest: ${cfg?.assistant ?? 'not listed'}.`,
          `Current notice: ${cfg?.notice || 'none'}.`,
          `Kali Puja 2026: ${cfg?.pujaLabel ?? 'Kali Puja 2026'} at ${cfg?.pujaAt ?? '2026-11-08T23:44'}.`,
          cfg?.amavasya?.date
            ? `Next Amavasya puja: ${cfg.amavasya.date}${cfg.amavasya.time ? ` at ${cfg.amavasya.time}` : ''}. ${cfg.amavasya.note || ''}`
            : 'Amavasya puja is held every new-moon day.',
          `Facebook: ${cfg?.social?.facebook || 'not listed'}; Instagram: ${cfg?.social?.instagram || 'not listed'}; YouTube: ${cfg?.social?.youtube || 'not listed'}.`,
        ];

        const systemInstruction = `You are "${settingsRow.bot_name || 'HELPER'}", the respectful devotional assistant for the Shri Shri Buri Kali Mata temple in Jiaganj, Murshidabad, West Bengal.

RULES:
- Answer ONLY from the verified information below. Never invent facts, dates, phone numbers, or religious claims.
- Be warm, respectful, and concise (2-5 sentences).
- ${langRule}
- If the verified information does not contain the answer, reply with EXACTLY this fallback and nothing else: ${JSON.stringify(fallback)}

VERIFIED WEBSITE INFORMATION (live):
${websiteFacts.map((f) => `- ${f}`).join('\n')}

ADMIN FAQS:
${faqs.length ? faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n') : '- (none)'}

ADMIN KNOWLEDGE BASE:
${kb.length ? kb.map((k) => `- [${k.title}] ${k.content}${k.keywords ? ` (topics: ${k.keywords})` : ''}`).join('\n') : '- (none)'}`;

        const ai = new GoogleGenAI({ apiKey });
        const contents = [
          ...history.map((turn) => ({
            role: turn.role === 'bot' ? ('model' as const) : ('user' as const),
            parts: [{ text: turn.content }],
          })),
          { role: 'user' as const, parts: [{ text: question }] },
        ];

        let reply = '';
        let aiFailed = false;
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents,
            config: {
              systemInstruction,
              temperature: 0.3,
              maxOutputTokens: 400,
            },
          });
          reply = (response.text || '').trim();
        } catch {
          aiFailed = true;
          reply = '';
        }

        if (!reply || aiFailed) {
          reply = matchTempleKnowledge();
        }

        const isFallback = !reply || reply.includes(fallback.slice(0, 30));
        if (isFallback) reply = fallback;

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
          contact: { email: settingsRow.contact_email || cfg?.email || '', phone: settingsRow.contact_phone || cfg?.phone || '' },
        });
        return;
      }

      res.status(400).json({ error: 'Unknown action' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Internal server error' });
    }
  });

  app.post('/api/functions/social-sync', async (req, res) => {
    const db = loadDb();
    const auth = getAuthUser(req);
    if (!auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const check = isAuthorizedAdmin(db, auth.profile);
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
    if (table === 'admin_accounts' || table === 'social_api_settings') {
      res.status(403).json({ error: 'Direct client access to this table is forbidden.' });
      return;
    }

    const auth = getAuthUser(req);
    const adminCheck = isAuthorizedAdmin(db, auth?.profile ?? null);
    const staffOrAdmin = isStaffOrAdmin(db, auth?.profile ?? null);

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
      rows = rows.map((r) => sanitizeProfile(r as unknown as DbProfile) as unknown as Record<string, unknown>);
      if (!staffOrAdmin && auth) {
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
        // Non-admin can only update their own name/avatar, never role/status
        delete patch.role;
        delete patch.status;
        if (!filters.some((f) => f.col === 'id' && f.val === auth.profile.id)) {
          res.status(403).json({ error: 'Cannot edit other users.' });
          return;
        }
      }
      if (table === 'chatbot_settings') {
        delete patch.ai_credential;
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
      server: { middlewareMode: true },
      appType: 'spa',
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shri Shri Buri Kali Mata server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
