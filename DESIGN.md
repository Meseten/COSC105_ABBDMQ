# coci Design Direction

Transcribed from the owner's chosen direction: **editorial kitchen journal**.
Audience: CS students who will see a live class demo, plus anyone cooking at home
with what they already have. The one job each screen does: turn "what's in my
pantry right now" into a concrete meal plan and shopping list, fast.

**Design Read:** PWA tool for cooking students, editorial kitchen-journal style.
Dial: ENERGY 2 / RHYTHM 3 / MOTION 1.

## Color

Neutrals (not counted in the core palette):

- `--paper: #F6F1E5` aged notebook paper (not the generic bright white)
- `--paper-deep: #ECE4D2` shaded paper for layered surfaces
- `--ink: #23281F` squash-seed near-black (warmer than #000)
- `--ink-soft: #5A6051` secondary text, L ~0.62, 4.6:1 on paper
- Focus outline: `#946100` amber, 3:1 against paper (WCAG UI component)

Core palette (2 cores + 1 accent, R-29):

1. `--herb: #4A6B3A` dried-herb green. Headline accents, active day tab, links.
   Reason: "fresh/herbal" is the product's native color, keeps the paper warm
   without a gradient.
2. `--sun: #B97518` turmeric amber used in the line-art motif (pot outline, marker
   circles). Reason: connects the brand mark to the accent so the accent isn't
   orphaned from identity.
3. `--brake: #C43D26` tomato red. One per screen only: the primary action or the
   one key stat. Reason: an "I need to act" signal, never decoration.

Forbidden here: blue-purple gradients, purple-black schemes, neon, glass on
more than 1 face (none planned).

## Type

1. **Fraunces** (display, weights 560–680, optical high). Reason: its soft
   optical axis and wonk-like details read like hand-lettered cafe menus, which
   is exactly the kitchen-journal voice; distinct from both Inter defaults and
   the broadsheet-newsletter look (the "cream + high-contrast serif +
   terracotta" AI tell is avoided by using Fraunces + green/amber on a warm
   oat paper, and no terracotta accent).
2. **Atkinson Hyperlegible** (body/UI). Reason: purposeful accessibility choice
   (designed for low-vision reading, distinctive letterforms) + great contrast
   with Fraunces = three clearly distinct roles, two families only.

Scale: display 36/44 (desktop 44/50), h2 22/28, body 16/26, small 13/18.
Measure: body text ≤ 66ch.

## Layout

- Mobile-first single column, 20px gutters; desktop max 1120px content width.
- Forms use a "recipe card" pattern: paper-deep card with a torn-top edge and a
  small marker (◻ ▢ podcast sticker language) noting which fields are required.
- Nav: N6 masthead (brand left, links right, no hamburger on desktop). On
  phones the masthead becomes the app bar described below, with the tab bar as
  the primary navigation.
- Footer: a simple single-column publisher footer (course attribution + repo
  link), not a 4-column template.

## Motion (MOTION 1: hover states only)

- Hover/focus state transitions (140ms ease-out) on interactive elements.
- One deliberately silent page, no entrance animations, no loops, no parallax.

## Signature motif

The **recipe index card**: day-plan tabs render as index cards pinned on a
line; shopping list items are struck through with a hand-style marker when
bought. This motif is coci's identity, repeated consistently.

## App shell (phones)

The phone build reads as an installed app, not a web page in a phone frame.

- **App bar**: 56 px tall, brand at 24 px, bare 44 px icon targets with no
  borders. It carries only what is not navigation, the theme, notifications and
  the account. The bar pads `env(safe-area-inset-top)` and tucks away on a
  downward scroll, returning on the first upward gesture. Search, settings and
  help live in the tab bar or the rail, never in both places.
- **Tab bar**: five tabs, icon over a 10 px label, 54 px tall plus
  `env(safe-area-inset-bottom)`, translucent with a hairline top border. The
  current tab gets a full-width 2 px top edge and a heavier icon stroke, the
  pattern Facebook and Instagram both use, instead of a filled pill. Its labels
  and destinations match the rail: Plan, Kitchen, Community, Search, Profile.
  The Profile tab carries a small unread dot fed by the notification
  subscription; where the API exists the same count is set as the installed
  app badge.
- **Touch, not hover**: no grey tap flash, `touch-action: manipulation`, a press
  scale of 0.93 on tabs, 48 px rows in menus. Chrome is not text-selectable;
  content still is.
- **Sheets**: menus and Chef Pan rise from the edge with a short eased
  translate, rounded 16 to 24 px corners. The Chef Pan grabber drags down to
  dismiss; its height follows the visual viewport so the composer stays above
  the iOS keyboard. Desktop keeps the same surface docked to its corner.
- **Inputs and keyboard**: every control is at least 16 px on phones so iOS
  never zooms on focus. Numeric fields ask for a numeric or decimal keypad;
  chat fields say Send on the return key. The chat's height follows the visual
  viewport, and new messages only auto-scroll when the reader is already near
  the bottom; otherwise a "New messages" pill offers the jump.
- **Cards on phones**: 14 px radius and no tape strip. The taped index card is
  the desktop signature; on a phone it reads as decoration from a website.
- **Page bottom**: content clears the tab bar and the safe area, so the last
  card is never hidden behind the chrome. An offline pill sits just above the
  tab bar whenever the browser reports no connection.
- **List gestures**: pantry and grocery rows swipe left to reveal delete while
  keeping the visible button as the keyboard and screen-reader path. Like,
  save and delete confirmations give a 10 ms haptic where the device supports
  it.
- **Feed**: one column capped at 36 rem, sections separated by 1 px hairlines,
  16 px vertical and 20 px horizontal padding per post. The cook row sits above
  the title, the photo runs edge to edge on phones, and the action bar is bare
  icon and label buttons on a 40 px baseline, never boxed controls. Filters are
  pill chips that scroll sideways under one thumb, not a bordered toolbar.
  Feed photos are served as sized, lazy AVIF/WebP variants through
  `_next/image`; Save-Data or `prefers-reduced-data` halves the requested size
  and turns off link prefetching.
- **Profile**: Instagram header (photo left, three counts right), name and bio
  under it, one row of grey pill buttons, then a three-up board grid with 2 px
  gutters, a badge tile wall, and 56 px list rows with chevrons for account
  actions. No index cards on either surface.
- **Secondary screens** (kitchen board, recipes, pantry, settings, comares,
  kitchen talk): the same one-column hairline layout. Rows run 40-56 px tall,
  separated by 1 px lines, with grey pill chips for filters and small actions
  and plain section headings instead of cards. Settings puts each topic behind
  a hairline under a 16 px bold heading, with radios and checkboxes as pill
  rows. Dialogs are the only raised surfaces, and only while open.
- **Install surface**: standalone display, portrait orientation, scope `/`, and
  shortcuts to Plan, Community and Pantry. Apple web-app metadata disables
  phone-number detection and declares launch images for common phone and iPad
  sizes, generated with the icons.

## Principles

- Every technique serves a named hierarchy/identity purpose (write it down).
- No emoji in UI; relevant line icons only where a label isn't enough.
- Honest copy, no invented metrics, no fake testimonials (there are none).
- Empty/loading/error states are designed first-class (R-27).
- Keyboard accessible: visible focus (`:focus-visible`), Escape closes modals.
- WCAG AA contrast; verify with contrast-checker (antislop-human) before ship.
