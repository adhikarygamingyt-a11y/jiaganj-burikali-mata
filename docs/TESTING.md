# Testing Instructions & Observed Results

This document records **only actually executed tests** from this workspace — no fabricated metrics or unexecuted checks are claimed.

## Automated Test Suites in Repository

| File | Coverage Area |
| :--- | :--- |
| `server/auth.test.ts` | OAuth isolation, Apple Private Relay, profile sanitization, `scrypt` hashing, reset tokens, CSRF state nonce |
| `server/donations.test.ts` | UPI ID, amount validation, UTR normalization/fake rejection, duplicate active-UTR blocking, UPI links, verified-only totals, public PII omission, CSV formula defense |
| `server/festivals.test.ts` | Deduplication, auto roll-forward, locked/hidden overrides, manual-only fallback |
| `src/lib/templeUtils.test.ts` | IST hours, config/logo/branding, clock helpers, Panjika benchmark dates (`14 Apr 2026` / `15 Apr 2026`), chat intent isolation, throttling/retry/dedupe, AI Brain protected lock & rollback |
| `firestore.rules.test.ts` | Static rule structure checks and mock adversarial payload assertions |

## How to Run Tests

> Note: `package.json` does **not** currently define a `"test"` script. Run tests directly with `tsx`:

```bash
# Run all 5 test files via Node's built-in test runner
npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts

# Lint Firestore security rules
npx eslint firestore.rules

# TypeScript static type-check
npm run lint

# Vite production build
npm run build
```

## Latest Observed Results (This Session)

- `npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts`: **38 passed, 0 failed, 0 skipped** (9 suites, `2981 ms`).
- `npx eslint firestore.rules`: **exited 0** (0 errors, 0 warnings).

## Checks NOT Automated / Not Verified Here

- **Firebase Rules Emulator (`@firebase/rules-unit-testing`)**: Not configured; `firestore.rules.test.ts` performs static regex/logic checks rather than live emulator evaluation.
- **Native Android Gradle APK Compilation**: Requires JDK 21 + Android SDK 35 (run via GitHub Actions or local Android Studio).
- **Live Bank/UPI Gateway Reconciliation**: Not integrated; donations require manual admin verification.
- **Automated Integration Tests for CORS / CSRF / Rate Limiting**: Not yet implemented in the test suite.

## Manual Checklists

- [`tests/validation-checklist.md`](../tests/validation-checklist.md)
- [`tests/security-checklist.md`](../tests/security-checklist.md)
- [`tests/deployment-checklist.md`](../tests/deployment-checklist.md)
