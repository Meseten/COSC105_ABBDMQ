# coci, ISO/IEC 25010 quality note (v1.1, November 2026)

Evaluated against the eight product-quality characteristics of
ISO/IEC 25010:2023. Practical limits are stated honestly — no web app scores a
perfect ceiling on every sub-characteristic; each row below names the control
that exists and the residual risk.

## 1. Functional suitability

| Sub-characteristic | Evidence |
|---|---|
| Functional completeness | Pantry-based plan drafting (servings, days, diet, cuisine, budget), shopping list, per-plan print layout, shelf with device + cloud copies, copy-back, community share/search/like, XP + levels + daily streak + badges, top-cooks leaderboard, community chat, Chef Pan assistant, moderation, terms/privacy/legal contact. |
| Functional correctness | Plan output validated against a strict JSON schema server-side (`src/lib/schema.ts`); like counts and daily XP granted exactly once by SQL functions/triggers, not UI counters; leaderboard and profile stats read from server (security-definer) functions. |
| Appropriateness | Every user-visible surface maps to a stated COSC 105 goal (planning, finance, community). No dead UI: install/manifest/offline shells were removed when the team decided web-only. |

## 2. Performance efficiency

Measured locally (production build, dev-server model calls add network time):

- Page weight: first-load JS shared by all routes ≈ 103 kB; heaviest route ≈ 185 kB.
- Static generation: marketing/legal/login/community shells are prerendered; only personalized pages render dynamically.
- AI latency: plan generation 3.5–4.3 s end-to-end via `gemini-3.5-flash-lite` (low thinking), chat 2.2 s; a model-failover chain prevents the 404/timeout stalls seen earlier (single-digit-second worst case with retries across three lanes).
- Rate limiting + input caps on both AI routes bound worst-case cost and latency under abuse.

Residual: serverless cold start on Vercel (~200–500 ms) is inherent to the platform.

## 3. Compatibility

- Browsers: modern evergreen set; layout uses Tailwind v4 + print styles for plan export-to-PDF.
- Responsive: form, board, chat and shelf tested at 360 px+ widths; touch targets ≥ 40 px.
- No native dependencies; deployable anywhere Node/Next runs (dev here: Node 18.19, hosted target: Vercel).

## 4. Usability

- Semantics and accessibility: labelled inputs, `aria` roles on tabs/menus, focus states, keyboard-operable menus, form `autoComplete` hints.
- Language follows user wording (Chef Pan, no internal jargon).
- Errors are plain-language and actionable ("Reconnect to make a new plan…").
- Terms + privacy in human prose, contactable DPO by email.

Residual: no formal a11y audit with assistive-tech users yet; recommended before release to the public board.

## 5. Reliability

- Failure handling: AI routes fail over across a model chain (404-retired → next lane; 503-overloaded → next lane) and return controlled messages rather than crashes.
- Data integrity: RLS everywhere; writes only via server functions; optimistic chat sends reconcile against server truth; device shelf is a fallback copy, never the source.
- Availability: stateless frontend on Vercel + managed Supabase Postgres with daily backups; no app-owned degradable state.
- Recovery: global error boundary with retry; expired sessions route to sign-in rather than dead ends.

## 6. Security (verified October 2026)

- `npm audit` and `npm audit --omit=dev`: **0 vulnerabilities** on Next 15.5.29 (moderate+high found earlier: Next↔postcss path traversal GHSAs; fixed via `overrides` pinning Next's nested postcss to `^8.5.18`, since the vendor fix ships in Next 16 which is a breaking upgrade).
- Headers on every route: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (battery, camera, geolocation, microphone off), and an enforced nonce-based `Content-Security-Policy` from `src/middleware.ts` with the Supabase photo and realtime origins.
- Secret handling: Gemini key env-only, referenced exclusively in `src/lib/gemini.ts` + API routes (server runtime); `.env.local` git-ignored; `NEXT_PUBLIC_*` prefix reserved for the two public Supabase variables. No key material in the repo or logs.
- OWASP input checks: schema validation on both AI routes (422 + 400 paths), payload-size and field-count caps, a verified Supabase token plus a per-account daily cap on both routes, prompt-injection containment (LLM output rendered as escaped text only — no `innerHTML`, no `dangerouslySetInnerHTML`, no `eval`).
- Access control: Supabase RLS on every table; row write/update/delete gated to `auth.uid()`; community moderation via `is_moderator()`/`is_admin()` security-definer SQL functions; profile role never derived from client claims.
- Sessions: Supabase Auth issues httpOnly session tokens (refresh token rotation on by default); client timeout on refresh prevents stuck sessions; anonymous sessions upgrade cleanly at signup.
- Residual: no WAF; AI quota is counted per account in Postgres (`ai_calls`), so it survives instances and regions.
- November 2026 audit (`SECURITY.md`): RLS on all 14 tables, no privilege escalation, counters server-owned, definer functions pinned. Fixed: photo bucket limits (S2), spoofable notification inserts (S3), anonymous view-counter calls (S4), missing `plan_likes` SELECT policy (S5), the Next.js advisory (S9, now on 15.5.29 with a clean `npm audit`), unauthenticated AI routes (S1: verified bearer token plus a per-account daily quota), anonymous feedback writes (S6: authenticated-only insert policy), service worker caching of signed-in pages (S8: `private`/`no-store` responses skipped, cache cleared on sign-out), and the unbounded IP rate maps (S12: removed). Also fixed: comment rows pinned to `body` by column grant (S11), short `upstream` codes in place of provider text (S13), and the CSP (S7: enforced per-document nonce policy with the real Supabase https/wss origins; `'unsafe-eval'` dev-only; `style-src` keeps `'unsafe-inline'` for React inline styles, at the cost of dynamic rendering). Still open: public profile rows (S10).

## 7. Maintainability

- Modularity: pages → components → lib/engine split; no cross-import cycles; server-only markers on the Gemini client.
- Type safety: `tsc --noEmit` clean (0 errors); strict mode.
- Tests: a Playwright suite in `tests/e2e` covers the community flow, the signed-in write path (pantry row, grocery tick, owner post edit), avatar upload and removal, widths at 375 and 768, email/password sign-in, the desktop rail gutter and centered column, the comares lists (follow, unfollow, guest gate), the kitchen talk room (composer above the tab bar, own bubble, delete), the enforced nonce CSP and the signed-out 401s on both AI routes. Run `npx playwright test` against a dev server on 127.0.0.1:37999 before a release. It is not wired to CI.
- Migrations: versioned SQL files `0001` through `20261127_features_v3.sql` mirror applied DB state; destructive changes documented inline.
- Config: no build-time wizardry; plain `next build`.

## 8. Portability

- No OS-specific code; runs on any Node 18.17+ host and Vercel/Netlify/Docker via standard `next build`.
- Environment configuration is limited to three variables (all documented in README + `.env.example`).
- No vendor lock in app logic: Gemini access is one module (`src/lib/gemini.ts`), Supabase one module (`src/lib/db.ts`), swappable behind their interfaces.

## Known ceilings (stated, not hidden)

1. Offline is read-only: the service worker caches only five public routes (`/`, `/community`, `/help`, `/login`, `/offline`), so signed-in screens are network-only, and signing out clears the cache.
2. AI rate limiting is per account in Postgres; a distributed limiter for other endpoints is not in place because no other endpoint spends a shared key.
3. No CI pipeline yet. Add lint + `tsc` + build + `npm audit` (fail on high) plus the Playwright suite before the first public release.
4. Score reporting here is self-assessed against the 25010 model, not by an accredited lab; controls named above are the evidence trail.
