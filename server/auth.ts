import crypto from 'node:crypto';
import type { DbProfile, DbState, OAuthIdentity, PasswordResetTokenRecord } from './db';

export type SessionTokenKind = 'user' | 'admin';

export interface SignedSessionPayload {
  sub: string;
  email: string;
  kind: SessionTokenKind;
  authMethod: 'password' | 'google' | 'facebook' | 'apple';
  exp: number;
}

export type OAuthProviderName = 'google' | 'facebook' | 'apple';

export interface OAuthUserInput {
  provider: OAuthProviderName;
  providerUid: string;
  email: string;
  emailVerified: boolean;
  fullName: string | null;
  avatarUrl: string | null;
  isPrivateRelay?: boolean;
}

// Seeded authorized administrator accounts — stored strictly server-side, never sent to browsers.
export const SEEDED_ADMIN_ACCOUNTS: ReadonlyArray<{ email: string; role: 'owner' | 'admin' }> = [
  { email: 'adhikarygamingyt@gmail.com', role: 'owner' },
  { email: 'adhikaryprivetlimited@gmail.com', role: 'admin' },
  { email: 'burikalimatabusiness@gmail.com', role: 'admin' },
  { email: 'burikalimata2026@gmail.com', role: 'admin' },
];

export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function normalizeEmail(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function isApplePrivateRelayEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  return clean.endsWith('@privaterelay.appleid.com') || clean.endsWith('@icloud.com.privaterelay.appleid.com');
}

export function getSeededAdminEntry(email: string): { email: string; role: 'owner' | 'admin' } | null {
  const clean = normalizeEmail(email);
  return SEEDED_ADMIN_ACCOUNTS.find((a) => a.email === clean) ?? null;
}

export function findAuthorizedAdminEntry(
  db: Pick<DbState, 'admin_accounts'>,
  email: string
): { email: string; role: 'owner' | 'admin' } | null {
  const clean = normalizeEmail(email);
  if (!clean) return null;
  const dbEntry = db.admin_accounts.find((a) => a.email.toLowerCase() === clean);
  if (dbEntry) return { email: clean, role: dbEntry.role };
  return getSeededAdminEntry(clean);
}

export function isAuthorizedAdminSession(
  db: Pick<DbState, 'admin_accounts'>,
  profile: DbProfile | null,
  tokenKind: SessionTokenKind | null | undefined
): { authorized: boolean; role: 'owner' | 'admin' | null } {
  // CRITICAL: OAuth / regular user sessions can NEVER authorize Admin Panel access.
  if (tokenKind !== 'admin') {
    return { authorized: false, role: null };
  }
  if (!profile || profile.status !== 'active') {
    return { authorized: false, role: null };
  }
  if (profile.account_type === 'user') {
    return { authorized: false, role: null };
  }
  const entry = findAuthorizedAdminEntry(db, profile.email);
  if (entry && (profile.role === 'owner' || profile.role === 'admin')) {
    return { authorized: true, role: entry.role };
  }
  return { authorized: false, role: null };
}

export function sanitizeUserProfile(profile: DbProfile, viewerIsAdmin = false) {
  const { password_hash: _pw, oauth_identities, account_type: _accType, ...rest } = profile;
  if (viewerIsAdmin) {
    return {
      ...rest,
      providers: Array.isArray(oauth_identities) ? oauth_identities.map((i) => i.provider) : [],
    };
  }
  // Never reveal admin roles, admin counts, or internal flags to non-admin callers.
  return {
    ...rest,
    role: 'user' as const,
    providers: Array.isArray(oauth_identities) ? oauth_identities.map((i) => i.provider) : [],
  };
}

export function signSessionToken(
  payload: Omit<SignedSessionPayload, 'exp'> & { exp?: number },
  secret: string
): string {
  const full: SignedSessionPayload = {
    sub: payload.sub,
    email: normalizeEmail(payload.email),
    kind: payload.kind,
    authMethod: payload.authMethod,
    exp: payload.exp ?? Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string, secret: string): SignedSessionPayload | null {
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SignedSessionPayload>;
    if (!decoded?.sub || !decoded?.exp || Date.now() > decoded.exp) return null;
    const kind: SessionTokenKind = decoded.kind === 'admin' ? 'admin' : 'user';
    const authMethod =
      decoded.authMethod === 'password' ||
      decoded.authMethod === 'google' ||
      decoded.authMethod === 'facebook' ||
      decoded.authMethod === 'apple'
        ? decoded.authMethod
        : 'password';
    return {
      sub: decoded.sub,
      email: normalizeEmail(decoded.email),
      kind,
      authMethod,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function resolveOrCreateOAuthUser(
  db: DbState,
  input: OAuthUserInput,
  nowIso = new Date().toISOString()
): { ok: true; profile: DbProfile; created: boolean } | { ok: false; status: number; error: string } {
  const email = normalizeEmail(input.email);
  const providerUid = String(input.providerUid || '').trim();
  if (!providerUid) {
    return { ok: false, status: 400, error: 'Missing provider account identifier.' };
  }
  if (!email || !isValidEmail(email)) {
    return {
      ok: false,
      status: 400,
      error: 'A valid email address from your sign-in provider is required.',
    };
  }
  if (!input.emailVerified) {
    return {
      ok: false,
      status: 403,
      error: 'Please verify your email address with your sign-in provider before continuing.',
    };
  }

  const isRelay = Boolean(input.isPrivateRelay || isApplePrivateRelayEmail(email));

  // 1. Match existing regular user by exact (provider, providerUid) — prevents duplicate accounts across logins
  let profile = db.profiles.find(
    (p) =>
      p.account_type !== 'admin' &&
      Array.isArray(p.oauth_identities) &&
      p.oauth_identities.some((id) => id.provider === input.provider && id.providerUid === providerUid)
  );

  // 2. Match existing regular user by verified email (excluding admin-only accounts so OAuth never touches admin accounts)
  if (!profile) {
    profile = db.profiles.find(
      (p) =>
        p.account_type !== 'admin' &&
        p.role === 'user' &&
        p.email.toLowerCase() === email
    );
  }

  // 3. Also check legacy single-profile rows only if they are plain regular users
  if (!profile) {
    const legacy = db.profiles.find(
      (p) => p.id === providerUid && p.role === 'user' && p.account_type !== 'admin'
    );
    if (legacy) profile = legacy;
  }

  const identityRecord: OAuthIdentity = {
    provider: input.provider,
    providerUid,
    email,
    isPrivateRelay: isRelay,
    linkedAt: nowIso,
  };

  if (!profile) {
    const newId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const newProfile: DbProfile = {
      id: newId,
      email,
      full_name: input.fullName ? input.fullName.trim().slice(0, 120) : isRelay ? 'Apple Member' : null,
      avatar_url: input.avatarUrl ? input.avatarUrl.slice(0, 600) : null,
      role: 'user',
      account_type: 'user',
      status: 'active',
      created_at: nowIso,
      last_login_at: nowIso,
      password_hash: null,
      oauth_identities: [identityRecord],
    };
    db.profiles.push(newProfile);
    return { ok: true, profile: newProfile, created: true };
  }

  if (profile.status !== 'active') {
    return { ok: false, status: 403, error: 'This account is currently inactive.' };
  }

  // Never allow OAuth resolution to elevate role above 'user'
  profile.role = 'user';
  profile.account_type = 'user';
  if (input.fullName && !profile.full_name) {
    profile.full_name = input.fullName.trim().slice(0, 120);
  }
  if (input.avatarUrl && !profile.avatar_url) {
    profile.avatar_url = input.avatarUrl.slice(0, 600);
  }
  profile.last_login_at = nowIso;

  if (!Array.isArray(profile.oauth_identities)) {
    profile.oauth_identities = [];
  }
  const existingIdentity = profile.oauth_identities.find(
    (id) => id.provider === input.provider && id.providerUid === providerUid
  );
  if (!existingIdentity) {
    profile.oauth_identities.push(identityRecord);
  }

  return { ok: true, profile, created: false };
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

export function createPasswordResetToken(
  db: DbState,
  email: string,
  nowMs = Date.now()
): { rawToken: string; record: PasswordResetTokenRecord } {
  const cleanEmail = normalizeEmail(email);
  // Purge expired tokens and invalidate prior active tokens for the same email
  db.password_reset_tokens = (db.password_reset_tokens || []).filter(
    (t) => t.expiresAt > nowMs && !t.usedAt && t.email.toLowerCase() !== cleanEmail
  );

  const rawToken = crypto.randomBytes(24).toString('hex');
  const record: PasswordResetTokenRecord = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    tokenHash: hashResetToken(rawToken),
    expiresAt: nowMs + RESET_TOKEN_TTL_MS,
    usedAt: null,
    createdAt: new Date(nowMs).toISOString(),
  };
  db.password_reset_tokens.push(record);
  return { rawToken, record };
}

export function consumePasswordResetToken(
  db: DbState,
  rawToken: string,
  nowMs = Date.now()
): { ok: true; email: string } | { ok: false; error: string } {
  const clean = String(rawToken || '').trim();
  if (!clean) {
    return { ok: false, error: 'Reset token is required.' };
  }
  const incomingHashBuf = Buffer.from(hashResetToken(clean), 'hex');
  const match = (db.password_reset_tokens || []).find((entry) => {
    if (entry.usedAt || entry.expiresAt <= nowMs) return false;
    const storedBuf = Buffer.from(entry.tokenHash, 'hex');
    return storedBuf.length === incomingHashBuf.length && crypto.timingSafeEqual(storedBuf, incomingHashBuf);
  });

  if (!match) {
    return { ok: false, error: 'This password reset link or token is invalid or has expired.' };
  }

  match.usedAt = new Date(nowMs).toISOString();
  return { ok: true, email: match.email };
}

export function validateStrongAdminPassword(password: string): { ok: true } | { ok: false; error: string } {
  if (!password || password.length < 8) {
    return { ok: false, error: 'Admin password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password cannot exceed 128 characters.' };
  }
  return { ok: true };
}
