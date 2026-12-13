-- Household sharing: plans are readable by every member, and grocery ticks
-- are shared for plans in the household. The owner still edits and deletes a
-- plan; other members read it and tick the shared market list.

alter table public.meal_plans
  add column if not exists household_id uuid
  references public.households(id) on delete set null;

create index if not exists meal_plans_by_household
  on public.meal_plans (household_id, created_at desc);

drop policy if exists "Plans are readable by their owner" on public.meal_plans;
create policy "Plans are readable by their owner" on public.meal_plans
  for select using (
    auth.uid() = user_id
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = meal_plans.household_id
          and m.user_id = auth.uid()
      )
    )
  );

drop policy if exists "Plans are insertable by their owner" on public.meal_plans;
create policy "Plans are insertable by their owner" on public.meal_plans
  for insert with check (
    auth.uid() = user_id
    and (
      household_id is null
      or exists (
        select 1 from public.household_members m
        where m.household_id = meal_plans.household_id
          and m.user_id = auth.uid()
      )
    )
  );

alter table public.grocery_checks
  add column if not exists household_id uuid
  references public.households(id) on delete set null;

create index if not exists grocery_checks_by_household
  on public.grocery_checks (household_id, plan_id, item_name);

drop policy if exists grocery_checks_read_own on public.grocery_checks;
create policy grocery_checks_read_own on public.grocery_checks
  for select using (
    auth.uid() = user_id
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = grocery_checks.household_id
          and m.user_id = auth.uid()
      )
    )
  );

drop policy if exists grocery_checks_write_own on public.grocery_checks;
create policy grocery_checks_write_own on public.grocery_checks
  for insert with check (
    auth.uid() = user_id
    and (
      household_id is null
      or exists (
        select 1 from public.household_members m
        where m.household_id = grocery_checks.household_id
          and m.user_id = auth.uid()
      )
    )
  );

drop policy if exists grocery_checks_update_own on public.grocery_checks;
create policy grocery_checks_update_own on public.grocery_checks
  for update using (
    auth.uid() = user_id
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = grocery_checks.household_id
          and m.user_id = auth.uid()
      )
    )
  ) with check (
    household_id is null
    or exists (
      select 1 from public.household_members m
      where m.household_id = grocery_checks.household_id
        and m.user_id = auth.uid()
    )
  );

drop policy if exists grocery_checks_delete_own on public.grocery_checks;
create policy grocery_checks_delete_own on public.grocery_checks
  for delete using (
    auth.uid() = user_id
    or (
      household_id is not null
      and exists (
        select 1 from public.household_members m
        where m.household_id = grocery_checks.household_id
          and m.user_id = auth.uid()
      )
    )
  );
