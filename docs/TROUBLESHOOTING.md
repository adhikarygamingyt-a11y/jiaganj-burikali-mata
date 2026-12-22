# Troubleshooting Guide

Common errors encountered in this repository and their verified fixes.

| Symptom | Root Cause | Solution |
| :--- | :--- | :--- |
| `npm ci` fails with `lock file is not found` or peer-dependency conflict | Repository tracks `bun.lock` instead of `package-lock.json`. | Use `npm install --legacy-peer-deps` locally and in CI. |
| GitHub Actions fails during Android SDK setup | Deprecated `android-actions/setup-android@v3` tries to downgrade preinstalled `cmdline-tools`. | Keep the direct `/usr/local/lib/android/sdk` setup in `.github/workflows/build-android-apk.yml` and `build-apk.yml` with `actions/setup-java@v5` (Temurin 21). |
| GitHub push fails (`INVALID_ARGUMENT` or secret/oversized payload rejection) | Local runtime files (`data/.session-secret`, `data/temple-db.json`), `dev-dist/`, `.playwright-cli/`, or generated `android/app/src/main/assets/public/` tracked. | Keep those directories in `.gitignore` and confirm workflow YAML files are pure ASCII UTF-8 with LF line endings. |
| Android 15+ navbar or chat button overlaps status/navigation bars | Edge-to-edge system bars draw over WebView content. | Ensure `ViewCompat.setOnApplyWindowInsetsListener` stays in `MainActivity.java` applying `systemBars() \| displayCutout() \| ime()` insets alongside CSS safe-area padding. |
| Standalone Android APK chatbot hangs on status check | Relative `/api/functions/chat-ai` request cannot resolve without `VITE_API_BASE_URL`. | Rebuild web assets with `VITE_API_BASE_URL=https://...` before `npx cap sync android`. Without a backend URL, `HelperWidget.tsx` uses a `6s` AbortController and local verified fallback. |
| Chatbot replies slowly or returns HTTP `503` | Heavy model overload or missing `GEMINI_API_KEY`. | Verify `GEMINI_API_KEY` is configured on the server (or Admin -> Chatbot). Fast route uses `gemini-3.5-flash-lite` with `gemini-4-hydrogen` fallback. |
| Sessions reset after server restart | `SESSION_SECRET` env var is unset and container filesystem is ephemeral, regenerating `data/.session-secret`. | Set a stable `SESSION_SECRET` (`>= 16` chars, recommend `>= 32` random bytes) in production environment settings. |
| Duplicate UTR rejected on donation retry | Previous submission is still `pending` or `verified`. | Only `failed` donations allow retry with the same UTR. Check status via `POST /api/donations/check-status` or ask an admin to review. |
| `npx eslint firestore.rules` fails on rules edits | Schema field, `hasOnly`, or permission check violates Firebase security plugin rules. | Review the exact line reported by ESLint and align `firestore.rules` with `firebase-blueprint.json` without weakening access control. |
