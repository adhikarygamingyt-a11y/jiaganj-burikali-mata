# Security Checklist

Verify every item before distributing the package or launching publicly.

## Secret & Privacy Hygiene
- [ ] No `.env` or `.env.local` file included in Git or exported ZIP
- [ ] No `data/` directory (`temple-db.json`, `.session-secret`) included in Git or exported ZIP
- [ ] No `private-archive/` directory included in Git or exported ZIP
- [ ] No API keys (`GEMINI_API_KEY`, `RESEND_API_KEY`), OAuth secrets (`GOCSPX-*`, Facebook/Apple keys), or private signing keystores present in code, docs, or examples
- [ ] No real donor PII (names, phone numbers, emails, UTRs) in `examples/` or docs
- [ ] Any previously leaked OAuth client secret or API key rotated in its provider console

## Application & Firebase Controls
- [ ] Devotee OAuth accounts (`Google`, `Facebook`, `Apple`) cannot access `/admin` or `/dashboard`
- [ ] `firestore.rules` passes `npx eslint firestore.rules` with zero errors
- [ ] `GET /api/donations/config` omits donor PII and UTR strings
- [ ] `GET /api/donations/admin/export` neutralizes spreadsheet formula prefixes
- [ ] `POST /api/donations/submit-utr` leaves records in `pending` status (no auto-verification)

## Pending Codebase Hardening (Track Before Public Launch)
- [ ] Replace reflected CORS (`server.ts:450–457`) with strict `ALLOWED_ORIGINS` allowlist
- [ ] Enforce Origin / CSRF header validation on cookie-authenticated mutations
- [ ] Add Express rate limiting to auth, donation, and `/api/db/:table` endpoints
- [ ] Add HTTP security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`)
- [ ] Set a stable `SESSION_SECRET` env var in production
- [ ] Run Firestore rules against the real Firebase Rules Emulator (`@firebase/rules-unit-testing`)
- [ ] Review `android:allowBackup="true"` in `android/app/src/main/AndroidManifest.xml`
