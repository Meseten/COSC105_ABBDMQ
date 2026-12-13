-- Household mode, first slice: one shared pantry for a small group of cooks.
-- Plans, boards and grocery ticks stay personal in this pass.

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  invite_code text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

alter table public.pantry_items
  add column if not exists household_id uuid references public.households(id) on delete set null;

create index if not exists household_members_user
  on public.household_members (user_id);
create index if not exists pantry_items_by_household
  on public.pantry_items (household_id, created_at desc);

alter table public.households enable row level security;
alter table public.household_members enable row level security;

-- Households: a member sees the row; only the owner changes it.
drop policy if exists households_read_member on public.households;
create policy households_read_member on public.households
  for select using (
    exists (
      select 1 from public.household_members m
      where m.household_id = households.id and m.user_id = auth.uid()
    )
  );

drop policy if exists households_insert_owner on public.households;
create policy households_insert_owner on public.households
  for insert with check (owner_id = auth.uid());

drop policy if exists households_update_owner on public.households;
create policy households_update_owner on public.households
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists households_delete_owner on public.households;
create policy households_delete_owner on public.households
  for delete using (owner_id = auth.uid());

-- Membership: a member sees the roster; a cook may leave; the owner may remove.
drop policy if exists household_members_read on public.household_members;
create policy household_members_read on public.household_members
  for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.household_members me
      where me.household_id = household_members.household_id and me.user_id = auth.uid()
    )
  );

drop policy if exists household_members_leave on public.household_members;
create policy household_members_leave on public.household_members
  for delete using (
    user_id = auth.uid()
    or exists (
      select 1 from public.households h
      where h.id = household_members.household_id and h.owner_id = auth.uid()
    )
  );

-- Pantry: own rows always; shared rows for any member of that household.
drop policy if exists pantry_items_read_own on public.pantry_items;
create policy pantry_items_read_own on public.pantry_items
  for select using (
    user_id = auth.uid()
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = pantry_items.household_id and m.user_id = auth.uid()
      )
    )
  );

drop policy if exists pantry_items_insert_own on public.pantry_items;
create policy pantry_items_insert_own on public.pantry_items
  for insert with check (
    user_id = auth.uid()
    and (
      household_id is null
      or exists (
        select 1 from public.household_members m
        where m.household_id = pantry_items.household_id and m.user_id = auth.uid()
      )
    )
  );

drop policy if exists pantry_items_update_own on public.pantry_items;
create policy pantry_items_update_own on public.pantry_items
  for update using (
    user_id = auth.uid()
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = pantry_items.household_id and m.user_id = auth.uid()
      )
    )
  ) with check (
    household_id is null
    or exists (
      select 1 from public.household_members m
      where m.household_id = pantry_items.household_id and m.user_id = auth.uid()
    )
  );

drop policy if exists pantry_items_delete_own on public.pantry_items;
create policy pantry_items_delete_own on public.pantry_items
  for delete using (
    user_id = auth.uid()
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = pantry_items.household_id and m.user_id = auth.uid()
      )
    )
  );

-- Creating and joining go through definer functions so a cook never needs a
-- direct insert grant on the roster or a way to guess another household id.
create or replace function public.create_household(p_name text)
returns table (household_id uuid, invite_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(p_name);
  v_code text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  if v_name is null or char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'Name the household in 1 to 60 characters.';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'You are already in a household.';
  end if;

  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.households where invite_code = v_code);
  end loop;

  insert into public.households (name, invite_code, owner_id)
  values (v_name, v_code, v_uid)
  returning id into v_id;

  insert into public.household_members (household_id, user_id, role)
  values (v_id, v_uid, 'owner');

  return query select v_id, v_code;
end;
$$;

create or replace function public.join_household(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(p_code));
  v_id uuid;
  v_count int;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  if v_code is null or char_length(v_code) <> 6 then
    raise exception 'That invite code is not six characters.';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'You are already in a household.';
  end if;

  select id into v_id from public.households where invite_code = v_code;
  if v_id is null then
    raise exception 'No household has that code.';
  end if;

  select count(*) into v_count from public.household_members where household_id = v_id;
  if v_count >= 12 then
    raise exception 'That household is full.';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (v_id, v_uid, 'member');

  return v_id;
end;
$$;

create or replace function public.leave_household()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_role text;
  v_others int;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  select household_id, role into v_id, v_role
  from public.household_members where user_id = v_uid;
  if v_id is null then
    raise exception 'You are not in a household.';
  end if;

  if v_role = 'owner' then
    select count(*) into v_others
    from public.household_members
    where household_id = v_id and user_id <> v_uid;
    if v_others > 0 then
      raise exception 'The owner cannot leave while other cooks are in the household.';
    end if;
  end if;

  delete from public.household_members where household_id = v_id and user_id = v_uid;

  if not exists (select 1 from public.household_members where household_id = v_id) then
    delete from public.households where id = v_id;
  end if;
end;
$$;

revoke all on function public.create_household(text) from public;
revoke all on function public.join_household(text) from public;
revoke all on function public.leave_household() from public;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.leave_household() to authenticated;
