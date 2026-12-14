# coci: features 16-97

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
| 65 | Every planned meal is a complete recipe, not just a dish name | `/`, saved plan, shared plan, Cook mode | Gemini schema + `parsePlanResult` prep time, ingredients, method | done |
| 66 | Phone access to Pantry, Groceries and My Recipes | profile account rows | existing pages, three new links | done |
| 67 | Real offline PWA instead of a cached-public-pages-only shell | `public/sw.js`, `scripts/build-sw.mjs`, `ServiceWorker`, `/offline` | kitchen-shell allowlist, `postbuild` asset precache, offline fallback by path, installability check | done |
| 68 | Group saved boards into private named shelves | `/saved` ToTryShelf | existing `lib/collections.ts` helpers and `board_collections` tables | done |
| 69 | Remove the unmounted barcode control and duplicate offline queue | tree | PRD v1 non-goal; live queue is `sync-queue.ts` | done |
| 70 | Mount the existing Tagalog shell dictionary | Settings language switch, tab bar, rail, account menu, offline notice | `lib/i18n.ts` device preference | done for shell copy; native review pending |
| 71 | Complete web push delivery | `sw.js` push handler, Settings switch, `/api/push/notify` | VAPID, service-role sender, authenticated Supabase webhook, allowlisted push endpoints | done in code; hosted keys and webhook are deployment configuration |
| 72 | Pantry, plan and cookbook work as one loop | `/`, `/pantry`, `/recipes` | `archivePlanToKitchen()`: `restockPantry()` + `fileMeals()`; planner starts from the shelf; Stock from saved plans backfills older rows | done |
| 73 | Peso costs repaired and ₱0 explained | plan view, `/saved`, `/groceries` | `repairPlan()` on read, `estimateItemCost()` market table, `estimatePantryUsed()`, "nothing to buy" label | done |
| 74 | Grocery lines editable and restockable | `/groceries` | `updateShoppingItem`, `addShoppingItem`, `removeShoppingItem`; totals rebuilt in the saved plan; Move picked to pantry | done |
| 75 | Five-minute guide page | `/guide` | static walkthrough of the loop, grocery editing, trips, ₱0 case, quick answers | done |
| 76 | Skeletons and photo/send cleanup across the app | all routes, comments, chat, share sheet | route `loading.tsx` files, shared `PageSkeletons`, comment/photo deletion, failed-send cleanup, chat send guard | done |
| 77 | Remember a price corrected at the market | `/groceries` | `rememberPrice()` device memory keyed by normalized item and quantity; `estimateItemCost()` checks it first | done |
| 78 | Warn when a dish mentions an avoided item | plan view | `avoidMatches()` scans dish names, descriptions and ingredients; warning says it cannot verify labels or cross-contact | done |
| 79 | Keep a set budget inside the plan prompt | `/api/plan` prompt | System instruction requires cheaper substitutes and forbids invented lower prices; the summary still shows any overage | done |
| 80 | Harden two public E2E checks | `tests/e2e` | Guest gate scopes its sign-in link; board detail asserts the price label instead of a seeded number | done |
| 81 | Household mode: one shared pantry shelf | Settings Household card, `/pantry` | `20261202_households.sql`: households, membership, invite codes, create/join/leave functions, household-scoped pantry RLS; pantry reads and writes use the shared shelf | done; applied to the live project. Plans stay personal |
| 82 | Group boards: seat cooks, notes and an invite bell | `/community/[id]`, bell | `plan_collaborators` with owner invites, member notes, note-update policy and a notification trigger | done; applied to the live project. The plan body stays owner-edited |
| 87 | Household owner tools | Settings Household card | `remove_household_member()` and `transfer_household_ownership()` | done; applied to the live project |
| 88 | Weekly budget baseline | `/saved` Grocery trips | device-stored weekly budget with left or over this week | done |
| 89 | Leftovers first in the planner | planner prompt | `Leftover:` pantry rows go to lunch before a new lunch dish | done, prompt only; live AI output not re-checked |
| 90 | Expiry reminder | app shell | in-app nudge for food due in 3 days, hide for a day | done; push route is live, so the nudge can also ping a subscribed phone |
| 91 | Grocery trip tied to a saved plan | `/saved` Grocery trips | `grocery_trips.plan_id` set from a plan picker and shown in the list | done |
| 92 | URL import guard tests | unit tests | private and metadata addresses, content type, declared size and text extraction | partial; redirect loop not mocked |
| 93 | Household plans and ticks | `/saved`, meal plans | `meal_plans.household_id`, household read policy, shared `grocery_checks` | done; applied to the live project |
| 94 | Group-board meal editing | `/community/[id]` | seated editors edit a meal name and description in the shared plan | done; applied to the live project |
| 95 | Shopping-line claims | `/community/[id]` | `plan_claims` table with owner/editor policies and claim controls | done; applied to the live project |
| 96 | Live leftover prompt check | planner prompt | live Gemini call returned lunch "Leftover Chicken Adobo Fried Rice" using the leftover row | done |
| 97 | Accessibility audit script | `ACCESSIBILITY-AUDIT.md` | 3 to 5 person task script, severity and pass rule | script ready; real audit still external |
| 98 | Board edit version check | `/community/[id]` | each meal save names the version it started from; a stale save fails and the page reloads | done; live database column in place. Two signed-in cooks have not tested the conflict yet |
| 99 | Notifications push webhook | Supabase `notifications` | insert trigger posts to `/api/push/notify`; secret read from Vault | live end to end: the database trigger reached production and got 200 with `skipped: no_subscriptions`; the route returns 401 on a wrong secret |
| 83 | Meal swap on a saved plan | `/saved` PlanView | `swapMeals()` trades two day/slot meals and persists the edited plan to `meal_plans` | done |
| 84 | Leftovers and use-by dates | `/pantry`, Cook mode | `pantry_items.expires_on`, `is_leftover`, `leftover_of`; use-soon notice and "Keep a leftover portion" | done; applied to the live project |
| 85 | Recipe import from a link | `/recipes`, `/api/recipes/import` | guarded server fetch (public hosts only, socket pinned to the checked address, rechecked redirects, 8 s, 1.5 MB) then the existing AI extractor | done; live Allrecipes page read, loopback and link-local addresses blocked. The AI extraction call was not run live |
| 86 | Weekly actual-spend recap | `/saved` Grocery trips | `grocery_trips` Monday-to-Sunday total, trip count, top stops and change from last week; all-plan estimate labelled separately | done |

## Checks run

- `npx tsc --noEmit` passes clean.
- `npx eslint .` passes with no errors and no warnings.
- `npm run test:unit` passes 43/43 across 8 files, including `repairPlan`, the
  photo gate, the hosted password policy and the avoid-list matcher.
- `npm run build` passes, all 40 routes prerender or server-render with 94
  precached assets and 103 kB shared JS.
- `npm audit` and `npm audit --omit=dev` both report 0 vulnerabilities.
- HTTP smoke on the production build: `/` and `/api/health` return 200; the AI,
  import and push-subscribe routes return 401 without a session; push-notify
  returns 401 on a wrong secret and 200 on the right one.
- The full Playwright run on 2 December against the production build passed
  31/44. Two public failures were test bugs (a duplicate sign-in link and a seeded
  price) and were fixed; both specs now pass. The remaining 11 specs stop at
  signup because the hosted CAPTCHA blocks headless auth. The last full signed-in
  run was 44/44 on 1 December with CAPTCHA temporarily disabled; it was restored
  and rejects a password grant without a token.
- SQL read back from Supabase: `shared_plans.tags`, `shared_plans.view_count`,
  `bump_post_view()`, `pantry_items` and `grocery_checks`, each with row-level
  security policies for select, insert, update and delete. The 1 December
  migrations were applied and the board-visibility policy, four indexes,
  erasure function and destructive-grant revoke were read back.

The Supabase project was found paused and was restored before any database
work, which is why signed-in screens looked empty beforehand.

- Production push check on 14 December: the Vercel project `coci` holds the
  four server values (`PUSH_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`,
  `VAPID_SUBJECT`, `VAPID_PRIVATE_KEY`), and a fresh production deploy was made
  from this folder. `POST https://cocicoci.vercel.app/api/push/notify` returned
  200 `{"ok":true,"sent":0,"removed":0,"skipped":"no_subscriptions"}` and 401
  on a wrong secret. A `pg_net` request from the live database, using the Vault
  secret, also returned 200. No phone holds a subscription yet, so no push was
  delivered.
