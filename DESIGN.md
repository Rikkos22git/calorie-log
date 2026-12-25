# Design

Status: **first direction, chosen by Claude** (2026-12-26). The owner asked to "just start". Change anything here once the owner has looked at it on the phone.

## Feel
Calm, warm and plain. A warm off-white ground, white cards, one forest-green accent. Numbers are the biggest thing on screen: the kcal left is the hero of Today.

## Colour (light / dark)
| Role | Light | Dark | Use |
|---|---|---|---|
| ground | `#f6f5f1` | `#111312` | page background, sheet background |
| surface | `#ffffff` | `#1b1e1c` | cards |
| fill | `#ecebe6` | `#262a28` | meter tracks, secondary buttons, segmented controls |
| ink / muted | `#1b1d1c` / `#5d6460` | `#eef0ee` / `#a3aaa6` | text |
| accent (= kcal) | `#2f6b4f` | `#6cc49a` | primary buttons, links, active tab, kcal meter |
| protein | `#3563c9` | `#82a8ff` | protein meter only |
| carbs | `#a86a12` | `#eab062` | carbs meter only |
| fat | `#b83e63` | `#f28dab` | fat meter only |
| water | `#1f7fae` | `#63c3ec` | water meter only |
| over | `#c0392b` | `#ff7c6e` | kcal over budget, destructive actions, errors |

Colour always means one thing. A macro's colour appears only on that macro, and nothing relies on colour alone: over and under targets are also shown in words or arrows.

## Type
System font (SF on Apple devices), tabular numerals everywhere. Sizes: hero numeral 3rem/700, page title 2rem/700, card title 1.125rem/650, body 1.0625rem, secondary text 0.875–0.9375rem in muted. Inputs are at least 16px, so iOS doesn't zoom.

## Layout
- Phone: a single column up to 640px, cards with 14px radius and 14px gaps, and a translucent bottom tab bar (Today, Foods, Progress, Settings) clear of the safe area.
- Desktop (900px and up): a 220px left sidebar replaces the tab bar. Progress widens to 900px.
- Sheets rise from the bottom on phones and are centred panels from 700px. Escape or the backdrop closes them. Animations are off with reduced motion.
- Touch targets are at least 44px.

## Patterns
- Today: day switcher, then the budget card (kcal left, meter, macro meters), then a card per meal (rows: name, amount, kcal; "+ Add food"; ⋯ to copy the meal from another day), then the water and weight tiles, a one-tap water button, and exercise.
- Adding food: search sorted by recent use, then an amount sheet (meal, serving or grams, live kcal and macro preview). Quick add and New food are always one tap away.
- Charts: weigh-ins as muted dots with a 7-day average line in the accent colour, and daily kcal bars with a dashed budget line. A sentence above each chart says what it shows.
