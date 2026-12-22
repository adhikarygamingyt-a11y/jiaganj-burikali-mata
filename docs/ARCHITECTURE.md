# System Architecture

This document describes the actual architecture of the **Shri Shri Buri Kali Mata Temple** multi-platform repository.

## High-Level Diagram

```text
+-------------------------------------------------------------------------+
|                        CLIENT SURFACES (Single Codebase)                |
|  Public Web & PWA (Vite 8 + vite-plugin-pwa)                            |
|  Admin Console (/admin, /dashboard)                                     |
|  Capacitor 7 Android APK (MainActivity.java, SDK 35, edge-to-edge)      |
+------------------------------------+------------------------------------+
                                     |
                     src/lib/supabase.ts (Unified API Adapter)
           [Same-origin /api/* | Optional VITE_API_BASE_URL | Optional Supabase]
                                     |
+------------------------------------+------------------------------------+
|                     EXPRESS 4 BACKEND (server.ts :3000)                 |
|  Dev: Vite Middleware Mounted   |   Prod: Static dist/ + SPA Fallback   |
|  Realtime: SSE (/api/realtime)  |   Health: /api/health                 |
+----+--------------+--------------+--------------+--------------+--------+
     |              |              |              |              |
+----v-----+ +------v------+ +-----v------+ +-----v------+ +-----v------+
| Auth/RBAC| | Gemini Chat | |  Panjika   | | Donations  | |  AI Brain  |
| auth.ts  | | geminiClient| | panjika.ts | |donations.ts| | aiBrain.ts |
| oauth    | | chatPrompt  | |festivals.ts| | UTR + CSV  | | Lock+Undo  |
+----+-----+ +------+------+ +-----+------+ +-----+------+ +-----+------+
     |              |              |              |              |
+----v--------------v--------------v--------------v--------------v--------+
|                    PERSISTENCE & EXTERNAL INTEGRATIONS                  |
|  Runtime JSON Store: data/temple-db.json (auto-created, gitignored)     |
|  Session Secret:     data/.session-secret (mode 0600, gitignored)       |
|  Firebase Client/Rules: src/firebase.ts, firebase-blueprint.json        |
|  External APIs: @google/genai, optional Facebook/Apple OAuth, Resend    |
+-------------------------------------------------------------------------+
```

## Frontend Routes (`src/Router.tsx`)

| Route | Component / Page | Auth Boundary |
| :--- | :--- | :--- |
| `/` | `src/App.tsx` | Public (visit tracking enabled) |
| `/hours` | `src/pages/HoursPage.tsx` | Public |
| `/panjika` | `src/pages/PanjikaPage.tsx` | Public |
| `/user-login` | `src/pages/UserLoginPage.tsx` | Public |
| `/account` | `src/pages/AccountPage.tsx` | Authenticated devotee session |
| `/login` | `src/pages/LoginPage.tsx` | Public admin login / first-run owner bootstrap |
| `/admin` | `src/pages/AdminPage.tsx` | Backend-verified `admin` / `owner` |
| `/dashboard` | `src/pages/DashboardPage.tsx` | Backend-verified `admin` / `owner` |

Global shell mounts: `TempleBgmPlayer` (public routes), `HelperWidget`, `OfflineIndicator`, and toast provider.

## Backend Modules (`server.ts` & `server/`)

| Module | Responsibility |
| :--- | :--- |
| `server.ts` | Express entrypoint, CORS, JSON parser (`12mb`), SSE stream, REST APIs, generic `/api/db/:table` endpoint, Vite dev middleware / static `dist/` serving |
| `server/db.ts` | `DbState` schema, auto-init of `data/temple-db.json`, atomic temp-file-rename saves (`saveDb`), `getSessionSecret()`, `scrypt` password hashing |
| `server/auth.ts` | Email normalization, `SEEDED_ADMIN_ACCOUNTS`, strict `isAuthorizedAdminSession`, `sanitizeUserProfile`, OAuth user resolution (never escalates to admin), HMAC-SHA256 session tokens, single-use reset tokens |
| `server/oauthHelpers.ts` | `APP_URL` / origin helpers, single-use CSRF OAuth state cookies, Apple JWT client secret generation |
| `server/geminiClient.ts` | `@google/genai` client (`gemini-3.5-flash-lite` primary, `gemini-4-hydrogen` fallback), `buildInteractionInputFromHistory`, throttling, deduplication, retry backoff |
| `server/chatPrompt.ts` | Intent classifier (`greeting`, `casual`, `temple`, `website`, `general_knowledge`), Bengali-first system prompt builder, verified offline knowledge responder |
| `server/panjika.ts` | Astronomical West Bengal Drik/Lahiri Bangla Panjika engine anchored to Jiaganj (`24.2333° N, 88.2667° E`, IST `UTC+05:30`) |
| `server/festivals.ts` | Automated festival calendar roll-forward, locked/hidden admin override protection, optional Gemini enrichment |
| `server/donations.ts` | UPI ID, amount, and UTR validation; duplicate active-UTR detection; UPI deep link builder; stats calculator; PII-safe public config; formula-safe CSV builder |
| `server/aiBrain.ts` | Website issue scanner, health check, optional AI research, protected-field locking, and reversible history rollback |

## Related Documents

- [`docs/API_REFERENCE.md`](./API_REFERENCE.md)
- [`docs/DATABASE.md`](./DATABASE.md)
- [`docs/SECURITY.md`](./SECURITY.md)
- [`docs/ANDROID_BUILD.md`](./ANDROID_BUILD.md)
