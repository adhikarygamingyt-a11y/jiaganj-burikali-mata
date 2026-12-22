# Security Architecture & Hardening Status

This document accurately reflects **implemented safeguards** alongside **known pending hardening items** identified in the actual codebase.

## Implemented Safeguards

1. **Dual-Boundary Authentication (`server/auth.ts`):**
   - Devotee OAuth (`Google`, `Facebook`, `Apple`, including Private Relay emails) creates `user` sessions only and cannot authorize `/admin` or `/dashboard`.
   - `isAuthorizedAdminSession` requires `tokenKind === 'admin'`, active profile status, `account_type !== 'user'`, and membership in `admin_accounts` / `SEEDED_ADMIN_ACCOUNTS`.
   - `sanitizeUserProfile` strips `password_hash`, `oauth_identities`, and admin role flags from non-admin responses.
2. **Password & Token Security (`server/db.ts`, `server/auth.ts`):**
   - Passwords hashed with Node `crypto.scryptSync` + 16-byte random salt and verified with `crypto.timingSafeEqual`.
   - Session tokens signed with HMAC-SHA256 and checked with timing-safe comparison.
   - Password reset tokens stored as SHA-256 hashes, single-use, 15-minute expiry (`RESET_TOKEN_TTL_MS`).
3. **OAuth Login CSRF Protection (`server/oauthHelpers.ts`):**
   - Server-side Facebook & Apple OAuth flows use single-use state nonce cookies (`bkm_oauth_state_nonce`).
4. **Firestore Security Rules (`firestore.rules`, `security_spec.md`):**
   - Global default-deny fallback (`match /{document=**} { allow read, write: if false; }`).
   - `email_verified == true` required for writes and admin elevation.
   - Split-collection PII isolation (`/users/{uid}/private/info`).
   - Strict `hasAll` / `hasOnly` schema checks, ID regex validation, string length caps, and `request.time` integrity on all collections.
   - Validated by `npx eslint firestore.rules` (0 errors/warnings).
5. **Donation Safety (`server/donations.ts`):**
   - Submissions always enter `pending` status — never auto-verified based solely on UTR format.
   - Public config strips donor PII and UTRs.
   - CSV export neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) via `sanitizeCsvCell`.
6. **Secret & Repository Hygiene (`.gitignore`):**
   - Excludes `.env*` (except `.env.example`), `data/`, `private-archive/`, `SKILL.md`, `debug.keystore`, `*.apk`, `*.aab`, and generated native build folders.
7. **Gemini AI Protection (`server/geminiClient.ts`):**
   - API keys remain server-side only (never in `VITE_*` variables).
   - Built-in burst throttling, sliding window limits, in-flight deduplication, and exponential retry backoff.

## Known Pending Security Improvements (Honest Backlog)

Do **not** treat this project as certified until these codebase gaps are addressed:

| Priority | Area | Observed State in Current Code | Recommended Fix |
| :--- | :--- | :--- | :--- |
| Critical | CORS Policy (`server.ts:450–457`) | Reflects any `req.headers.origin` into `Access-Control-Allow-Origin` with `Access-Control-Allow-Credentials: true`. | Replace with a strict `ALLOWED_ORIGINS` allowlist. |
| Critical | CSRF Checks on Cookie Mutations (`server.ts`) | Cookie-authenticated `POST`/`PUT`/`PATCH`/`DELETE` routes lack uniform `Origin` allowlist or custom-header verification. | Add origin + CSRF header middleware for cookie-authenticated mutations. |
| High | Global API Rate Limiting (`server.ts`) | Only Gemini chat has throttling; login, signup, forgot-password, donation submit/status, and `/api/db/:table` have no Express rate limiter. | Add per-IP / per-route rate limiting middleware. |
| High | HTTP Security Headers (`server.ts`) | No `helmet` or explicit `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, or `Permissions-Policy` headers. | Add security header middleware compatible with iframe embedding where needed. |
| High | Production Session Secret (`server/db.ts`) | Falls back to local `data/.session-secret` file if `SESSION_SECRET` env var is unset or short. | Enforce stable `SESSION_SECRET` environment variable in production deployments. |
| Medium | Android Backup Setting (`AndroidManifest.xml`) | `android:allowBackup="true"` is enabled. | Review/disable backup if WebView local state contains sensitive session references. |
| Medium | Client Token Storage (`src/lib/supabase.ts`) | Stores auth tokens in `localStorage`. | Migrate to in-memory tokens or strictly scoped `HttpOnly` cookies with CSRF checks. |
| Medium | Firestore Rules Emulator Testing | `firestore.rules.test.ts` performs static regex/logic checks rather than running against the Firebase Rules Emulator. | Add `@firebase/rules-unit-testing` emulator tests in CI. |

## Never Include in Packages or Git

- `.env` files containing real values
- `data/.session-secret` or `data/temple-db.json`
- `private-archive/`
- Firebase service account private keys
- OAuth client secrets (`GOCSPX-*`, Facebook secret, Apple private key)
- Real donor records, UTRs, phone numbers, or emails
- Production Android signing keystores (`.jks`, `.keystore`)
