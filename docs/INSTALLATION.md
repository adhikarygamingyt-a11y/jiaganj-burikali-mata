# Installation Guide

Follow these steps to install and run the **Shri Shri Buri Kali Mata Temple** project locally.

## Prerequisites

- **Node.js `22.x`** (matches the GitHub Actions workflows in `.github/workflows/`)
- **npm** (bundled with Node.js)
- Optional (for local Android APK builds only): **JDK 21 (Temurin)** and **Android SDK Platform 35** (`build-tools;35.0.0`, `platform-tools`)

> **Important:** This repository includes `bun.lock` and does **not** include `package-lock.json`. Use `npm install --legacy-peer-deps` instead of `npm ci` when no `package-lock.json` is present.

## Step 1: Install Dependencies

```bash
npm install --legacy-peer-deps
```

## Step 2: Create Environment File

Copy the safe template to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

See [`docs/CONFIGURATION.md`](./CONFIGURATION.md) for every variable read by the application.

## Step 3: Verify Tests, Linting, and Build

```bash
# Run existing unit & Firestore rules-structure tests
npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts

# Check Firestore security rules syntax & security plugin rules
npx eslint firestore.rules

# TypeScript check
npm run lint

# Build production frontend bundle to dist/
npm run build
```

## Step 4: Start the Server

### Development Mode
Starts Express with Vite middleware mounted on port `3000`:

```bash
npm run dev
```

### Production Mode
Serves the prebuilt `dist/` frontend alongside `/api/*`:

```bash
npm run build
NODE_ENV=production npm start
```

Verify the server responds at:

```bash
curl http://localhost:3000/api/health
```

Expected response shape:

```json
{
  "ok": true,
  "mode": "express",
  "timestamp": "2026-12-22T00:00:00.000Z"
}
```

## Step 5: First-Run Admin Check

Open `/login` in a browser. If no owner account password has been claimed yet, the server exposes `/api/auth/admin/setup-status` and supports first-run owner bootstrap through `/api/auth/admin/bootstrap-owner`. Never hardcode admin passwords inside source code or documentation.

## Next Steps

- Configure secrets and optional integrations: [`docs/CONFIGURATION.md`](./CONFIGURATION.md)
- Build the Android APK: [`docs/ANDROID_BUILD.md`](./ANDROID_BUILD.md)
- Deploy to production: [`docs/DEPLOYMENT.md`](./DEPLOYMENT.md)
