-- Server-owned notifications, blocked cooks and chat moderation.
-- Apply after 20261130_search_recipes_onboarding.sql.

-- ---------------------------------------------------------------------------
-- 1. Notifications are written by triggers only, never by the browser.
-- ---------------------------------------------------------------------------
drop policy if exists notifications_insert_any on public.notifications;
drop policy if exists notifications_insert_own_actor on public.notifications;
revoke insert on public.notifications from anon, authenticated;
revoke update on public.notifications from anon, authenticated;
grant update (is_read) on public.notifications to authenticated;

create or replace function public.notification_enabled(p_user uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    case p_kind
      when 'like' then notif_likes
      when 'comment' then notif_comments
      when 'save' then notif_saves
      else notif_follows
    end,
    true
  )
  from public.profiles
  where id = p_user;
$$;
revoke all on function public.notification_enabled(uuid, text) from public, anon, authenticated;

-- Older client-written rows may repeat; keep the newest before adding the
-- unique guards.
delete from public.notifications a
 using public.notifications b
 where a.kind = 'like' and b.kind = 'like'
   and a.user_id = b.user_id and a.actor_id = b.actor_id
   and a.post_id = b.post_id and a.ctid < b.ctid;
delete from public.notifications a
 using public.notifications b
 where a.kind = 'follow' and b.kind = 'follow'
   and a.user_id = b.user_id and a.actor_id = b.actor_id
   and a.ctid < b.ctid;

create unique index if not exists notifications_one_like
  on public.notifications (user_id, actor_id, post_id)
  where kind = 'like' and post_id is not null;
create unique index if not exists notifications_one_follow
  on public.notifications (user_id, actor_id)
  where kind = 'follow';

create or replace function public.notify_plan_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n
     using public.shared_plans p
     where p.id = old.plan_id
       and n.user_id = p.user_id
       and n.actor_id = old.user_id
       and n.kind = 'like'
       and n.post_id = old.plan_id;
    return old;
  end if;

  select user_id into owner from public.shared_plans where id = new.plan_id;
  if owner is null or owner = new.user_id then
    return new;
  end if;
  if not coalesce(public.notification_enabled(owner, 'like'), true) then
    return new;
  end if;
  if exists (
    select 1 from public.notifications
    where user_id = owner and actor_id = new.user_id
      and kind = 'like' and post_id = new.plan_id
  ) then
    return new;
  end if;

  insert into public.notifications (user_id, actor_id, kind, post_id)
  values (owner, new.user_id, 'like', new.plan_id);
  return new;
end $$;

drop trigger if exists plan_likes_notify on public.plan_likes;
create trigger plan_likes_notify
  after insert or delete on public.plan_likes
  for each row execute function public.notify_plan_like();

create or replace function public.notify_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications
     where user_id = old.following_id
       and actor_id = old.follower_id
       and kind = 'follow';
    return old;
  end if;

  if not coalesce(public.notification_enabled(new.following_id, 'follow'), true) then
    return new;
  end if;
  if exists (
    select 1 from public.notifications
    where user_id = new.following_id
      and actor_id = new.follower_id
      and kind = 'follow'
  ) then
    return new;
  end if;

  insert into public.notifications (user_id, actor_id, kind)
  values (new.following_id, new.follower_id, 'follow');
  return new;
end $$;

drop trigger if exists follows_notify on public.follows;
create trigger follows_notify
  after insert or delete on public.follows
  for each row execute function public.notify_follow();

create or replace function public.notify_follow_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications
     where user_id = old.target
       and actor_id = old.requester
       and kind = 'follow_request';
    return old;
  end if;

  if tg_op = 'UPDATE' and new.status <> 'pending' then
    delete from public.notifications
     where user_id = new.target
       and actor_id = new.requester
       and kind = 'follow_request';
    return new;
  end if;

  if tg_op = 'INSERT' and new.status = 'pending'
     and coalesce(public.notification_enabled(new.target, 'follow'), true) then
    insert into public.notifications (user_id, actor_id, kind)
    select new.target, new.requester, 'follow_request'
    where not exists (
      select 1 from public.notifications
      where user_id = new.target
        and actor_id = new.requester
        and kind = 'follow_request'
    );
  end if;
  return new;
end $$;

drop trigger if exists follow_requests_notify on public.follow_requests;
create trigger follow_requests_notify
  after insert or delete or update of status on public.follow_requests
  for each row execute function public.notify_follow_request();

create or replace function public.insert_comment_notification(
  p_target uuid,
  p_actor uuid,
  p_post uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_target is null or p_actor is null or p_target = p_actor then
    return;
  end if;
  if not coalesce(public.notification_enabled(p_target, 'comment'), true) then
    return;
  end if;
  -- One chika bell per cook and board per hour; a thread does not machine-gun
  -- the owner while still keeping a fresh bell for later conversations.
  if exists (
    select 1 from public.notifications
    where user_id = p_target
      and actor_id = p_actor
      and kind = 'comment'
      and post_id = p_post
      and created_at > now() - interval '1 hour'
  ) then
    return;
  end if;
  insert into public.notifications (user_id, actor_id, kind, post_id)
  values (p_target, p_actor, 'comment', p_post);
end $$;
revoke all on function public.insert_comment_notification(uuid, uuid, uuid)
  from public, anon, authenticated;

create or replace function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  parent_author uuid;
  handle text;
  mentioned uuid;
begin
  select user_id into owner from public.shared_plans where id = new.post_id;
  perform public.insert_comment_notification(owner, new.user_id, new.post_id);

  if new.parent_comment_id is not null then
    select user_id into parent_author
      from public.post_comments where id = new.parent_comment_id;
    perform public.insert_comment_notification(parent_author, new.user_id, new.post_id);
  end if;

  for handle in
    select distinct lower(m[1])
      from regexp_matches(coalesce(new.body, ''), '@([a-z0-9][a-z0-9_-]{1,30})', 'gi') as m
  loop
    select id into mentioned
      from public.profiles
     where lower(display_name) = handle
     limit 1;
    perform public.insert_comment_notification(mentioned, new.user_id, new.post_id);
  end loop;

  return new;
end $$;

drop trigger if exists post_comments_notify on public.post_comments;
create trigger post_comments_notify
  after insert on public.post_comments
  for each row execute function public.notify_comment();

create or replace function public.notify_board_save()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  select user_id into owner from public.shared_plans where id = new.post_id;
  if owner is null or owner = new.user_id then
    return new;
  end if;
  if not coalesce(public.notification_enabled(owner, 'save'), true) then
    return new;
  end if;
  insert into public.notifications (user_id, actor_id, kind, post_id)
  select owner, new.user_id, 'save', new.post_id
  where not exists (
    select 1 from public.notifications
    where user_id = owner
      and actor_id = new.user_id
      and kind = 'save'
      and post_id = new.post_id
  );
  return new;
end $$;

drop trigger if exists board_saves_notify on public.board_saves;
create trigger board_saves_notify
  after insert on public.board_saves
  for each row execute function public.notify_board_save();

-- ---------------------------------------------------------------------------
-- 2. Blocked cooks. The blocker owns the rows; both sides lose follows and
--    pending requests so a block is a real cut, not just a feed filter.
-- ---------------------------------------------------------------------------
create table if not exists public.blocked_users (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocked_users enable row level security;

drop policy if exists blocked_users_read_own on public.blocked_users;
create policy blocked_users_read_own on public.blocked_users
  for select using (auth.uid() = blocker_id);
drop policy if exists blocked_users_insert_own on public.blocked_users;
create policy blocked_users_insert_own on public.blocked_users
  for insert to authenticated with check (auth.uid() = blocker_id);
drop policy if exists blocked_users_delete_own on public.blocked_users;
create policy blocked_users_delete_own on public.blocked_users
  for delete using (auth.uid() = blocker_id);

grant select, insert, delete on public.blocked_users to authenticated;
create index if not exists blocked_users_by_blocker
  on public.blocked_users (blocker_id, created_at desc);

create or replace function public.cleanup_after_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and following_id = new.blocked_id)
      or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.follow_requests
   where (requester = new.blocker_id and target = new.blocked_id)
      or (requester = new.blocked_id and target = new.blocker_id);
  delete from public.notifications
   where (user_id = new.blocker_id and actor_id = new.blocked_id)
      or (user_id = new.blocked_id and actor_id = new.blocker_id);
  return new;
end $$;

drop trigger if exists blocked_users_cleanup on public.blocked_users;
create trigger blocked_users_cleanup
  after insert on public.blocked_users
  for each row execute function public.cleanup_after_block();

-- ---------------------------------------------------------------------------
-- 3. Moderators can remove a chat line after a report.
-- ---------------------------------------------------------------------------
drop policy if exists chat_delete_moderator on public.chat_messages;
create policy chat_delete_moderator on public.chat_messages
  for delete using (public.is_moderator());
