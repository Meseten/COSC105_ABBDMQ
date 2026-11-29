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

**What is inside**

- Plan drafting (breakfast / lunch / dinner per day), shopping-list checkboxes,
  peso totals, copy-back to the pantry, and per-plan print styles.
- Branded mark: an open pantry cabinet with a smiling jar (renders as favicon
  and header glyph; regenerate with `node scripts/make-icons.mjs`).
- **Chef Pan**, the on-call cooking assistant answering questions by chat.
- Accounts by email and password, magic link, password reset and a Google
  button, all through Supabase Auth. Profiles carry XP, levels, daily streaks
  and badges; XP is granted at most once per day, computed server-side.
- Community board: share plans, browse, search, like (like counts kept honest
  by database triggers), delete your own posts; moderation by
  `member / moderator / admin` roles enforced with row-level security
  (promote via SQL on `profiles.role`).
- Leaderboard of top cooks by XP, follow graph, saved boards, notifications.
- Realtime community chat with optimistic sends.
- Pantry shelf with quantities, grocery ticks and recipes of your own.
- Light/dark theme with toasts and app-style motion.
- Security headers (nosniff, frame-deny, referrer, permissions policy), rate
  limiting and input caps on AI routes, robots.txt and sitemap, a global error
  boundary, full Terms of Service and Privacy Policy (RA 10173-aligned).
- Full security audit in [`SECURITY.md`](SECURITY.md): RLS and grants verified
  against the live database, findings ranked with remediation SQL. Next up:
  [`ROADMAP.md`](ROADMAP.md).
- Dependency audit is clean: `npm audit` and `npm audit --omit=dev` both report
  0 vulnerabilities on Next 15.5.29. Next's nested `postcss` stays pinned to the
  patched line (`^8.5.18`) via `overrides` in `package.json`; review the pin
  when Next is upgraded.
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
| Tests | Playwright end to end suite in `tests/e2e` |
| Hosting | Vercel (single project, frontend + serverless API routes) |

The Gemini REST integration follows the official quickstart and structured
output docs: https://ai.google.dev/gemini-api/docs/get-started

## Run it locally

Requirements: Node 20 or newer (the Playwright suite refuses Node 18) and npm.

```bash
npm install
cp .env.example .env.local   # then fill in real values (see below)
npm run dev                  # http://localhost:3000
```

- `GEMINI_API_KEY`: from https://aistudio.google.com/apikey (required).
- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`: from your
  Supabase project's Settings > API (optional; without them the shelf works
  on-device only and cloud sync is skipped).
- `NEXT_PUBLIC_SITE_URL`: the deployed origin, used for metadata and sign-in
  redirects (optional locally).

**Do not commit `.env.local`.** It is git-ignored already. Only `.env.example`
(the names, never values) goes in the repo.

## Supabase setup (once)

1. Create (or reuse) a Supabase project.
2. Run every file in `supabase/migrations/` in order, `0001` through
   `20261127_features_v3.sql`, in the SQL editor. They create the tables,
   policies, grants and definer functions the app expects.
3. Authentication > Providers: enable Email. Anonymous sign-ins are not used by
   this build.
4. Authentication > URL Configuration: set Site URL to your deployed origin and
   add the local and deployed `/auth/callback` and `/reset-password` URLs to the
   redirect allow list.
5. To turn on Google, add the Google client id and secret under Providers >
   Google, and register `https://<project-ref>.supabase.co/auth/v1/callback`
   as an authorised redirect URI in Google Cloud. `/login` preflights
   `/auth/v1/settings` and explains a disabled provider instead of sending the
   browser to raw JSON.
6. Copy the project URL and anon key into `.env.local`.

Row-level security keeps every plan visible and writable only by the session
that created it. On a fresh project, also cap the photo bucket: 8 MB and only
JPEG, PNG, WebP and GIF. The statement is in `SECURITY.md` under S2.

## Deploy on Vercel

1. Push the repo to GitHub (no secrets anywhere).
2. Vercel > New Project > import the repo.
3. Framework preset: Next.js. Add the same environment variables in the
   project's Environment Variables (Vercel encrypts them).
4. Deploy. Vercel serves HTTPS by default, meeting the hosting requirement.
5. Add the deployment origin to Supabase's Site URL and redirect allow list, or
   the Google round trip lands on the wrong host.

## Production commands

```bash
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint
npx tsc --noEmit
npx playwright test   # needs the dev server on 127.0.0.1:37999
```

The Playwright config reuses a running server on port 37999. Start one with
`npx next dev -p 37999` if nothing is listening.

## Repository guide

```
src/app                 pages: home (planner), /saved (shelf), /community,
                        /community/chat, /assistant, /pantry, /groceries,
                        /recipes, /search, /notifications, /profile,
                        /settings, /login, /terms, /privacy
src/app/api             plan + assistant endpoints (server-only Gemini key)
src/components          app bar, phone tab bar, form, plan view, brand mark
src/lib                 Gemini engine, plan validation/storage, auth, Supabase
supabase/migrations     SQL schema with RLS policies and RBAC
tests/e2e               Playwright specs: sign-in, likes, board, pantry, avatar, widths
scripts/make-icons.mjs  regenerates favicon + header icons from one SVG
DESIGN.md               design direction, tokens and the app shell rules
PRD.md                  full product requirements document
QUALITY.md              ISO/IEC 25010 coverage with evidence
SECURITY.md             November 2026 security audit and remediation SQL
ROADMAP.md              prioritised feature backlog
PLAN.md                 features 16 onward with their checks
```
