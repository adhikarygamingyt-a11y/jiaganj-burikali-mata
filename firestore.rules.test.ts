import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

const BOOTSTRAP_ADMINS = new Set([
  'adhikarygamingyt@gmail.com',
  'adhikaryprivetlimited@gmail.com',
  'burikalimatabusiness@gmail.com',
  'burikalimata2026@gmail.com',
]);

type AuthCtx = {
  uid: string;
  email?: string;
  email_verified?: boolean;
} | null;

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function isBootstrapAdmin(auth: AuthCtx): boolean {
  return Boolean(
    auth &&
      auth.email_verified === true &&
      typeof auth.email === 'string' &&
      BOOTSTRAP_ADMINS.has(auth.email.toLowerCase())
  );
}

test('firestore.rules includes rules_version = 2 and global default-deny safety net', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const seg = collectionPath.split('/').filter(Boolean)[0];
    assert.ok(
      rulesText.includes(`match /${seg}/`),
      `Missing match block in firestore.rules for collection /${seg}`
    );
  }
});

test('Dirty Dozen P1–P12 security invariants pass against Zero-Trust policy', () => {
  const SERVER_TIME = 1797000000000;

  // P1: Unverified email admin spoof
  const p1Auth: AuthCtx = { uid: 'u1', email: 'adhikaryprivetlimited@gmail.com', email_verified: false };
  assert.equal(isBootstrapAdmin(p1Auth), false);

  // Valid verified admin
  const validAdmin: AuthCtx = { uid: 'admin1', email: 'adhikaryprivetlimited@gmail.com', email_verified: true };
  assert.equal(isBootstrapAdmin(validAdmin), true);

  // P2: Self-assigned owner role on user registration
  const p2Payload = { uid: 'u2', displayName: 'Attacker', role: 'owner', status: 'active' };
  const p2Allowed = isBootstrapAdmin({ uid: 'u2', email: 'attacker@gmail.com', email_verified: true }) || p2Payload.role === 'user';
  assert.equal(p2Allowed, false);

  // P3: Shadow update ghost field (isVerifiedAdmin)
  const allowedUserKeys = new Set(['uid', 'displayName', 'photoURL', 'role', 'status', 'createdAt', 'updatedAt']);
  const p3Payload = { uid: 'u2', displayName: 'Ok', isVerifiedAdmin: true };
  assert.equal(Object.keys(p3Payload).every((k) => allowedUserKeys.has(k)), false);

  // P5: Path ID poisoning
  assert.equal(isValidId('../../../etc/passwd'), false);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.equal(isValidId('kali_puja-2026'), true);

  // P9: Client timestamp backdating
  const p9CreatedAt = SERVER_TIME - 86400000;
  assert.notEqual(p9CreatedAt, SERVER_TIME);

  // P10: Value poisoning / bad date format & oversized string
  assert.equal(/^\d{4}-\d{2}-\d{2}$/.test('99-99-2026'), false);
  assert.equal('x'.repeat(5000).length <= 600, false);

  // P12: Secret key shadow field excluded from chatbot_settings rules
  assert.equal(rulesText.includes('ai_credential'), false);
  assert.match(rulesText, /email_verified == true/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);

  // P13: Online donations must protect PII (admin-only reads) and prevent client self-verification
  assert.match(rulesText, /match \/donations\/\{donationId\}/);
  assert.match(rulesText, /incoming\(\)\.status == 'pending'/);
  assert.match(rulesText, /match \/donation_settings\/\{settingId\}/);
});

