-- 20261201 RLS/index audit.
--
-- The client reads plan_likes to paint filled hearts, but the original
-- migrations only created INSERT and DELETE policies. The live project had the
-- SELECT policy applied by hand; this file records it so a fresh database
-- matches the app. The grants are repeated because a fresh Supabase project's
-- default table grants vary by project age.

-- These two columns are part of the live board/profile schema but were applied
-- outside the migration history. Keep the visibility policy below reproducible.
alter table public.shared_plans
  add column if not exists visibility text not null default 'public';
alter table public.profiles
  add column if not exists is_private boolean not null default false;

drop policy if exists plan_likes_read on public.plan_likes;
create policy plan_likes_read on public.plan_likes
  for select to authenticated
  using (auth.uid() = user_id);

grant select on public.plan_likes to authenticated;
create index if not exists plan_likes_user_idx
  on public.plan_likes (user_id, plan_id);

-- The export and bell both read this table; INSERT/UPDATE stay revoked.
grant select on public.notifications to authenticated;

-- A board marked "buddies" was readable by every visitor because the original
-- SELECT policy was `using (true)`. Mirror the comment visibility rule: the
-- owner and moderators always see it; everyone else needs a public, non-private
-- cook or a follow. Reported/hidden posts disappear except for those two roles.
drop policy if exists shared_plans_read on public.shared_plans;
create policy shared_plans_read on public.shared_plans
  for select
  using (
    user_id = auth.uid()
    or public.is_moderator()
    or (
      hidden_at is null
      and (
        (
          coalesce(visibility, 'public') = 'public'
          and not exists (
            select 1 from public.profiles p
            where p.id = user_id and p.is_private
          )
        )
        or exists (
          select 1 from public.follows f
          where f.follower_id = auth.uid() and f.following_id = user_id
        )
      )
    )
  );

-- Indexes used by the client's inbox, comments, crew lists and moderation
-- queue. notifications_inbox_idx (user_id, is_read, created_at desc) and
-- post_comments_post_idx (post_id, created_at) already cover the first two.
create index if not exists follows_following_created_idx
  on public.follows (following_id, created_at desc);
create index if not exists follows_follower_created_idx
  on public.follows (follower_id, created_at desc);

create index if not exists reports_handled_created_idx
  on public.reports (handled, created_at desc);

-- Notifications are server-owned: INSERT is revoked from anon/authenticated in
-- 20261130_notifications_insert_lockdown.sql. The actor <> receiver check and
-- every trigger guard (owner = actor, target = requester, parent/mention
-- resolution through insert_comment_notification) prevent self-bells.