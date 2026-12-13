-- Group-board co-editing: a seated editor may save the shared plan.
-- Owner edit rights stay. Saves are last-write-wins, so the UI warns cooks.

drop policy if exists shared_plans_update_editor on public.shared_plans;
create policy shared_plans_update_editor on public.shared_plans
  for update using (
    exists (
      select 1 from public.plan_collaborators c
      where c.plan_id = shared_plans.id
        and c.user_id = auth.uid()
        and c.role = 'editor'
    )
  ) with check (
    exists (
      select 1 from public.plan_collaborators c
      where c.plan_id = shared_plans.id
        and c.user_id = auth.uid()
        and c.role = 'editor'
    )
  );
