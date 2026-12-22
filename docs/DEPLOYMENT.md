# Production Deployment Guide

## Pre-Deployment Requirements

1. Complete [`tests/security-checklist.md`](../tests/security-checklist.md) and [`tests/deployment-checklist.md`](../tests/deployment-checklist.md).
2. Configure environment variables securely on your host (never commit `.env`):
   - `NODE_ENV=production`
   - `PORT=3000` (or platform-assigned port)
   - `APP_URL=https://your-production-domain.com`
   - `SESSION_SECRET=<strong-random-string-at-least-32-bytes>`
   - `GEMINI_API_KEY=<server-side-key>`
   - Optional OAuth/Resend variables documented in [`docs/CONFIGURATION.md`](./CONFIGURATION.md)
3. Address the critical/high backlog items in [`docs/SECURITY.md`](./SECURITY.md) (strict `ALLOWED_ORIGINS` CORS, CSRF checks, API rate limiting, HTTP security headers) before exposing the app to broad public traffic.

## Build & Start Commands

```bash
npm install --legacy-peer-deps
npm run lint
npm run build
NODE_ENV=production npm start
```

Verify health endpoint after launch:

```bash
curl -fsS https://your-production-domain.com/api/health
```

## Persistence Considerations

- The active Express backend currently writes to `data/temple-db.json`. Mount a persistent volume at `/app/data` **only** for single-instance hosting, and back it up regularly.
- For multi-instance or serverless platforms, migrate runtime state to Firebase Firestore (`firebase-blueprint.json` / `firestore.rules`) or another managed durable database before scaling out.

## Firebase Rules Deployment

If deploying Firestore security rules (`firestore.rules`):
1. Run `npx eslint firestore.rules` and fix any reported warnings/errors.
2. Deploy rules through the Firebase CLI or platform deployment workflow — never weaken rules to bypass errors.

## Android Release Pipeline

- Set repository Actions variable `VITE_API_BASE_URL` to your permanent production HTTPS URL before running `.github/workflows/build-android-apk.yml` or `.github/workflows/build-apk.yml`.
- **Important:** Temporary debug keystores generated in CI are strictly for testing. For Google Play Store distribution, generate and securely store a private upload keystore outside Git and configure release signing securely.
