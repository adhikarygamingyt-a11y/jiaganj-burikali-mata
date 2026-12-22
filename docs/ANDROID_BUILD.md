# Android Build Guide

This repository ships a **Capacitor 7** Android wrapper at `android/` (`appId`: `com.jiaganj.burikalimata`, `appName`: `Buri Kali Mata`, `webDir`: `dist`). See also the existing root guide [`ANDROID_BUILD.md`](../ANDROID_BUILD.md).

## Key Native Settings

- **`capacitor.config.json`**: HTTPS Android scheme (`androidScheme: "https"`), `#0b0608` background, `allowMixedContent: false`, `webContentsDebuggingEnabled: false`, navigation allowlist for YouTube, Facebook, Apple, Instagram, Google, Firebase, Maps, and Supabase.
- **`android/app/src/main/java/com/jiaganj/burikalimata/MainActivity.java`**: Sets dark system bars (`#0b0608`) and applies `WindowInsets` (`systemBars() | displayCutout() | ime()`) so Android 15+ edge-to-edge mode never overlaps the navbar or chat widget.
- **SDK Targets (`android/variables.gradle`)**: `minSdkVersion = 23`, `compileSdkVersion = 35`, `targetSdkVersion = 35`.

## Option A: GitHub Actions (Recommended — Zero Local Android SDK Needed)

The repository currently includes **two** workflows (note: overlapping triggers are listed in [`docs/LIMITATIONS.md`](./LIMITATIONS.md)):

1. **`.github/workflows/build-android-apk.yml`** — Builds Debug + Unsigned Release APKs via `./gradlew` and uploads `buri-kali-mata-debug-apk` and `buri-kali-mata-release-apk` artifacts.
2. **`.github/workflows/build-apk.yml`** — Builds a Debug APK via Gradle `8.11.1`, creates a temporary debug keystore, uploads `app-debug-apk` artifact, and attempts to publish a GitHub Release using `${{ github.token }}`.

Both workflows:
- Use **Node.js 22** and **Temurin Java 21** (`actions/setup-java@v5`)
- Use the preinstalled Ubuntu runner Android SDK (`/usr/local/lib/android/sdk`) with Platform 35 & Build Tools `35.0.0`
- Handle the missing `package-lock.json` automatically via `npm install --legacy-peer-deps`

Set `VITE_API_BASE_URL` in **GitHub Repository → Settings → Secrets and variables → Actions → Variables** so the built APK connects to your live HTTPS backend (chatbot, Panjika, donations, admin).

## Option B: Local Build

Prerequisites: **Node.js 22**, **JDK 21**, **Android SDK Platform 35**.

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Build web bundle pointing to your live HTTPS backend
VITE_API_BASE_URL="https://your-temple-backend.example.com" npm run build

# 3. Sync web assets into android/
npx cap sync android

# 4a. Open in Android Studio
npx cap open android

# 4b. Or build Debug APK via Gradle wrapper
cd android
./gradlew assembleDebug --no-daemon
```

Generated Debug APK path: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Offline APK Behavior

If an APK is compiled **without** `VITE_API_BASE_URL`, `src/lib/supabase.ts` (`isNativeAppWithoutBackend()`) prevents hanging network calls and `HelperWidget.tsx` serves instant verified local temple replies instead of getting stuck checking connectivity.
