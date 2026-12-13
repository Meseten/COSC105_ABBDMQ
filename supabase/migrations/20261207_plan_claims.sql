-- Group jobs: one cook claims a shopping line on a shared board.
-- The plan owner can release any claim; a cook can release their own.

create table if not exists public.plan_claims (
  plan_id uuid not null references public.shared_plans(id) on delete cascade,
  item_name text not null check (char_length(item_name) between 1 and 120),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (plan_id, item_name)
);

alter table public.plan_claims enable row level security;

drop policy if exists plan_claims_read on public.plan_claims;
create policy plan_claims_read on public.plan_claims
  for select using (
    exists (
      select 1 from public.shared_plans p
      where p.id = plan_claims.plan_id
        and (
          p.user_id = auth.uid()
          or exists (
            select 1 from public.plan_collaborators c
            where c.plan_id = p.id and c.user_id = auth.uid()
          )
        )
    )
  );

drop policy if exists plan_claims_insert on public.plan_claims;
create policy plan_claims_insert on public.plan_claims
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.shared_plans p
      where p.id = plan_claims.plan_id
        and (
          p.user_id = auth.uid()
          or exists (
            select 1 from public.plan_collaborators c
            where c.plan_id = p.id and c.user_id = auth.uid() and c.role = 'editor'
          )
        )
    )
  );

drop policy if exists plan_claims_delete on public.plan_claims;
create policy plan_claims_delete on public.plan_claims
  for delete using (
    auth.uid() = user_id
    or exists (
      select 1 from public.shared_plans p
      where p.id = plan_claims.plan_id and p.user_id = auth.uid()
    )
  );
