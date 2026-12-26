# Current progress and handoff

## 30 November 2026 — SaaS launch build (branch `ayush-code/saas-launch`)

- Universal extension engine: shared field matcher (`packages/schema/src/field-match.ts`, 86 tests), frame/shadow-DOM scanner, framework-safe filling, document attach with photo/signature resizing, saved answers + AI drafts, undo, tracker drafts, shortcut/context menu, trusted-origin allowlist. Verified in real Chromium (`apps/web/scripts/extension-e2e.mjs`).
- AI via Vercel AI Gateway (`apps/web/src/lib/ai.ts`): label-only field mapping, answer drafting from non-sensitive facts, resume import as reviewable proposals.
- PDF form filler, saved answers, plans/usage metering, Stripe billing (checkout, portal, signed idempotent webhook).
- Production auth: MSG91 SMS + Resend email providers, email OTP, Google, email step-up, suspension; `APPLYONCE_MODE=production` refuses all mock providers; open-redirect fix on login.
- Public site (pricing, FAQ, extension, about, contact, terms, privacy, sitemap, robots) and admin (users, revenue, inbox).
- Local infra: MinIO images were withdrawn from registries → `adobe/s3mock` in docker-compose.
- Validation: typecheck 11/11, lint + interaction audit, 200 unit tests, production build, SaaS smoke (21 checks) and extension E2E (13 checks).
- Launch steps, costs and compliance: `docs/LAUNCH-GUIDE.md`.


Updated 7 September 2026. Repository: AyushCoder9/applyonce. This update continues the ApplyOnce monorepo already on main; it preserves the ApplyOnce history.

## Delivered in this audit

1. Read/indexed the source and Markdown, queried Graphify and refreshed its code graph. The architecture and dependency boundaries are documented in `PROJECT-CONTEXT.md`.
2. Corrected scoped family access, document authorization, token handling, consent validation/races, partner key/team controls and data-request handling. See the finding-by-finding table in `AUDIT-REPORT.md`.
3. Built evidence readiness with repair links, source detail, expiry checks, deterministic guidance and a constrained optional OpenAI explanation adapter.
4. Repaired BTA's integrated flow with browser-bound callback state, saved review drafts, preserved edits, server-owned identifiers, status access cookies and explicit offline mode.
5. Added working sample document previews and synthetic photo/signature fixtures. Replaced the disabled e-Sign entry with a stored, downloadable declaration receipt.
6. Exposed all citizen destinations on mobile, constrained layouts at 390/320 px, corrected public claims, added error/not-found pages and fixed production client-component boundaries. Repaired HeroUI checkbox/switch interactions across partner, admin and settings pages.
7. Added repeatable API/route audit, regression tests and native browser tests; expanded CI to run builds, local sandbox audit and browser workflows.
8. Rewrote README/runbook and supplied a 228-word, precisely staged two-minute demo script.
9. Added a public, refreshable backend proof on the demo page; it reports the sanitized status and commit of ApplyOnce/Postgres and the separate Redis-backed BTA handoff.
10. Made deterministic evidence guidance instant when the optional model adapter is not configured, removing an unnecessary database/auth/Redis round trip.
11. Added downloadable, durable ES256 consent evidence. The receipt signs the persisted recipient, application, field-key scope, confirmation and payload hash without including citizen values.
12. Converted the public status route into an immediate static shell with asynchronous live evidence. It now checks the deployed build, Postgres, Redis-backed BTA state and worker truth without blocking page navigation on network probes.
13. Hardened CI after that rendering change: Node 24 now matches production, lint and stale-control checks are required, startup waits on both real health endpoints, and performance smoke evidence includes the static status route.
14. Reframed the citizen data workspace as “My profile,” added a persistent synthetic-sandbox marker to citizen, partner and operations shells, and exposed each mock provider mode directly on its source card. This removes the remaining implication that public demo records came from live government systems.
15. Made public health endpoints safe to expose during outages by stripping raw dependency errors, and aligned the independent BTA portal with the app’s baseline browser security headers.
16. Bound BTA callbacks to the origin the citizen actually opened, so preview aliases and local audit ports remain in the same browser session; the repeatable audit now handles an already-running export without weakening duplicate protection.

## Runtime/configuration

The default local stack is web 3300, BTA 3301, Postgres 5434, Redis 6380 and MinIO 9002. Root commands load `.env`. Mock providers and OTP 123456 are deliberate sandbox defaults. Optional `OPENAI_API_KEY` / `OPENAI_MODEL` enable explanation calls. `DEMO_ADMIN_ENABLED=1` exposes BTA sample status controls in production mode; `DEMO_OFFLINE=1` is required for deliberate offline fixtures.

This audit ran isolated services on 3400/3401 and a separate database, Redis index and bucket. Use `RUNBOOK.md` to reproduce that configuration. Never copy these demo secrets into a real deployment.

## Validation evidence

The latest unit suite passed 109 tests across eight packages; all 11 TypeScript tasks and all three production builds passed. The production API audit passed 84/84 assertions. All 17 browser workflows passed against the optimized production build in 1.3 minutes. The receipt workflow additionally rejects unauthenticated access, downloads through the real control, verifies the ES256 signature and confirms that no citizen values are present. The audit report records coverage and remaining limits. `docs/audit-results.json` contains each production HTTP assertion. Native Playwright traces are retained on failures and test reports describe the actual browser runs. Source inventory captures file hashes/structure; graph output supports navigation rather than proving correctness.

## Next work requiring deployment or external validation

- Onboard and contract-test live issuer, financial and health providers; configure real SMS/email.
- Add managed key wrapping, encrypted-object policy, malware scanning, durable BTA storage and complete physical data purge/retention.
- Transfer encryption ownership for claimed adult profiles; current erasure correctly holds affected accounts.
- Evaluate live model quality and any opt-in real OCR against a versioned dataset.
- Validate unpacked extension behavior on supported real sandbox pages and complete assistive-technology/language testing.
- Run staging restore/concurrency/security tests and independent review before processing real citizen data.

These items are implementation/deployment boundaries, not hidden “coming soon” buttons. The visible demo uses working local services or clearly labeled sample alternatives.

## Where to continue

- Product/architecture: `PROJECT-CONTEXT.md`.
- What was wrong and how it was fixed: `AUDIT-REPORT.md`.
- Ordered technical investments: `INTEGRATIONS-AND-ROADMAP.md`.
- Setup and troubleshooting: `RUNBOOK.md`.
- Judging/demo presentation: `DEMO-SCRIPT.md`.
- Historical decisions: `docs/plans/` and earlier PRDs, with current docs taking precedence.
