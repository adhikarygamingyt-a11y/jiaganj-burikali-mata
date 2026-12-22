# Sample Agent Workflow — Routine Maintenance & Verification

This fictional example shows how an AI agent safely applies a small update using `SKILL.md`.

## Scenario
An administrator asks to verify today's Panjika calculation and update a non-protected announcement line.

## Step-by-Step Workflow
1. **Inspect First:** Read the target file (`server/festivals.ts` or site configuration logic) before editing.
2. **Respect Protected Content:** Never modify locked manual festival overrides, priest details, or temple history without explicit approval.
3. **Check Environment Safety:** Do not open or print `.env`, `data/.session-secret`, or `data/temple-db.json`.
4. **Apply Minimal Change:** Update only the requested field or documentation line.
5. **Run Existing Automated Checks:**
   ```bash
   npx --yes tsx --test server/auth.test.ts server/donations.test.ts server/festivals.test.ts src/lib/templeUtils.test.ts firestore.rules.test.ts
   npm run lint
   npm run build
   ```
6. **Confirm Runtime Endpoint (if server is running):**
   ```bash
   curl -fsS http://localhost:3000/api/health
   curl -fsS http://localhost:3000/api/panjika/today
   ```
7. **Summarize Accurately:** Report only commands actually run and their real outcomes.
