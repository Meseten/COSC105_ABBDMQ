# coci security audit

Audited 28 November 2026 and updated 1 December 2026 against the live app
(`cocicoci.vercel.app`), the local build, the Supabase project
`jieisfwphaiwcdclcrtw`, and the repository.

**Scope:** authentication and sessions, row-level security and grants on every
`public` table, storage bucket policy, security-definer functions, API route
abuse, HTTP headers and CSP, service worker caching, secret handling, and
dependency advisories.

**Method:** read the source in `src/`, read the applied database state through
read-only SQL (`pg_policies`, `pg_class.relacl`, `pg_attribute.attacl`,
`pg_proc`), ran `npm audit --omit=dev`, applied the pending security migrations
with the connected Supabase project and read the changed objects back, and
probed the sign-in flow end to end. No penetration test against third parties
was performed, and no destructive statement was run.

## Summary

| # | Finding | Severity | Status |
|---|---------|----------|--------|
| S1 | AI routes are open to anyone with the URL | High | Fixed 29 Nov 2026 |
| S2 | Public photo bucket has no size or MIME limit | High | Fixed 29 Nov 2026 |
| S3 | Any signed-in cook can insert a notification for anyone, with a spoofed actor | Medium | Fixed 30 Nov 2026 (server triggers) |
| S4 | View counter is a public definer function with no throttle | Medium | Fixed 29 Nov 2026 |
| S5 | `plan_likes` has no SELECT policy, so "liked" state never loads | Medium (functional) | Fixed 29 Nov 2026 |
| S6 | Anonymous visitors can write feedback rows | Medium | Fixed 29 Nov 2026 |
| S7 | CSP is report-only and does not match the photo origin | Medium | Fixed 29 Nov 2026 |
| S8 | Service worker caches authenticated pages forever | Medium | Fixed 29 Nov 2026 |
| S9 | Next.js 15.5.28 has a moderate advisory trio | Medium | Fixed on 15.5.29 |
| S10 | Profile rows are world-readable, including bio and privacy flags | Low | Accepted with note |
| S11 | Comment rows can be re-pointed at another post | Low | Fixed 29 Nov 2026 |
| S12 | Rate-limit map grows without bound, IP is client-asserted | Low | Fixed 29 Nov 2026 |
| S13 | Upstream provider error text is echoed to the browser | Low | Fixed 29 Nov 2026 |
| S14 | The migration history omits the `plan_likes` read policy, follower/report indexes and the board-visibility rule | Low (reproducibility/privacy drift) | Fixed 1 Dec 2026; applied and verified live |
| S15 | A signed-in cook could store any HTTPS push endpoint, which the server later called during delivery | Medium (SSRF) | Fixed 1 Dec 2026 |
| S16 | The public CSP report sink had no request budget | Low (log flooding) | Fixed 1 Dec 2026 |
| S17 | React 19.1.0 was behind the 19.1.10 backport for the CVE-2026-126187 RSC transport fix; no `react-server-dom-*` package is installed and Next 15.5.29 bundles the patched copy | Hardening (defense in depth) | Updated 1 Dec 2026 (React 19.1.10) |

The controls that hold up are listed under "What is already solid". The audit
found no privilege-escalation path: `profiles.role`, `xp`, `plan_count` and
`badges` are not writable by `authenticated`, and `shared_plans` only grants
column writes on `title`, `visibility`, `photo_url` and `tags`, so like and
view counts cannot be set by hand.

## Applied on 29 November 2026

The fixes below went in, each read back after the fact:

- `storage.buckets.coci-photos` now carries `file_size_limit = 8388608` and,
  after the 30 November photo pass, an `allowed_mime_types` allowlist of JPEG,
  PNG and WebP. GIF was removed when the client moved to canvas-only re-encoding.
  (S2)
- `plan_likes_read` lets a cook select their own likes. `tests/e2e/likes.spec.ts`
  signs up, likes a board, reloads, and still finds it liked. (S5)
- `notifications_insert_any` was replaced by `notifications_insert_own_actor`,
  which requires `actor_id = auth.uid()` and forbids notifying yourself. (S3)
- `EXECUTE` on `bump_post_view(uuid)` is revoked from `anon` and `public`, and
  granted to `authenticated`. (S4)
- `next` and `eslint-config-next` are on 15.5.29. `npm audit` and
  `npm audit --omit=dev` both report zero vulnerabilities and the production
  build passes. (S9)
- `verifyRequest()` in `src/lib/api-auth.ts` checks the bearer token against
  Supabase `/auth/v1/user` on every AI call, and both routes answer 401
  without one. `tests/e2e/api-auth.spec.ts` covers both. (S1)
- `claim_ai_call(kind, cooldown, cap)` counts calls per cook per day in a
  locked Postgres row. Plans allow one every 8 s and 40 a day; Chef Pan allows
  one every 3 s and 120 a day. Clients send the token from `authHeaders()`.
  (S1, S12)
- `feedback_send_signed_in` replaced the public insert policy, so `anon` has
  no write path. `/help` shows guests the sign-in gate and the mailto address
  instead of a form that would fail. (S6)
- `public/sw.js` caches the client-rendered kitchen shells (`/`, `/saved`,
  `/pantry`, `/groceries`, `/recipes`, `/community`, `/help`, `/login`,
  `/offline`) plus the build's hashed static assets, so a saved plan opens
  offline. The cached HTML contains no account rows; plans and pantry data
  still come from Supabase/localStorage. `/profile`, `/settings`, `/friends`
  and `/notifications` stay network-only. `signOut()` posts
  `coci:clear-cache`, which deletes the four signed-in kitchen shells while
  keeping the public shell and assets for the offline fallback. (S8)
- Both API routes dropped their in-memory IP maps, so no unbounded
  per-process state and no client-asserted key remain. (S12)
- `UPDATE` on `post_comments` is granted only on `body`, so `post_id`,
  `parent_comment_id` and `photo_url` cannot be changed after insert. The
  existing owner policy still gates whose rows may change. (S11)
- Both AI routes log upstream detail server-side and return fixed copy with an
  `upstream` or `upstream_busy` code; model names and provider text never reach
  the browser. (S13)
- `src/middleware.ts` sends one enforced `Content-Security-Policy` per document
  with a fresh nonce. Next stamps every script from that nonce, so `script-src`
  no longer needs `'unsafe-inline'`; `img-src` and `connect-src` carry the real
  Supabase https origins and the realtime `wss://` origin; `'unsafe-eval'` and
  localhost websockets are development-only, and production adds
  `upgrade-insecure-requests`. `style-src` keeps `'unsafe-inline'` for React
  inline styles. `tests/e2e/csp.spec.ts` keeps the header enforced and nonced.
  (S7)

Still open: S10, web-push deployment configuration, the human-solved CAPTCHA check and the hosted password settings described below.

## Applied on 30 November 2026

- `src/lib/ai-input.ts` rejects keyboard mash, non-food text, prompt
  injection and off-topic asks before the quota claim on `/api/plan`, and the
  same gate runs on `/api/recipes/import` and in the planner form. The answer
  is a 422 with a friendly sentence, so a bad request costs no AI slot.
- New tables `push_subscriptions`, `comment_likes`, `board_collections`,
  `board_collection_items`, `grocery_trips` and `plan_collaborators` all have
  RLS enabled. Reads and writes are owner-scoped except comment likes, which
  are readable because the comments are already public.
- `shared_plans.hidden_at` plus a trigger on `reports` hides a board after
  three distinct open reports and restores it when the queue is dismissed.
  Every board, search, shelf and profile query filters `hidden_at is null`.
- `rate_limit_claims` and `claim_rate_limit()` give server jobs a shared
  counter. The function is revoked from `public`, `anon` and `authenticated`
  and granted only to `service_role`; browser-reachable routes keep the
  per-account Postgres quota instead of a client-asserted key.
- Recipe import never fetches the pasted URL. Link-only input is refused with
  a sentence asking for the recipe text, which removes the SSRF surface a
  server-side page fetch would add.

## Findings

### S1. AI routes are open to anyone with the URL (High)

`POST /api/plan` and `POST /api/assistant` have no session check. Only an
in-memory, per-process cooldown (5 s and 3 s) stands between a stranger and
the owner's Gemini quota. The cooldown key is the first hop of
`x-forwarded-for`, which a client can vary per request, and the map resets on
every cold start. A scripted loop therefore spends real credits.

Fix (in order of value):

1. Require a Supabase access token: verify the bearer JWT on the server and
   reject unsigned requests with 401. Supabase sign-in already issues it, and
   the app is account-based now.
2. Key the quota on the verified user id, not the IP, and store the counter in
   a shared table or Redis so it survives serverless instances.

**Fixed 29 November 2026.** `verifyRequest()` rejects a missing or invalid
bearer token before either route touches Gemini, and `claim_ai_call()` claims
a slot from a locked Postgres row keyed on `auth.uid()`, so the limit is per
account and survives cold starts. The planner and the Chef Pan dock now say
signing in is required instead of failing silently.
3. Keep an absolute daily cap per account as a backstop.

### S2. Public photo bucket has no size or MIME limit (High)

`storage.buckets.coci-photos` is `public = true` with `file_size_limit = null`
and `allowed_mime_types = null`. The 8 MB and four-type check in
`src/lib/photos.ts` is client-side only, so a signed-in cook can upload any
size and any type (an SVG or an HTML file among them) straight to a public URL.
That consumes project storage and turns the bucket into a file host.

```sql
update storage.buckets
   set file_size_limit = 8388608,
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'coci-photos';
```

Upload and delete policies are correct: both pin the first folder segment to
`auth.uid()`.

### S3. Notification inserts are spoofable (Medium)

`notifications_insert_any` allows any `authenticated` row with
`auth.uid() IS NOT NULL`, and the `actor_id` column is not tied to the caller.
A cook can create "Ada liked your board" notifications for any target, with any
actor. Notifications are written from the browser today
(`src/lib/notifications.ts`), which is why the policy is loose.

```sql
drop policy notifications_insert_any on public.notifications;
create policy notifications_insert_own_actor on public.notifications
  for insert to authenticated
  with check (actor_id = auth.uid() and user_id <> auth.uid());
```

Better still: move notification creation into a definer function that derives
`actor_id` and checks the post or follow relationship, and revoke client
inserts.

### S4. View counter can be inflated (Medium)

`bump_post_view(p_post uuid)` is `SECURITY DEFINER`, has `EXECUTE` granted to
`public`, `anon` and `authenticated`, and increments for any existing id with no
per-visitor throttle. Trending is therefore trivially gamed.

```sql
revoke execute on function public.bump_post_view(uuid) from anon, public;
grant execute on function public.bump_post_view(uuid) to authenticated;
```

A durable fix records `(post_id, viewer, hour)` and only increments once per
window.

### S5. Liked state never loads (Medium, functional)

RLS is on for `plan_likes` with INSERT and DELETE policies only. There is no
SELECT policy, so `loadPublicPlans` and `loadOnePublicPlan` always get an empty
set back and hearts render unfilled even after a like. The like count itself is
correct because a trigger recounts rows on the server.

```sql
create policy plan_likes_read on public.plan_likes
  for select using (auth.uid() = user_id);
```

### S6. Anonymous feedback writes (Medium)

`feedback_send_anyone` is `for insert` to `public` with `with_check = true`, and
`anon` holds the insert grant. Length and topic checks exist, but nothing stops
a script from filling the table.

```sql
drop policy feedback_send_anyone on public.feedback;
create policy feedback_send_signed_in on public.feedback
  for insert to authenticated with check (true);
```

Pair it with a per-account daily limit.

**Fixed 29 November 2026.** `feedback_send_signed_in` is the only insert
policy left, and `/help` renders a sign-in gate with the mailto address for
guests; `send()` re-checks the session before inserting.

### S7. CSP is report-only and does not match the photo origin (Medium)

The policy in `next.config.ts` sends `img-src 'self' data:` while avatars and
board photos are served from `*.supabase.co`, and `connect-src` omits the
realtime websocket (`wss://*.supabase.co`). It is report-only, so nothing
breaks today, but enforcing it as written would blank every photo. Script
sources still allow `'unsafe-inline'` and `'unsafe-eval'`, so the header adds
little until the allowlist is real.

Suggested next step: add the Supabase https and wss origins, move to a nonce
based script policy, then switch to `Content-Security-Policy`.

**Fixed 29 November 2026.** The policy now lives in `src/middleware.ts` and
ships as `Content-Security-Policy`, not a report-only header. `img-src` and
`connect-src` list `https://jieisfwphaiwcdclcrtw.supabase.co` and
`wss://jieisfwphaiwcdclcrtw.supabase.co`, scripts run from a per-request nonce
(Next stamps its own scripts from the same value, and the root layout reads it
back from `x-nonce` for the theme bootstrap), `'unsafe-eval'` is limited to
development, and production adds `upgrade-insecure-requests`. `style-src` still
allows `'unsafe-inline'` because React inline `style` props cannot carry a
nonce. The trade-off: `headers()` in the root layout makes pages dynamic, so
only icons, `manifest.webmanifest`, `robots.txt` and `sitemap.xml` are still
prerendered. Checked in both dev and a production build: avatar upload and
render from Supabase, chat history and realtime, theme toggle and hydration,
with no violation reports in the console.

### S8. Service worker caches signed-in pages indefinitely (Medium)

`public/sw.js` stores every navigation response in `caches` (version
`coci-v1`) and serves it when the network fails, with no expiry and no check
for `Cache-Control: no-store`. On a shared phone, the previous cook's plan,
pantry and profile HTML survive sign-out (Supabase data calls fail, but
previously rendered rows are already in the cached document).

Fix: do not cache navigations whose response has `Cache-Control` with
`no-store`/`private`, or only cache a small allowlist (`/`, `/offline`), and
clear the cache on sign-out.

**Fixed 29 November 2026; revised 1 December 2026 for real offline use.** The
first fix cached only five public routes and skipped every `private`/`no-store`
response. That was safe, but it meant the installed app fell back to
`/offline` as soon as the cook opened Kitchen, because Next marks all dynamic
HTML `private, no-store`. The worker now shelves the client-rendered kitchen
shells and the build's hashed assets. The shells contain no profile, plan or
pantry rows; those still load from Supabase, with the existing localStorage
fallback. Account screens stay network-only. `signOut()` posts
`coci:clear-cache`, which removes the signed-in kitchen shells but keeps the
public shell and assets, so the next cook still gets the offline page. Old
caches are dropped on activate. `tests/e2e/security.spec.ts` keeps the
allowlist and the clear-cache message honest; the production preview also
verified that the four signed-in shells disappear while `/offline` and the
asset cache stay.

### S9. Next.js advisory trio (Medium)

`npm audit --omit=dev` reports one moderate package with three advisories
(image-optimizer SVG bypass, Edge runtime cookie exposure, response
forwarding). The fix is `next@15.5.29`, which sits outside the pinned range.

```bash
npm install next@15.5.29 eslint-config-next@15.5.29
npm audit --omit=dev
npm run build
```

The app does not accept SVG uploads through the optimizer today, and it runs
API routes on the Node runtime, so exposure is limited, but the bump is cheap.

### S10. Profiles are world-readable (Low, accepted)

`profiles_read` is `true` for `anon` and `authenticated`. That exposes `bio`,
`is_private`, `notif_*` flags and the counters to signed-out visitors. No email,
phone or token lives in `profiles`, and the board needs names and avatars, so
this is acceptable for the course build. A public view with the display columns
would be tighter.

### S11. Comments can be moved between posts (Low)

`post_comments_edit_own` allows updating every column of an owned row, so a cook
can change `post_id`, `parent_comment_id` or `photo_url` after the fact, which
can attach a comment to a thread the insert policy would have refused. Editing
`body` is the only intended use. A WITH CHECK that pins `post_id` and
`parent_comment_id` closes it.

**Fixed 29 November 2026.** The table-level `UPDATE` grant was revoked from
`anon` and `authenticated`, then `UPDATE (body)` was granted to `authenticated`
only. Column privileges are enforced before RLS, so `post_id`,
`parent_comment_id` and `photo_url` are now immutable for clients; the owner
policy still decides whose rows may change. `tests/e2e/chika-flow.spec.ts`
edits a comment and passes with the narrower grant.

### S12. Rate limiting is per instance and IP-asserted (Low)

Both maps in the API routes grow one entry per IP for the life of the process
and trust the client-supplied first hop of `x-forwarded-for`. Real clients on
Vercel should be read from the platform header, and the map should be bounded.

**Fixed 29 November 2026.** Both maps are gone. The only limit left is the
per-account row in `ai_calls`, so there is no client-asserted key and no
unbounded state in the process.

### S13. Provider errors leak to the client (Low)

`/api/assistant` returns `lastDetail.slice(0, 200)` from Gemini in the JSON
message, and `/api/plan` interpolates the caught error. Helpful while
debugging, but it exposes upstream text and model names. Log server-side, send
a short code to the browser.

**Fixed 29 November 2026.** Both routes `console.error` the upstream status and
the first 500 characters of provider text, and return fixed copy: `/api/plan`
with `error: "upstream"`, `/api/assistant` with `upstream` or `upstream_busy`
when the provider is overloaded. No model name or provider sentence is in a
response body.

## What is already solid

- **RLS everywhere.** Every `public` table has `rowsecurity = true`, including `blocked_users` added on 30 November.
- **No privilege escalation.** `profiles` grants `authenticated` write only on
  `is_private`, `bio`, `default_household`, `default_budget`, `notif_*` and
  `avatar_url`. `role`, `xp`, `plan_count`, `share_count` and `badges` are
  read-only for clients and only move inside definer functions.
- **Counters are server-owned.** `grant_plan_xp()` grants once per day with a
  row lock and checks `auth.uid()`; `refresh_like_count()` is the only writer
  of `like_count`; `shared_plans` does not grant client writes on either
  counter.
- **Definer functions are pinned.** Every definer function sets `search_path`,
  and `share_plan`, `register_profile` and `grant_plan_xp` raise when
  `auth.uid()` is null. `delete_my_account` is executable only by
  `authenticated`.
- **Storage paths are per user.** Upload and delete policies compare the first
  path segment to `auth.uid()`.
- **Secrets stay server-side.** `GEMINI_API_KEY` is referenced only in
  `src/lib/gemini.ts` and the two API routes, `.env.local` is ignored, and only
  the two Supabase public values and the Turnstile site key use the
  `NEXT_PUBLIC_` prefix. The Turnstile secret never enters the repo.
- **No HTML injection sinks.** The only `dangerouslySetInnerHTML` is the static
  theme bootstrap in `layout.tsx`; model output is rendered as text.
- **Session handling.** Supabase refresh-token rotation is on, and the client
  clears the session on sign-out everywhere.
- **Headers.** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` and a
  restrictive `Permissions-Policy` are set on every route.

## Applied on 30 November 2026

- **Account erasure (RA 10173).** `delete_my_account()` is still security-definer
  and caller-scoped, but now removes rows from every user-owned table in
  dependency order (notifications, blocks, follow requests, follows, likes,
  reports, saves, collection items, comments, collaborators, chat, grocery data,
  plans, pantry, recipes, push subscriptions, AI counters, feedback) before
  deleting the auth user. `20261202_account_erasure_coverage.sql` was applied
  on 1 December 2026 to add the explicit block and follow-request deletes for
  tables introduced after the original function. Execute is revoked from
  `public`/`anon` and granted only to `authenticated`.
- **Community write caps.** A before-insert trigger counts the caller's rows in
  the last 24 hours on `shared_plans` (10), `post_comments` (80), `plan_likes`
  (300) and `comment_likes` (300). It runs security-definer so a direct table
  call with the anon JWT cannot skip it; the function execute grant is
  authenticated-only.
- **Health and error logging.** `/api/health` uses only the public anon key and
  returns no row data; `/api/client-error` caps payloads at 4 KB, rejects
  cross-origin posts when an Origin header is present, and rate-limits per
  instance. Neither endpoint writes to the database or echoes internals.
- **Boot check.** `src/instrumentation.ts` validates the Gemini, Supabase and
  site variables before serving production traffic, so a misconfigured deploy
  fails closed instead of exposing a broken auth or metadata path.
- **CSP avatar origin.** `img-src` now allows Google account avatars from
  `https://*.googleusercontent.com`; `connect-src` still excludes Gemini because
  the model key is used only inside `/api` routes.
- **Live notifications.** `notifications` was added to the realtime publication.
  Realtime still applies the table's RLS, and the client filters by its own
  `user_id`; no other cook's inbox payload is accepted by the channel.
- **Private-follow gate.** `follows_private_gate` is a restrictive insert policy
  that rejects a client-written follow of a private profile. `follow_requests`
  is readable only by requester, target or a moderator, and the accept/decline
  functions are security-definer and caller-scoped. Accepting inserts the
  follow and the return bell in one transaction.
- **Report coverage.** Reports can target a cook or chat line in addition to a
  post or comment, with a four-way exactly-one check. Partial unique indexes
  stop duplicate open reports per target, a trigger caps accounts at 20 reports
  per 24 hours, and `handled_by`/`handled_at` record who resolved a queue item.
- **Local JWT verification.** `src/lib/api-auth.ts` verifies bearer tokens
  against the project JWKS with `jose`, rejects unverified email claims, and
  keeps the anonymous-user distinction. The fallback `/auth/v1/user` lookup is
  used only when the token carries no email-confirmation claim and is cached
  for five minutes by token hash.
- **Shared-device cleanup.** Sign-out, password completion and account erasure
  clear cached plans, pantry rows, grocery ticks, Chef Pan's session history,
  search/form memory and the pending sync queue, so a later cook cannot inherit
  the previous account's local data or replay its writes.
- **Storage lifecycle.** Avatar replacement removes the prior object after the
  profile row points at the new one. Board-photo removal/replacement and post
  deletion remove the old object after the database change succeeds. This is
  best-effort cleanup, not authorization: bucket read remains public by design,
  and a failed storage delete is retried only by a later replace/delete.
- **Save bells.** `notifications_one_save` is unique per
  `(user_id, actor_id, post_id)` for `kind = 'save'`; a trigger on
  `board_saves` delete removes the owner's save notification.

## Applied on 30 November 2026 (privacy, bells and blocking batch)

- **Notification inserts are gone from the client.** `notifications_insert_any`
  was dropped and `INSERT` revoked from `anon` and `authenticated`. Definer
  triggers on `plan_likes`, `post_comments`, `follows`, `follow_requests` and
  `board_saves` derive the target and actor, check the target's `notif_*`
  preferences, skip self-actions, and use partial unique indexes for likes and
  follows plus a one-hour comment window. Unlike, unfollow, a declined request
  and unsave delete the matching bell. A forged bell can no longer be created
  through PostgREST, and the browser's old `notify()` helper is removed.
- **Blocking.** `blocked_users` has RLS limited to the blocker's own rows.
  Inserting a block removes follows and pending requests in both directions and
  deletes old bells between the pair. The feed and leaderboard, comments, chat
  history and realtime inserts, follow suggestions and the saved shelf filter
  the blocker's blocked ids; a profile and Settings expose block/unblock.
- **Chat moderation.** `chat_delete_moderator` lets `is_moderator()` delete a
  reported chat line; the room shows a remove control to moderators with a
  confirmation and restores the row if the delete fails.
- **Photo privacy.** Every client upload is re-encoded through a canvas at up to
  1600 px, which strips EXIF/GPS; GIF is removed from the client and from the
  `coci-photos` bucket MIME allowlist (now JPEG, PNG, WebP). Transparent PNGs are
  flattened onto white before JPEG encoding.
- **CSP reporting.** The enforced policy sends `report-uri /api/csp-report` and
  `report-to csp-endpoint`, with `Reporting-Endpoints` on the response. The sink
  accepts at most 16 KB and logs only the violated directive, disposition and
  query-stripped origin/path, never raw document URLs.
- **CAPTCHA.** The signup and sign-in forms render Cloudflare Turnstile when
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is configured and pass `captchaToken` through
  signup, password sign-in, password reset and magic-link calls. A real site key
  is set in `.env.local` and `vercel.json`, and the matching secret was verified
  against Cloudflare's siteverify endpoint. The hosted Supabase CAPTCHA switch
  is **on**: a direct signup without a token returns `captcha_failed`. What is
  not proven from this session is that the dashboard holds this exact secret;
  that needs a human-solved token or dashboard access. Headless Playwright
  cannot complete the challenge, so auth-dependent specs are blocked here.

## Applied on 30 November 2026 (auth, portability and RLS audit)

- **Complete export.** Settings now downloads the profile, meal plans, pantry
  items, personal recipes, board posts, comments, both directions of the follow
  graph, notifications and saved boards. The export checks every query and
  aborts rather than handing over a partial file when one table fails; this is
  the RA 10173 portability copy the privacy note promises.
- **Password lifecycle.** New passwords require at least 8 characters and show
  a passphrase hint on signup, reset and Settings. After `updateUser({ password })`
  succeeds, Settings calls `signOut({ scope: "others" })` and says so in the
  toast, removing sessions that may still hold the old secret.
- **Leaked-password and email settings.** The code floor is 8; Supabase's own
  minimum length and **Prevent use of leaked passwords** (HaveIBeenPwned) toggle
  live under Authentication > Sign In / Providers > Email and need the Pro plan.
  They are documented in the README but cannot be set from this repository; see
  *Before release*. **Secure email change** must stay on for the double
  confirmation flow used by the new Settings email section.
- **Email change.** Settings calls `updateUser({ email }, { emailRedirectTo: "/auth/callback" })`;
  Supabase sends a confirmation to the current and new addresses and applies
  the change only after both are opened. Magic links use the same callback, so
  an expired or broken link reaches the readable error screen instead of the
  home page.
- **Anonymous upgrade.** Signup checks for an existing anonymous session and
  calls `updateUser({ email, password })` instead of `signUp`, preserving the
  user id and every row already attached to it. If email confirmation is
  pending, the UI explains that both inboxes must be opened.
- **Request ids.** `/api/plan` and `/api/assistant` create a UUID per request,
  log it with the provider detail, and return the same `requestId` in the 502
  body so a cook can quote it in a bug report.
- **RLS/index audit.** Every migration was read end to end. `plan_likes` had
  INSERT/DELETE policies but no SELECT policy in the files even though the client
  reads it; `20261201_rls_index_audit.sql` records the own-row SELECT policy and
  grant. It also adds `follows(following_id, created_at)`,
  `follows(follower_id, created_at)` and `reports(handled, created_at)` indexes,
  and replaces the old `shared_plans_read` `using (true)` policy so a `buddies`
  board is visible only to its owner, a moderator or a follower, and a
  report-hidden board is hidden from everyone else. Existing
  `notifications_inbox_idx (user_id, is_read, created_at)` and
  `post_comments_post_idx (post_id, created_at)` already cover the inbox and
  comment reads. Notification INSERT remains revoked from `anon` and
  `authenticated`; the table's `actor_id <> user_id` check and every definer
  trigger's owner/actor guard independently reject a self-notification.

## Applied on 1 December 2026

- **Push delivery cannot be pointed inward.** `src/lib/push-endpoint.ts` accepts
  only HTTPS endpoints on the known browser push services (FCM, Mozilla, WNS
  and Apple), rejects credentials, non-443 ports, IP literals and lookalike
  suffixes, and runs both when a subscription is stored and again before the
  server sends. A bad row is deleted instead of called. The VAPID subject now
  has no personal-email fallback: delivery stays off until `VAPID_SUBJECT` is
  set. `src/lib/__tests__/push-endpoint.test.ts` covers the accepted services
  and the localhost, private-IP, plaintext and lookalike cases.
- **CSP reports are bounded.** `/api/csp-report` keeps the existing 16 KB cap
  and now drops reports after 120 per minute per server instance, matching the
  client-error sink, so a script cannot use the public report URL to flood the
  logs.
- **Dependencies.** `@supabase/supabase-js` 2.120.0, `jose` 6.2.19,
  `lucide-react` 1.85.0, `tailwind-merge` 3.7.2,
  `@vercel/speed-insights` 2.1.1 and Tailwind 4.3.5 are installed; the stale
  musl-only Tailwind binary entry that broke glibc installs was removed.
  `react` and `react-dom` are on 19.1.10, the 19.1 backport for the
  CVE-2026-126187 RSC transport fix; no `react-server-dom-*` package is
  installed, and Next 15.5.29 bundles the patched copy. This is defense in
  depth rather than an exposed path. `next` stays on 15.5.29, the newest 15.5
  patch. The open Dependabot PR 1 is a Next 16 / React 19.3 major migration and
  is not merged without that migration.
  `npm audit` and `npm audit --omit=dev` both report zero vulnerabilities.

## Before release

1. S10 when there is time: a public profile view with only the display columns.
2. Confirm the Google provider and a custom SMTP sender are enabled in the
   Supabase dashboard; the README documents both steps.
3. The Turnstile site key is already in `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the
   secret is valid. Hosted CAPTCHA is already on, so confirm the dashboard holds
   this same secret, then complete one human-solved signup, sign-in, reset and
   magic link. Headless automation cannot pass the challenge, so auth E2E needs
   a human session or the Turnstile test secret.
4. Authentication > Sign In / Providers > Email: set minimum password length to
   **8**, turn on **Prevent use of leaked passwords** (HaveIBeenPwned; Pro plan
   required), and keep **Secure email change** on. Test that a known breached
   password is rejected and that changing an email needs both inbox links.
5. The two audit migrations were applied to the live project on 1 December
   2026: `20261201_rls_index_audit.sql` and
   `20261202_account_erasure_coverage.sql`. The live `shared_plans_read`
   policy, `plan_likes_read` policy, four indexes and `delete_my_account`
   definition were read back after applying. `20261201_revoke_destructive_grants.sql`
   also removed table-wide `TRUNCATE`, `REFERENCES` and `TRIGGER` from `anon`
   and `authenticated`.

The statements left in this document are written to be reviewed and run one at
a time in the Supabase SQL editor. The fixes marked applied above are live in
the project and mirrored in `supabase/migrations/20261129_deployment_hardening.sql`,
`20261130_account_erasure.sql` / `20261130_write_rate_limits.sql`, and the
30 November privacy batch (`20261130_notifications_blocks_moderation.sql`,
`20261130_notifications_insert_lockdown.sql`,
`20261130_photo_mime_hardening.sql`). The auth/export audit
`20261201_rls_index_audit.sql`, `20261202_account_erasure_coverage.sql` and
`20261201_revoke_destructive_grants.sql` were applied to the live project on
1 December 2026 and read back. No manual SQL remains pending for these findings.
