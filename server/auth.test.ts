import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEEDED_ADMIN_ACCOUNTS,
  consumePasswordResetToken,
  createPasswordResetToken,
  isApplePrivateRelayEmail,
  isAuthorizedAdminSession,
  resolveOrCreateOAuthUser,
  sanitizeUserProfile,
  signSessionToken,
  validateStrongAdminPassword,
  verifySessionToken,
} from './auth';
import { hashPassword, verifyPassword, type DbProfile, type DbState } from './db';
import { consumeOAuthState, createOAuthState } from './oauthHelpers';

function makeMockDb(): DbState {
  const now = '2026-12-13T00:00:00.000Z';
  return {
    site_config: [],
    site_logo: [],
    gallery: [],
    feedback: [],
    profiles: [],
    admins: [],
    admin_accounts: [
      { email: 'adhikarygamingyt@gmail.com', role: 'owner', created_by: null, created_at: now },
      { email: 'burikalimata2026@gmail.com', role: 'admin', created_by: null, created_at: now },
    ],
    temple_hours: [],
    temple_special_hours: [],
    website_sections: [],
    faq_entries: [],
    social_updates: [],
    social_stats_cache: [],
    social_stats_history: [],
    social_api_settings: [],
    chatbot_settings: [],
    chatbot_knowledge: [],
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
    festival_settings: {
      autoUpdateEnabled: true,
      bannerVisible: true,
      aiEnrichmentEnabled: true,
      customAnnouncement: '',
      specialAnnouncement: '',
      lastSyncedAt: null,
      lastSyncSource: null,
    },
    festival_overrides: [],
    festival_snapshot: null,
    donation_settings: {
      id: 1,
      enabled: true,
      upiId: '8170847192@fam',
      payeeName: 'Shri Shri Buri Kali Mata',
      description: 'Donation for Maa Burikali Mata',
      customQrDataUrl: null,
      updatedAt: now,
    },
    donations: [],
    password_reset_tokens: [],
  };
}

test('Google, Facebook, and Apple Sign-In create regular user accounts without duplicates and support Apple Private Relay', () => {
  const db = makeMockDb();

  // 1. Google first-time sign-in
  const g1 = resolveOrCreateOAuthUser(db, {
    provider: 'google',
    providerUid: 'google-uid-1',
    email: 'devotee1@example.com',
    emailVerified: true,
    fullName: 'Devotee One',
    avatarUrl: 'https://example.com/a.jpg',
  });
  assert.equal(g1.ok, true);
  if (!g1.ok) return;
  assert.equal(g1.created, true);
  assert.equal(g1.profile.role, 'user');
  assert.equal(g1.profile.account_type, 'user');

  // 2. Same user signs in again with Google -> no duplicate
  const g2 = resolveOrCreateOAuthUser(db, {
    provider: 'google',
    providerUid: 'google-uid-1',
    email: 'devotee1@example.com',
    emailVerified: true,
    fullName: 'Devotee One',
    avatarUrl: null,
  });
  assert.equal(g2.ok, true);
  if (!g2.ok) return;
  assert.equal(g2.created, false);
  assert.equal(g2.profile.id, g1.profile.id);
  assert.equal(db.profiles.length, 1);

  // 3. Same user signs in with Facebook using same verified email -> links seamlessly without duplicate
  const fb = resolveOrCreateOAuthUser(db, {
    provider: 'facebook',
    providerUid: 'fb-uid-100',
    email: 'devotee1@example.com',
    emailVerified: true,
    fullName: 'Devotee FB',
    avatarUrl: null,
  });
  assert.equal(fb.ok, true);
  if (!fb.ok) return;
  assert.equal(fb.created, false);
  assert.equal(fb.profile.id, g1.profile.id);
  assert.equal(fb.profile.oauth_identities?.length, 2);

  // 4. Apple Sign-In with private email relay creates & reuses same user across subsequent logins
  const relayEmail = 'xyz987@privaterelay.appleid.com';
  assert.equal(isApplePrivateRelayEmail(relayEmail), true);
  const a1 = resolveOrCreateOAuthUser(db, {
    provider: 'apple',
    providerUid: 'apple-sub-0001',
    email: relayEmail,
    emailVerified: true,
    fullName: 'Ananya Roy',
    avatarUrl: null,
    isPrivateRelay: true,
  });
  assert.equal(a1.ok, true);
  if (!a1.ok) return;
  assert.equal(a1.created, true);
  assert.equal(a1.profile.role, 'user');
  assert.equal(a1.profile.oauth_identities?.[0]?.isPrivateRelay, true);

  // Subsequent Apple sign-in omits name -> preserves initial full_name and avoids duplicate
  const a2 = resolveOrCreateOAuthUser(db, {
    provider: 'apple',
    providerUid: 'apple-sub-0001',
    email: relayEmail,
    emailVerified: true,
    fullName: null,
    avatarUrl: null,
  });
  assert.equal(a2.ok, true);
  if (!a2.ok) return;
  assert.equal(a2.created, false);
  assert.equal(a2.profile.id, a1.profile.id);
  assert.equal(a2.profile.full_name, 'Ananya Roy');
  assert.equal(db.profiles.length, 2);
});

test('OAuth login NEVER grants admin access or alters admin profile even if email matches an admin email', () => {
  const db = makeMockDb();
  const adminEmail = SEEDED_ADMIN_ACCOUNTS[0].email;
  const adminProfile: DbProfile = {
    id: 'admin-1',
    email: adminEmail,
    full_name: 'Temple Owner',
    avatar_url: null,
    role: 'owner',
    account_type: 'admin',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    last_login_at: null,
    password_hash: hashPassword('StrongPass123!'),
  };
  db.profiles.push(adminProfile);

  // Sign in via Google using same email -> creates/uses a regular user profile, does NOT touch admin profile
  const oauthAttempt = resolveOrCreateOAuthUser(db, {
    provider: 'google',
    providerUid: 'google-attacker-check',
    email: adminEmail,
    emailVerified: true,
    fullName: 'OAuth Session',
    avatarUrl: null,
  });
  assert.equal(oauthAttempt.ok, true);
  if (!oauthAttempt.ok) return;
  assert.equal(oauthAttempt.profile.role, 'user');
  assert.equal(oauthAttempt.profile.account_type, 'user');
  assert.notEqual(oauthAttempt.profile.id, adminProfile.id);

  // Even if someone inspects admin session guard with user token kind, it is strictly denied
  const secret = 'test-secret-0123456789abcdef0123456789';
  const oauthToken = signSessionToken(
    { sub: oauthAttempt.profile.id, email: adminEmail, kind: 'user', authMethod: 'google' },
    secret
  );
  const verifiedOauth = verifySessionToken(oauthToken, secret);
  assert.ok(verifiedOauth);
  assert.equal(isAuthorizedAdminSession(db, oauthAttempt.profile, verifiedOauth.kind).authorized, false);
  assert.equal(isAuthorizedAdminSession(db, adminProfile, 'user').authorized, false);

  // Only Admin Email + Password ('admin' kind) authorizes admin session
  const adminToken = signSessionToken(
    { sub: adminProfile.id, email: adminEmail, kind: 'admin', authMethod: 'password' },
    secret
  );
  const verifiedAdmin = verifySessionToken(adminToken, secret);
  assert.ok(verifiedAdmin);
  const adminCheck = isAuthorizedAdminSession(db, adminProfile, verifiedAdmin.kind);
  assert.equal(adminCheck.authorized, true);
  assert.equal(adminCheck.role, 'owner');
});

test('sanitizeUserProfile prevents admin role/identity exposure to non-admin callers', () => {
  const adminProfile: DbProfile = {
    id: 'adm-9',
    email: 'owner@example.com',
    full_name: 'Owner',
    avatar_url: null,
    role: 'owner',
    account_type: 'admin',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    last_login_at: null,
    password_hash: 'salt:secret',
  };
  const publicView = sanitizeUserProfile(adminProfile, false);
  assert.equal(publicView.role, 'user');
  assert.equal('password_hash' in publicView, false);
  assert.equal('account_type' in publicView, false);

  const adminView = sanitizeUserProfile(adminProfile, true);
  assert.equal(adminView.role, 'owner');
  assert.equal('password_hash' in adminView, false);
});

test('Password hashing, strong admin password validation, and single-use reset tokens work securely', () => {
  assert.equal(validateStrongAdminPassword('12345').ok, false);
  assert.equal(validateStrongAdminPassword('Admin#2026').ok, true);

  const hash = hashPassword('MyTempleSecret#99');
  assert.equal(verifyPassword('MyTempleSecret#99', hash), true);
  assert.equal(verifyPassword('wrong-pass', hash), false);

  const db = makeMockDb();
  const { rawToken, record } = createPasswordResetToken(db, 'adhikarygamingyt@gmail.com', 1000);
  assert.notEqual(record.tokenHash, rawToken);

  // Expired check
  const expired = consumePasswordResetToken(db, rawToken, record.expiresAt + 1);
  assert.equal(expired.ok, false);

  // Fresh single-use consumption
  const fresh = createPasswordResetToken(db, 'adhikarygamingyt@gmail.com', 2000);
  const firstUse = consumePasswordResetToken(db, fresh.rawToken, 3000);
  assert.deepEqual(firstUse, { ok: true, email: 'adhikarygamingyt@gmail.com' });

  // Replay blocked
  const replay = consumePasswordResetToken(db, fresh.rawToken, 3500);
  assert.equal(replay.ok, false);
});

test('OAuth state nonce protects against Login CSRF and cross-provider replay', () => {
  const { state, nonce } = createOAuthState('facebook');
  assert.equal(consumeOAuthState('apple', state, nonce), false); // removed & rejected on mismatch

  const fb2 = createOAuthState('facebook');
  assert.equal(consumeOAuthState('facebook', fb2.state, 'wrong-nonce'), false);

  const fb3 = createOAuthState('facebook');
  assert.equal(consumeOAuthState('facebook', fb3.state, fb3.nonce), true);
  assert.equal(consumeOAuthState('facebook', fb3.state, fb3.nonce), false); // single-use
});
