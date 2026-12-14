# coci

A recipe-and-meal-planning app for **COSC 105 - Intelligent Systems** at
Cavite State University Naic. List what is in your pantry, set servings, diet
rules, cuisine and a weekly peso budget, and Google Gemini drafts a day-by-day
meal plan plus a shopping list of the missing items. The Gemini key never
leaves the server. Saved plans live on a device shelf; signed-in users sync to
Supabase.

The interface is built as a phone app first: a 56 px app bar, a five-tab thumb
bar with a top indicator, bottom sheets for the assistant, press states instead
of hover-only affordances, and an installable manifest with shortcuts. Desktop
keeps a section rail beside the same content.

## Screenshots

The planner, filled with a real pantry. Four servings, five days, a 1000 peso budget:

![The coci planner with rice, eggs, garlic, tomato, chicken, kangkong and cooking oil, set to 4 servings, 5 days and a 1000 peso budget](docs/planner.png)

The gate that runs before any model call. A mashed ingredient is refused on the spot:

![The same form after submitting a mashed ingredient, showing the message "That doesn't look like a pantry ingredient. Try a food name, like rice, eggs or garlic."](docs/refusal.png)

Both captures come from the live app at [cocicoci.vercel.app](https://cocicoci.vercel.app).

**What is inside**

- Plan drafting (breakfast / lunch / dinner per day), with every meal carrying
  its own servings, prep time, quantified ingredients and ordered method;
  shopping-list checkboxes, peso totals, copy-back to the pantry, and per-plan
  print styles.
- AI input gate: obvious mash, non-food topics and prompt injection are refused
  before a quota slot or model call; unknown-but-plausible foods get one tiny
  lite-model classification. The same gate protects Chef Pan's last message.
- Branded mark: an open pantry cabinet with a smiling jar (renders as favicon
  and header glyph; regenerate with `node scripts/make-icons.mjs`).
- **Chef Pan**, the on-call cooking assistant answering questions by chat.
- Accounts by email and password, magic link, password reset and a Google
  button, all through Supabase Auth. New passwords need at least 8 characters;
  a password change revokes every other session; an email change uses Supabase's
  double-confirmation flow; magic links return through `/auth/callback` so a
  stale link gets a readable error. An anonymous session is upgraded in place
  with `updateUser({ email, password })`, preserving its user id and rows.
  Profiles carry XP, levels, daily streaks and badges; XP is granted at most
  once per day, computed server-side.
- Community board: share plans, browse, search, like (like counts kept honest
  by database triggers), delete your own posts; moderation by
  `member / moderator / admin` roles enforced with row-level security
  (promote via SQL on `profiles.role`).
- Notifications are server-owned: triggers on likes, comments, follows and saves
  write the bell, with dedupe, preference checks and delete-on-unlike/unfollow/
  unsave. The browser has no insert grant, so a forged notification cannot be
  created through the API.
- Blocking and muting: block a cook from their profile; their boards, comments,
  chat lines and follow suggestions disappear for you, and Settings lists them
  for unblocking. Blocking cuts follows and pending requests both ways.
- Leaderboard of top cooks by XP, follow graph, saved boards, notifications.
- Chat, community and the notification inbox load more with cursors instead of
  offsets, so new rows cannot duplicate or skip entries mid-scroll. Chat has
  "Load earlier messages", the bell has "Load older pings", and moderators can
  remove a reported line.
- Realtime community chat with optimistic sends.
- Pantry shelf with quantities, editable rows, grocery ticks and recipes of your own.
- The pantry, plan and cookbook are one loop: **Save to my kitchen** stocks the plan's
  ingredients on the pantry shelf (duplicate names skipped), files every distinct dish
  in My recipes, and makes that plan's grocery list. Pantry has **Pour into the
  planner** to start the form from the shelf and **Stock from saved plans** to backfill
  plans saved before this wiring.
- Grocery lines are editable: the pencil corrects a name, amount or price and the plan
  total follows; add an extra item or remove a line; **Move picked to pantry** restocks
  what you ticked. When the model gave no price, the line is priced from the local
  market table.
- Honest peso totals: `repairPlan` runs whenever saved plans are read, filling missing
  line prices and rebuilding the summary so an old plan cannot silently claim a ₱0
  basket. A plan whose list is empty says **nothing to buy** and shows the estimated
  value of the pantry stock it used, so ₱0 is explained rather than hidden.
- Household mode, first slice: start a household in Settings or join with a
  six-character invite code, and members share one pantry shelf, each other's
  saved plans and the grocery ticks for those plans. The owner can remove a cook or
  hand over ownership before leaving.
- Group boards: on a post you own, search a cook by display name and seat them at the
  board. Each seated cook gets a bell, can keep a private note, can edit a meal name
  and description, and can claim a shopping line. Each save names the version it
  started from, so a stale save stops and reloads the board.
- Meal swap: open a saved plan and tap Swap on two meals to trade their days. The
  change is saved to the plan.
- Leftovers and expiry: pantry rows can carry a use-by date; the shelf warns about
  anything due in three days, and Cook mode can keep a portion as a leftover with a
  three-day date. Needs `20261203_five_builds.sql`.
- Recipe import from a link now reads the page on the server, with no private-network
  access, a socket pinned to the checked address, rechecked redirects, an 8 second
  budget and a 1.5 MB ceiling. Pasting the text still works when a page refuses to load.
- Grocery trips show a weekly recap: Monday-to-Sunday spend, trip count, top stops
  and the change from last week. A weekly budget field shows what is left or over.
  The all-plan estimate is labelled as such, so it is not presented as a weekly
  budget. A trip can be tied to a saved plan, and the list shows the plan title.
- Leftovers come first: a pantry row whose name starts with `Leftover:` is offered
  for lunch before the planner makes a new lunch dish.
- Expiry nudge: when pantry food is due within three days, a small reminder appears
  above the phone tab bar. It can be hidden for one day.
- Remembered prices: a price you type on a grocery line is kept on this device for
  that item and quantity, so later estimates use your number before the market table.
- Avoid-list warning: when a dish name, description or ingredient line mentions
  something on your avoid list, the plan shows a "Check before you cook" notice. It is
  a text check only; the app cannot verify labels or cross-contact.
- `/guide` is a five-minute walkthrough of that loop: pantry, plan, save, grocery
  editing, restock, trip actuals, the ₱0 case and quick answers. Linked from home,
  pantry, profile, settings and help.
- Cookbook depth: edit a recipe after saving it, attach or replace a photo through the
  EXIF-stripping canvas pipeline, and send a recipe straight into the planner with
  "Plan this recipe" (its title and ingredients are handed to the home form).
- Search that forgives typos: Postgres `tsvector` plus `pg_trgm` rank board titles,
  tags and cook names, while personal recipes stay owner-filtered in the query even
  if RLS is ever misconfigured. `%`, `_` and `\` in a search stay literal.
- First-run welcome sheet for new accounts and guests: pantry → first plan → community
  board, dismissible and stored once on the profile (or in device storage for guests).
  Empty notifications, friends, saved-board and grocery screens each point to a next
  action instead of dead-ending.
- Account sync that degrades honestly: a failed plan, pantry or grocery write stays
  usable on the device and is queued for replay on the next load; toasts say when
  a change is only local rather than pretending it reached the server.
- Guest work moves with the cook: local plans, shelf rows and grocery ticks are
  uploaded on the first real sign-in, then the device copies are cleared.
- Five-second undo for removing a plan, a pantry row or a comment, so a stray
  tap does not destroy the only copy.
- Print-ready plans: saved plans and the grocery list have print buttons, and
  print CSS hides the app chrome, flattens the saved-plan sheet and avoids
  splitting cards across pages.
- Session-only Chef Pan history, a 45-second assistant timeout with a readable
  message, and a sign-out sweep that removes cached plans, shelf rows, grocery
  ticks, chat/search history and pending sync writes from the device.
- Saved-board shelf reads liked state and cook avatars in one page, then loads
  earlier saves with a "Load more saved boards" cursor instead of fetching the
  whole shelf at once.
- Boards on that shelf can be grouped into private named collections: create a
  shelf, add a board from its row, filter the list to one collection, or delete
  the collection without touching the saved board itself.
- Shell language switch: Settings changes the tab bar, desktop rail, account
  menu and offline notice between English and Tagalog. The kitchen journal
  stays in English until a native speaker reviews it.
- Optional phone pings: the service worker accepts push payloads, Settings can
  store this device, and `/api/push/notify` sends from an authenticated
  Supabase notification webhook. The subscription API accepts only known
  browser push services over HTTPS. The live project holds the VAPID pair,
  `SUPABASE_SERVICE_ROLE_KEY` and `PUSH_WEBHOOK_SECRET`, and the database trigger
  reaches the production route with a 200. No phone holds a subscription yet, so
  the first real ping is still to check. Until a device subscribes, the in-app
  bell still works and the settings screen says push is off.
- Old avatar and board-photo files are removed from storage after the profile
  or post update succeeds; deleting a post removes its photo too.
- Light/dark theme with toasts and app-style motion; `prefers-reduced-motion`
  stops the decorative shimmer, heart burst and transitions.
- Installable PWA with real 192, 512, maskable, Apple touch and favicon assets;
  the manifest points at the dedicated maskable file, its share target sends
  text or a recipe link into the import form, and shortcuts cover pantry,
  assistant and community. `sw.js` precaches the kitchen shells and all hashed
  build assets in `postbuild`, so saved plans open after a reload with the
  network off; account screens stay network-only and sign-out clears the
  signed-in shells.
- Route-level loading skeletons on every page (feed, kitchen, pantry, recipes,
  groceries, search, notifications, friends, post and recipe detail, cook profiles,
  chat, assistant, moderation) plus retry boundaries on the main rooms, so one
  failing screen does not replace the whole app with the global error page.
- Live kitchen talk, the notification bell and the full inbox through Supabase
  Realtime; the sitemap uses `NEXT_PUBLIC_SITE_URL`, lists public board posts
  and respects the private routes in robots.txt.
- Sign out other devices without ending this session (`scope: "others"`), or
  end every session including this one. Changing the password also signs out
  the other devices automatically.
- Data portability: Settings downloads one JSON file with the profile, plans,
  pantry items, personal recipes, board posts, comments, both sides of the
  follow graph, notifications and saved boards. A failed table query aborts the
  download instead of producing a silently partial copy.
- CSP violations are reported to `/api/csp-report`, which strips query strings
  and caps the payload before logging.
- MIT licensed; see [`LICENSE`](LICENSE).
- Security headers (nosniff, frame-deny, referrer, permissions policy), rate
  limiting and input caps on AI routes, per-account daily caps on community
  posts, comments and likes, robots.txt and sitemap, a global error boundary,
  full Terms of Service and Privacy Policy (RA 10173-aligned).
- Account erasure: **Settings > Danger zone > Delete my account** removes
  uploaded photos, calls a security-definer function that deletes every
  user-owned row, then deletes the auth user.
- Production readiness: `/api/health` checks Supabase for uptime monitors and
  keeps the free tier warm; boot-time env validation fails fast with a readable
  list; API and client crashes reach structured Vercel log lines; GitHub Actions
  runs lint, typecheck, audit, build and (when the Supabase secrets exist) the
  Playwright suite; Dependabot checks npm weekly.
- Full security audit in [`SECURITY.md`](SECURITY.md): RLS and grants verified
  against the live database, findings ranked with remediation SQL. Next up:
  [`ROADMAP.md`](ROADMAP.md).
- Dependency audit is clean: `npm audit` and `npm audit --omit=dev` both report
  0 vulnerabilities on Next 15.5.29 and React 19.1.10. Next's nested `postcss`
  stays pinned to the patched line (`^8.5.18`) via `overrides` in `package.json`;
  review the pin when Next is upgraded.
- Maintenance and ISO/IEC 25010 quality evidence: see `QUALITY.md`.
- Contact and data-protection requests (DPO): benjamesduag.edu@gmail.com.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router, TypeScript, React 19) + Tailwind CSS v4 |
| Backend | Next.js API routes (Node runtime) calling Gemini |
| LLM | Google Gemini via structured JSON output; model chain `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-3.8-flash` |
| Database | Supabase (PostgreSQL) with row-level security |
| Auth | Supabase Auth: email/password, magic link, Google OAuth |
| Tests | Vitest unit tests (`npm run test:unit`) and Playwright end to end suite in `tests/e2e` |
| Hosting | Vercel (single project, frontend + serverless API routes) |

The Gemini REST integration follows the official quickstart and structured
output docs: https://ai.google.dev/gemini-api/docs/get-started

## Run it locally

Requirements: Node 22.12 or newer (Vitest 5, Vite 8 and the Playwright suite need it) and npm.

```bash
npm install
cp .env.example .env.local   # then fill in real values (see below)
npm run dev                  # http://localhost:3000
```

The dev server intentionally does not register the service worker, because a
stale cache fights hot reload. To test installability and offline mode, use a
production build:

```bash
npm run build && npm start    # http://localhost:3000, service worker active
```

- `GEMINI_API_KEY`: from https://aistudio.google.com/apikey (required).
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`: from your
  Supabase project's Settings > API. Required for accounts, community and
  cloud sync; a local UI-only session can run without them and says so.
- `NEXT_PUBLIC_SITE_URL`: the deployed origin, used for metadata, Open Graph
  images and sign-in redirects. Required in production; optional locally.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: the public key for Cloudflare Turnstile.
  Optional in code; signup, sign-in, reset and magic links show the widget only
  when it is set. The local value and the Vercel build value are public; the
  matching secret belongs in Supabase Authentication > Attack Protection, and
  CAPTCHA must be enabled there too.
- Web push is optional. Generate a VAPID pair with
  `npx web-push generate-vapid-keys`, then set
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
  `SUPABASE_SERVICE_ROLE_KEY` and `PUSH_WEBHOOK_SECRET` in the server
  environment. All five are set on the live Vercel project `coci`. Without them
  the bell remains in-app only and the settings screen says so.

`src/lib/env.ts` validates the four variables and `src/instrumentation.ts`
calls it once when the server boots. A production server refuses to start with
missing or malformed values and prints the exact list; a dev server warns so a
UI-only session still runs. A build without runtime secrets (`next build` in
CI) is not blocked.

**Do not commit `.env.local`.** It is git-ignored already. Only `.env.example`
(the names, never values) goes in the repo.

## Supabase setup (once)

1. Create (or reuse) a Supabase project.
2. Run every file in `supabase/migrations/` in order, `0001` through
   `20261202_account_erasure_coverage.sql`, then
   `20261201_revoke_destructive_grants.sql`, in the SQL editor. They create the
   tables, policies, grants and definer functions the app expects. The ordered
   list, manual apply steps and drift queries are in
   [`supabase/README.md`](supabase/README.md).
3. Authentication > Sign In / Providers > Email: enable Email, set the minimum
   password length to **8**, and turn on **Prevent use of leaked passwords**
   (Supabase's HaveIBeenPwned check; this needs the Pro plan or above). Leave
   **Secure email change** on so changing an address requires confirmation from
   both the old and new inbox. Anonymous sign-ins are only needed if you want
   the in-place guest upgrade path; the current UI creates real accounts.
4. Authentication > URL Configuration: set Site URL to your deployed origin and
   add the local and deployed `/auth/callback` and `/reset-password` URLs to the
   redirect allow list. Magic links, OAuth and email-change confirmations all
   return through `/auth/callback`.
5. To turn on Google, add the Google client id and secret under Providers >
   Google, and register `https://<project-ref>.supabase.co/auth/v1/callback`
   as an authorised redirect URI in Google Cloud. **The provider must be
   enabled in Supabase before the Google button can work.** No app code change
   is needed: `/login` preflights `/auth/v1/settings` and explains a disabled
   provider instead of sending the browser to raw JSON.
6. Authentication > Attack Protection: create a Cloudflare Turnstile widget for
   the deployed and local origins, paste its secret here, and enable CAPTCHA.
   The public site key is already set in `.env.local` and `vercel.json`, and the
   hosted project already requires a token. The login form sends it on signup,
   password sign-in, reset and magic-link calls; automated auth tests need a
   human-solved token or the Turnstile test secret.
7. Copy the project URL and anon key into `.env.local`.

8. Web push (optional): run `20261209_push_webhook.sql`, then store the
   shared secret in Supabase Vault as `push_webhook_secret` with
   `select vault.create_secret('<value>', 'push_webhook_secret');`. The value
   must equal `PUSH_WEBHOOK_SECRET`. The file creates an `after insert` trigger
   on `public.notifications` that posts the row to
   `https://cocicoci.vercel.app/api/push/notify` with that secret in
   `x-push-secret`. The route reads that cook's endpoints with
   `SUPABASE_SERVICE_ROLE_KEY`, sends one encrypted payload per device, and
   removes endpoints that return 404 or 410. This is already done on the live
   project: the trigger reached production and got a 200. The browser endpoint
   is stored by `/api/push/subscribe`, which accepts only the known browser
   push services over HTTPS; the in-app bell works even when this step is
   skipped.

### Email deliverability (magic links and resets)

Supabase's built-in email sender is a shared, rate-limited development service.
It is fine for a demo, not for production: messages are throttled and can land
in spam. Before launch, configure a custom SMTP provider under
**Authentication > SMTP Settings** (for example Resend, Postmark, Mailgun or
Amazon SES), verify the sending domain, and send a test magic link and password
reset. Set the Site URL and redirect allow list in the same pass, or the email
link returns to the wrong host.

Row-level security scopes personal plans and every other user-owned row to the
session that created it; public board rows follow the separate visibility
policy. On a fresh project, also cap the photo bucket: 8 MB and only JPEG, PNG
and WebP. The statement is in `SECURITY.md` under S2 and mirrored by
`20261130_photo_mime_hardening.sql`.

## Deploy on Vercel

1. Push the repo to GitHub (no secrets anywhere).
2. Vercel > New Project > import the repo.
3. Framework preset: Next.js. Add the server-side environment variables in the
   project's Environment Variables (Vercel encrypts them):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `GEMINI_API_KEY`, `GOOGLE_OAUTH_CLIENT_SECRET`, `PUSH_WEBHOOK_SECRET`,
   `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
   and `VAPID_PRIVATE_KEY`. The two public values (`NEXT_PUBLIC_SITE_URL`,
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY`) are supplied by `vercel.json` at build time
   and do not need a dashboard copy.
4. Deploy. Vercel serves HTTPS by default, meeting the hosting requirement.
5. Add the deployment origin to Supabase's Site URL and redirect allow list, or
   the Google round trip lands on the wrong host.
6. Point an uptime monitor (Vercel Cron, UptimeRobot, Better Stack) at
   `https://<your-origin>/api/health` every 5–10 minutes. It returns 200 with
   `{ ok: true }` when Supabase answers, 503 otherwise, and the read keeps the
   free-tier project warm.

### Error visibility

There is no Sentry DSN in this repository. Production uses Vercel's own
observability: API and server-render failures are emitted as structured JSON by
`src/instrumentation.ts` (`onRequestError`), and client crashes from
`src/app/global-error.tsx` post a bounded report to `/api/client-error`, which
lands in the same Function logs. The two AI routes put a `crypto.randomUUID()`
request id in the 502 response and the matching log line, so a cook can quote
one id in a bug report. Vercel Analytics and Speed Insights are already mounted.
To add Sentry later, install `@sentry/nextjs`, set
`SENTRY_DSN`/`NEXT_PUBLIC_SENTRY_DSN`, and forward the same two hooks; no route
logic needs to change.

## Production commands

```bash
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint
npx tsc --noEmit
npm run test:unit     # Vitest, no browser or database needed
npm test              # Playwright; needs the dev server on 127.0.0.1:37999
```

The Playwright config reuses a running server on port 37999. Start one with
`npx next dev -p 37999` if nothing is listening.

## Repository guide

```
src/app                 pages: home (planner), /saved (shelf), /community,
                        /community/chat, /assistant, /pantry, /groceries,
                        /recipes, /guide, /search, /notifications, /profile,
                        /settings, /login, /terms, /privacy
src/app/api             plan, assistant, recipe import, push, health, client-error, csp-report
src/components          app bar, phone tab bar, form, plan view, route states
src/lib                 Gemini engine, plan validation/storage, auth, blocks, Supabase
supabase/migrations     SQL schema with RLS policies, RBAC and realtime
supabase/README.md      migration order, manual apply and drift checks
.github                 CI workflow and weekly Dependabot config
LICENSE                 MIT terms
tests/e2e               Playwright specs: sign-in, likes, board, pantry, comments,
                        saved shelf, follows/follow requests, avatar, widths
scripts/make-icons.mjs  regenerates favicon + header icons from one SVG
scripts/build-sw.mjs    writes public/sw.js with a build-time cache version
DESIGN.md               design direction, tokens and the app shell rules
PRD.md                  full product requirements document
QUALITY.md              ISO/IEC 25010 coverage with evidence
SECURITY.md             November–December 2026 security audit and remediation SQL
ROADMAP.md              prioritised feature backlog
PLAN.md                 features 16 onward with their checks
```
