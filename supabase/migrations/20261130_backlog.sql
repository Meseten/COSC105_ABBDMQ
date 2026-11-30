-- coci backlog 20261130: push, comment likes, collections, budget actuals,
-- group-board collaborators, report auto-hide, and a shared rate-limit table.
-- Every table is RLS-first; nothing here opens a public write path.

-- 1. Web push subscriptions ------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;

drop policy if exists "push_read_own" on public.push_subscriptions;
create policy "push_read_own" on public.push_subscriptions
  for select using (auth.uid() = user_id);
drop policy if exists "push_insert_own" on public.push_subscriptions;
create policy "push_insert_own" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);
drop policy if exists "push_update_own" on public.push_subscriptions;
create policy "push_update_own" on public.push_subscriptions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "push_delete_own" on public.push_subscriptions;
create policy "push_delete_own" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

create index if not exists push_by_user on public.push_subscriptions (user_id);

-- 2. Comment likes ---------------------------------------------------------
alter table public.post_comments
  add column if not exists like_count integer not null default 0;

create table if not exists public.comment_likes (
  comment_id uuid not null references public.post_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.comment_likes enable row level security;

drop policy if exists "comment_likes_read" on public.comment_likes;
create policy "comment_likes_read" on public.comment_likes
  for select using (true);
drop policy if exists "comment_likes_insert_own" on public.comment_likes;
create policy "comment_likes_insert_own" on public.comment_likes
  for insert with check (auth.uid() = user_id);
drop policy if exists "comment_likes_delete_own" on public.comment_likes;
create policy "comment_likes_delete_own" on public.comment_likes
  for delete using (auth.uid() = user_id);

create or replace function public.zero_comment_like_count()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.like_count := 0;
  return new;
end;
$$;

drop trigger if exists comment_likes_zero on public.post_comments;
create trigger comment_likes_zero
  before insert on public.post_comments
  for each row execute function public.zero_comment_like_count();

create or replace function public.refresh_comment_like_count()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  cid uuid;
begin
  if tg_op = 'DELETE' then
    cid := old.comment_id;
  else
    cid := new.comment_id;
  end if;
  update public.post_comments
     set like_count = (select count(*) from public.comment_likes where comment_id = cid)
   where id = cid;
  return null;
end;
$$;

drop trigger if exists comment_likes_count on public.comment_likes;
create trigger comment_likes_count
  after insert or delete on public.comment_likes
  for each row execute function public.refresh_comment_like_count();

-- 3. Collections over the want-to-try shelf --------------------------------
create table if not exists public.board_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.board_collections enable row level security;

drop policy if exists "collections_read_own" on public.board_collections;
create policy "collections_read_own" on public.board_collections
  for select using (auth.uid() = user_id);
drop policy if exists "collections_insert_own" on public.board_collections;
create policy "collections_insert_own" on public.board_collections
  for insert with check (auth.uid() = user_id);
drop policy if exists "collections_update_own" on public.board_collections;
create policy "collections_update_own" on public.board_collections
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "collections_delete_own" on public.board_collections;
create policy "collections_delete_own" on public.board_collections
  for delete using (auth.uid() = user_id);

create table if not exists public.board_collection_items (
  collection_id uuid not null references public.board_collections (id) on delete cascade,
  post_id uuid not null references public.shared_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (collection_id, post_id)
);
alter table public.board_collection_items enable row level security;

drop policy if exists "collection_items_read_own" on public.board_collection_items;
create policy "collection_items_read_own" on public.board_collection_items
  for select using (auth.uid() = user_id);
drop policy if exists "collection_items_insert_own" on public.board_collection_items;
create policy "collection_items_insert_own" on public.board_collection_items
  for insert with check (auth.uid() = user_id);
drop policy if exists "collection_items_delete_own" on public.board_collection_items;
create policy "collection_items_delete_own" on public.board_collection_items
  for delete using (auth.uid() = user_id);

-- 4. Budget actuals --------------------------------------------------------
create table if not exists public.grocery_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null default '' check (char_length(label) <= 80),
  amount numeric(10,2) not null check (amount >= 0),
  spent_on date not null default current_date,
  plan_id uuid references public.meal_plans (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.grocery_trips enable row level security;

drop policy if exists "trips_read_own" on public.grocery_trips;
create policy "trips_read_own" on public.grocery_trips
  for select using (auth.uid() = user_id);
drop policy if exists "trips_insert_own" on public.grocery_trips;
create policy "trips_insert_own" on public.grocery_trips
  for insert with check (auth.uid() = user_id);
drop policy if exists "trips_delete_own" on public.grocery_trips;
create policy "trips_delete_own" on public.grocery_trips
  for delete using (auth.uid() = user_id);

create index if not exists trips_by_user on public.grocery_trips (user_id, spent_on desc);

-- 5. Group boards ----------------------------------------------------------
create table if not exists public.plan_collaborators (
  plan_id uuid not null references public.shared_plans (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('editor', 'viewer')),
  note text not null default '' check (char_length(note) <= 500),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
alter table public.plan_collaborators enable row level security;

drop policy if exists "collaborators_read_member" on public.plan_collaborators;
create policy "collaborators_read_member" on public.plan_collaborators
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_plans p
      where p.id = plan_id and p.user_id = auth.uid()
    )
  );
drop policy if exists "collaborators_invite_owner" on public.plan_collaborators;
create policy "collaborators_invite_owner" on public.plan_collaborators
  for insert with check (
    exists (
      select 1 from public.shared_plans p
      where p.id = plan_id and p.user_id = auth.uid()
    )
  );
drop policy if exists "collaborators_remove_owner" on public.plan_collaborators;
create policy "collaborators_remove_owner" on public.plan_collaborators
  for delete using (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_plans p
      where p.id = plan_id and p.user_id = auth.uid()
    )
  );

-- 6. Report auto-hide ------------------------------------------------------
alter table public.shared_plans
  add column if not exists hidden_at timestamptz;

create or replace function public.refresh_post_visibility()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  pid uuid;
  open_count integer;
begin
  if tg_op = 'DELETE' then
    pid := old.post_id;
  else
    pid := new.post_id;
  end if;
  if pid is null then
    return null;
  end if;

  select count(distinct reporter) into open_count
    from public.reports
   where post_id = pid and handled = false;

  update public.shared_plans
     set hidden_at = case when open_count >= 3 then coalesce(hidden_at, now()) else null end
   where id = pid;
  return null;
end;
$$;

drop trigger if exists reports_visibility on public.reports;
create trigger reports_visibility
  after insert or update of handled or delete on public.reports
  for each row execute function public.refresh_post_visibility();

-- 7. Shared rate limiter ---------------------------------------------------
create table if not exists public.rate_limit_claims (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limit_claims enable row level security;
-- No policies: only the service role (server jobs) may touch this table.

create or replace function public.claim_rate_limit(
  p_key text,
  p_window_seconds integer,
  p_cap integer
)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  width integer := greatest(p_window_seconds, 1);
  bucket timestamptz := to_timestamp(floor(extract(epoch from now()) / width) * width);
  r public.rate_limit_claims;
begin
  insert into public.rate_limit_claims (key, window_start, count)
  values (p_key, bucket, 0)
  on conflict (key, window_start) do nothing;

  select * into r from public.rate_limit_claims
   where key = p_key and window_start = bucket
   for update;

  if r.count >= greatest(p_cap, 1) then
    return 'limited';
  end if;

  update public.rate_limit_claims
     set count = r.count + 1
   where key = p_key and window_start = bucket;

  return 'ok';
end;
$$;

revoke all on function public.claim_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_rate_limit(text, integer, integer) to service_role;
