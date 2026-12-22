---
name: shri-shri-buri-kali-mata-temple
description: Operate, develop, test, build, and maintain the Shri Shri Buri Kali Mata Temple (Jiaganj) full-stack web, PWA, Firebase, and Capacitor Android application.
---

# Shri Shri Buri Kali Mata Temple Skill

This skill equips agents to work safely and accurately on the **Shri Shri Buri Kali Mata Temple** (`com.jiaganj.burikalimata`) repository—a unified React + Vite + Express + TypeScript codebase that powers the temple's public website, PWA, Admin Panel, Gemini-powered Bengali AI assistant, Smart Bangla Panjika, UPI donation workflow, Firebase Auth/Firestore integration, and Capacitor Android APK build pipeline.

## What This Skill Does

- Guides agents through the project's **single-codebase architecture** (web app, Express API server, PWA service worker, and native Android wrapper).
- Documents how to run **local builds, type-checks, and unit tests** for authentication, donations, festivals, Panjika calculations, chat prompting, and Gemini API retry/throttling logic.
- Explains how to work with **enclosed assets, configuration files, and security rules** without leaking secrets or breaking GitHub pushes.
- Defines safe workflows for updating the **Bengali-first chatbot (`HELPER OF BURUKALIMATA`)**, **unified temple logo**, **automated festival calendar**, and **GitHub Actions Android APK workflows**.

## Enclosed Code Structure

### Root Configuration & Specs
- `package.json` — Scripts (`dev`, `start`, `build`, `preview`, `clean`, `lint`, `android:sync`, `android:open`) and dependencies.
- `vite.config.ts` — Vite + React + Tailwind v4 + `vite-plugin-pwa` (Workbox offline caching, manifest, shortcuts).
- `capacitor.config.json` — Capacitor Android app ID (`com.jiaganj.burikalimata`), dark theme (`#0b0608`), splash screen, status bar, and navigation allowlist.
- `metadata.json` — App name, description, and server-side Gemini capability declaration.
- `.env.example` — Required and optional environment variable template (never commit real `.env` files or secrets).
- `firebase-blueprint.json` & `firebase-applet-config.json` — Firestore schema blueprint and Firebase client configuration.
- `firestore.rules` & `firestore.rules.test.ts` — Firestore security rules and rule tests.
- `security_spec.md` — Security baseline and access-control notes.
- `ANDROID_BUILD.md` — Guide for hosting the backend and building the Android APK locally or via CI.

### Backend (`server.ts` & `server/`)
- `server.ts` — Main Express entry point (mounts Vite middleware in dev, serves built `dist/` in production, exposes `/api/health`, `/api/realtime` SSE stream, `/api/db/*`, `/api/auth/*`, and `/api/functions/*` endpoints including `chat-ai`, `admin-auth`, `create-admin`, and `social-sync`).
- `server/db.ts` — JSON file persistence (`data/temple-db.json`) and session secret management (`data/.session-secret`). Both live inside `data/`, which is gitignored and auto-created at runtime.
- `server/auth.ts` & `server/oauthHelpers.ts` — Password hashing/verification, session token signing, role/admin authorization, and OAuth state/callback helpers.
- `server/geminiClient.ts` — `@google/genai` client wrapper using `ai.interactions.create`, primary fast model (`gemini-3.5-flash-lite`) with `gemini-4-hydrogen` fallback, throttling, deduplication, retries, timeouts, and usage telemetry.
- `server/chatPrompt.ts` — Intent classification (`greeting`, `casual`, `temple`, `website`, `general_knowledge`), Bengali-first system prompts, conversation history normalization, verified offline temple knowledge matching, and user-facing Bengali error mapping.
- `server/panjika.ts` — West Bengal Drik/Lahiri astronomical Bangla Panjika engine (tithi, nakshatra, yoga, karana, sunrise/sunset, moonrise/moonset, monthly grid, annual summary).
- `server/festivals.ts` — Automated Hindu festival and Puja calendar calculator (IST) with manual override protection.
- `server/donations.ts` — UPI ID validation, voluntary amount checks, UTR normalization/deduplication, payment link generation, stats aggregation, and formula-safe CSV export.
- `server/aiBrain.ts` — Admin AI Brain scan, health check, research, safe proposal application, and rollback logic.
- Unit tests: `server/auth.test.ts`, `server/donations.test.ts`, `server/festivals.test.ts`.

### Frontend (`src/`)
- `src/Router.tsx` — Client routes: `/` (public home), `/hours`, `/panjika`, `/user-login`, `/account`, `/login`, `/admin`, and `/dashboard`.
- `src/App.tsx` — Public temple landing page (notice banner, sticky nav, hero, live IST clock/Panjika banner, Amavasya card, upcoming Puja countdown, Panjika section, about/priests/diyas, visit/map, gallery, YouTube videos, UPI donation section, contact/feedback, social stats/updates, footer).
- `src/firebase.ts` — Firebase initialization, Google/Facebook/Apple auth helpers, and Firestore sync helpers.
- `src/lib/supabase.ts` — Backend API wrapper (uses built-in Express `/api/*` by default, or optional external Supabase when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set) plus runtime `VITE_API_BASE_URL` handling for native APKs.
- `src/lib/constants.ts` — Default site config, URL/audio validators, YouTube URL parser, and unified temple logo fallback (`DEFAULT_TEMPLE_LOGO` / `resolveTempleLogo`).
- `src/lib/androidBridge.ts` — Capacitor native status bar, splash screen, hardware back-button handler, and network subscription bridge.
- `src/lib/hoursUtils.ts`, `src/lib/istClock.ts`, `src/lib/notificationUtils.ts`, `src/lib/userUtils.ts` — Timezone-safe IST formatting, open/closed schedule status, and display utilities.
- `src/lib/templeUtils.test.ts` — Unit tests for hours, constants/logo branding, IST clock, Panjika, chat prompting, Gemini client helpers, and AI Brain safeguards.
- `src/components/` — Modular UI including `HelperWidget.tsx` (floating Bengali/English AI chatbot with live API status banner and instant offline fallback), `ChatbotPanel.tsx`, `AdminPanel.tsx`, `AiBrainPanel.tsx`, `AndroidAppPanel.tsx`, `BgmPanel.tsx`, `DonationSection.tsx`, `DonationAdminPanel.tsx`, `FestivalCalendarPanel.tsx`, `LiveClockBanner.tsx`, `PanjikaSection.tsx`, `ManageAdminsPanel.tsx`, `SocialStatsPanel.tsx`, `PWAInstallButton.tsx`, `TempleBgmPlayer.tsx`, `TempleMap.tsx`, and `OfflineIndicator.tsx`.
- `src/pages/` — Page views for `HoursPage`, `PanjikaPage`, `AccountPage`, `LoginPage`, `UserLoginPage`, `AdminPage`, and `DashboardPage`.
- `src/hooks/` & `src/context/AuthContext.tsx` — Countdown, festival calendar, live count, PWA install, site data, toast, visit tracking, and auth context.

### Native Android & CI/CD (`android/` & `.github/workflows/`)
- `android/app/src/main/java/com/jiaganj/burikalimata/MainActivity.java` — Capacitor `BridgeActivity` configuring dark system bars (`#0b0608`) and Android 15+ system bar/display cutout/IME insets.
- `android/variables.gradle`, `android/build.gradle`, `android/app/build.gradle`, `android/gradle/wrapper/gradle-wrapper.properties` — Android SDK 35 (`compileSdkVersion = 35`, `targetSdkVersion = 35`, `minSdkVersion = 23`), AGP `8.7.2`, Gradle `8.11.1`.
- `.github/workflows/build-android-apk.yml` — Builds Debug and Unsigned Release APKs and uploads them as GitHub Actions artifacts.
- `.github/workflows/build-apk.yml` — Builds Debug APK, verifies output, uploads artifact, and publishes to GitHub Releases using built-in `${{ github.token }}`.
- Both workflows install with `npm install --legacy-peer-deps` when `package-lock.json` is absent, use `actions/setup-java@v5` (Temurin 21), and reuse the runner's preinstalled Android SDK + licenses.

### Enclosed Assets (`public/`)
- Branding & Icons: `1791452453929.png` (default unified temple logo), `maa-kali-idol.jpg`, `favicon-16.png`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`.
- Background Audio (`public/audio/`): `temple-bgm.mp3`, `kali-meditation-bgm.mp3`, `aarti-chimes-bgm.mp3`.
- Rule: Never delete or rename the bundled branding icons or audio files without updating `vite.config.ts`, `index.html`, and `src/lib/constants.ts` together. Keep the single unified temple logo (`resolveTempleLogo`) wired everywhere a logo appears.

## How Agents Should Use Scripts & Commands

1. **Install dependencies** (if `node_modules/` is missing):
   ```bash
   npm install --legacy-peer-deps
   ```
2. **Run locally (full-stack dev server on port 3000)**:
   ```bash
   npm run dev
   ```
   Do not leave long-running dev server processes hanging inside one-shot shell tools; use the host environment's managed dev server control when available.
3. **Run unit tests** (pure logic & backend modules via `node:test` + `tsx`):
   ```bash
   npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts
   ```
4. **Type-check & build**:
   ```bash
   npm run lint
   npm run build
   ```
5. **Sync Android project after web changes**:
   ```bash
   VITE_API_BASE_URL="https://YOUR_HOSTED_HTTPS_URL" npm run android:sync
   ```
   Leave `VITE_API_BASE_URL` empty when serving the web app from the same origin as the Express server.
6. **Build Android APK locally** (requires JDK 21 & Android SDK 35):
   ```bash
   cd android && ./gradlew assembleDebug --no-daemon
   ```
   Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`.
7. **Start production server**:
   ```bash
   npm start
   ```

## Agensi & Agent Tools Leveraged

> Note: No standalone third-party Agensi SDK package is installed in `package.json`. When invoked inside Agensi / AI Studio agent environments, this skill leverages the following tool capabilities to perform its tasks:

- **File inspection & editing tools** (`list_dir`, `view_file`, `write_to_file`, `replace_file_content`, `multi_replace_file_content`, `delete_file`) — Read and surgically modify source files, `.github/workflows/*.yml`, `MainActivity.java`, `firestore.rules`, and `.gitignore`.
- **Shell / command runner** (`run_command`) — Execute `node:test` unit suites via `npx tsx --test`, inspect workspace cleanliness, validate JSON/YAML files, and clean temporary artifacts.
- **Build, lint & server lifecycle tools** (`install_applet_package`, `compile_applet`, `lint_applet`, `restart_dev_server`) — Manage dependencies, verify Vite production builds and `tsc --noEmit`, and restart the managed Express + Vite server on port 3000.
- **Browser verification tool** (`playwright-cli` via shell) — Visually inspect desktop and mobile (`390x844`) viewports, test interactive UI flows (chatbot, admin auth, Panjika, donations), and verify zero console errors. Remove temporary `.playwright-cli/` artifacts afterward.
- **Firebase & rules deployment tools** (when modifying database/auth or `firestore.rules`) — Keep `firebase-blueprint.json`, `firestore.rules`, and `firestore.rules.test.ts` aligned before deploying rules.
- **External runtime SDKs & CI tools**:
  - `@google/genai` (server-side Gemini API calls via `GEMINI_API_KEY` or admin-saved key).
  - `@capacitor/cli` + Gradle + `gh` CLI inside GitHub Actions for APK builds and releases.

## Operational Guardrails for Agents

- **Protect secrets & runtime data**: Never read out, log, or commit `data/.session-secret`, `data/temple-db.json`, or `.env` values. Keep `data/`, `dev-dist/`, `.aistudio/`, `.playwright-cli/`, and generated `android/app/src/main/assets/public/` listed in `.gitignore`.
- **Preserve brand & language conventions**: Keep temple branding consistent as **বুড়িকালিকা মাতা** / **Shri Shri Buri Kali Mata**, maintain the unified logo mechanism (`resolveTempleLogo`), and default chatbot UX/replies to Bengali unless the user explicitly requests another language.
- **Keep offline/APK behavior resilient**: When changing `HelperWidget.tsx` or `src/lib/supabase.ts`, ensure chat status probes time out cleanly and fall back to `matchVerifiedTempleKnowledge` when running in a standalone APK without `VITE_API_BASE_URL` or when the backend is unreachable.
- **Verify before finishing**: Run the unit test suite (`npx --yes tsx --test ...`), `npm run lint`, and `npm run build` after any code change.
