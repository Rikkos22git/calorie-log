# Design

Status: iOS Classic palette with Liquid Glass controls, chosen by the owner on 2026-12-26 from four options (the blue-violet version was "too nightclubish"). Not yet seen on a real iPhone.

## Feel
Quiet and familiar, like Apple's own apps: system grouped greys, iOS blue, no background glow. Numbers are the biggest thing on screen. The signature is the **budget ring** on Today: kcal eaten against the day's budget, light to deep blue, red once over, with kcal left in its centre.

## Layers (Apple's Liquid Glass model)
- **Content layer:** a plain `ground` background with **opaque** cards.
- **Functional layer (glass):** only the floating capsule tab bar (a sidebar from 900px) and sheets. `backdrop-filter: blur(28px) saturate(1.5)`, a translucent fill (`--glass`, or the thicker `--glass-strong` for sheets and sidebar), a hairline light edge and a soft shadow. Never on cards or rows.
- **Fallbacks:** with `prefers-reduced-transparency` or `prefers-contrast: more`, or where the browser can't blur, glass becomes solid `surface` with an `edge` border. The status-bar band blurs content scrolling beneath it.

## Colour (light / dark), contrast against `surface`
| Role | Light | Dark | Use |
|---|---|---|---|
| ground | `#f2f2f7` | `#000000` | page background |
| surface | `#ffffff` | `#1c1c1e` | cards, inputs |
| fill | `#e9e9ef` | `#2c2c2e` | tracks, secondary buttons, segmented controls |
| ink | `#1c1c1e` (17.0:1) | `#f2f2f7` (15.2:1) | text |
| muted | `#5f5f66` (6.3:1) | `#a1a1a8` (6.6:1) | secondary text |
| accent | `#0a66d8` (5.4:1) | `#4da3ff` (6.5:1) | primary buttons, links, selected tab, ring |
| accent-2 | `#3d8ef0` | `#79bbff` | ring gradient end only |
| protein / carbs / fat | `#1f8a70` / `#b86e0c` / `#c9426b` | `#3fd0a8` / `#f0a54a` / `#f27fa3` | that macro's meter only |
| water | `#0e7c9e` (4.8:1) | `#5ac8fa` (9.0:1) | water meter only |
| over | `#d70015` (5.4:1) | `#ff6961` (6.0:1) | over budget, destructive actions, errors |

Colour always means one thing, and nothing relies on colour alone: over and under targets are also shown in words or arrows.

## Type
System font (SF on Apple devices), tabular numerals everywhere. Sizes: ring numeral 2rem/700, page title 2rem/700, card title 1.125rem/650, body 1.0625rem, secondary text 0.875–0.9375rem in muted. Inputs are at least 16px, so iOS doesn't zoom.

## Layout
- Phone: a single column up to 640px, cards with a 16px radius and 14px gaps, and a floating glass capsule tab bar (Today, Foods, Progress, Settings) above the home indicator.
- Desktop (900px and up): a floating 208px glass sidebar replaces the tab bar. Progress widens to 900px.
- Sheets rise from the bottom on phones and are centred panels from 700px. Escape or the backdrop closes them. Animations are off with reduced motion.
- Touch targets are at least 44px.

## Patterns
- Today: day switcher, then the budget card (ring with kcal left, eaten and budget beside it, macro meters), then a card per meal (rows: name, amount, kcal; "+ Add food"; ⋯ to copy the meal from another day), then the water and weight tiles, a one-tap water button, and exercise.
- Adding food: search sorted by recent use, then an amount sheet (meal, serving or grams, live kcal and macro preview). Quick add, New food and Scan are always one tap away.
- Scanning: two camera buttons at the top of the food editor, **Scan barcode** and **Photo of label** (surface fill, accent text, hairline edge). While it works, a status row with a spinner and a percentage replaces them. Afterwards a note says what was found, what was converted from a portion, and what's missing. When a barcode isn't found, Photo of label becomes the primary button.
- Charts: weigh-ins as muted dots with a 7-day average line in the accent colour, and daily kcal bars with a dashed budget line. A sentence above each chart says what it shows.
