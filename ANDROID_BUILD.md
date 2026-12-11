# Android APK & Production Hosting Guide — Shri Shri Buri Kali Mata Temple, Jiaganj

This project runs from **one shared codebase** serving:
1. **Live HTTPS Web App + Backend API + PWA** (`server.ts` + Vite React app)
2. **Native Android Application** (`/android` Capacitor project, package ID `com.jiaganj.burikalimata`)

---

## 1. Environment Variables for Production Web Hosting

Configure these environment variables on your hosting provider (or `.env` on your server):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | Optional | HTTP port (defaults to `3000`). |
| `GEMINI_API_KEY` | Optional | Server-side Gemini API key for Maa Kali Temple Assistant chatbot (`/api/functions/chat-ai`). Can also be configured inside `/admin` -> Chatbot. |
| `APP_URL` | Recommended | Public HTTPS URL of your hosted server. |
| `VITE_API_BASE_URL` | Required for APK builds | Set during `npm run build` before `npx cap sync android` so the installed Android APK talks to your live HTTPS server (e.g., `https://your-temple-domain.com`). Leave empty when hosting the web app on the same origin. |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Optional | Only set if you want to override the built-in backend with an external Supabase project. |

Run production server:
```bash
npm ci
npm run build
npm start
```

---

## 2. Building the Installable Android APK

> **Note:** Native Android APK compilation requires Android SDK (Platform 35) and JDK 21, which are not bundled inside lightweight web containers. Use either **GitHub Actions** (zero local setup) or **Android Studio / Gradle** locally.

### Option A: Automatic APK Build via GitHub Actions (Recommended)
1. Push this project to a GitHub repository.
2. Open **Settings -> Variables -> Actions** and add `VITE_API_BASE_URL` pointing to your permanent HTTPS hosted website URL (or pass it when triggering the workflow manually).
3. Go to **Actions -> Build Android APK -> Run workflow**.
4. Download the generated **`buri-kali-mata-debug-apk`** (`app-debug.apk`) artifact and install it directly on any Android phone.

### Option B: Local Build with Android Studio or Gradle
Prerequisites: JDK 21, Android Studio (or Android SDK 35 command-line tools).

```bash
# 1. Install dependencies
npm ci

# 2. Build the web bundle pointing to your live HTTPS backend
VITE_API_BASE_URL="https://your-live-temple-url.com" npm run build

# 3. Sync assets, icons, splash screens, and native plugins
npx cap sync android

# 4. Option 1: Open in Android Studio -> Build > Build Bundle(s) / APK(s) > Build APK(s)
npx cap open android

# 5. Option 2: Compile directly via Gradle
cd android
./gradlew assembleDebug
```

Output APK path:
- Debug (ready for direct phone install): `android/app/build/outputs/apk/debug/app-debug.apk`
- Signed Release (for Google Play / distribution): run `./gradlew assembleRelease` after configuring your signing keystore in `android/app/build.gradle`.
