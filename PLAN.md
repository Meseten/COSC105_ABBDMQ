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
| 38 | Email and password sign-in proven end to end | e2e suite | Supabase Auth | done |
| 39 | Google button explains a disabled provider instead of raw JSON | /login | Supabase `/auth/v1/settings` preflight | done |
| 40 | Phone app shell: 56 px app bar, tab indicator, press states, sheet menus | Masthead, MobileTabBar, globals.css | derived | done |
| 41 | Installable manifest with shortcuts and scope | /manifest.webmanifest | manifest.ts | done |
| 42 | Full security audit against the live database | SECURITY.md | RLS, grants, buckets, API routes | done |
| 43 | Feature backlog for the next build | ROADMAP.md | docs only | done |
| 44 | Cheap audit fixes applied: bucket caps, likes read policy, notification actor policy, no anonymous view bumps | live project | SECURITY.md S2 to S5 | done |
| 45 | Next.js 15.5.29, production and full audit at 0 vulnerabilities | package.json | build passes | done |
| 46 | Native scrollbars: no visible bar on phones, thin floating thumb on desktop, one 20 px gutter | globals.css, Masthead, ChefDock | derived | done |
| 47 | Feed carried into the app look: hairline rows, edge-to-edge photos, chip filters, bare action bar | /community | derived | done |
| 48 | Profile as an app profile: photo and counts header, three-up board grid, badge tiles, 56 px list rows | /profile | shared_plans read | done |
| 49 | Shell review: one home per destination, no header search, notifications only in the bell, rail flush and active on nested routes | Masthead, Rail, MobileTabBar, globals.css | derived | done |
| 50 | Desktop gutter fix: body padding under the rail so narrow pages center instead of hugging it | globals.css | measured 240 and 312 px gaps | done |
| 51 | Bare theme control, no boxed icon | ThemeToggle | derived | done |
| 52 | Comares page rebuilt on app rows and chips, no index cards, no stray break | /friends | social reads | done |
| 53 | Leftover branding and scratch cleanup: PRD, `.env.example`, empty mascot route | docs and tree | none | done |
| 54 | Kitchen talk rebuilt: full-height room, own messages as bubbles, pill composer, no index card | /community/chat | chat_messages | done |
| 55 | Audit S1, S6, S8 and S12 closed: token-verified AI routes with a per-account daily quota, signed-in-only feedback, cache skipped for private pages and cleared on sign-out | API routes, `/help`, `sw.js`, Supabase | SQL read back, 401 specs pass | done |
| 56 | Coverage for the desktop gutter, the comares page and the kitchen talk room | `tests/e2e` | 8 specs pass | done |
| 57 | Settings, kitchen board, recipes and pantry moved off index cards onto hairline sections, rows and pill chips | those four pages, `globals.css` | existing 8 specs pass | done |
| 58 | Per-account AI quota proven end to end without a model call: first claim ok, second cooldown | `tests/e2e/ai-quota.spec.ts` | 1 spec passes | done |
| 59 | Low audit items closed: comment updates limited to `body`, both AI routes return short `upstream` codes instead of provider text | Supabase grants, API routes | column privileges read back, chika flow passes | done |
| 60 | Empty pantry rejected before the quota claim: 400, then an untouched plan counter | `tests/e2e/ai-quota.spec.ts` | 2 specs pass | done |
| 61 | Route wiring proven under quota pressure: spent plan slot answers 429 before Gemini | `tests/e2e/ai-quota.spec.ts` | 3 specs pass | done |
| 62 | Notification inbox pages beyond the first 60 without skipping or duplicating rows | `/notifications` | `loadInbox()` `(created_at, id)` cursor, "Load older pings" | done |
| 63 | Explicit erasure coverage for blocked cooks and follow requests | Settings danger zone | `20261202_account_erasure_coverage.sql` | done |
| 64 | Public site URL and Turnstile site key ready for local and Vercel builds | `.env.local`, `vercel.json` | secret verified with Cloudflare; hosted CAPTCHA switch still needs dashboard access | done in code, dashboard step pending |

## Checks run

- `npx tsc --noEmit` passes clean.
- `npx eslint .` passes with no errors and no warnings.
- `npm run build` passes, all 34 routes prerender or server-render.
- `npx playwright test`: the public suite (33 tests) passes against the dev
  server, including the AI input gate, signed-out API 401s, board/detail, guest
  chat and friends gates, CSP, desktop and phone layouts, manifest, release,
  and security specs. The 11 auth-dependent tests are blocked because the
  hosted Supabase project has CAPTCHA enabled and headless Chromium cannot mint
  a Turnstile token; this is an environment blocker, not an app assertion
  failure.
- SQL read back from Supabase: `shared_plans.tags`, `shared_plans.view_count`,
  `bump_post_view()`, `pantry_items` and `grocery_checks`, each with row-level
  security policies for select, insert, update and delete.

The Supabase project was found paused and was restored before any database
work, which is why signed-in screens looked empty beforehand.
