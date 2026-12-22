# Shri Shri Buri Kali Mata Temple — Jiaganj

Official multi-platform web app, Progressive Web App (PWA), Express API backend, Firebase schema/rules package, and Capacitor 7 Android wrapper for **Shri Shri Buri Kali Mata Temple** (Jiaganj, Murshidabad, West Bengal).

> **Agensi Skill Entry Point:** See [`SKILL.md`](./SKILL.md) for AI-agent instructions and workflows.  
> **License:** Proprietary — All Rights Reserved. See [`LICENSE`](./LICENSE).

---

## Features

- **Public Temple Portal (`/`, `/hours`, `/panjika`):** Temple timings, Kali Puja & Amavasya countdowns, gallery, YouTube/social highlights, background devotional music (BGM), and interactive map.
- **Bengali-First AI Assistant (`HELPER OF BURUKALIMATA`):** Uses `@google/genai` (`ai.interactions.create`) server-side with fast-model routing, throttling, retries, and instant offline fallback for standalone Android APKs without a backend URL.
- **Smart Bangla Panjika & Automated Festival Calendar:** Astronomical Drik/Lahiri calculation engine anchored to Jiaganj (`24.2333° N, 88.2667° E`, `Asia/Kolkata` UTC+05:30) with admin-locked manual overrides.
- **UPI Donation Workflow:** Voluntary amount validation, UPI deep links/QR generation, UTR format check, duplicate active-UTR rejection, manual admin verification queue (`pending` -> `verified` / `failed`), and formula-safe CSV export.
- **Dual-Boundary Auth & Admin Console (`/login`, `/admin`, `/dashboard`):** Strict isolation between devotee OAuth accounts and admin/owner sessions, plus Admin AI Brain proposals with protected-content locks and rollback.
- **PWA & Capacitor 7 Android App:** Installable web app (`vite-plugin-pwa`) and native Android wrapper (`com.jiaganj.burikalimata`) with Android 15+ edge-to-edge inset handling and GitHub Actions APK workflows.

---

## Quick Start

```bash
# 1. Install dependencies (repository ships bun.lock, not package-lock.json)
npm install --legacy-peer-deps

# 2. Copy safe environment template
cp .env.example .env

# 3. Run automated tests
npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts

# 4. Type-check & build frontend
npm run lint
npm run build

# 5. Start full-stack Express server (default port 3000)
npm start
```

For full step-by-step instructions, see [`docs/INSTALLATION.md`](./docs/INSTALLATION.md) and [`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md).

---

## Package Structure

```text
jiaganj-burikali-mata/
├── SKILL.md                  # Main Agensi skill instructions
├── README.md                 # Project overview & quick start
├── CHANGELOG.md              # Release & package changelog
├── LICENSE                   # Proprietary All Rights Reserved license
├── .gitignore                # Excludes secrets, runtime DB, builds & private archives
├── .env.example              # Safe environment variable template
├── ANDROID_BUILD.md          # Existing root Android build guide
├── security_spec.md          # Existing Firestore security invariants spec
├── docs/                     # 13 detailed technical & operational guides
├── examples/                 # Fictional sample configs, API payloads & workflows
├── tests/                    # Manual validation, security & deployment checklists
├── server.ts                 # Express 4 backend entrypoint
├── server/                   # Modular backend services & unit tests
├── src/                      # React 19 frontend, hooks, pages & utils
├── public/                   # Branding assets, icons & devotional audio
├── android/                  # Capacitor 7 Android native project
└── .github/workflows/        # GitHub Actions APK build workflows
```

> **Security Hygiene:** Never commit or distribute `.env`, `data/` (`temple-db.json`, `.session-secret`), `private-archive/`, debug keystores, signing keys, or real donor records. Notice `.gitignore` intentionally excludes `SKILL.md`, `private-archive/`, and `data/` from accidental public pushes.

---

## Documentation

- [`SKILL.md`](./SKILL.md) — Agensi agent entry point
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
- [`docs/INSTALLATION.md`](./docs/INSTALLATION.md)
- [`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md)
- [`docs/API_REFERENCE.md`](./docs/API_REFERENCE.md)
- [`docs/SECURITY.md`](./docs/SECURITY.md)
- [`docs/DATABASE.md`](./docs/DATABASE.md)
- [`docs/DONATION_SYSTEM.md`](./docs/DONATION_SYSTEM.md)
- [`docs/PANJIKA_ENGINE.md`](./docs/PANJIKA_ENGINE.md)
- [`docs/ANDROID_BUILD.md`](./docs/ANDROID_BUILD.md)
- [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md)
- [`docs/TROUBLESHOOTING.md`](./docs/TROUBLESHOOTING.md)
- [`docs/TESTING.md`](./docs/TESTING.md)
- [`docs/LIMITATIONS.md`](./docs/LIMITATIONS.md)

## Examples & Checklists

- Examples: [`examples/sample-config.json`](./examples/sample-config.json), [`examples/sample-api-request.json`](./examples/sample-api-request.json), [`examples/sample-api-response.json`](./examples/sample-api-response.json), [`examples/sample-workflow.md`](./examples/sample-workflow.md), [`examples/sample-donation-workflow.md`](./examples/sample-donation-workflow.md), [`examples/sample-environment.txt`](./examples/sample-environment.txt)
- Checklists: [`tests/validation-checklist.md`](./tests/validation-checklist.md), [`tests/security-checklist.md`](./tests/security-checklist.md), [`tests/deployment-checklist.md`](./tests/deployment-checklist.md)
