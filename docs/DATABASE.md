# Database Architecture & Persistence

The repository uses a **hybrid architecture**: an active Express-managed local JSON store (`server/db.ts`) plus a configured **Firebase Firestore** client/rules blueprint (`firebase-blueprint.json`, `firestore.rules`, `src/firebase.ts`).

## 1. Active Runtime Store (`server/db.ts`)

- **File path:** `data/temple-db.json` (gitignored, auto-created on boot if absent).
- **Write safety:** `saveDb()` writes to a temp file (`temple-db.json.<pid>.tmp`) and performs an atomic `fs.renameSync()` replacement to reduce partial-write corruption on a single process.
- **Limitation:** A local JSON file is **not** durable across ephemeral container restarts and is **not** safe for multi-instance horizontal scaling. For production scaling, migrate runtime writes to Firestore or another durable hosted database.

### Top-Level `DbState` Collections (`server/db.ts`)

- Temple content: `site_config`, `site_logo`, `gallery`, `feedback`, `temple_hours`, `temple_special_hours`, `website_sections`, `faq_entries`
- Identity & audit: `profiles`, `admins`, `admin_accounts`, `admin_activity`, `login_history`, `admin_notifications`, `password_reset_tokens`
- Social & media: `social_updates`, `social_stats_cache`, `social_stats_history`, `social_api_settings`, `custom_bgm`
- AI Assistant & telemetry: `chatbot_settings`, `chatbot_knowledge`, `chat_messages`, `site_visits`
- AI Brain: `ai_brain_settings`, `ai_brain_issues`, `ai_brain_proposals`, `ai_brain_history`, `ai_brain_research`, `ai_brain_health`, `ai_brain_logs`
- Festivals: `festival_settings`, `festival_overrides`, `festival_snapshot`
- Donations: `donation_settings`, `donations`

## 2. Configured Firebase Firestore Blueprint (`firebase-blueprint.json`)

The Firestore project configured in `firebase-applet-config.json` defines 23 validated document paths enforced by `firestore.rules`:

| Collection Path | Read Access | Write Access | Notes |
| :--- | :--- | :--- | :--- |
| `/test/connection` | Public `get` | Denied | Boot connectivity check |
| `/site_config/1`, `/site_logo/1` | Public `get` | Admin | Single config/logo docs |
| `/gallery/{itemId}` | Published or Admin | Admin | Gallery entries |
| `/feedback/{feedbackId}` | Admin only | Signed-in verified create; no update; Admin delete | Contains devotee contact PII |
| `/temple_hours/{hourId}` | Public | Admin | Weekly schedule (`day_of_week` 0–6) |
| `/temple_special_hours/{specialId}` | Published or Admin | Admin | Special puja overrides |
| `/website_sections/{sectionId}` | Published or Admin | Admin | Custom content sections |
| `/faq_entries/{faqId}` | Active or Admin | Admin | Public FAQ items |
| `/chatbot_settings/1` | Public `get` | Admin | Excludes API keys |
| `/chatbot_knowledge/{kbId}` | Active or Admin | Admin | Verified knowledge base snippets |
| `/social_updates/{updateId}` | Public | Admin | YouTube / Facebook / Instagram highlights |
| `/social_stats_cache/{platformId}` | Public | Admin | Public follower cache |
| `/users/{userId}` | Owner or Admin | Owner (limited) or Admin | Non-PII profile |
| `/users/{userId}/private/info` | Owner or Admin | Owner or Admin | Isolated email PII |
| `/admins/{userId}` | Owner or Admin | Admin | RBAC grant registry |
| `/login_history/{entryId}` | Owner or Admin | Signed-in create; Admin delete | Scoped sign-in audit trail |
| `/admin_activity/{activityId}` | Admin | Admin create only (immutable) | No update/delete |
| `/festival_settings/1` | Public `get` | Admin | Festival automation flags |
| `/festival_overrides/{overrideId}` | Visible or Admin | Admin | Protected manual date overrides |
| `/festival_snapshots/1` | Public `get` | Admin | Cached calendar snapshot |
| `/donation_settings/1` | Public `get` | Admin | Public UPI config |
| `/donations/{donationId}` | Admin only | Verified create (`pending` only for non-admin); Admin update/delete | Donor PII + UTR verification |

## 3. Backup & Recovery Guidance

- **Local JSON store:** Schedule encrypted off-server backups of `data/temple-db.json` (never commit backups to Git or share in skill packages). Verify JSON syntax before restoring.
- **Firestore:** Enable automated Firestore managed exports/backups inside Google Cloud / Firebase Console before relying on it as primary production storage.
- **Migration safety:** Preserve existing donor and user records; validate record counts and run schema checks before switching read/write paths.
