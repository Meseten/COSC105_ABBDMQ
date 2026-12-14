# coci, ISO/IEC 25010 quality note (v1.2, December 2026)

Evaluated against the eight product-quality characteristics of
ISO/IEC 25010:2023. Practical limits are stated honestly — no web app scores a
perfect ceiling on every sub-characteristic; each row below names the control
that exists and the residual risk.

## 1. Functional suitability

| Sub-characteristic | Evidence |
|---|---|
| Functional completeness | Pantry-based plan drafting (servings, days, diet, cuisine, budget), shopping list, per-plan print layout, shelf with device + cloud copies, copy-back, community share/search/like, XP + levels + daily streak + badges, top-cooks leaderboard, community chat, Chef Pan assistant, moderation, terms/privacy/legal contact. |
| Functional correctness | Plan output validated against a strict JSON schema server-side (`src/lib/schema.ts`); like counts and daily XP granted exactly once by SQL functions/triggers, not UI counters; leaderboard and profile stats read from server (security-definer) functions. |
| Appropriateness | Every user-visible surface maps to a stated COSC 105 goal (planning, finance, community). The install prompt, manifest, offline page, cached kitchen shells, private collections and shell language switch are live. Barcode scanning stays out of v1 because the PRD lists it as a non-goal and no food lookup service is connected. |

## 2. Performance efficiency

Measured locally (production build, dev-server model calls add network time):

- Page weight: first-load JS shared by all routes ≈ 103 kB; heaviest route ≈ 220 kB.
- Static generation: marketing/legal/login/community shells are prerendered; only personalized pages render dynamically.
- AI latency: plan generation 3.5–4.3 s end-to-end via `gemini-3.5-flash-lite` (low thinking), chat 2.2 s; a model-failover chain prevents the 404/timeout stalls seen earlier (single-digit-second worst case with retries across three lanes).
- Rate limiting + input caps on both AI routes bound worst-case cost and latency under abuse.

Residual: serverless cold start on Vercel (~200–500 ms) is inherent to the platform.

## 3. Compatibility

- Browsers: modern evergreen set; layout uses Tailwind v4 + print styles for plan export-to-PDF.
- Responsive: form, board, chat and shelf tested at 360 px+ widths; touch targets ≥ 40 px.
- No native application dependencies; deployable anywhere Node/Next runs. The dev server starts on older Node, but the unit test runner (Vitest 5/Vite 8) requires Node 22.12+; CI and the documented local requirement use Node 22.

## 4. Usability

- Semantics and accessibility: labelled inputs, `aria` roles on tabs/menus, focus states, keyboard-operable menus, form `autoComplete` hints.
- Language follows user wording (Chef Pan, no internal jargon).
- Errors are plain-language and actionable ("Reconnect to make a new plan…").
- Terms + privacy in human prose, contactable DPO by email.

Residual: no formal a11y audit with assistive-tech users yet; recommended before release to the public board.

## 5. Reliability

- Failure handling: AI routes fail over across a model chain (404-retired → next lane; 503-overloaded → next lane) and return controlled messages rather than crashes.
- Data integrity: RLS everywhere; writes only via server functions; optimistic chat sends reconcile against server truth; device shelf is an offline cache, never the source for a signed-in account.
- Sync failures: plan save/delete/pin, pantry add/edit/remove and per-item grocery ticks return a sync status. A failed remote write is queued (`pantrypal.sync.queue.v1`) and replayed on the next matching load; the UI says the change is device-only instead of silently discarding it.
- Shared devices: sign-out and password reset sweep every user-scoped local key (plans, pantry, grocery ticks, Chef Pan chat, search history, form/cook memory and the pending queue) plus the service-worker cache; guest work is uploaded once on the first real sign-in before the keys are cleared.
- Availability: stateless frontend on Vercel + managed Supabase Postgres with daily backups; no app-owned degradable state.
- Recovery: global error boundary with retry; expired sessions route to sign-in rather than dead ends.

## 6. Security (verified 1 December 2026)

- `npm audit` and `npm audit --omit=dev`: **0 vulnerabilities** on Next 15.5.29 (moderate+high found earlier: Next↔postcss path traversal GHSAs; fixed via `overrides` pinning Next's nested postcss to `^8.5.18`, since the vendor fix ships in Next 16 which is a breaking upgrade).
- Headers on every route: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (battery, camera, geolocation, microphone off), and an enforced nonce-based `Content-Security-Policy` from `src/middleware.ts` with the Supabase photo and realtime origins.
- Secret handling: Gemini key env-only, referenced exclusively in `src/lib/gemini.ts` + API routes (server runtime); `.env.local` git-ignored; `NEXT_PUBLIC_*` prefix reserved for the two public Supabase variables. No key material in the repo or logs.
- OWASP input checks: schema validation on both AI routes (422 + 400 paths), payload-size and field-count caps, a verified Supabase token plus a per-account daily cap on both routes, prompt-injection containment (LLM output rendered as escaped text only — no `innerHTML`, no `dangerouslySetInnerHTML`, no `eval`). A shared `src/lib/ai-input.ts` gate rejects keyboard mash, non-food text, prompt injection and off-topic asks before a quota slot is claimed, on both the planner and recipe import.
- Access control: Supabase RLS on every table; row write/update/delete gated to `auth.uid()`; community moderation via `is_moderator()`/`is_admin()` security-definer SQL functions; profile role never derived from client claims.
- Sessions: Supabase Auth issues httpOnly session tokens (refresh token rotation on by default); client timeout on refresh prevents stuck sessions. A password change revokes every other device session, while the device making the change stays signed in; email changes use Supabase's double-confirmation flow and return through `/auth/callback`, and an anonymous session is upgraded in place so its existing rows keep their owner.
- Residual: no WAF; AI quota is counted per account in Postgres (`ai_calls`), so it survives instances and regions.
- November–December 2026 audit (`SECURITY.md`): RLS on every public table, no privilege escalation, counters server-owned, definer functions pinned. Fixed: photo bucket limits (S2), spoofable notification inserts (S3), anonymous view-counter calls (S4), missing `plan_likes` SELECT policy (S5), the Next.js advisory (S9, now on 15.5.29 with a clean `npm audit`), unauthenticated AI routes (S1: verified bearer token plus a per-account daily quota), anonymous feedback writes (S6: authenticated-only insert policy), service worker caching of signed-in pages (S8: `private`/`no-store` responses skipped, cache cleared on sign-out), and the unbounded IP rate maps (S12: removed). Also fixed: comment rows pinned to `body` by column grant (S11), short `upstream` codes in place of provider text (S13), and the CSP (S7: enforced per-document nonce policy with the real Supabase https/wss origins; `'unsafe-eval'` dev-only; `style-src` keeps `'unsafe-inline'` for React inline styles, at the cost of dynamic rendering). The 1 December pass applied the missing `plan_likes` read policy, tightened `shared_plans_read`, added the follower and moderation-queue indexes, applied the erasure coverage and revoked destructive browser-role grants on the live project. It also restricted push endpoints and bounded the CSP report sink (S15–S17). Still open: public profile rows (S10) and the hosted CAPTCHA/password settings.

## 6b. Backlog delivery (30 November 2026)

- AI form gate: `src/lib/ai-input.ts` catches mash, non-food text, injection and off-topic asks on the client and again on `/api/plan` and `/api/assistant`, returning a 400 with a sentence the form shows inline. Unknown-but-plausible foods and notes escalate to one tiny `gemini-3.5-flash-lite` classification (`src/lib/ai-classify.ts`); obvious junk never reaches the model. No quota slot is claimed before either check passes.
- Generation resilience: notes are wrapped as delimited data in the prompt, the fixed `seed` is gone so regenerate varies, 429 is retried on the next model like 503, a plan with more than one-third empty meal slots is rejected, and the planner aborts a request after 70 seconds with a readable message.
- Recipe import: `/api/recipes/import` runs the same gate plus its own quota kind, then extracts title, time, ingredients and steps into `personal_recipes`. The server never fetches a pasted URL.
- Near term: install prompt, 1600 px photo resize, touch pull-to-refresh plus IntersectionObserver paging, native Web Share with clipboard fallback, and a server-side bucket re-check on upload.
- Product depth: Cook Mode with Wake Lock, "I cooked this" pantry deduction, grocery-trip actuals, comment hearts with trigger-owned counts, `@name` bell resolution, the JSON portability export (profile, plans, pantry, recipes, board posts, comments, follows, notifications and saved boards) and the weekly recap card.
- Polish: three-state theme, recent searches and tag chips, center-square avatar crop, report auto-hide after three distinct open reports, per-dish calorie estimate labelled as an estimate.
- Backlog code now shipped: web push has a service-role sender, an authenticated Supabase webhook route and an endpoint allowlist; the language switch changes the shell labels; private collections are mounted on `/saved`. Group-board collaborators remain schema-only because the v1 PRD does not include shared editing.

## 6c. Mobile-first pass (30 November 2026)

- Inputs: budget uses `inputMode="decimal"`, household and servings use numeric, display-name and auth fields carry the right `autoComplete`, and chat composers declare `enterKeyHint="send"`. Phone controls are forced to 16 px so iOS does not zoom the page on focus.
- Keyboard: the viewport requests `interactive-widget=resizes-content`; `useVisualViewport` is the fallback. The Chef Pan sheet lifts by the covered inset and its minimum height is capped to 60dvh, and the kitchen-talk column follows the visual viewport. Chef Pan's grabber drags down to dismiss.
- Chat scrolling: new messages auto-scroll only when the reader is within 80 px of the bottom; otherwise a "New messages" pill jumps there. Own sends always land at the bottom.
- Notifications: the Profile tab shows an unread dot from the realtime notification subscription and mirrors the count to `navigator.setAppBadge` where available.
- iOS metadata: `appleWebApp` (capable, title, launch images) and `formatDetection` are in the root metadata. Six splash PNGs cover common phone and iPad sizes; `scripts/make-icons.mjs` regenerates them with the icons.
- Photos: feed, grid and avatar images go through `_next/image` as AVIF/WebP with explicit dimensions, `sizes` and lazy loading. `Save-Data: on` is mirrored to `data-save-data`, and `navigator.connection.saveData` / `prefers-reduced-data` halve requested widths and disable nav prefetching.
- Chrome and gestures: the masthead pads the top safe area and tucks on scroll-down; an offline pill sits above the tab bar; pantry and grocery rows swipe left to reveal delete while their visible buttons remain the accessible path. Like, save and delete confirmations call `navigator.vibrate(10)` where supported.
- Grocery deletion edits the saved plan's shopping list locally and mirrors the changed plan data to `meal_plans`, so a removed row does not return on reload.
- Checked: `tsc --noEmit`, `eslint .` and `next build` pass; production HTML returns 200 for home, chat and groceries, and carries the interactive-widget viewport, Apple web-app/startup-image tags and a 200 splash PNG. Gestures, haptics and the installed-PWA badge were not exercised on a physical phone.

## 6h. Connected kitchen, cost repair and guide (2 December 2026)

- Kitchen loop: saving a plan calls `archivePlanToKitchen()`. `restockPantry()` adds
  the plan's request ingredients with normalized duplicate names skipped, and
  `fileMeals()` inserts every distinct meal into `personal_recipes` with its prep
  time, ingredients and steps. The home form starts from the pantry shelf; the pantry
  page can pour the shelf into the planner or backfill older plans with **Stock from
  saved plans**. A plan copied from a board files its dishes only, never the author's
  pantry.
- Cost repair: `repairPlan()` runs on every saved-plan read (local and cloud), fills
  missing line prices from the local market table, rebuilds `financialSummary` so the
  total matches the list, restores a usable request on very old rows, and persists the
  repair once when signed in. An empty shopping list is labelled **nothing to buy** and
  shows `estimatePantryUsed()`, so ₱0 is an explained pantry-covered case rather than a
  broken price.
- Grocery editing: pencil edits a line's name, amount or price and the plan total
  follows through `updateShoppingItem`; `addShoppingItem` and `removeShoppingItem`
  handle extras and mistakes; **Move picked to pantry** restocks ticked lines. The page
  links to the guide's grocery section.
- Guide page: `/guide` walks the loop end to end, explains grocery trips and the ₱0
  case, and answers the common questions. Linked from home, pantry, profile, settings
  and help.
- Loading and media: added page skeletons (`PageSkeletons` + `loading.tsx`) for search,
  notifications, friends, post detail, recipe detail, cook profile, chat, assistant and
  moderation, and replaced the remaining inline loading text with skeleton shapes.
  Deleting a comment now removes its photo; a failed comment or share post removes the
  photo it just uploaded; the share dialog clears and revokes its preview on close; chat
  send guards double taps. Comments and comment-likes load in parallel, and the layout
  preconnects to Supabase.
- Checks: `npx tsc --noEmit`, `npx eslint .`, `npm run test:unit` (38/38) and
  `npm run build` (40 routes, 94 precached assets) pass. Production `/` and
  `/community/chat` return 200. The new loading and photo work was not re-exercised in
  a signed-in browser run; hosted CAPTCHA still blocks headless sign-in.
- Peso memory and safety: a corrected grocery price is remembered per item and
  quantity on the device, and the plan view warns when a dish's text mentions an
  avoid-list item. The warning is word matching only, not a label or cross-contact check.
- Household mode (first slice): Settings can create a household or join one with a
  six-character invite code. Pantry reads, edits and deletes use the shared shelf when
  the cook is a member; plans and grocery ticks remain personal. The new migration
  `20261202_households.sql` creates the tables, invite-code functions and pantry
  policies. That file is now applied to the live project; the browser path was not
  exercised against a live database in this pass.
- Five kitchen builds (live database paths applied on 14 December): group boards seat cooks on a
  shared post with per-cook notes; saved plans can swap two meals; pantry rows carry a
  use-by date and Cook mode can keep a leftover portion; recipe import can read a
  public link through a guarded server fetch; and grocery trips report a
  Monday-to-Sunday recap against last week, with the all-plan estimate labelled
  separately. Household owners can remove a cook or hand over ownership, and a
  group-board invite writes a bell. The database paths need the household and
  five-build migrations applied before use. Recipe import now pins the socket to
  the checked DNS address, closing the rebinding window. A live read of an
  Allrecipes page returned 12,000 characters of text, while a loopback URL and a
  link-local cloud metadata URL were both refused before any request.
- Follow-up depth: the grocery recap has a device-stored weekly budget, trips can
  name a saved plan, leftovers are preferred for lunch in the planner prompt, an
  in-app nudge warns about food due within three days, and URL import has guard
  tests for private addresses, content type and size. The expiry nudge and the
  planner rule was checked with one live Gemini call: lunch came back as
  "Leftover Chicken Adobo Fried Rice" and used the leftover row. The household
  plan read, shared tick, group meal edit and shopping-claim paths are applied to
  the live database. The push webhook now works end to end: the Vercel project
  holds the four server values and the database trigger reached
  `https://cocicoci.vercel.app/api/push/notify`, which answered 200 with
  `skipped: no_subscriptions`; a wrong secret gets 401. No phone holds a
  subscription yet, so no push was sent. A real accessibility audit script is in
  `ACCESSIBILITY-AUDIT.md`; the audit itself needs outside participants.
- Browser evidence on 2 December: the full Playwright run passed 31/44 against the
  production build. Two public failures were fixed (the guest sign-in link locator and
  a seeded board price); the remaining 11 are signed-in specs stopped by CAPTCHA at
  signup, not app assertion failures.

## 7. Maintainability

- Modularity: pages → components → lib/engine split; no cross-import cycles; server-only markers on the Gemini client.
- Type safety: `tsc --noEmit` clean (0 errors); strict mode.
- Unit tests: Vitest covers `parsePlanResult`, `repairPlan`, the photo type/size gate, the AI input validator, the hosted password policy, the avoid-list matcher and URL-page text extraction (40 tests in 8 files); `npm run test:unit` runs them in CI before the build.
- End-to-end tests: a Playwright suite in `tests/e2e` covers the community flow, the signed-in write path (pantry row, grocery tick, owner post edit), avatar upload and removal, widths at 375 and 768, email/password sign-in, the desktop rail gutter and centered column, the comares lists (follow, unfollow, guest gate), the kitchen talk room (composer above the tab bar, own bubble, delete), the enforced nonce CSP, the signed-out 401s on both AI routes, and the client-side AI input gate (mash and non-food refusals). The signed-in suite passed 44/44 against a production build on 1 December 2026 with the hosted CAPTCHA temporarily disabled, then CAPTCHA was restored. Run `npm test` against a dev server on 127.0.0.1:37999 before a release.
- CI: `.github/workflows/ci.yml` runs `npm ci`, lint, `tsc --noEmit`, `npm run test:unit`, `npm audit --audit-level=high` and the production build on every push and pull request. A second job runs the Playwright suite on port 37999 when the Supabase repository secrets exist and records a skip in the job summary when they do not.
- Migrations: versioned SQL files `0001` through `20261209_push_webhook.sql` record the database state; `supabase/README.md` lists the order, the manual apply process and the drift queries. Every file is applied to the live project as of 14 December 2026 and recorded in `supabase_migrations.schema_migrations`, so the household, group-board, leftover and expiry paths are on.
- Dependency upkeep: `.github/dependabot.yml` opens grouped weekly npm pull requests for Next/React and Supabase.
- Config: no build-time wizardry; plain `next build`.

## 8. Portability

- No OS-specific code; runs on any Node 22.12+ host and Vercel/Netlify/Docker via standard `next build`.
- Environment configuration is documented in README + `.env.example`; the four runtime variables are checked at boot by `src/lib/env.ts` (production fails fast, local dev warns).
- No vendor lock in app logic: Gemini access is one module (`src/lib/gemini.ts`), Supabase one module (`src/lib/db.ts`), swappable behind their interfaces.

## 6c. Production readiness (30 November 2026)

- Health: `GET /api/health` returns `{ ok: true }` after a bounded read from Supabase, or 503 when the database is unreachable; the read also keeps the free tier warm for uptime monitors.
- Environment: `src/lib/env.ts` validates Gemini, Supabase URL/key and the site URL; `src/instrumentation.ts` runs the check on server boot and refuses to start production with a missing or malformed value.
- Errors: `onRequestError` emits structured JSON for route/render failures, and `global-error.tsx` posts a bounded client crash report to `/api/client-error`; both land in Vercel Function logs. No Sentry DSN is required, and the README notes how to add it later.
- Erasure: `delete_my_account()` is security-definer, caller-scoped, deletes rows in every user-owned table and then the auth user; Settings removes the cook's uploaded storage files first, exposes the confirmed danger-zone action and cites RA 10173.
- Write caps: database triggers cap posts at 10, comments at 80 and post/comment likes at 300 per 24 hours per account, so a direct table call cannot bypass the limit.
- Sharing: `/community/[id]` has a dynamic 1200×630 Open Graph image with the plan title from the public row, so links preview instead of rendering a blank card.
- Operations: CI (lint, typecheck, audit, build, conditional Playwright), weekly Dependabot, ordered migration documentation, and README notes for Supabase Google OAuth and custom SMTP before launch.

## 6d. Code-level production pass (30 November 2026)

- PWA assets are real files at every declared size: `icon-192`, `icon-512`, a dedicated full-bleed maskable icon with the mark inside Android's 80% safe zone, a 180 px Apple touch icon and a PNG-backed `favicon.ico`. The manifest and root metadata point at the right files instead of a missing 512 fallback. `scripts/build-sw.mjs` runs before dev/build and again in `postbuild`, stamping a content/commit-derived cache version and the 79 hashed `_next/static` assets of that build into `public/sw.js`; that build had 80 assets, and the 2 December build has 94.
- Route resilience: `loading.tsx` and `error.tsx` exist for `/community`, `/saved`, `/pantry`, `/recipes` and `/profile`; retry is local to the failing route, and the global boundary remains the last resort.
- Realtime: chat already subscribed to `chat_messages`; the bell and full inbox now subscribe to the caller's `notifications` rows, and the table is in the `supabase_realtime` publication.
- Discovery: `sitemap.ts` reads public, non-hidden board posts with a one-hour revalidation and keeps private cookbook rows out; `robots.ts` disallows the private routes, including the corrected `/settings` path.
- Motion: the reduced-motion block disables decorative looping animations, caps transitions and turns smooth scrolling into instant scrolling, including the chat scroll call.
- CSP: `img-src` allows `https://*.googleusercontent.com` for Google account avatars; `connect-src` stays on Supabase and Vercel, with a comment that Gemini is server-only.
- Licensing: root `LICENSE` (MIT).

## 6e. Storage, session and saved-shelf pass (30 November 2026)

- Chef Pan history is now stored in `sessionStorage` (`pantrypal.cookchat.v2`) as its comment already promised, and the assistant fetch aborts after 45 seconds with a friendly timeout instead of hanging. A sign-out clears the session key along with the rest of the device data.
- Sign-out hygiene: `clearLocalKitchen()` removes `pantrypal.*` user keys, `coci.search.recent`, per-post viewed flags and all `pantrypal.*` session keys. Theme and language stay because they are device preferences, not account data. The same sweep runs after password completion, account erasure and global sign-out.
- Storage lifecycle: replacing an avatar deletes the previous file only after the profile update succeeds (and removes the new file if that update fails). Removing or replacing a board photo deletes the old object after the row update, and deleting a post removes its photo after the delete succeeds. The bucket is still public-read, so this is cleanup, not an access-control boundary.
- Saved shelf: `loadSavedBoards` now returns `{ rows, nextCursor }`, fills `liked` from `plan_likes` for the page's post ids, and reads `avatar_url` with the cook name. `/saved` exposes "Load more saved boards" using a `(created_at, post_id)` cursor over `board_saves`.
- Save bells: `notifications_one_save` makes the save notification unique per `(user_id, actor_id, post_id)`, the server trigger writes it only after a real insert, and an `after delete` trigger on `board_saves` removes the bell when the board is unsaved.
- Diagnostics: `db()` logs a single clear console error naming the two missing `NEXT_PUBLIC_SUPABASE_*` variables, and logs client construction failures instead of returning null silently forever.
- Checks: `tsc --noEmit`, `eslint .` and `next build` pass. The signed-in pantry/grocery/post-edit spec and the two-cook chika spec pass against the production server. A browser smoke check confirmed the saved shelf lists a saved board and removes it on drop, the save bell disappears on unsave, and sign-out clears plans/search/chat/view flags while preserving the theme. Cursor pagination beyond the first page was not exercised because the test project has fewer than 13 saved boards for one cook.

## 6f. Sync, migration and destructive-action pass (30 November 2026)

- Guest handoff: `src/lib/migrate-guest.ts` uploads local plans, pantry rows and grocery ticks on sign-in, clears each key only after its section succeeds, and runs from login, OAuth callback and the shared session hook. A profile row is registered first so the first upload cannot fail on a foreign key.
- Honest writes: `savePlan`, `deletePlan`, `setPinned`, pantry mutations and grocery toggles now inspect the PostgREST error instead of swallowing it. Failed writes are queued with a row key and replayed by `flushSyncQueue()` before the next plan/pantry/check read; signed-in device data is a cache, not a second source of truth.
- Shared-device privacy: `clearLocalKitchen()` removes cached plans, shelf, ticks and the pending queue on every sign-out path, password completion and account erasure; signing into a different account clears the previous cook's cache before authentication.
- Grocery race: `setCheck(planId, itemName, checked)` upserts or deletes one `(user_id, plan_id, item_name)` row. Mark-all/clear-all fan out to those independent writes, so two devices no longer overwrite each other's whole basket from a read-diff-write snapshot.
- Destructive actions: plan delete, pantry delete and comment delete remove the row optimistically and show a five-second undo snackbar; the server delete runs only when the timer expires.
- List UX: pantry rows have an inline edit form for name, quantity and category; board comments load the newest 20 and expose "Load earlier chika" using a `(created_at, id)` cursor backed by `post_comments_post_created_id_idx`.
- Restock dedupe normalizes case, punctuation and simple plurals before comparing against the shelf. Bells are now written by database triggers, which skip the actor as the target in SQL.
- Checks: `tsc --noEmit`, `eslint .` and `next build` pass after this pass. Browser interaction and the Playwright suite were not re-run here.

## 6g. Search, cookbook and first-run pass (30 November 2026)

- Search privacy: `/search` adds `.eq("user_id", userId)` to the `personal_recipes` query, so a personal cookbook row cannot appear in search even if its RLS policy is later weakened. Signed-out visitors skip that query entirely.
- Wildcard safety: `escapeIlike()` turns `%`, `_` and `\` into literals before building the recipe LIKE pattern; the same escaped pattern is passed to the SQL search functions, which use `ESCAPE E'\\'` for titles, tags and cook names.
- Ranked discovery: `20261130_search_recipes_onboarding.sql` adds generated `tsvector` columns and `pg_trgm` GIN indexes to `shared_plans.title` and `profiles.display_name`, then exposes `search_boards(p_term, p_like)` and `search_cooks(p_term, p_like)`. Both security-invoker functions combine `ts_rank` with trigram word similarity, so a misspelling such as “adobbo” still finds “adobo”, and results arrive in relevance order. The shared-plan function keeps the existing RLS visibility and hidden-post filter; post bodies do not exist on the board schema, so there is no body column to index.
- Cookbook editing and photos: `/recipes/[id]` now edits title, minutes, category, ingredients and steps through an owner-scoped update. An optional photo is resized/re-encoded by `src/lib/photos.ts`, uploaded to the existing `coci-photos` bucket, stored in `personal_recipes.photo_url`, and the previous file is deleted after a successful replacement or removal. Recipe creation and import also write `user_id` explicitly now; the browser check caught that the old inserts left the not-null owner column empty.
- Recipe to plan: "Plan this recipe" stashes the recipe title and ingredients, then the home planner prefills the pantry and adds “Cook <title> this week.” to the notes. This completes the page copy's promise to share a recipe straight into a plan.
- First run and empty states: a new account with `profiles.onboarded_at IS NULL` gets a three-step welcome sheet on the home page; dismissing it writes the timestamp. Guests get the same sheet once via `pantrypal.onboarded.v1`. The migration backfilled existing profiles so current cooks do not see it. `/notifications`, `/friends` (requests, discovery, comares/followers) now include a next-action CTA; `/saved` and `/groceries` already had one and were audited unchanged.
- Checks: the SQL migration applied to the live project. A headless browser run against the dev server passed the typo board and cook searches, onboarding shown once then hidden after reload, recipe create/edit, photo upload/removal, recipe-to-planner handoff, personal recipe search, and a second account seeing no part of the first account's private recipe. `tsc --noEmit`, targeted `eslint` and `next build` pass. Recipe URL import was not re-run because it spends the AI key; its insert path changed in the same way as manual creation.

## 6h. Privacy, bell ownership and shared-device pass (30 November 2026)

- Sitemap: `NEXT_PUBLIC_SITE_URL` supplies the origin; public, non-hidden board posts are read from Supabase with one-hour revalidation. Personal cookbook rows are private and `/recipes` is disallowed, so the board plans are the public recipe entries (ceiling 5). The old `pantrypal.app` host is gone.
- Photos: every uploaded image is drawn through a canvas at up to 1600 px and re-encoded as JPEG, including already-small files. That pass removes EXIF/GPS rather than trusting the original bytes. GIF was removed from the client allowlist and from the storage bucket's MIME list because animation cannot take the canvas pass. Transparent PNG corners are painted white before the JPEG encode.
- Bells are server-owned: `plan_likes`, `post_comments`, `follows`, `follow_requests` and `board_saves` triggers insert notifications, the client insert policy is dropped and `INSERT` is revoked from `anon`/`authenticated`. Like and follow rows are unique per actor/target, comment bells are deduped per actor/post/hour, and unlike, unfollow, declined request and unsave delete the matching bell. The target cook's `notif_*` flags are read inside the definer trigger.
- Blocking: `blocked_users` is owner-read/write with RLS; inserting a block cuts follows and pending requests both ways and removes old bells. The community feed and leaderboard, comments, chat (including realtime inserts), follow suggestions and saved shelf filter the blocker's blocked ids. A cook profile offers Block/Unblock, and Settings lists blocked cooks with an Unblock action.
- Chat moderation: reports already covered chat rows; moderators now get a delete policy on `chat_messages` and a remove control in the room, with confirmation and rollback if the delete fails.
- Auth: signup/sign-in/reset/magic-link forms render Cloudflare Turnstile when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set and pass its token through Supabase Auth options. A real site key is set locally and in `vercel.json`, and the matching secret was verified against Cloudflare's siteverify endpoint. The hosted Supabase CAPTCHA switch is **on**: a direct signup without a token returns `captcha_failed`. Headless Playwright cannot mint a Turnstile token, so the auth-dependent specs cannot complete a real signup or password sign-in in this environment (see Known ceilings).
- Sessions: Settings adds "Sign out other devices" (`scope: "others"`) beside the existing global sign-out. The current device stays signed in for the scoped action.
- Print: saved plans get a Print button in their viewer, `/groceries` keeps its button, and print CSS hides chrome, removes desktop rail padding, makes the saved-plan modal a static sheet and keeps cards from splitting across pages.
- PWA: the manifest's share target accepts `title`, `text` and `url` into `/recipes`, prefilling the import form from the Android share sheet; shortcuts cover `/pantry`, `/assistant` and `/community`.
- Paging: the community feed moves from offset/limit to a `(sort value, created_at, id)` cursor, so a new post cannot duplicate rows while scrolling; chat loads older pages by message id and keeps the reader's scroll position.
- local storage: the existing sign-out sweep already covers `pantrypal.*`, `coci.search.recent`, per-post viewed flags and session keys while preserving the device theme. No user data is namespaced differently; the shared-device guarantee is the sweep, not a second storage namespace.
- CSP: the enforced policy now sends `report-uri /api/csp-report` and `report-to csp-endpoint`, with a `Reporting-Endpoints` header. The sink caps payloads at 16 KB and logs only directive, disposition and query-stripped origins/paths.
- Checks: `npm run test:unit` passes 13 tests; `tsc --noEmit` and the production build are run after this pass. Live database read-back confirms the notification triggers, block policies, moderator delete policy and JPEG/PNG/WebP bucket allowlist. Browser interaction for print, blocking, CAPTCHA and scoped sign-out was not exercised in this session.

## 6i. Auth, export and RLS audit (30 November 2026)

- Data portability: Settings exports profile, meal plans, pantry items, personal recipes, board posts, comments, both directions of the follow graph, notifications and saved boards as one JSON file. Every query is checked; a failed table aborts the download rather than silently omitting that table.
- Auth lifecycle: new passwords require 8+ characters with a passphrase hint across signup, reset and Settings. Password changes call `signOut({ scope: "others" })`; an email change calls `updateUser({ email })` and relies on Supabase's Secure email change (confirmation from both addresses). Magic links and email-change confirmations land on `/auth/callback` to explain expired links. An anonymous session upgrades through `updateUser({ email, password })`, keeping its user id and rows.
- Diagnostics: `/api/plan` and `/api/assistant` generate a UUID per request; a provider failure logs it beside the server detail and returns the same `requestId` in the 502 body for bug reports.
- RLS/index audit: all migrations were read end to end. `plan_likes` had INSERT/DELETE but no SELECT policy in the files, so the hearts query was a database-permission gap; `20261201_rls_index_audit.sql` adds the own-row read policy and grant. The same migration adds `follows(following_id, created_at)` and `follows(follower_id, created_at)` indexes and `reports(handled, created_at)`, and tightens `shared_plans_read` so a `buddies` board is visible only to its owner, moderators or a follower. Existing `notifications_inbox_idx` and `post_comments_post_idx` cover the inbox and comment queries. Notification INSERT stays revoked from clients; the table's `actor_id <> user_id` check plus every trigger's owner/actor guard prevents a self-bell.

## 6j. Inbox paging and erasure coverage (30 November 2026)

- Notification paging: `loadInbox()` now returns `{ rows, nextCursor }` and reads 61 rows for a 60-row page, so it knows whether another page exists without a second count query. The cursor is `(created_at, id)`, passed back as an opaque base64 value; `/notifications` appends the next page through "Load older pings" and dedupes by id. The bell uses the same function and keeps its 20-row preview.
- Realtime: both the bell and `/notifications` subscribe to `postgres_changes` on `notifications` filtered by `user_id`; the table is already in the `supabase_realtime` publication. A new row therefore refreshes the first page without a manual reload.
- Erasure coverage: `20261202_account_erasure_coverage.sql` replaces `delete_my_account()` with explicit deletes for `blocked_users` and `follow_requests`, the two tables added after the original function, before the profile and auth rows go. Every other user-owned table stays in dependency order, including pantry, personal recipes, chat, board saves, comment likes and push subscriptions.
- Credentials: `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` are set in `.env.local` and supplied to Vercel builds by `vercel.json`; the Turnstile secret was checked against Cloudflare and is valid. Hosted CAPTCHA is enabled, but whether the dashboard holds this exact secret cannot be proven without a human-solved token. The HaveIBeenPwned/minimum-length settings still require dashboard access; no service-role, management token or Supabase CLI session is available in the repo. The auth-dependent Playwright specs are blocked by the hosted CAPTCHA, not by the app code.
- Checks: `tsc --noEmit`, `eslint .`, `npm run test:unit` (14/14) and `npm run build` (34 routes at that time) pass; the public Playwright suite passes 33/33 against the dev server on `127.0.0.1:37999`. The 11 auth-dependent specs cannot create a session because the hosted Supabase CAPTCHA requires a human-solved Turnstile token. The notification cursor was not exercised against a real inbox with more than 60 rows because the test project has fewer; the first-page and load-more paths are covered by type/build checks only.

## 6k. Recipe-complete plans and phone reach (1 December 2026)

- Meal model: `PlannedMeal` now carries `prepMinutes`, quantified `ingredients` and ordered `steps` in addition to the dish name, description, pantry matches and calorie estimate. The Gemini prompt and response schema require all three, and `parsePlanResult` caps ingredients at 20, steps at 12 and prep time at 240 minutes. Older saved or shared plans that lack the fields render without a recipe block instead of breaking.
- Plan UI: `/`, a saved plan, and a shared board plan all use `PlanView`, which now shows servings, prep time, ingredients and method for each meal. Cook mode shows the same full recipe on its one-meal-per-screen view. The plain-text plan export includes ingredients and numbered steps too.
- Phone reach: the desktop rail was the only route to Pantry, Groceries and My Recipes. The profile account rows now expose those three destinations, so every rail destination is reachable from the phone tab bar plus its profile rows.
- Audit leftovers: the unused `BarcodeScanner` and duplicate `offline-queue.ts` were removed, `lib/collections.ts` is mounted as the Shelves section on `/saved`, and `lib/i18n.ts` is mounted in Settings and the shell. Group-board collaborators have no UI and are not presented as a shipped feature.
- Checks: `tsc --noEmit`, `eslint .`, `npm run test:unit` (14/14), `npm run build` (34 routes at that time) and `git diff --check` pass. The targeted Playwright board suite passes 5/5. A seeded saved plan was opened in the local browser; the plan dialog showed each meal's servings, prep time, ingredients and numbered method, and Cook mode showed the same recipe. A plan without the new fields also opened cleanly. The AI-generated path was not run because that spends the live Gemini key and needs a signed-in session, and the wider public Playwright suite was not rerun after these edits.

## 6l. Offline PWA repair (1 December 2026)

- Diagnosis: the service worker only registered in production, which is intentional for Next dev/HMR. In a production build, Next marks every dynamic page `Cache-Control: private, no-store`, so the old runtime cache skipped them; only the five install-time public routes were stored, and no `_next/static` chunks were precached. Opening Kitchen offline therefore fell back to `/offline`, even though the plan data was already in localStorage.
- Fix: the worker now precaches the client-rendered kitchen shells (`/`, `/saved`, `/pantry`, `/groceries`, `/recipes`, `/community`, `/help`, `/login`, `/offline`) and all 79 hashed build assets of that build. `postbuild` injects the asset list into `public/sw.js`; `register()` uses `updateViaCache: "none"`; navigation falls back by pathname before `/offline`; the offline page links straight to Kitchen; and the manifest declares its share-target enctype. `signOut()` still removes the signed-in kitchen shells.
- Verified in a production server on `127.0.0.1:38000`: Chromium reported no manifest or installability errors; the cache held 92 entries including `/saved` and 79 `_next/static` files at that time; after going offline, tapping Kitchen, hard-navigating to `/saved`, and reloading all showed the seeded saved plan and its recipe. An uncached `/notifications` showed `/offline`, and its "Open my kitchen" link returned to the cached plan. The layout scan at 360, 390, 768 and 1280 px found no horizontal overflow or bottom-tab coverage across 13 routes. `security.spec.ts` passes 2/2 and `features.spec.ts` 5/5; the clear-cache message removed the four signed-in shells while keeping `/offline` and the asset cache.
- Still read-only: plans and pantry rows come from the local cache, while Supabase-backed writes queue through `sync-queue` and need a connection. Account screens (`/profile`, `/settings`, `/friends`, `/notifications`) remain network-only. The service worker is not registered in development, so a dev-server preview will never show a working PWA; use `npm run build && npm start` or the deployed site.

## 6m. Collections shelf (1 December 2026)

- The saved-boards section now uses the existing `lib/collections.ts` helpers: signed-in cooks can create a named private shelf, add a saved board from its row, filter the shelf list to one collection, remove a board from the active shelf, and delete the collection without deleting the saved board.
- `loadCollections`, `createCollection`, `deleteCollection`, `addToCollection`, `removeFromCollection` and `collectionPostIds` are the only data paths; no new table or RPC was added.
- A mocked authenticated browser session with intercepted Supabase REST calls rendered two saved boards and a Weeknights shelf. Creating Sunday, adding Egg dinners, filtering Weeknights to Adobo week, and deleting Sunday all worked in the browser. A real account was not used because the hosted CAPTCHA blocks headless sign-in.

## 6n. Deployment-readiness pass (1 December 2026)

- Dead paths: removed the unmounted `BarcodeScanner` (the PRD explicitly lists barcode scanning as a v1 non-goal) and the duplicate `offline-queue.ts` (the live queue is `sync-queue.ts`). The browser permission policy now denies camera access because no shipped screen uses it.
- Language: `lib/i18n.ts` is mounted through a Settings language switch. The phone tab bar, desktop rail headings and labels, account menu and offline notice switch between English and Tagalog; the kitchen journal copy stays English until native review.
- Push: `api/push/notify` is an authenticated Supabase Database Webhook target. It derives body copy from the notification kind, reads the cook's endpoints with the server-only service role, sends with VAPID through `web-push`, and removes endpoints that return 404 or 410. The browser now detects an existing subscription after reload and cleans up a local subscription when storing it fails.
- Push hardening: subscription storage and delivery accept only HTTPS endpoints on the known browser push services (FCM, Mozilla, WNS, Apple), reject credentials, non-443 ports and lookalike suffixes, and delete unsafe stored rows. The VAPID subject has no personal-email fallback, so delivery stays off until `VAPID_SUBJECT` is set. The CSP report sink now has the same 120-per-minute instance budget as the client-error sink.
- Dependencies: `@supabase/supabase-js` 2.120.0, `jose` 6.2.19, `lucide-react` 1.85.0, `tailwind-merge` 3.7.2, `@vercel/speed-insights` 2.1.1, Tailwind 4.3.5, `@types/react` 19.3.3, and React/React DOM 19.1.10. React 19.1.10 is the backport for the CVE-2026-126187 RSC transport fix; no `react-server-dom-*` package is installed and Next 15.5.29 bundles the patched copy. `cross-spawn` stays pinned to `^7.1.2`. The stale musl-only Tailwind binary entry that broke glibc installs was removed. `next` stays on 15.5.29, the newest 15.5 patch; Dependabot PR 1 (Next 16 / React 19.3) remains a separate major migration.
- Live database: applied `20261201_rls_index_audit.sql`, `20261202_account_erasure_coverage.sql` and `20261201_revoke_destructive_grants.sql` to `jieisfwphaiwcdclcrtw`. Read back the new `shared_plans_read` and `plan_likes_read` policies, all four indexes, the erasure function and zero `TRUNCATE` privileges for `anon`/`authenticated` on public tables.
- Checks at that time: `npx tsc --noEmit` passed, `npx eslint .` passed,
  `npm run test:unit` passed 16/16 (including the push-endpoint cases), and
  `npm run build` passed 35 routes with 80 precached assets. The current 2 December
  build is 40 routes, 94 assets and 34/34 unit tests. `npm audit` and `npm audit --omit=dev` both report 0 vulnerabilities. The HTTP smoke checks return 200 for `/` and `/api/health`, and 401/503 for the protected API routes without credentials or configuration. The earlier browser pass covered the language switch and collections shelf; no new browser pass was run for this dependency/database pass.

## Known ceilings (stated, not hidden)

1. Offline is read-only: the service worker caches the client-rendered kitchen shells (`/`, `/saved`, `/pantry`, `/groceries`, `/recipes`, `/community`, `/help`, `/login`, `/offline`) and the build's static assets. Writes still need the network and queue through `sync-queue`; `/profile`, `/settings`, `/friends` and `/notifications` stay network-only, and signing out deletes the four signed-in kitchen shells.
2. AI quota and community write caps are per account in Postgres; IP-based distributed limiting is still out of scope. The AI routes spend a shared key, the write triggers do not.
3. Error capture is Vercel log based, not an APM product: no Sentry DSN, trace sampling or alert rules are configured. The `/api/client-error` sink is best-effort and bounded, so a crash inside the error boundary itself is only visible in the browser console.
4. Google OAuth and custom SMTP are dashboard configuration, not committed code; until both are set, Google sign-in explains the disabled provider and Supabase's shared email sender remains rate-limited.
5. Supabase Auth CAPTCHA is hosted configuration. The app renders and submits Turnstile, and the hosted project already requires a token (`captcha_failed` without one). The site key is set and the supplied secret validates against Cloudflare, but the dashboard secret cannot be read back from this session. Headless Playwright cannot solve the human challenge, so auth-dependent specs need either a human-solved session, the Turnstile test secret, or a temporary hosted CAPTCHA disable.
6. There is no public cookbook URL: `personal_recipes` is owner-only and `/recipes` is disallowed, so the sitemap's public recipe entries are the public board plans. A public recipe page would need a new visibility column and route.
7. Realtime delivery depends on the Supabase project's Realtime service and RLS; the app re-reads the inbox on every event, so a dropped socket self-heals on the next event or open, but there is no offline queue for bell events.
8. Score reporting here is self-assessed against the 25010 model, not by an accredited lab; controls named above are the evidence trail.
9. Supabase Auth's minimum password length and leaked-password (HaveIBeenPwned) toggle are hosted dashboard settings. The app enforces 8+ characters, but the hosted toggle needs the Pro plan and must be confirmed in Authentication > Sign In / Providers > Email; it is not changed by a repository file.
10. Web push delivery needs `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `SUPABASE_SERVICE_ROLE_KEY` and `PUSH_WEBHOOK_SECRET`,   plus the Supabase insert webhook documented in the README. All five are set on the live Vercel project and the route answers 200; without them the route returns 503 and the in-app bell still works.
