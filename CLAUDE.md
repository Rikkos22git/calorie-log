# Calorie Log

Calorie, macro, water and weight log for the owner and a few friends: Vite + React + TypeScript + Recharts, offline-first working copy in localStorage, accounts and sync on Supabase (`@supabase/supabase-js`). Methods copied from Gym Log (`../gym-tracker`).

## Commands
- `npm run dev`: dev server on the LAN (`--host`). On the iPhone, open the Mac's `.local` name, not the IP, because localStorage is tied to the address.
- `npm run build`: `scripts/copy-ocr.mjs` (the prebuild step), typecheck (`tsc -b`), production build, then `scripts/build-sw.mjs` (writes `dist/sw.js`). Must pass with no errors.
- `npm run preview`: serve the production build on the LAN.
- Builds need `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (locally in a gitignored `.env.local`).
- `scripts/check-logic.ts`: nutrition math, actions, parsing, and sync against an in-memory server. Its header has the command. `--sync` adds a two-device run against the real server.
- `node --env-file=.env.local scripts/check-rls.mjs`: RLS and sync-function checks. It creates two throwaway accounts. Rerun it after every schema change.
- `supabase db push --remote --dry-run`, then without `--dry-run`: apply new migrations. Needs `SUPABASE_DB_PASSWORD` from a gitignored `.env`.

## Invariants
- **Storage:**
  - Only `src/lib/storage.ts` touches localStorage. supabase-js also keeps its sign-in token there.
  - Per account, `calorie-log:v1:<userId>` holds the working copy (`version: 1`) and `…:synced` holds what the server last confirmed.
  - `calorie-log:account` is the account shown on this device.
  - Unreadable data is set aside under a side key and never saved over.
  - A missing working copy restarts sync: pull everything, delete nothing.
- **Ask the owner before changing the saved data format or the database schema.** Never edit an applied migration: add a new file.
- **Records** (`src/lib/types.ts`, normalised in `src/lib/records.ts`) are flat: foods, entries, water, exercise and weights, plus one settings record.
  - Entries keep their own copy of the food's name and numbers: per 100 g when `grams` is set, absolute for a quick-add (`grams` null).
  - A weigh-in's id is its day.
  - Units are canonical: kcal, g, kg and ml. Days are local `YYYY-MM-DD`.
- **Sync** (`src/lib/sync.ts`):
  - Every change goes through `store.update`, which stamps `updatedAt`.
  - Push sends the records that differ from `…:synced`. Pull is `pull_changes(since)` with a 2-minute overlap.
  - The newest `updatedAt` wins, and deletes travel as `deleted = true` rows.
  - Untouched default targets (`updatedAt` 0) are never pushed.
- **Database:**
  - Every per-user table has RLS (`user_id = auth.uid()`), a primary key `(user_id, id)`, and an index on `(user_id, synced_at)`.
  - Writes go through `push_changes` / `pull_changes` (security invoker, `search_path = ''`).
  - When adding a column, a push without that key must keep the stored value, so older app versions can't erase it.
  - Every NOT NULL column needs a default: a delete for a row the server has never seen inserts a stub with only `id`, `updated_at` and `deleted`.
  - A push older than the stored row is ignored, and the row's `synced_at` is bumped so the sender pulls the newer version. Edits are stamped later than the version they replace (`after` in `sync.ts`), so a slow clock doesn't lose them.
  - Apply migrations **before** pushing the app.
- **Keys:** only the project URL and publishable key go into client code. The secret / `service_role` key and the database password never go into the repo, client code, logs or commits.
- **Imports** merge and never delete. Destructive actions are confirmed.
- **Scope:** no new dependencies without asking, and no features beyond PRODUCT.md.
- **Scanning** (`src/lib/scan.ts`, `off.ts`, `label.ts`):
  - It loads only when someone scans. Both add-ons (`tesseract.js`, `barcode-detector`) are pinned exact.
  - The label reader's files are served by the app, never from a CDN. `scripts/copy-ocr.mjs` copies the engine from node_modules into the gitignored `public/ocr/core/`. The English and Greek data in `public/ocr/lang/` (tessdata `4.0.0_best_int`) is committed.
  - A photo is read twice and merged row by row: English + Greek for the row names, English alone at higher resolution for the numbers (Greek data garbles digits).
  - The only outside call is the barcode to Open Food Facts. Nothing else about the person is sent.
- **Offline:** `dist/sw.js` precaches every file in `dist/` except `ocr/`, which is cached on first use in `calorie-log-ocr-<hash>` (template `scripts/sw.js`, cache-first, `ignoreVary`). A new version takes over on the next launch. Keep `base: './'`, relative URLs and hash routing, because the app is served from a sub-path.
- **Deploy:** pushing to `main` builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`). **Don't push without the owner saying "ship".**
- **Motion:** sheet animations respect `prefers-reduced-motion`.

## Docs
- PRODUCT.md: the product's source of truth. DESIGN.md: the visual system.
- `docs/plan-v1.md`: the v1 plan, the owner's decisions and the Status section (what is built, verified and left to do).
