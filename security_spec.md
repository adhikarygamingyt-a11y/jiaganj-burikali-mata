# Security Specification & Payload TDD (`security_spec.md`)

## 1. Data Invariants

1. **Email Verification Mandate**: No authenticated write or admin elevation is accepted unless `request.auth != null && request.auth.token.email_verified == true`.
2. **RBAC Authority Isolation**: Only UIDs matching an existing `/admins/{uid}` document or verified bootstrap admin emails (`adhikarygamingyt@gmail.com`, `adhikaryprivetlimited@gmail.com`, `burikalimatabusiness@gmail.com`, `burikalimata2026@gmail.com` WITH `email_verified == true`) hold `isAdmin()` rights.
3. **Self-Role Escalation Prevention**: Users creating `/users/{userId}` can ONLY set `role == 'user'` and `status == 'active'`, unless `isAdmin()`. Non-admins CANNOT modify `role`, `status`, `uid`, or `createdAt` during profile updates.
4. **PII Isolation (Split Collection)**: User emails reside in `/users/{userId}/private/info` (strictly `isOwner(userId) || isAdmin()`). Feedback entries containing devotee `contact` PII are readable ONLY by `isAdmin()`.
5. **Festival Manual Override Lock**: Festival override documents created or updated by admins are validated with strict date regex (`^\d{4}-\d{2}-\d{2}$`), allowed categories, length bounds, and server `request.time` timestamps.
6. **Secret Exclusion**: `chatbot_settings` and `site_config` documents MUST NOT accept API keys (`ai_credential`, `apiKey`, `secret`) — Gemini & API credentials remain strictly server-side in Express `process.env` / server storage.
7. **Zero Unbounded / Blanket List Queries**: Every `allow list` rule evaluates `resource.data` (e.g., `resource.data.published == true || isAdmin()`, `resource.data.userId == request.auth.uid || isAdmin()`).
8. **Temporal & Immutable Integrity**: `createdAt`/`created_at` matches `request.time` on create and stays immutable on update; `updatedAt`/`updated_at` equals `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **P1 — Unverified Email Admin Spoof**: `auth = { uid: 'u1', email: 'adhikaryprivetlimited@gmail.com', email_verified: false }` trying to write `/site_config/1`.
2. **P2 — Self-Assigned Owner Role on User Registration**: Verified normal user (`uid: 'u2'`) creating `/users/u2` with `{ uid: 'u2', displayName: 'Attacker', role: 'owner', status: 'active', createdAt: REQUEST_TIME, updatedAt: REQUEST_TIME }`.
3. **P3 — Shadow Update Ghost Field**: Verified normal user (`uid: 'u2'`) updating `/users/u2` with `{ displayName: 'Ok', isVerifiedAdmin: true, updatedAt: REQUEST_TIME }`.
4. **P4 — Direct RBAC Grant Injection**: Non-admin user writing `/admins/u2` with `{ uid: 'u2', email: 'u2@gmail.com', role: 'owner' }`.
5. **P5 — Path ID Poisoning (Oversized/Invalid ID)**: Writing `/gallery/../../../etc/passwd` or a 300-char ID.
6. **P6 — PII Blanket Read on Feedback**: Non-admin authenticated user executing `get` or `list` on `/feedback` or `/feedback/fb1`.
7. **P7 — PII Leak on Private User Subcollection**: User `u2` executing `get` on `/users/u3/private/info`.
8. **P8 — Unscoped List Scraping on Login History**: User `u2` executing unfiltered `list` on `/login_history`.
9. **P9 — Client Timestamp Backdating**: Creating `/festival_overrides/f1` with a past client-supplied `createdAt` instead of `request.time`.
10. **P10 — Value Poisoning / Denial of Wallet**: Creating `/festival_overrides/f1` with `customMessage` of length `5000` (`> 600` max) or invalid `date: "99-99-2026"`.
11. **P11 — Immortal Field Tampering**: Updating `/users/u2` while altering `uid` or `createdAt`.
12. **P12 — Secret Key Shadow Field on Public Chatbot Settings**: Admin or user attempting to write `ai_credential: "AIza..."` into `/chatbot_settings/1`.
