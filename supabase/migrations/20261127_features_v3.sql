-- Feature set 16-30: board tags and views, pantry shelf, grocery tick sync.
-- Safe to re-run: every object is created only when missing.

alter table public.shared_plans
  add column if not exists tags text[] not null default '{}';
alter table public.shared_plans
  add column if not exists view_count integer not null default 0;

drop policy if exists shared_plans_update_own on public.shared_plans;
create policy shared_plans_update_own on public.shared_plans
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Counts a view without letting a browser write arbitrary rows.
create or replace function public.bump_post_view(p_post uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.shared_plans
     set view_count = view_count + 1
   where id = p_post;
$$;

grant execute on function public.bump_post_view(uuid) to anon, authenticated;

create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  quantity text not null default '',
  category text not null default 'other',
  created_at timestamptz not null default now()
);

alter table public.pantry_items enable row level security;

drop policy if exists pantry_items_read_own on public.pantry_items;
create policy pantry_items_read_own on public.pantry_items
  for select using (auth.uid() = user_id);

drop policy if exists pantry_items_insert_own on public.pantry_items;
create policy pantry_items_insert_own on public.pantry_items
  for insert with check (auth.uid() = user_id);

drop policy if exists pantry_items_update_own on public.pantry_items;
create policy pantry_items_update_own on public.pantry_items
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists pantry_items_delete_own on public.pantry_items;
create policy pantry_items_delete_own on public.pantry_items
  for delete using (auth.uid() = user_id);

create index if not exists pantry_items_by_user
  on public.pantry_items (user_id, created_at desc);

create table if not exists public.grocery_checks (
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  item_name text not null,
  checked boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, plan_id, item_name)
);

alter table public.grocery_checks enable row level security;

drop policy if exists grocery_checks_read_own on public.grocery_checks;
create policy grocery_checks_read_own on public.grocery_checks
  for select using (auth.uid() = user_id);

drop policy if exists grocery_checks_write_own on public.grocery_checks;
create policy grocery_checks_write_own on public.grocery_checks
  for insert with check (auth.uid() = user_id);

drop policy if exists grocery_checks_update_own on public.grocery_checks;
create policy grocery_checks_update_own on public.grocery_checks
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists grocery_checks_delete_own on public.grocery_checks;
create policy grocery_checks_delete_own on public.grocery_checks
  for delete using (auth.uid() = user_id);
