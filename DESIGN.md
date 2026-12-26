# Design

Status: Liquid Glass redesign, blue and violet palette chosen by the owner (2026-12-26). Not yet seen on a real iPhone.

## Feel
Cool and calm: blue and violet, with Liquid Glass on the floating controls (chosen by the owner, 2026-12-26). Numbers are the biggest thing on screen. The signature is the **budget ring** on Today: kcal eaten against the day's budget, drawn blue to violet, red once over, with kcal left in its centre.

## Layers (Apple's Liquid Glass model)
- **Content layer:** a fixed background wash (two soft radial glows, blue `wash-a` and violet `wash-b`, over `ground`) with **opaque** cards on top. Brand colour lives here, under the glass.
- **Functional layer (glass):** only the floating capsule tab bar (a sidebar from 900px) and sheets. `backdrop-filter: blur(28px) saturate(1.5)`, a translucent fill (`--glass`, or the thicker `--glass-strong` for sheets and sidebar), a hairline light edge and a soft shadow. Never on cards or rows.
- **Fallbacks:** with `prefers-reduced-transparency` or `prefers-contrast: more`, or where the browser can't blur, glass becomes solid `surface` with an `edge` border. The status-bar band blurs content scrolling beneath it (scroll edge effect).

## Colour (light / dark), contrast against `surface`
| Role | Light | Dark | Use |
|---|---|---|---|
| ground | `#eef1fb` | `#0a0c1a` | page background under the wash |
| wash-a / wash-b | `#c9d4ff` / `#e0d4ff` | `#1d2a6b` / `#36176b` | background glows |
| surface | `#ffffff` | `#161a2e` | cards, inputs |
| fill | `#e7eaf6` | `#232842` | tracks, secondary buttons, segmented controls |
| ink | `#141629` (17.8:1) | `#eef0ff` (15.2:1) | text |
| muted | `#535a78` (6.8:1) | `#a7adca` (7.8:1) | secondary text |
| accent | `#3653d4` (6.3:1) | `#8fa6ff` (7.4:1) | primary buttons, links, selected tab, ring start |
| violet | `#7a4fe0` | `#b39bff` | ring end only |
| protein / carbs / fat | `#0d8a78` / `#b8650f` / `#c63d73` | `#3fd2b8` / `#f2a95c` / `#f383ae` | that macro's meter only (≥ 4.1:1) |
| water | `#0f86b3` | `#55cdf2` | water meter only |
| over | `#cf2f2f` (5.1:1) | `#ff7d7d` (6.9:1) | over budget, destructive actions, errors |

Colour always means one thing, and nothing relies on colour alone: over and under targets are also shown in words or arrows.

## Type
System font (SF on Apple devices), tabular numerals everywhere. Sizes: ring numeral 2rem/700, page title 2rem/700, card title 1.125rem/650, body 1.0625rem, secondary text 0.875–0.9375rem in muted. Inputs are at least 16px, so iOS doesn't zoom.

## Layout
- Phone: a single column up to 640px, cards with an 18px radius and 14px gaps, and a floating glass capsule tab bar (Today, Foods, Progress, Settings) above the home indicator.
- Desktop (900px and up): a floating 208px glass sidebar replaces the tab bar. Progress widens to 900px.
- Sheets rise from the bottom on phones and are centred panels from 700px. Escape or the backdrop closes them. Animations are off with reduced motion.
- Touch targets are at least 44px.

## Patterns
- Today: day switcher, then the budget card (ring with kcal left, eaten and budget beside it, macro meters), then a card per meal (rows: name, amount, kcal; "+ Add food"; ⋯ to copy the meal from another day), then the water and weight tiles, a one-tap water button, and exercise.
- Adding food: search sorted by recent use, then an amount sheet (meal, serving or grams, live kcal and macro preview). Quick add, New food and Scan label are always one tap away.
- Label scanning: a box for iPhone Live Text, then "Fill in numbers". A note says what was found, what was converted from a portion, and what's missing.
- Charts: weigh-ins as muted dots with a 7-day average line in the accent colour, and daily kcal bars with a dashed budget line. A sentence above each chart says what it shows.
