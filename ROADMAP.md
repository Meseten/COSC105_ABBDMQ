# coci: what to build next

A backlog grounded in what the code already does, ordered by the gap it closes.
Status is honest: **done** means wired and tested, **scaffolded** means the
schema/library/control exists but the screen is not finished, **planned** means
not started.

## Near term, high value

| Feature | Why it matters | Work | Status |
|---|---|---|---|
| AI input gate | Random characters and non-food asks burned Gemini quota | Shared heuristics plus schema checks before the quota claim, friendly inline error | done |
| Auth and quota on the AI routes | Anyone with the URL could spend the Gemini key (S1) | Bearer token plus per-account Postgres quota | done |
| Photo bucket limits | The public bucket accepts any size and type (S2) | Bucket limits plus a client/server re-check | done |
| Working like state | `plan_likes` had no SELECT policy, so hearts never filled (S5) | SELECT policy | done |
| Install prompt | `PRD.md` promised it, no handler existed | `beforeinstallprompt` component, hidden when standalone | done |
| Web push for the bell | Notifications only exist inside the app | VAPID env names, `push`/`notificationclick` in `sw.js`, `push_subscriptions` table, subscribe API, settings switch, service-role sender, authenticated webhook route and endpoint allowlist | done in code: hosted VAPID keys and the Supabase Database Webhook are deployment configuration |
| Client photo resize | Uploads were raw files up to 8 MB | Canvas downscale to 1600 px and JPEG re-encode | done |
| Pull to refresh and infinite scroll | The board used a load-more button | Touch pull gesture plus IntersectionObserver sentinel, button retired | done |
| Web Share | Sharing a board meant copying a URL | `navigator.share()` with clipboard fallback on board and plan screens; manifest `share_target` now feeds recipe text/links into `/recipes` | done |
| Server-owned notifications | Browser inserts could forge a bell (S3) | Triggers on likes, comments, follows/requests and saves; client insert revoked; dedupe and delete-on-undo | done |
| Block and mute cooks | One cook could not get another out of their feed, comments or chat | Owner-scoped `blocked_users`, bidirectional follow/request cleanup, feed/comment/chat/suggestion filters and profile/Settings controls | done |
| CAPTCHA on auth | Per-account AI quota was farmable with scripted signups | Turnstile widget and token passing for signup, sign-in, reset and magic link | done in app; hosted CAPTCHA is on. Headless auth E2E needs a human token or test secret |
| Print saved plans | The grocery list printed but a saved plan did not | Print button in the saved-plan viewer plus print CSS for the sheet, cards and app chrome | done |
| CSP reporting | Violations were only visible in a browser console | `report-uri`/`report-to` to a bounded, query-stripping `/api/csp-report` sink | done |
| Scoped session sign-out | The only control ended every session, including this one | Supabase `signOut({ scope: "others" })` in Settings beside global sign-out; a password change also revokes the other sessions | done |
| Email change | Account addresses were permanent | Settings `updateUser({ email })` with Supabase Secure email change (both inboxes confirm) and the `/auth/callback` return | done |
| Anonymous session upgrade | Signing up from a guest session created a second empty account | `updateUser({ email, password })` converts the existing user in place, keeping its id and rows | done |
| Leaked-password protection | The app only enforced its own length hint | 8+ character floor and passphrase hint in the app; Supabase HaveIBeenPwned toggle documented, needs the dashboard and Pro plan | scaffolded: dashboard toggle not set from the repo |
| RLS/index audit | The migration history omitted the plan-likes read policy and some list indexes | `20261201_rls_index_audit.sql`: own-row likes read, board visibility, follows/reports indexes | done and applied live 1 December 2026 |
| Cursor paging | Offset feed pages duplicated rows when a new post arrived | `(sort value, created_at, id)` cursor for the community feed; id cursor and "load earlier" for chat | done |
| Notification inbox paging | The inbox stopped at the first 60 pings | `loadInbox()` returns a `(created_at, id)` cursor page; `/notifications` appends with "Load older pings" while realtime refreshes the newest page | done |

## Product depth

| Feature | Why it matters | Work | Status |
|---|---|---|---|
| Cook Mode | Cooking with wet hands needs one step per screen, big type, screen kept awake | Full-screen meal view with Wake Lock, keyboard arrows, pantry deduction | done |
| Cooked-this pantry deduction | The pantry feeds the planner but never shrinks | "I cooked this" removes matched pantry rows | done |
| Budget actuals | The budget is an estimate with no feedback loop | `grocery_trips` table and a trip recorder comparing actual vs estimate | done |
| Recipe import from a link | Cooks already have recipes elsewhere | Guarded server fetch (public hosts only, socket pinned to the checked address, rechecked redirects, 8 s, 1.5 MB) then LLM extraction into `personal_recipes`. Pasted text still works. | done; live Allrecipes page read, loopback and link-local addresses blocked. The AI extraction step was not run live |
| Barcode pantry entry | Typing 30 ingredients is the slowest part of setup | A scanner needs a food lookup service; raw codes are not ingredient names | not planned for v1 (PRD non-goal) |
| Collections on the shelf | Saved boards are one flat list | Private named shelves on the saved-boards page, backed by `board_collections` + items | done |
| Comment likes and mentions | Replies exist, approval signals do not | `comment_likes` table, trigger-owned counts, heart button, `@name` bell resolution | done |
| Offline write queue | Offline only reads today | A local-storage mutation queue replays failed plan, pantry and grocery writes on the next load; the device copy stays usable meanwhile | done |
| Data export | RA 10173 portability is promised in prose | One JSON download of profile, plans, pantry, recipes, posts, comments, follows, notifications and saved boards; any query failure aborts the file | done |
| Recipe-complete plans | A plan named dishes but did not carry the recipe a cook needs | Gemini returns prep time, quantified ingredients and ordered steps per meal; PlanView, Cook mode and the text export show them | done |
| Connected kitchen | Pantry, plan and cookbook were separate shelves | Saving a plan stocks its ingredients on the pantry shelf (deduped), files every dish in My recipes, and makes its grocery list; Pour into the planner and Stock from saved plans close the gaps | done |
| Honest peso totals | Old plans could show a silent ₱0 because line prices were missing | `repairPlan()` on read fills prices from the local market table and rebuilds the summary; empty lists say "nothing to buy" and show the pantry value used | done |
| Grocery line editing and restock | The market list could only be ticked | Pencil edits name, amount or price with totals rebuilt in the saved plan; add and remove lines; Move picked to pantry restocks | done |
| In-app guide | The loop needed explaining outside the presentation | `/guide` walks pantry → plan → save → shop, grocery editing, trips and the ₱0 case, linked from home, pantry, profile, settings and help | done |
| Weekly recap | XP and streaks exist but never report back | Sunday card on `/profile` with streak, xp and plans | done |

## Polish and platform

| Feature | Why it matters | Work | Status |
|---|---|---|---|
| System theme option | The toggle only offered light and dark | Three-state toggle (light → dark → system) plus a CSS `prefers-color-scheme` fallback | done |
| Search history and suggestions | Search starts from a blank box | Recent queries in local storage, tag chips | done |
| Avatar cropping | Uploads are whatever the camera produced | Center-square canvas crop before upload | done |
| Report auto-hide | Moderation is fully manual | Three distinct open reports set `hidden_at`; dismissal clears it; feeds and search filter it | done |
| Group boards | "comares" is the audience, but plans are single-owner | `plan_collaborators` table with owner-only invites and per-cook notes | done in code: owner invites by display name, each cook keeps a note and gets a bell; plan body stays owner-edited. Needs `20261203_five_builds.sql` and `20261204_household_admin.sql` |
| Nutrition estimate | Students ask what a dish costs them in calories | Optional per-dish kcal from the model, labelled estimate | done |
| Tagalog copy pass | The audience is Filipino students | `tl` dictionary and Settings language switch for navigation, account and offline labels | done for shell labels; native-speaker review still needed for kitchen copy |

## Engineering gaps

| Item | Decision | Status |
|---|---|---|
| Service worker scope | Kitchen shells and hashed build assets are cached so saved plans open offline; account screens stay network-only, and sign-out deletes the signed-in shells. | done |
| Distributed rate limiter | `rate_limit_claims` table and `claim_rate_limit()` are in place for server jobs and service-role callers; client-reachable endpoints keep RLS and per-account quotas. | scaffolded |
| CI | `.github/workflows/ci.yml` runs `npm ci`, lint, `tsc`, `npm audit --audit-level=high`, build, and Playwright on port 37999 when the Supabase repository secrets exist; otherwise the job records a skip. | done |
| Health check | `GET /api/health` checks Supabase with the public key and returns 503 when it cannot answer; suitable for an uptime monitor and free-tier warmup. | done |
| Boot env check | `src/lib/env.ts` + `src/instrumentation.ts` validate the four runtime variables; production fails fast, local dev warns. | done |
| Error capture | Route failures log structured JSON through `onRequestError`; `global-error.tsx` posts bounded client crashes to `/api/client-error`. Vercel logs are the backend; Sentry can be added later. | done |
| Account erasure | Security-definer `delete_my_account()` removes every user-owned row, including explicit block and follow-request deletes, then the auth user; Settings exposes the confirmed action under RA 10173. | done |
| Community write caps | Before-insert triggers cap posts, comments and likes per account per 24 hours. | done |
| Unit tests | Vitest covers `parsePlanResult`, `repairPlan`, `photoProblem`, the AI input validator, the password policy, the avoid-list matcher and URL text extraction (40 tests in 8 files); `npm run test:unit` runs in CI. | done |
| Migration drift | `supabase/README.md` lists order, manual apply steps and drift queries. Files through `20261201_revoke_destructive_grants.sql` are applied to the live project; `20261202` to `20261204` are still pending. | must do before release |
| Dependabot | Weekly grouped npm updates for Next/React and Supabase. | done |
| Accessibility audit with assistive-tech users | Cannot be performed from a coding session; needs real participants and a script. | external, pending |
| WAF | Evaluated for a student PWA on Vercel + Supabase. Vercel's edge already absorbs basic floods; the app's own per-account quota and RLS do the rest. A paid WAF adds cost without a concrete threat model here. | evaluated, not adopted |

## Open gaps (13 December 2026)

### Must do before release

| Gap | Why it matters | Next step |
|---|---|---|
| Apply migrations 29 to 31 | Households, group-board seats and pantry use-by fields stay off without them | Run `20261202_households.sql`, `20261203_five_builds.sql`, then `20261204_household_admin.sql` in the Supabase SQL editor |
| Signed-in browser pass | The new household, group-board, swap and leftover paths have no live click-through | Use a CAPTCHA test key or a human signup, then run the signed-in Playwright specs |
| Push delivery setup | VAPID keys exist, but `.env.local` has no `SUPABASE_SERVICE_ROLE_KEY` or `PUSH_WEBHOOK_SECRET`, and no Supabase database webhook is set | Add both server secrets, create the notification webhook, allow the endpoint |
| Production environment | Site URL, OAuth redirect allowlist, SMTP and hosted CAPTCHA must match the deploy domain | Check README deployment notes and Supabase Authentication settings |
| Leaked-password protection | The app enforces its own floor, but the Supabase HaveIBeenPwned toggle is off | Turn it on in the Supabase dashboard (Pro plan) |
| Native Tagalog review | Shell labels exist, kitchen copy is still machine-translated | Have a native speaker review `src/lib/i18n.ts` kitchen strings |

### Should do next

| Gap | Why it matters | Idea |
|---|---|---|
| Group board co-editing | Seated cooks can read and note, but only the owner edits the plan body | Editors can now edit a meal name and description in the shared plan. Saves are last-write-wins and the UI says so | done in code; migration must be applied. No version history yet |
| Household plans and ticks | Only the pantry is shared | Plans now carry `household_id`; members read shared plans and share grocery ticks. The owner still edits and deletes a plan | done in code; migration must be applied |
| Weekly budget baseline | The recap compares actual spend with the all-plan estimate | A weekly budget field is stored on the device and shows left or over for the current week | done |
| Leftover-to-plan loop | Leftovers sit on the pantry shelf without a meal suggestion | The planner prompt now uses `Leftover:` rows in lunch before planning a new lunch dish | done |
| Expiry reminders | A use-by date only warns when the pantry page is open | An in-app nudge now appears above the tab bar when food is due in 3 days, with a one-day hide. Push still needs the webhook setup | partial |
| Imported recipe photo | URL import saves text only | Fetch the page image through the same guarded path, strip metadata, store it |
| Structured group jobs | "Who buys what" is a free note | `plan_claims` stores one claim per shopping line; the board shows the cook and a release control | done in code; migration must be applied |
| Grocery trip per plan | `grocery_trips.plan_id` exists but the form never sets it | The trip form now picks a saved plan and the list shows its title | done |
| Accessibility audit | Screen-reader and switch use are untested | Recruit 3 to 5 students, write a short task script, record findings |
| Error monitoring | Vercel logs are the only record | Add Sentry or a small client error dashboard |
| URL import tests | Only the HTML-to-text helper has unit tests | Guard tests now cover private and metadata addresses, content type, declared size and text extraction. The redirect loop has no mock test | partial |

### Brainstorms

- Household activity feed: who added, cooked or used up what.
- Meal swap suggestions: trade meals so the pantry covers more of the week.
- Repeat shop list: turn last week's trips into a reusable template.
- Group board chat dedicated to one plan, separate from the main chika room.
- Pantry barcode entry, only if a real food lookup source appears (still a v1 non-goal).
- Share a household invite as a QR code or link, not only a six-character code.
- Plan templates per household ("exam week", "Sunday prep").
- Weekly recap image for sharing.

## Deliberately not planned

- Barcode scanning, price lookup and store integration: the PRD lists scanning
  as a v1 non-goal, and there is no reliable public price feed for palengke
  goods. Invented prices would break the honesty rule.
- Native iOS and Android builds: the installed PWA covers the demo and the
  course requirement.
- A second LLM provider: the failover chain already covers model retirement.
