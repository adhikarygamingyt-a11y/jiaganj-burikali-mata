# Environment Configuration

All environment variables below are verified directly against `server.ts`, `server/db.ts`, `server/oauthHelpers.ts`, and `src/lib/supabase.ts`.

A safe template with empty placeholders is provided at [`.env.example`](../.env.example). See [`examples/sample-environment.txt`](../examples/sample-environment.txt) for a fictional annotated example.

## Server-Side Variables (Never Expose to Frontend)

| Variable | Required | Default | Read In | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `PORT` | Optional | `3000` | `server.ts` | HTTP port Express binds to. |
| `NODE_ENV` | Optional | — | `server.ts` | When `production`, enables secure cookie checks and serves static `dist/` instead of Vite dev middleware. |
| `APP_URL` | Recommended (prod / OAuth) | `http://localhost:3000` | `server.ts`, `server/oauthHelpers.ts` | Public HTTPS origin used for OAuth callbacks and cookie security detection. |
| `SESSION_SECRET` | Recommended (prod, `>= 16` chars) | Auto-generated file `data/.session-secret` | `server/db.ts` | HMAC-SHA256 signing secret for `bkm_session` tokens. Set a stable random value in production so restarts do not invalidate sessions. |
| `GEMINI_API_KEY` | Optional (required for live AI features) | — | `server.ts` | Server-side API key for `@google/genai` chatbot, AI Brain scan/research, and AI festival enrichment. Admins can also save an override key in Admin -> Chatbot. |
| `FACEBOOK_APP_ID` | Optional | — | `server.ts` | Enables direct server-side Facebook OAuth 2.0 login. |
| `FACEBOOK_APP_SECRET` | Optional | — | `server.ts` | Required alongside `FACEBOOK_APP_ID`. |
| `APPLE_CLIENT_ID` | Optional | — | `server.ts`, `server/oauthHelpers.ts` | Enables direct server-side Sign in with Apple. |
| `APPLE_TEAM_ID` | Optional | — | `server.ts`, `server/oauthHelpers.ts` | Required for Apple JWT client secret signing. |
| `APPLE_KEY_ID` | Optional | — | `server.ts`, `server/oauthHelpers.ts` | Required for Apple JWT client secret signing. |
| `APPLE_PRIVATE_KEY` | Optional | — | `server.ts`, `server/oauthHelpers.ts` | PEM private key for Apple JWT signing (server-side only; never commit). |
| `RESEND_API_KEY` | Optional | — | `server.ts` | Enables sending admin password-reset links via Resend. |
| `RESEND_FROM_EMAIL` | Optional | `onboarding@resend.dev` | `server.ts` | Sender email used with `RESEND_API_KEY`. |

## Client Build-Time Variables (`VITE_*`)

> `VITE_*` variables are embedded into the public browser bundle by Vite. Never store private keys or secrets in any `VITE_*` variable.

| Variable | Required | Read In | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Required for standalone Android APK builds reaching a live backend | `src/lib/supabase.ts` | HTTPS base URL (no trailing slash) prefixed to `/api/*` requests. Leave empty for same-origin web hosting. |
| `VITE_SUPABASE_URL` | Optional | `src/lib/supabase.ts` | Optional external Supabase project URL. |
| `VITE_SUPABASE_ANON_KEY` | Optional | `src/lib/supabase.ts` | Optional external Supabase anonymous/public key. |

## Firebase Web Configuration (`firebase-applet-config.json`)

The client Firebase SDK (`src/firebase.ts`) imports `firebase-applet-config.json`, which holds standard client-side Firebase identifiers (`projectId`, `appId`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `oAuthClientId`, and the public browser Web API key). Enforce access strictly through [`firestore.rules`](../firestore.rules) rather than relying on hiding client config.

## Notes on Legacy vs. Updated Contact Metadata

In the current source (`src/lib/constants.ts`), default contact metadata still lists:
- `email`: `burikalimatabusiness@gmail.com`
- `address`: `Jiaganj, Murshidabad, West Bengal 742123`
- `social.facebook`: `https://www.facebook.com/share/1FLi4zML5Z/`
- `social.youtube`: `https://youtube.com/@jiaganj_burikali_mata?si=W_qYosxd1I6n4gIV`

If you intend to standardize on updated official contact details (e.g., email, full street address, Plus Code, or cleaned social URLs), update `src/lib/constants.ts`, `server/chatPrompt.ts`, and `LICENSE` together after owner sign-off.
