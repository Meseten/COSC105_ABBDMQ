-- coci 20261130: per-account daily write caps.
-- Mirrors the ai_calls pattern at the table level: a before-insert trigger
-- counts the caller's rows in the last 24 hours, so a client cannot bypass the
-- cap by calling the table directly with its anon JWT.
--
-- Caps: 10 posts, 80 comments, 300 post likes, 300 comment likes per 24 hours.
-- The UI is far below these in normal use; they exist to stop a loop.

create or replace function public.enforce_write_cap()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  daily_cap integer;
  used integer;
begin
  if auth.uid() is null then
    return new;
  end if;

  daily_cap := case tg_table_name
    when 'shared_plans' then 10
    when 'post_comments' then 80
    when 'plan_likes' then 300
    when 'comment_likes' then 300
    else 100
  end;

  execute format(
    'select count(*) from public.%I where user_id = $1 and created_at > now() - interval ''24 hours''',
    tg_table_name
  ) into used using auth.uid();

  if used >= daily_cap then
    raise exception 'daily_write_limit'
      using errcode = 'P0001',
            detail = tg_table_name;
  end if;

  return new;
end
$function$;

revoke execute on function public.enforce_write_cap() from public, anon;
grant execute on function public.enforce_write_cap() to authenticated;

drop trigger if exists write_cap_shared_plans on public.shared_plans;
create trigger write_cap_shared_plans
  before insert on public.shared_plans
  for each row execute function public.enforce_write_cap();

drop trigger if exists write_cap_post_comments on public.post_comments;
create trigger write_cap_post_comments
  before insert on public.post_comments
  for each row execute function public.enforce_write_cap();

drop trigger if exists write_cap_plan_likes on public.plan_likes;
create trigger write_cap_plan_likes
  before insert on public.plan_likes
  for each row execute function public.enforce_write_cap();

drop trigger if exists write_cap_comment_likes on public.comment_likes;
create trigger write_cap_comment_likes
  before insert on public.comment_likes
  for each row execute function public.enforce_write_cap();
