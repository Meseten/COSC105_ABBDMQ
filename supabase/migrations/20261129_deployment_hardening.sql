-- coci 20261129: deployment hardening (S1, S4, S6 in SECURITY.md)
-- Applied to the live project on 29 November 2026, kept here so a fresh
-- project reaches the same state.

-- 1. Per-account AI quota. One row per cook, per kind, per day. The API routes
--    call claim_ai_call() with the caller's token; the function is the only
--    writer, so clients cannot raise their own counter.
create table if not exists public.ai_calls (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  kind text not null,
  count integer not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_id, day, kind)
);

alter table public.ai_calls enable row level security;
revoke all on public.ai_calls from anon, authenticated;

create or replace function public.claim_ai_call(
  p_kind text,
  p_cooldown_seconds integer,
  p_daily_cap integer
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  uid uuid := auth.uid();
  r public.ai_calls;
begin
  if uid is null then
    return 'denied';
  end if;

  insert into public.ai_calls (user_id, day, kind, count, last_at)
  values (uid, current_date, p_kind, 0, now() - make_interval(secs => greatest(p_cooldown_seconds, 0) + 1))
  on conflict (user_id, day, kind) do nothing;

  select * into r from public.ai_calls
   where user_id = uid and day = current_date and kind = p_kind
   for update;

  if r.count >= p_daily_cap then
    return 'daily';
  end if;
  if now() - r.last_at < make_interval(secs => greatest(p_cooldown_seconds, 0)) then
    return 'cooldown';
  end if;

  update public.ai_calls
     set count = r.count + 1, last_at = now()
   where user_id = uid and day = current_date and kind = p_kind;

  return 'ok';
end;
$function$;

revoke execute on function public.claim_ai_call(text, integer, integer) from public, anon;
grant execute on function public.claim_ai_call(text, integer, integer) to authenticated;

-- 2. Feedback needs a signed-in cook, so a script with the public key cannot
--    fill the inbox. Guests still have the mailto address on /help.
drop policy if exists feedback_send_anyone on public.feedback;
drop policy if exists feedback_send_signed_in on public.feedback;
create policy feedback_send_signed_in on public.feedback
  for insert to authenticated with check (true);

-- 3. View counts only move for signed-in cooks (applied earlier, repeated here
--    so a fresh project matches the audit trail).
revoke execute on function public.bump_post_view(uuid) from anon, public;
grant execute on function public.bump_post_view(uuid) to authenticated;
