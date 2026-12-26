# Product

## Platform

web (Home Screen web app on GitHub Pages, works offline)

## Stack

Vite + React + TypeScript, Recharts for graphs, `@supabase/supabase-js` for accounts and sync. Each account's working copy lives in localStorage behind one storage module (`src/lib/storage.ts`). Supabase (Postgres + Auth, free tier, its own project in Frankfurt) holds the account copy. No other dependencies without asking.

## Users

The owner and a few friends, each logging their own food, body weight, water and exercise in their own account. Primary use is on an iPhone in Safari, one-handed, at or right after a meal. Secondary use is a desktop browser at 1280px for reviewing trends.

## Product Purpose

A personal calorie and macro log. You save the foods you eat once (nutrition per 100 g, optionally a named serving), then log them into the day's meals by grams or servings and see kcal, protein, carbs and fat against targets you set yourself. A daily weigh-in builds a weight trend, so you can see whether the targets are working. Success: logging a meal takes seconds and never loses data.

## Positioning

Built around your own foods rather than a giant database: what you eat regularly is one tap from recents, and the numbers are the ones on your labels.

## Operating Context

- At a meal or just after: one hand, short attention. Logging must be quick, and repeat foods must be fastest.
- Weigh-in in the morning, often before anything else is logged.
- Review happens later, on phone or desktop.
- The phone keeps a working copy and saves instantly. Sync with the account happens whenever there is a connection.

## Capabilities and Constraints

- **Foods (your own catalog):** name, kcal, protein, carbs and fat per 100 g, plus an optional named serving ("slice = 30 g"). Search, recents, edit and delete. A deleted food's past entries are kept.
- **Label scanning (added 2026-12-26 at the owner's request):** in the food editor, "Scan nutrition label" takes text from the iPhone's built-in Live Text ("Scan Text"), or pasted text, and fills in kcal, protein, carbs and fat. It reads English and Greek labels. A label that only gives values per portion (e.g. 30 g) is converted to per 100 g (× 100 / 30), and the portion is saved as the food's serving, so it can be logged as a portion or by grams. The person checks the numbers before saving. No new dependency and no outside service.
- **Day log:** a date that defaults to today and can be changed. Four meals: breakfast, lunch, dinner and snacks, each with a subtotal. Add a food by grams or by servings. Quick-add a plain entry (a name and kcal, with optional macros) without saving a food. Edit or delete entries.
- **Copy a meal** from another day (for example, yesterday's breakfast) into today.
- **Targets:** you type the daily kcal, protein, carbs, fat and water goals in Settings. No calculated suggestions.
- **Exercise calories:** add burned kcal by hand (optional name). They raise that day's kcal budget: budget = target + exercise. Macro targets don't change.
- **Water:** tap to add a set amount (default 250 ml, changeable) or type an amount, toward the daily water goal. Entries can be removed.
- **Body weight:** at most one weigh-in per day in kg, editable.
- **Progress:**
  - weight trend: daily weigh-ins plus a 7-day average line
  - calories against the budget per day over recent weeks, with a weekly average
  - average protein, carbs and fat per week against the targets
  - friendly empty states
- **Accounts:** email and password sign-up, sign-in, sign-out and password reset. No magic links: they open in Safari, outside the Home Screen app. Email confirmation is off.
- **Sync:** offline-first. The newest edit of each record wins across devices.
- **Backup:** export a JSON backup file, and import one. Imports merge and never replace or delete.
- **Units:** metric only. Food in grams and kcal, body weight in kg, water in ml.
- **Explicitly out of scope:**
  - social features, AI, notifications
  - micronutrients (fibre, sugar, sodium, vitamins)
  - a shared food catalog, barcode scanning, and reading labels from photos (on-device or cloud text readers)
  - recipes (a candidate for a later phase; for now, save a dish as one food)
  - calculated targets (TDEE)
  - lbs, oz and kJ
  - any feature not listed above
- Changing the saved data format after real data exists requires asking the owner first.

## Brand Commitments

None yet. The look is agreed separately and recorded in DESIGN.md.

## Evidence on Hand

No real data yet. Any demo data used for screenshots or tests is synthetic and must not ship as default content.

## Product Principles

1. Logging speed beats completeness: a repeat food is the fewest taps.
2. Never lose an entry: confirm destructive actions, offer a backup, and merge imports.
3. The day's remaining budget is always visible while logging.
4. Numbers first: kcal and macros are the clearest things on screen.
5. Nothing beyond this list.

## Accessibility & Inclusion

Apple HIG baseline: touch targets at least 44pt, Dynamic-Type-friendly sizing, sufficient contrast in light and dark, full keyboard and VoiceOver labels, and motion that respects prefers-reduced-motion.
