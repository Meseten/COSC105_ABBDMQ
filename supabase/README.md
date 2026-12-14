# Supabase migrations

The app expects every file in `supabase/migrations/` to have been applied to
the project in `NEXT_PUBLIC_SUPABASE_URL`. There is no automatic migration
runner in the app; the live project is kept in step manually from the SQL
editor, or with the Supabase CLI.

## Order

Run the files in this order. They are additive; a later file assumes the
earlier ones exist.

| # | File | What it adds |
|---|---|---|
| 1 | `0001_meal_plans.sql` | meal plans and the first RLS policies |
| 2 | `0002_accounts_social.sql` | profiles, follows, shared plans, likes, comments, notifications |
| 3 | `0003_realtime.sql` | realtime publication for community chat |
| 4 | `0004_register_profile_and_xp.sql` | profile creation, XP and level functions |
| 5 | `0005_badges_anon_chat.sql` | badges and anonymous chat handling |
| 6 | `0006_rbac_moderation.sql` | moderator/admin roles and report handling |
| 7 | `0007_kitchen_features.sql` | pantry, personal recipes, grocery checks |
| 8 | `0008_recipes_feedback.sql` | recipe fields and the feedback inbox |
| 9 | `20261102_social_v2.sql` | saved boards and the second social pass |
| 10 | `20261103_chika_v3.sql` | chat schema v3 |
| 11 | `20261103_chika_v4.sql` | chat schema v4 |
| 12 | `20261127_features_v3.sql` | kitchen and community feature pass |
| 13 | `20261129_comment_grants.sql` | comment column grants (S11) |
| 14 | `20261129_deployment_hardening.sql` | AI quota, feedback auth, view throttle (S1/S4/S6) |
| 15 | `20261130_backlog.sql` | push subscriptions, comment likes, collections, trips, collaborators, hidden posts |
| 16 | `20261130_account_erasure.sql` | explicit RA 10173 erasure across every user-owned table |
| 17 | `20261130_write_rate_limits.sql` | 24-hour caps on posts, comments and likes |
| 18 | `20261130_realtime_notifications.sql` | adds `notifications` to the realtime publication |
| 19 | `20261130_privacy_reports.sql` | private follow requests, cook/chat reports, report dedupe/cap/attribution |
| 20 | `20261130_sync_ux.sql` | index for cursor-paginated board comments |
| 21 | `20261130_save_notification_dedupe.sql` | one save bell per saver/post; unsave removes it |
| 22 | `20261130_search_recipes_onboarding.sql` | typo-tolerant ranked search, recipe photos, onboarding marker |
| 23 | `20261130_notifications_blocks_moderation.sql` | server-owned notification triggers, blocked cooks, chat moderator delete |
| 24 | `20261130_notifications_insert_lockdown.sql` | remove the leftover client insert policy; grant only `is_read` updates |
| 25 | `20261130_photo_mime_hardening.sql` | drop GIF from the public photo bucket MIME allowlist |
| 26 | `20261201_rls_index_audit.sql` | plan-likes read policy, board visibility, follower/report indexes |
| 27 | `20261202_account_erasure_coverage.sql` | explicit block and follow-request deletes in `delete_my_account()` |
| 28 | `20261201_revoke_destructive_grants.sql` | remove `TRUNCATE`, `REFERENCES` and `TRIGGER` from browser roles |
| 29 | `20261202_households.sql` | shared-pantry households, membership policies and create/join/leave functions |
| 30 | `20261203_five_builds.sql` | pantry use-by/leftover columns and group-board note policy |
| 31 | `20261204_household_admin.sql` | household remove/transfer functions and group-board invite bells |
| 32 | `20261205_household_sharing.sql` | household plan reads and shared grocery ticks |
| 33 | `20261206_group_editing.sql` | seated group-board editors may save the shared plan |
| 34 | `20261207_plan_claims.sql` | shopping-line claims for group boards |
| 35 | `20261208_plan_versions.sql` | version column for group-board conflict checks |
| 36 | `20261209_push_webhook.sql` | notifications trigger that calls the push route; secret lives in Vault |

## Manual apply

1. Open the Supabase dashboard for the project and go to **SQL Editor**.
2. Paste one file at a time, oldest first, and run it. Keep the `20261130`,
   `20261201` and `20261202` files in order: the erasure function references
   tables from the backlog file, the audit file assumes the notification
   lockdown exists, and the coverage file replaces that erasure function after
   the block and follow-request tables exist. Run
   `20261201_revoke_destructive_grants.sql` after the coverage file; it only
   changes browser-role privileges and is independent of the table order. Run
   `20261202_households.sql` before `20261203_five_builds.sql`; the later file
   adds pantry columns and a collaborator policy only. Run
   `20261204_household_admin.sql` next; it adds household owner functions and a
   notification trigger for group-board invites. Then run
   `20261205_household_sharing.sql` and `20261206_group_editing.sql`; they add
   household plan reads, shared ticks and the group editor write policy. Run
   `20261207_plan_claims.sql` for the shopping-line claims, then
   `20261208_plan_versions.sql` and `20261209_push_webhook.sql`.

   The push trigger reads `push_webhook_secret` from Supabase Vault. Create that
   secret before the trigger can send anything:
   `select vault.create_secret('<value>', 'push_webhook_secret');` with the same
   value as the Vercel variable `PUSH_WEBHOOK_SECRET`.
3. Read back the objects the file names: for example
   `select proname from pg_proc where proname in ('delete_my_account', 'enforce_write_cap');`
   and `select tgname from pg_trigger where tgname like 'write_cap_%';`.
4. Record the applied filename and date in the pull request or the release note.
   `SECURITY.md` keeps the audit history for security-related changes.

The live project `jieisfwphaiwcdclcrtw` has every file through
`20261209_push_webhook.sql` applied as of 14 December 2026, and each version is
recorded in `supabase_migrations.schema_migrations`. The Vault secret
`push_webhook_secret` exists, and the trigger reached the production route at
`https://cocicoci.vercel.app/api/push/notify` with a 200.

## CLI option

If the project is linked to the Supabase CLI, `supabase db push` applies the
same files. This repository does not commit a `supabase/config.toml`; create
one with `supabase init` on the machine that runs the CLI, and make sure the
linked project is the intended one before pushing. The SQL editor remains the
fallback because it needs no local toolchain.

## Drift check

Before a release, compare the live objects with the files:

```sql
-- tables introduced by the feature passes
select table_name
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by 1;

-- security-definer functions that the app calls
select proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and proname in (
    'claim_ai_call', 'claim_rate_limit', 'delete_my_account',
    'enforce_write_cap', 'share_plan', 'grant_plan_xp', 'bump_post_view',
    'search_boards', 'search_cooks', 'notification_enabled',
    'notify_plan_like', 'notify_comment', 'notify_board_save',
    'cleanup_after_block'
  )
order by 1;

-- notification and block triggers
select tgname
from pg_trigger
where tgname in (
  'plan_likes_notify', 'post_comments_notify', 'follows_notify',
  'follow_requests_notify', 'board_saves_notify', 'blocked_users_cleanup'
)
order by 1;

-- the photo bucket accepts only the types the canvas pipeline produces
select allowed_mime_types from storage.buckets where id = 'coci-photos';

-- audit follow-up: the read policies, query indexes and grant revoke applied on 1 December
select polname from pg_policy
where polrelid = 'public.plan_likes'::regclass and polname = 'plan_likes_read';
select polname from pg_policy
where polrelid = 'public.shared_plans'::regclass and polname = 'shared_plans_read';
select count(*) as browser_role_truncate_grants
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'TRUNCATE')
       or has_table_privilege('authenticated', c.oid, 'TRUNCATE'));
select indexname from pg_indexes
where schemaname = 'public'
  and indexname in (
    'notifications_inbox_idx', 'post_comments_post_idx',
    'follows_following_created_idx', 'follows_follower_created_idx',
    'reports_handled_created_idx'
  )
order by 1;
```

If a table or function is missing, apply the file that introduces it before
deploying the app build that calls it.
