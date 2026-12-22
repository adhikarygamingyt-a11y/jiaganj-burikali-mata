# Known Limitations & External Dependencies

Transparency list of current technical limitations, external services, and open gaps in the repository.

## 1. Architecture & Persistence Limitations
- **Local JSON Runtime Database:** `server/db.ts` persists active server data to `data/temple-db.json` using atomic temp-file rename. This is safe only for single-instance hosting with persistent disk; it does **not** support horizontal multi-instance scaling or ephemeral serverless containers without migrating writes to Firestore (`firebase-blueprint.json`) or another durable database.
- **Hybrid Data Layer:** Both `server/db.ts` (JSON) and `src/firebase.ts` (Firestore) exist side by side. Confirm which store is authoritative before running migrations.

## 2. Security Hardening Gaps
- **Permissive CORS (`server.ts:450–457`):** Reflects any request `Origin` with `Access-Control-Allow-Credentials: true`. Must be replaced with a strict allowlist before wide public launch.
- **Missing Uniform CSRF Checks:** Cookie-authenticated mutation routes need explicit origin/custom-header enforcement.
- **Missing Global Express Rate Limiting & Security Headers:** Only Gemini API calls have built-in throttling; login/donation/db routes lack Express rate limiting and `helmet`-style HTTP headers.
- **Static Rules Tests:** `firestore.rules.test.ts` does not execute against the real Firebase Rules Emulator.
- **Client Token Persistence:** `src/lib/supabase.ts` stores session tokens in `localStorage`.

## 3. Payment & Financial Limitations
- **No Automated UPI/Bank Reconciliation:** Valid UTR format checks and duplicate blocking do **not** confirm funds arrived. Every submission starts as `pending` and requires manual admin verification against official bank/UPI statements.

## 4. Packaging & Repository Observations
- **Missing External Inputs in Workspace:** During package completion, no standalone uploaded `.zip` archive or `agency.txt` file was present in the repository root; packaging followed the actual live workspace files and the requested Agensi package structure.
- **Encrypted & Archived Skill Files:** The repository contains `SKILL.md.locked` and `private-archive/SKILL.md`. Both are excluded from the unencrypted export archive (`data/` is also excluded) to protect private files.
- **Contact Metadata Synchronization:** Default source code (`src/lib/constants.ts`) and `LICENSE` still reference `burikalimatabusiness@gmail.com` and older address/social query strings. Verify and synchronize official contact details across source, `chatPrompt.ts`, and `LICENSE` before public distribution.
- **Duplicate Android Workflows:** `.github/workflows/build-android-apk.yml` and `.github/workflows/build-apk.yml` both trigger on pushes to `main`. Consider consolidating to a single workflow if duplicate CI runs are unwanted.
- **Missing `package.json` `"test"` Script:** Automated tests run via `npx --yes tsx --test ...`.
- **Placeholder `package.json` Name/Version:** Currently `"name": "react-example"`, `"version": "0.0.0"`.

## 5. External Dependencies
- **Google Gemini API (`GEMINI_API_KEY`)**: Required for live AI chatbot responses, AI Brain research, and optional festival enrichment.
- **Firebase Auth / Firestore**: Configured via `firebase-applet-config.json` and `firestore.rules`; requires enabling desired sign-in providers in Firebase Console.
- **Optional OAuth / Email Providers**: Facebook OAuth, Sign in with Apple, Resend email, and optional Supabase require separate external credentials.
- **GitHub Actions Runners**: Required for cloud-based Android APK compilation if JDK 21 and Android SDK 35 are not installed locally.
