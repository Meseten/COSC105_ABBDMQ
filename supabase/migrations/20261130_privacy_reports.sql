-- Privacy, follow requests and report coverage.
-- Apply after 20261130_backlog.sql.

-- ---------------------------------------------------------------------------
-- 1. Follows: private kitchens need a request, not an instant row.
-- ---------------------------------------------------------------------------
-- The live project already has this table; create-if-missing keeps a fresh
-- local database (and the migration order) honest.
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

alter table public.follows enable row level security;

drop policy if exists follows_read on public.follows;
create policy follows_read on public.follows for select using (true);
drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows for insert to authenticated
  with check (auth.uid() = follower_id);
drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows for delete using (auth.uid() = follower_id);
grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;

-- The restrictive policy ANDs with the permissive insert policy above: a
-- client cannot bypass a private kitchen by writing directly to follows.
drop policy if exists follows_private_gate on public.follows;
create policy follows_private_gate on public.follows as restrictive
  for insert to authenticated
  with check (
    not exists (
      select 1 from public.profiles p
      where p.id = following_id and p.is_private
    )
  );

create table if not exists public.follow_requests (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references public.profiles(id) on delete cascade,
  target uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (requester, target),
  check (requester <> target)
);

create index if not exists follow_requests_incoming_idx
  on public.follow_requests (target, status, created_at desc);
create index if not exists follow_requests_outgoing_idx
  on public.follow_requests (requester, status, created_at desc);

alter table public.follow_requests enable row level security;

drop policy if exists follow_requests_read on public.follow_requests;
create policy follow_requests_read on public.follow_requests for select
  to authenticated
  using (auth.uid() in (requester, target) or public.is_moderator());

drop policy if exists follow_requests_insert_own on public.follow_requests;
create policy follow_requests_insert_own on public.follow_requests for insert
  to authenticated
  with check (auth.uid() = requester and status = 'pending');

drop policy if exists follow_requests_update_target on public.follow_requests;
create policy follow_requests_update_target on public.follow_requests for update
  to authenticated
  using (auth.uid() = target)
  with check (auth.uid() = target);

drop policy if exists follow_requests_delete_own on public.follow_requests;
create policy follow_requests_delete_own on public.follow_requests for delete
  to authenticated
  using (auth.uid() in (requester, target));

grant select, insert, update, delete on public.follow_requests to authenticated;

-- Accepting is a definer function so the follows insert is trusted and the
-- requester gets one bell ping atomically.
create or replace function public.accept_follow_request(p_request uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  r public.follow_requests;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select * into r
    from public.follow_requests
   where id = p_request and target = auth.uid() and status = 'pending'
   for update;
  if not found then
    raise exception 'follow request not found';
  end if;

  update public.follow_requests
     set status = 'accepted', responded_at = now()
   where id = r.id;

  insert into public.follows (follower_id, following_id)
  values (r.requester, r.target)
  on conflict do nothing;

  if coalesce(
    (select notif_follows from public.profiles where id = r.requester),
    true
  ) then
    insert into public.notifications (user_id, actor_id, kind)
    values (r.requester, r.target, 'follow_accept');
  end if;
end $$;

create or replace function public.decline_follow_request(p_request uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.follow_requests
     set status = 'declined', responded_at = now()
   where id = p_request and target = auth.uid() and status = 'pending';
  if not found then
    raise exception 'follow request not found';
  end if;
end $$;

grant execute on function public.accept_follow_request(uuid) to authenticated;
grant execute on function public.decline_follow_request(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Notifications understand follow requests and accepted requests.
-- ---------------------------------------------------------------------------
do $$
declare
  c text;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.notifications'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.notifications drop constraint %I', c);
  end loop;
end $$;

alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('follow', 'like', 'comment', 'save', 'follow_request', 'follow_accept'));

-- ---------------------------------------------------------------------------
-- 3. Reports can target a cook or a chat line, and keep attribution.
-- ---------------------------------------------------------------------------
alter table public.reports
  add column if not exists target_user_id uuid
    references public.profiles(id) on delete cascade,
  add column if not exists chat_message_id bigint
    references public.chat_messages(id) on delete cascade,
  add column if not exists handled_by uuid
    references public.profiles(id) on delete set null,
  add column if not exists handled_at timestamptz;

alter table public.reports drop constraint if exists reports_one_target;
alter table public.reports
  add constraint reports_one_target check (
    (
      (post_id is not null)::int
      + (comment_id is not null)::int
      + (target_user_id is not null)::int
      + (chat_message_id is not null)::int
    ) = 1
  );

-- A cook cannot file the same open report twice. Partial indexes are used
-- because Postgres primary/unique constraints treat NULLs as distinct.
drop policy if exists reports_flood_guard on public.reports;
create unique index if not exists reports_one_open_post
  on public.reports (reporter, post_id)
  where post_id is not null and handled = false;
create unique index if not exists reports_one_open_comment
  on public.reports (reporter, comment_id)
  where comment_id is not null and handled = false;
create unique index if not exists reports_one_open_user
  on public.reports (reporter, target_user_id)
  where target_user_id is not null and handled = false;
create unique index if not exists reports_one_open_chat
  on public.reports (reporter, chat_message_id)
  where chat_message_id is not null and handled = false;

-- Per-account daily cap across every report target, enforced in Postgres even
-- for a direct PostgREST insert.
create or replace function public.enforce_report_daily_cap()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  recent integer;
begin
  select count(*) into recent
    from public.reports
   where reporter = new.reporter
     and created_at > now() - interval '24 hours';
  if recent >= 20 then
    raise exception 'report daily limit reached';
  end if;
  return new;
end $$;

drop trigger if exists reports_daily_cap on public.reports;
create trigger reports_daily_cap
  before insert on public.reports
  for each row execute function public.enforce_report_daily_cap();

create index if not exists reports_handled_idx
  on public.reports (created_at desc) where handled = true;
