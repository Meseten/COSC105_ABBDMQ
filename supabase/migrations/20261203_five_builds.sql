-- Five kitchen builds: leftovers and expiry, group-board notes.
-- Meal swap, URL import and the weekly recap need no new tables.

-- 1. Leftovers and expiry ------------------------------------------------
alter table public.pantry_items
  add column if not exists expires_on date;
alter table public.pantry_items
  add column if not exists is_leftover boolean not null default false;
alter table public.pantry_items
  add column if not exists leftover_of text not null default '';

create index if not exists pantry_items_expiry
  on public.pantry_items (user_id, expires_on)
  where expires_on is not null;

-- Old browsers could write a leftover flag with no dish name, or the reverse.
alter table public.pantry_items
  drop constraint if exists pantry_leftover_shape;
alter table public.pantry_items
  add constraint pantry_leftover_shape
  check (
    (is_leftover = false and leftover_of = '')
    or (is_leftover = true and char_length(leftover_of) between 1 and 60)
  );

-- 2. Group boards ---------------------------------------------------------
-- A collaborator may write their own note on a shared plan. The owner may
-- edit any note so a stale seat can be cleaned up.
drop policy if exists "collaborators_update_note" on public.plan_collaborators;
create policy "collaborators_update_note" on public.plan_collaborators
  for update using (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_plans p
      where p.id = plan_id and p.user_id = auth.uid()
    )
  ) with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_plans p
      where p.id = plan_id and p.user_id = auth.uid()
    )
  );

-- Group members need the plan body, which is public or buddy-visible. The
-- owner keeps edit rights on the plan itself; this pass only shares notes.
create or replace function public.plan_collaborator_count(p_plan uuid)
returns integer
language sql
security definer
set search_path = public
stable
as $$
  select count(*)::integer from public.plan_collaborators where plan_id = p_plan;
$$;
revoke all on function public.plan_collaborator_count(uuid) from public;
grant execute on function public.plan_collaborator_count(uuid) to authenticated;
