# coci security audit

Audited 28 November 2026 against the live app (`cocicoci.vercel.app`), the
local build, the Supabase project `jieisfwphaiwcdclcrtw`, and the repository.

**Scope:** authentication and sessions, row-level security and grants on every
`public` table, storage bucket policy, security-definer functions, API route
abuse, HTTP headers and CSP, service worker caching, secret handling, and
dependency advisories.

**Method:** read the source in `src/`, read the applied database state through
read-only SQL (`pg_policies`, `pg_class.relacl`, `pg_attribute.attacl`,
`pg_proc`), ran `npm audit --omit=dev`, and probed the sign-in flow end to end.
No penetration test against third parties was performed, and no destructive
statement was run.

## Summary

| # | Finding | Severity | Status |
|---|---------|----------|--------|
| S1 | AI routes are open to anyone with the URL | High | Fixed 29 Nov 2026 |
| S2 | Public photo bucket has no size or MIME limit | High | Fixed 29 Nov 2026 |
| S3 | Any signed-in cook can insert a notification for anyone, with a spoofed actor | Medium | Fixed 29 Nov 2026 |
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

The controls that hold up are listed under "What is already solid". The audit
found no privilege-escalation path: `profiles.role`, `xp`, `plan_count` and
`badges` are not writable by `authenticated`, and `shared_plans` only grants
column writes on `title`, `visibility`, `photo_url` and `tags`, so like and
view counts cannot be set by hand.

## Applied on 29 November 2026

The fixes below went in, each read back after the fact:

- `storage.buckets.coci-photos` now carries `file_size_limit = 8388608` and an
  `allowed_mime_types` allowlist of JPEG, PNG, WebP and GIF. (S2)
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
- `public/sw.js` is now `coci-v3`: only the five public routes (`/`,
  `/community`, `/help`, `/login`, `/offline`) are cached at all, responses
  marked `private` or `no-store` are skipped, and `signOut()` posts
  `coci:clear-cache` so the next cook on a shared phone starts clean. (S8)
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

Still open: S10.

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
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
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

**Fixed 29 November 2026.** The cache moved to `coci-v3` and navigations are
cached only for an explicit allowlist (`/`, `/community`, `/help`, `/login`,
`/offline`), so profile, kitchen, recipes, pantry, friends, settings and the
bell are network-only by construction rather than by header. Responses marked
`private` or `no-store` are skipped too, and `signOut()` posts
`coci:clear-cache` to the worker, which deletes every cache. Old caches are
dropped on activate. `tests/e2e/security.spec.ts` keeps the allowlist honest.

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

- **RLS everywhere.** All 14 `public` tables have `rowsecurity = true`.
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
  the two Supabase public values use the `NEXT_PUBLIC_` prefix.
- **No HTML injection sinks.** The only `dangerouslySetInnerHTML` is the static
  theme bootstrap in `layout.tsx`; model output is rendered as text.
- **Session handling.** Supabase refresh-token rotation is on, and the client
  clears the session on sign-out everywhere.
- **Headers.** `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` and a
  restrictive `Permissions-Policy` are set on every route.

## Before release

1. S10 when there is time: a public profile view with only the display columns.

The statements left in this document are written to be reviewed and run one at
a time in the Supabase SQL editor. The fixes marked applied above are live in
the project and mirrored in `supabase/migrations/20261129_deployment_hardening.sql`
as of 29 November 2026.
