# ApplyOnce browser extension (Chrome MV3)

Fills **any** application form on any website from the user's ApplyOnce profile — text, dropdowns,
radios, dates, checkboxes, file uploads (with photo/signature resizing) and free-text questions —
including forms inside iframes and open shadow roots. It never submits, never ticks declarations and
never touches captcha / OTP / password fields.

## Build

```bash
pnpm --filter @applyonce/extension build        # → apps/extension/dist (Load unpacked)
pnpm --filter @applyonce/extension package      # → apps/web/public/downloads/applyonce-extension.zip
```

The trusted ApplyOnce origin is baked in at build time from `NEXT_PUBLIC_APP_URL` (root `.env`),
plus `APPLYONCE_EXTENSION_ORIGINS` (comma-separated) — see `src/origins.config.ts`. Build with your
production URL before uploading to the Chrome Web Store.

## How a fill works (`src/content/fill.ts`)

1. **Scan** (`src/content/scan.ts`): every visible control; label from `aria-labelledby` → `<label>` →
   `aria-label` → wrapping label → table cell → nearby container text → placeholder; section context
   from the fieldset legend or nearest heading. No DOM attributes are written (safe for React hydration).
2. **Match locally** with `@applyonce/schema/field-match` (shared with the server-side PDF filler):
   `autocomplete` tokens → subject+attribute rules (father/mother/bank/address role/education level)
   → registry label similarity (English + Hindi). Known portals override via JSON recipes in `src/recipes/`.
3. **AI mapping** for leftover short fields — only labels are sent (`POST /api/v1/extension/match`).
4. **Values** in one call (`GET /api/v1/extension/fill-plan`, counts one autofill against the plan).
   Sensitive keys need a fresh OTP/passkey step-up.
5. **Write** with the native value setter + `input`/`change`/`blur` events (works with React/Vue/Angular);
   selects/radios matched by value or label; dates formatted per the field's hint (DD/MM/YYYY default).
6. **Documents**: file inputs get the matching document (`/documents/:id/content`); images are
   re-encoded to the portal's KB / pixel limits parsed from the surrounding text (`src/lib/image.ts`).
7. **Questions**: saved answers first, then AI drafts (`/api/v1/extension/answers`), highlighted purple.
8. A summary panel lists what was filled and what needs the user; **Remember my answers** saves typed
   answers for next time; **Undo** restores the page. A tracker draft is recorded once per portal page.

Triggers: floating ⚡ Fill pill (≥3 matched fields), toolbar popup, right-click menu, `Alt+Shift+F`.

## Connect

`/app/extension/connect` mints a 30-day extension session and posts it to `src/content/handshake.ts`
(runs only on trusted origins). The background worker (`src/background.ts`) is the only holder of the
token and the only code that calls the API; it rejects tokens from untrusted origins.

## Tests

- `pnpm --filter @applyonce/extension test` — recipes, transforms, select matching, upload-limit parsing.
- `pnpm --filter @applyonce/schema test` — the field matcher against 60+ real-world labels.
- `node apps/web/scripts/extension-e2e.mjs` — real Chromium with the built extension filling
  `test/fixtures/scholarship-form.html` (see the script header for prerequisites).
