# Deployment Checklist

Complete these items prior to deploying to production or publishing a release APK.

## Server & Hosting
- [ ] `NODE_ENV=production` configured on host
- [ ] `APP_URL` set to permanent HTTPS production domain
- [ ] `SESSION_SECRET` set to a stable random value (`>= 32` bytes recommended)
- [ ] `GEMINI_API_KEY` set server-side (not as `VITE_*`)
- [ ] Persistent storage plan confirmed (mounted disk for single-instance JSON DB, or migrated to Firestore / managed DB for multi-instance hosting)
- [ ] Off-server backup schedule configured for database records
- [ ] `GET /api/health` monitored post-deploy

## Contact & Legal Verification
- [ ] Official temple address, Plus Code, email, phone, and social links synchronized across `src/lib/constants.ts`, `server/chatPrompt.ts`, and `LICENSE`
- [ ] `LICENSE` proprietary notice reviewed by temple officials before external sharing

## Android APK Release
- [ ] GitHub Actions variable `VITE_API_BASE_URL` set to production HTTPS URL
- [ ] Decide whether to keep both `.github/workflows/build-android-apk.yml` and `build-apk.yml` or consolidate
- [ ] APK tested on Android 15+ device to confirm system bar / chat safe-area insets
- [ ] For Google Play Store distribution, signed release build uses a private upload keystore stored outside Git (never the CI debug keystore)

## Post-Deploy Smoke Check
- [ ] Confirm HTTPS works without mixed-content errors
- [ ] Confirm `/api/health`, `/api/panjika/today`, and `/api/donations/config` respond with HTTP `200`
- [ ] Confirm `/admin` redirects or rejects unauthenticated callers
