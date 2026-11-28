# coci: features 16-30

Each item is backed by real code and a check. Status marks what is verified.

| # | Feature | Frontend | Backend / data | Status |
|---|---------|----------|----------------|--------|
| 16 | Password reset by email, plus a reset screen | /login, /reset-password | Supabase Auth recovery | done |
| 17 | Magic-link sign-in | /login | Supabase Auth OTP | done |
| 18 | Notification inbox with filters and read state | /notifications | notifications table | done |
| 19 | Board pagination and result count | /community | shared_plans range reads | done |
| 20 | Board tags, filter chips, tag search | /community, /community/[id], share dialog | shared_plans.tags | done |
| 21 | Edit your own post: title, audience, tags, remove photo | /community/[id] | shared_plans update policy | done |
| 22 | View counter and Trending sort | /community, detail | bump_post_view() | done |
| 23 | Pantry shelf with quantities, sync and planner handoff | /pantry | pantry_items table | done |
| 24 | Grocery ticks synced for signed-in cooks, restock to pantry | /groceries | grocery_checks table | done |
| 25 | One search across boards, cooks and recipes | /search | read-only queries | done |
| 26 | Chef Pan history, clear chat, copy answer | /assistant, dock | localStorage history | done |
| 27 | Kitchen dashboard: weekly spend and top dishes | /profile | derived from meal_plans | done |
| 28 | Week-grid calendar view of a saved plan | /saved | derived | done |
| 29 | Optimised images for stored photos | board, detail | next/image config | done |
| 30 | Offline shell and installable app | /offline, manifest | service worker | done |
| 31 | Profile photos everywhere from boards to chikas | Avatar, settings | profiles.avatar_url | done |
| 32 | Google and magic-link callback screen | /auth/callback | Supabase OAuth | code ready, provider must be enabled in Supabase |
| 33 | Photo grid on a cook's kitchen | /cooks/[id] | derived | done |
| 34 | Instagram-style phone tabs and avatar story rings | MobileTabBar, board | derived | done |
| 35 | Signed-in write path test for pantry, groceries and post edits | e2e suite | real rows in all three tables | done |
| 36 | Avatar upload path: upload, reload, header sync, remove | e2e suite | storage plus avatar_url | done |
| 37 | Width checks at 375 and 768 for the photo grid and phone tabs | e2e suite | computed columns, overflow, tab labels | done |

## Checks run

- `npx tsc --noEmit` passes clean.
- `npx eslint .` passes with no errors and no warnings.
- `npm run build` passes, all 30 routes prerender or server-render.
- `npx playwright test`: 22 of 22 pass, including the two-cook chika flow, the
  signed-in write path (pantry row, grocery tick, owner post edit), the avatar
  upload and remove path, and the 375 and 768 width specs.
- SQL read back from Supabase: `shared_plans.tags`, `shared_plans.view_count`,
  `bump_post_view()`, `pantry_items` and `grocery_checks`, each with row-level
  security policies for select, insert, update and delete.

The Supabase project was found paused and was restored before any database
work, which is why signed-in screens looked empty beforehand.
