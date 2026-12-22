# Changelog

All notable changes to the **Shri Shri Buri Kali Mata Temple** Agensi Skill Package are documented in this file.

## [2.1.0] — 2026-12-22

### Added
- Root `SKILL.md` formatted for Agensi-compatible agent discovery with verified repository references and explicit scope/limitations.
- Root `README.md` and `CHANGELOG.md`.
- Complete 13-file `docs/` documentation suite:
  - `ARCHITECTURE.md`, `INSTALLATION.md`, `CONFIGURATION.md`, `API_REFERENCE.md`
  - `SECURITY.md`, `DATABASE.md`, `DONATION_SYSTEM.md`, `PANJIKA_ENGINE.md`
  - `ANDROID_BUILD.md`, `DEPLOYMENT.md`, `TROUBLESHOOTING.md`, `TESTING.md`, `LIMITATIONS.md`
- `examples/` directory with strictly fictional sample configurations, API payloads, workflows, and environment templates (6 files).
- `tests/` directory with `validation-checklist.md`, `security-checklist.md`, and `deployment-checklist.md`.

### Changed
- Updated `.env.example` to include `PORT` and `NODE_ENV` placeholders matching `server.ts`.

### Verified (Without Modifying Application Runtime Code)
- Existing unit & Firestore rules-structure test command (`npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts`) observed passing **38/38** tests across **9** suites.
- `npx eslint firestore.rules` observed exiting with code `0` and no errors/warnings.

### Security & Exclusion Notes
- No `.env`, `data/` (`temple-db.json`, `.session-secret`), `private-archive/`, signing keys, or real donor records are included in the packaged archive.

## [2.0.0] — Prior Release

### Included in Existing Codebase
- Full-stack React 19 + Vite 8 + Express 4 + Capacitor 7 (`com.jiaganj.burikalimata`) application.
- Bengali-first Gemini chatbot using `@google/genai` Interactions API (`gemini-3.5-flash-lite` primary, `gemini-4-hydrogen` fallback) with offline APK fallback.
- Astronomical West Bengal Bangla Panjika (`server/panjika.ts`) and automated festival calendar (`server/festivals.ts`).
- UPI donation workflow (`server/donations.ts`) with manual admin verification and formula-safe CSV export.
- Admin AI Brain (`server/aiBrain.ts`) with protected-content locks and rollback history.
- Firebase Firestore schema blueprint (`firebase-blueprint.json`), security rules (`firestore.rules`), and static rule checks (`firestore.rules.test.ts`).
- Hardened `.gitignore`, Android 15+ edge-to-edge inset handling in `MainActivity.java`, and GitHub Actions APK workflows (`build-android-apk.yml`, `build-apk.yml`).
- Proprietary `LICENSE` (All Rights Reserved).
