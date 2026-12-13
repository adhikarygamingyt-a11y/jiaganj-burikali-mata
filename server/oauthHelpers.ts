import crypto from 'node:crypto';
import type { OAuthProviderName } from './auth';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;

interface PendingOAuthStateEntry {
  provider: OAuthProviderName;
  nonceHash: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __bkmOAuthPendingStates?: Map<string, PendingOAuthStateEntry>;
};

const pendingStates = (globalStore.__bkmOAuthPendingStates ??= new Map());

export const OAUTH_STATE_COOKIE_NAME = 'bkm_oauth_state_nonce';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return true; // Native / same-server / Capacitor requests may omit Origin or use app scheme
  if (originHeader === getExpectedOrigin()) return true;
  if (originHeader === 'http://localhost:3000' || originHeader === 'https://localhost' || originHeader === 'capacitor://localhost') {
    return true;
  }
  return false;
}

export function getOAuthRedirectUri(provider: 'facebook' | 'apple'): string {
  return `${getAppUrl()}/auth/callback/${provider}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(provider: OAuthProviderName): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  expectedProvider: OAuthProviderName,
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.provider !== expectedProvider) return false;
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function buildAppleClientSecretJwt(): string | null {
  const clientId = process.env['APPLE_CLIENT_ID']?.trim();
  const teamId = process.env['APPLE_TEAM_ID']?.trim();
  const keyId = process.env['APPLE_KEY_ID']?.trim();
  const rawPrivateKey = process.env['APPLE_PRIVATE_KEY']?.trim();
  if (!clientId || !teamId || !keyId || !rawPrivateKey) return null;

  const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'ES256', kid: keyId })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: teamId,
      iat: now,
      exp: now + 300,
      aud: 'https://appleid.apple.com',
      sub: clientId,
    })
  ).toString('base64url');

  const signer = crypto.createSign('SHA256');
  signer.update(`${header}.${payload}`);
  const derOrRaw = signer.sign({ key: privateKey, dsaEncoding: 'ieee-p1363' });
  const sig = Buffer.from(derOrRaw).toString('base64url');
  return `${header}.${payload}.${sig}`;
}

export function renderOAuthCallbackHtml(params: {
  success: boolean;
  provider: OAuthProviderName;
  errorMessage?: string;
}): string {
  const payload = params.success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: params.provider }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: params.provider,
        error: params.errorMessage || 'Authentication failed',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = params.success
    ? 'Sign-in completed successfully. Returning to Buri Kali Mata…'
    : 'Sign-in could not be completed. You may close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Sign In Callback</title></head>
  <body style="font-family:system-ui,sans-serif;padding:24px;background:#0b0608;color:#f4e8d6;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          try { window.opener.postMessage(msg, window.location.origin); } catch (e) {}
          window.close();
        } else {
          window.location.href = msg.type === 'OAUTH_AUTH_SUCCESS' ? '/account' : '/user-login';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
