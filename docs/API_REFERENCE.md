# API Reference

All routes below are verified directly against `server.ts`. Base URL is same-origin in web mode (default `http://localhost:3000`) or `VITE_API_BASE_URL` in standalone Android APK mode.

## Health, Realtime & Generic DB Query

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Liveness probe returning `{ ok, mode, timestamp }`. |
| `GET` | `/api/realtime` | Public | Server-Sent Events (SSE) stream emitting `connected` and live table updates. |
| `POST` | `/api/db/:table` | Mixed (enforced per table) | Controlled query layer supporting read/filter/order/limit and admin-gated mutations. |

## Authentication & RBAC

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/session` | Public | Returns current session, `authKind` (`user` \| `admin`), and sanitized profile. |
| `GET` | `/api/auth/user/providers` | Public | Reports enabled devotee login providers (Google, Facebook, Apple). |
| `GET` | `/api/auth/admin/setup-status` | Public | Reports whether first-run owner bootstrap is required. |
| `POST` | `/api/auth/admin/bootstrap-owner` | First-run only | Claims initial owner account password securely (`scrypt`). |
| `POST` | `/api/auth/admin/login` | Public | Admin email/password login returning signed `admin` session token. |
| `POST` | `/api/auth/admin/forgot-password` | Public | Issues single-use 15-minute reset token (emails via Resend if configured). |
| `POST` | `/api/auth/admin/reset-password` | Public (token) | Consumes reset token and saves new admin password. |
| `POST` | `/api/auth/admin/change-password` | Admin | Changes authenticated admin's password. |
| `POST` | `/api/auth/login` | Public | Devotee email/password login (`user` session). |
| `POST` | `/api/auth/signup` | Public | Devotee account creation (`user` session). |
| `POST` | `/api/auth/firebase-login` | Public (Firebase ID token) | Verifies Firebase ID token and creates a `user` session only (never `admin`). |
| `GET` | `/api/auth/oauth/facebook/url` | Public | Starts server-side Facebook OAuth with CSRF state cookie. |
| `GET` | `/auth/callback/facebook` | OAuth callback | Handles Facebook OAuth callback (also registered with trailing `/`). |
| `GET` | `/api/auth/oauth/apple/url` | Public | Starts server-side Sign in with Apple with CSRF state cookie. |
| `ALL` | `/auth/callback/apple` | OAuth callback | Handles Apple OAuth form_post/GET callback (also registered with trailing `/`). |
| `POST` | `/api/auth/logout` | Session | Clears session cookie. |
| `POST` | `/api/auth/update-user` | Authenticated | Updates user profile fields permitted for caller role. |
| `POST` | `/api/auth/reset-password` | Public | Devotee reset endpoint. |
| `POST` | `/api/functions/admin-auth` | Admin (`whoami`/actions) | Admin identity check and admin-management actions. |
| `POST` | `/api/functions/create-admin` | Owner | Provisions an authorized admin account. |

## AI Assistant & Social Sync

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/functions/chat-ai` | Public (`status`, `ask`) / Admin (`save_key`, `test_connection`) | Bengali-first Gemini chatbot using `@google/genai` Interactions API. |
| `POST` | `/api/functions/social-sync` | Admin | Syncs configured YouTube, Instagram, and Facebook follower caches. |

## Background Devotional Music (BGM)

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bgm/state` | Public | Returns active BGM playback state. |
| `GET` | `/api/bgm/custom` | Public | Lists uploaded custom BGM metadata. |
| `GET` | `/api/bgm/file/:id` | Public | Streams custom BGM audio file. |
| `POST` | `/api/bgm/control` | Admin | Updates BGM enabled, play/pause, mute, loop, volume, or active track. |
| `POST` | `/api/bgm/upload` | Admin | Uploads custom devotional audio track. |
| `POST` | `/api/bgm/replace/:id` | Admin | Replaces an existing custom audio track. |
| `DELETE` | `/api/bgm/file/:id` | Admin | Deletes a custom audio track. |

## Smart Bangla Panjika & Automated Festivals

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/panjika/today` | Public | Computes today's Panjika snapshot in `Asia/Kolkata` (IST). |
| `GET` | `/api/panjika/day` | Public | Computes Panjika details for a requested date. |
| `GET` | `/api/panjika/month` | Public | Returns full Bengali/Gregorian month calendar data. |
| `GET` | `/api/panjika/year` | Public | Returns annual festival/sankranti summary. |
| `GET` | `/api/panjika/upcoming` | Public | Lists upcoming tithis/events from `server/panjika.ts`. |
| `GET` | `/api/festivals/upcoming` | Public | Returns automated upcoming festival calendar & banner. |
| `POST` | `/api/festivals/settings` | Admin | Updates auto-update, banner visibility, and announcements. |
| `POST` | `/api/festivals/override` | Admin | Creates/updates locked manual festival override. |
| `DELETE` | `/api/festivals/override/:id` | Admin | Deletes a manual override. |
| `POST` | `/api/festivals/sync` | Admin | Recomputes calendar and runs optional Gemini enrichment. |

## Online UPI Donations

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/donations/config` | Public | Returns sanitized UPI config + aggregate verified stats (no donor PII or UTRs). |
| `POST` | `/api/donations/submit-utr` | Public | Validates amount & UTR, blocks active duplicate UTRs, stores record as `pending`. |
| `POST` | `/api/donations/check-status` | Public | Looks up donation verification status by reference code / UTR. |
| `GET` | `/api/donations/admin` | Admin | Lists donation records and stats for review. |
| `POST` | `/api/donations/admin/settings` | Admin | Updates UPI ID, payee name, description, enabled flag, or custom QR. |
| `POST` | `/api/donations/admin/:id/status` | Admin | Marks donation `pending`, `verified`, or `failed` with optional note/reason. |
| `DELETE` | `/api/donations/admin/:id` | Admin | Deletes a donation record. |
| `GET` | `/api/donations/admin/export` | Admin | Downloads formula-safe UTF-8 CSV export (`\uFEFF` BOM + `sanitizeCsvCell`). |

## Admin AI Brain

| Method | Path | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/ai-brain/status` | Admin | Returns settings, issues, proposals, history, research reports, health check, and logs. |
| `POST` | `/api/ai-brain/settings` | Admin | Updates `autoScanEnabled` / `autoSafeFixEnabled`. |
| `POST` | `/api/ai-brain/scan` | Admin | Scans site config/content for broken links, spelling, duplicates, or outdated dates. |
| `POST` | `/api/ai-brain/health` | Admin | Runs backend/AI health check. |
| `POST` | `/api/ai-brain/research` | Admin | Runs AI-assisted research topic query when Gemini key is configured. |
| `POST` | `/api/ai-brain/proposals/:id/approve` | Admin | Approves and applies a proposal (logs reversible history). |
| `POST` | `/api/ai-brain/proposals/:id/reject` | Admin | Rejects a pending proposal. |
| `POST` | `/api/ai-brain/rollback/:historyId` | Admin | Reverts an applied change back to `beforeValue`. |

See fictional payloads in [`examples/sample-api-request.json`](../examples/sample-api-request.json) and [`examples/sample-api-response.json`](../examples/sample-api-response.json).
