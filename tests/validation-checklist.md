# Validation Checklist

Use this manual checklist when verifying updates to the **Shri Shri Buri Kali Mata Temple** package.

## Automated Checks
- [ ] Dependencies install cleanly with `npm install --legacy-peer-deps`
- [ ] `npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts` passes with 0 failures
- [ ] `npx eslint firestore.rules` exits with code `0`
- [ ] `npm run lint` (`tsc --noEmit`) passes with 0 errors
- [ ] `npm run build` completes and generates `dist/`

## Functional Checks
- [ ] `GET /api/health` returns `{ ok: true, mode: "express" }`
- [ ] Public routes render cleanly: `/`, `/hours`, `/panjika`
- [ ] Chatbot opens on desktop and mobile (`390x844`), handles greetings without dumping unrelated temple info, and falls back gracefully offline
- [ ] `GET /api/panjika/today` returns IST (`Asia/Kolkata`) date matching Jiaganj coordinates
- [ ] `GET /api/festivals/upcoming` respects locked manual overrides
- [ ] Donation form validates amount (`>= ₹1`), normalizes UTR, blocks duplicate active UTRs, and saves new entries strictly as `pending`
- [ ] Admin console (`/admin`, `/dashboard`) denies unauthenticated and devotee (`user`) sessions

## Documentation & Package Hygiene
- [ ] All Markdown links inside `SKILL.md`, `README.md`, and `docs/*.md` resolve to existing files
- [ ] All JSON files in `examples/` parse cleanly
- [ ] Documentation matches actual code (no unimplemented features claimed)
