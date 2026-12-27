# Plan: Calorie Log v1

Written 2026-12-26. Read `PRODUCT.md` first. The methods come from Gym Log (`../gym-tracker`): copy its patterns, not its features.

## Goals

1. Ship v1 as described in `PRODUCT.md`: foods, a day log by meals, targets, water, exercise kcal, weigh-ins, progress, accounts, sync, backup.
2. Never lose data: offline-first, newest edit wins, imports merge.
3. Free services only: GitHub Pages and a free Supabase project.

## Decisions made by the owner (2026-12-26)

| Question | Answer |
|---|---|
| What it tracks | kcal, protein, carbs and fat, plus body weight |
| Food entry | Your own saved foods only (no shared catalog, no barcode) |
| Nutrition model | Per 100 g, plus an optional named serving |
| Users | The owner and friends, with accounts and sync (Supabase) |
| Targets | Typed in by the user, not calculated |
| Day layout | Meals: breakfast, lunch, dinner, snacks |
| Units | Metric only |
| Water and exercise kcal | Both in v1. Exercise kcal raise the day's budget |
| Recipes | Not in v1, a candidate for later |
| Progress | Weight trend (7-day average), kcal against budget, weekly macro averages |
| Out of scope | Social, AI, notifications, micronutrients, and everything else not in `PRODUCT.md` |
| Folder, repo, region | This folder (`Weight tracker`), public repo `calorie-log`, Supabase in Frankfurt |

## Further decisions (approved by the owner 2026-12-26)

| Question | Recommendation |
|---|---|
| When a saved food is edited, do past entries change? | **No.** Each entry keeps a copy of the food's name and per-100 g numbers at the time it was logged, so fixing a label later never rewrites history. |
| Weigh-ins from two devices on the same day | The record id is the day (`YYYY-MM-DD`), so the two devices converge on one weigh-in and the newest edit wins. |
| Water and exercise | Separate rows per entry (not one daily total), so two offline devices adding water both count. |

## Steps that need the owner's OK, one by one

1. `git init` in this folder, branch `main`. Set the repo's git author to the GitHub noreply address from `gh api user`.
2. Create a public GitHub repo, `calorie-log` (`gh repo create`), and add it as `origin`. Nothing is pushed until "ship".
3. Install the Supabase CLI with Homebrew if it's missing. The owner signs in with `! supabase login`.
4. Create a free Supabase project in Frankfurt, after checking that the account has a free project slot left. The database password goes only in a gitignored `.env`.
5. Auth settings: email and password only, confirmation off, Site URL and redirect URLs set to the Pages URL plus localhost.
6. Dependencies: react, react-dom, recharts, @supabase/supabase-js. Dev: vite, @vitejs/plugin-react, typescript, @types/react, @types/react-dom.
7. Agree on the look and write `DESIGN.md`. This is a separate conversation before the screens are styled.
8. GitHub Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, and turning Pages on. These change repo settings, so ask first.

## Build plan

### 1. Scaffold (from Gym Log)
- Vite + React + TS, `base: './'`, hash routing, and `npm run build` = `tsc -b && vite build && node scripts/build-sw.mjs`.
- Hand-written service worker: precaches `dist/`, cache-first, `ignoreVary: true`, and a new version takes over on the next launch.
- `.github/workflows/deploy.yml`. The build fails if the Supabase variables are missing.
- `.gitignore` covers `.env` and `.env.local`.

### 2. Database (`supabase/migrations/`)
Every per-user table has `user_id uuid not null default auth.uid() references auth.users on delete cascade`, primary key `(user_id, id)` with device-made text ids, `updated_at bigint`, `deleted boolean`, `synced_at timestamptz default now()`, an index on `(user_id, synced_at)`, RLS with one `for all to authenticated` policy, and `revoke all ... from anon`.

- `settings` (one row per user, id `settings`): kcal, protein, carbs, fat and water targets, and the water tap amount
- `foods`: name, kcal/protein/carbs/fat per 100 g, serving name, serving grams (nullable)
- `entries`: day, meal (`breakfast|lunch|dinner|snacks`), food id (nullable for quick-add), grams or servings, and a copy of the name and per-100 g numbers (or, for quick-add, the absolute numbers)
- `water`: day, ml
- `exercise`: day, name, kcal
- `weights`: id = day, kg

`push_changes(payload jsonb)` and `pull_changes(since timestamptz)`: `security invoker`, `set search_path = ''`, execute granted only to authenticated. An older push never overwrites a newer `updated_at`, and a field missing from a push keeps its stored value.

### 3. Client data layer
- `storage.ts` is the only module that touches localStorage. It keeps a working copy and a synced copy per account, plus the account shown on this device. Data is versioned and read through one `parseData`. Unreadable data is set aside under a side key and never saved over.
- `store.tsx`: every change goes through `store.update`, which stamps `updatedAt`.
- `sync.ts`: push records that differ from the synced copy. Pull with `synced_at` after the last pull, minus 2 minutes. Sync triggers: 1.5 s after the last change, at startup, periodically while open, on reconnect, on returning to the foreground, and after sign-in. A missing working copy restarts sync and never reads as "everything was deleted".
- `nutrition.ts`: pure functions for entry totals, meal and day totals, budget, and 7-day average weight.

### 4. Screens
Today (day log, budget and macro rings or bars, water, exercise, weigh-in), Foods, Progress, Settings (targets, account, export/import). Styled after `DESIGN.md` is agreed.

### 5. Checks
- `scripts/check-logic.ts`: hand-calculated numbers for totals, servings against grams, the budget with exercise, the 7-day average, import merge, and parse/migrate. `--sync` runs two simulated devices against the real functions.
- `scripts/check-rls.mjs`: two throwaway accounts. Isolation, signed-out visitors get nothing, older edits lose, and deletes propagate.
- playwright-cli on `vite preview` at 375px in light and dark, with a seeded fake account and the Supabase host blocked.

## Verification list (before "ship")
- [ ] `npm run build` passes with no errors
- [ ] check-logic passes, including `--sync`
- [ ] check-rls passes
- [ ] browser checks at 375px, in light and dark
- [ ] works offline after the first load (service worker)
- [ ] ponytail-review of the whole change, findings fixed and rechecked
- [ ] On ship: migrations dry run, then push, then "up to date"; server checks; commit; push; `gh run watch`; the live asset hash matches the local build; the commit is on `origin/main`

## Status

Updated 2026-12-26. Work is on local branch `v1` (not pushed). The owner approved PRODUCT.md, this plan and the three further decisions, then said "do whatever you want, just start doing the app".

### Done
- Step 1: `git init`, author set to the GitHub noreply address.
- Step 2: public repo `Rikkos22git/calorie-log` created and added as `origin`. Nothing pushed.
- Step 3: the Supabase CLI was already installed (v3.6.0) and signed in.
- Step 6: dependencies installed as listed.
- Step 7: DESIGN.md written as a first direction chosen by Claude. The owner should review it on the phone.
- Built: scaffold, service worker, deploy workflow, migration `20261226120000_schema.sql`, the data layer (storage, records, sync, store, nutrition, actions), all four screens and sign-in.

### Verified
- `npm run build` passes (with placeholder Supabase values).
- `check-logic`: 58 of 58 pass. These cover nutrition math, trends, actions, parse and import, and sync through an in-memory copy of the server functions: conflicts, deletes, offline water on two devices, same-day weigh-ins, fresh devices, and an app update sending nothing.
- Browser (vite preview, fake account, Supabase blocked):
  - Today at 375px in light mode
  - adding 1.5 bowls of oats gives 222 kcal and lowers the budget by the same amount, and the entry is saved with `updatedAt`
  - Progress at 375px in dark mode
  - Settings at 1280px
  - loads offline from the service worker
  - a new version takes over after the app is relaunched
  - no console errors

### Not verified yet
- **Blocked:** no Supabase project yet. The account already has 2 active free projects (gym-log and "Rikkos22git's Project"), the free plan's limit. The owner must decide before step 4.
- `check-rls.mjs` and `check-logic --sync` (they need the project). The migration has never run against Postgres.
- Real sign-in, sign-up and password reset; the iPhone Home Screen app.
- Steps 5 (auth settings) and 8 (Actions variables, Pages) are not done.
- ponytail-review done (2026-12-26). It found 2 issues, both fixed and covered by checks: a rejected older push left devices out of step (the server now bumps `synced_at`), and an impossible date (2026-13-45) could stall sync (`isDay` now accepts only real dates). The SQL fix still needs `check-rls` on the real server.

### Decisions taken during the build
- Weekly averages and the calorie average count only days with at least one entry, so unlogged days don't read as zero-calorie days.
- A quick add's macros default to 0 when left blank.
- Removing a water entry isn't confirmed (it's one glass and easy to add back). Everything else that deletes is confirmed.
- The server ignores an equal `updatedAt` (`<`, not `<=`), so a re-sent push changes nothing.
- Gym Log agent's notes (`docs/gym-log-agent-notes.md`, 2026-12-26): the owner decides what happens to "Rikkos22git's Project". The agent never pauses, deletes or upgrades projects itself. Applied its two suggestions: edits are stamped later than the version they replace (a slow clock no longer loses edits), and CLAUDE.md now has the rule that every NOT NULL column needs a default.

### Supabase set up (2026-12-26)
- The owner had the agent delete "Rikkos22git's Project". It was "hibernating" and couldn't be paused, and the owner said it wasn't important. That freed the free slot.
- Project `calorie-log`: ref `sriwucuwvctvatduelne`, Frankfurt, Free plan, Rikkos22git's Org.
  - The DB password is in the gitignored `.env`. The URL and publishable key are in the gitignored `.env.local`.
  - Migration applied (dry run, push, then "up to date").
- Auth: email confirmation off. The site URL is `https://rikkos22git.github.io/calorie-log/`. Redirects are allowed for that URL, `localhost:5173` / `4173`, and the Mac's `.local` address / `4173`.
- Verified on the server:
  - `check-rls`: 33 of 33 pass
  - `check-logic --sync`: 63 of 63 pass
  - a real sign-up through the app at 375px: added an entry, Settings showed "Everything is synced", no console errors
- Throwaway accounts to delete in the dashboard (Authentication → Users): `rls-check-*`, `logic-check-*` and `ui-check-*@example.com`.
- Still open:
  - the owner tries the app on the iPhone (the Mac's `.local` address)
  - step 8: Actions variables and Pages, which need the owner to say "ship"

### Redesign and label scanning (2026-12-26)
- Owner's choices: iPhone Live Text for scanning (no new dependency), English and Greek labels, blue and violet colours. The redesign follows the apple-design-hig skill's Liquid Glass guide: glass only on the tab bar, sidebar and sheets, with solid fallbacks.
- Built:
  - `src/lib/label.ts` (parser)
  - a scan section in the food editor, reachable from Foods → "Scan label" and from Add food → "Scan label"
  - new tokens, glass, and the budget ring (DESIGN.md)
- Verified:
  - check-logic passes, including 8 label cases worked out by hand (English two-column, portion first, portion-only, Greek two-column, Greek portion-only, kJ-only, US layout, no nutrition)
  - the contrast of every text colour was computed (≥ 4.5:1)
  - browser at 375px, light and dark: Today, and a glass sheet
  - scan flow: a per-30 g label saved as 400 kcal per 100 g with a "portion (30 g)" serving, and logged as 1 portion = 120 kcal
  - with increased contrast, the tab bar becomes solid
- Not verified:
  - Live Text inside the Home Screen app on a real iPhone
  - whether Live Text reads Greek. Apple's supported languages may not include it, but bilingual labels still work.
  - `prefers-reduced-transparency` in iOS Safari

### Owner feedback after the first phone test (2026-12-26)
- **The keyboard opened by itself:** fixed. No field takes focus on its own any more; the keyboard opens only when the person taps a field.
- **Login too wide:** fixed. It had no side margins and a squeezed header. It now has 24px margins, a 360px column, and the title under the brand. Checked at 360px with mobile emulation.
- **Scan Text didn't appear:** Live Text shows its popover when you tap into an empty field, and the old autofocus skipped that tap. The autofocus is removed and the instructions now say "tap the box, then Scan Text; tap again if no menu shows". Still not verified on the iPhone, and not confirmed for Home Screen web apps.
- **Colours "too nightclubish":** the owner compared four calmer palettes on a preview page and picked **iOS Classic**. Applied to the tokens, ring, theme colour and icon, and checked at 375px in light and dark (all text ≥ 4.5:1).

### Shipped (2026-12-27)
- The owner said "ship". The Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set, Pages is enabled with source "GitHub Actions", and `main` is pushed. Deploy run 52082023084 succeeded.
- Live at https://rikkos22git.github.io/calorie-log/. The live asset hash matches the local build. A test account made on the live site reached "Everything is synced". After one reload the live site loads offline.
- Before pushing, the Mac's hostname (which contains a personal name) was rewritten out of the unpushed history. The old history is on the local branch `backup/v1-before-scrub`.
- Still to do: delete the throwaway `*-check-*@example.com` accounts in the Supabase dashboard. Actions warns that its Node 20 actions are deprecated, which isn't blocking yet. Scan Text is unverified on the iPhone.

### Scanning, take two (2026-12-27)
- **Owner feedback:** iPhone Scan Text expects running text and fails on spaced-out nutrition tables. Of the options offered, the owner chose **both** a barcode lookup and an on-phone photo reader, and approved two add-ons: `tesseract.js` 7.0.0 and `barcode-detector` 3.2.6, both pinned. `npm audit`: 0 vulnerabilities.
- **What was found while building it:**
  - English + Greek data garbles digits ("58 g" read as "880").
  - English alone drops decimal points at low resolution and reads the unit g as 9, 0 or ¢.
  - The fix: two readings merged by row, plus cleanups in `label.ts` (¢→g, "(309)"→"(30g)", per-100 g grams over 100 lose a trailing 9 or 0) and kcal taken from the line under Energy.
- **Verified in the built app** (Chrome, mobile emulation):
  - Barcode photo 3017620422003 filled "Ferrero Nutella" with 539 / 6.3 / 57.5 / 30.9, live from Open Food Facts.
  - A bilingual table photo filled 430 kcal, P 12, C 58, F 16, plus a 30 g portion. It took 1.2 s with the reader already cached.
  - With "not found" faked, the note and the photo fallback both appear.
  - 73 logic checks pass.
- **Not verified:** a real iPhone camera photo (glare, curve, angle) and speed on the phone.
- **Logo:** the owner's logo (a blue drop over a blue bowl, on black; it replaced the arch-and-chalice version the same day). Its corners are filled black so iOS's mask shows no white.
- **Shipped 2026-12-27** (owner: "push everything"): deploy run 52085418802 succeeded. The live asset hash matches the build. Both scans give the right numbers on the live site, and no request goes to a CDN. Throwaway account `ui-check-live2-*` added to the cleanup list.
