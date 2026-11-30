-- coci 20261202: finish account-erasure coverage.
-- blocked_users and follow_requests arrived with the privacy batch after the
-- original delete_my_account() was written. Both cascade from profiles, but
-- deleting them here keeps the function explicit about every user-owned table
-- and avoids relying on the final profile delete for rows that other cooks can
-- still see. Everything else stays in the same dependency order.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;

  delete from public.notifications
   where user_id = uid or actor_id = uid;

  delete from public.blocked_users
   where blocker_id = uid or blocked_id = uid;

  delete from public.follow_requests
   where requester = uid or target = uid;

  delete from public.follows
   where follower_id = uid or following_id = uid;

  delete from public.comment_likes
   where user_id = uid
      or comment_id in (select id from public.post_comments where user_id = uid);

  delete from public.reports
   where reporter = uid
      or post_id in (select id from public.shared_plans where user_id = uid)
      or comment_id in (select id from public.post_comments where user_id = uid);

  delete from public.plan_likes
   where user_id = uid
      or plan_id in (select id from public.shared_plans where user_id = uid);

  delete from public.board_saves
   where user_id = uid
      or post_id in (select id from public.shared_plans where user_id = uid);

  delete from public.board_collection_items
   where user_id = uid
      or collection_id in (select id from public.board_collections where user_id = uid);

  delete from public.board_collections
   where user_id = uid;

  delete from public.post_comments
   where user_id = uid;

  delete from public.plan_collaborators
   where user_id = uid
      or invited_by = uid
      or plan_id in (select id from public.shared_plans where user_id = uid);

  delete from public.chat_messages
   where user_id = uid;

  delete from public.grocery_checks
   where user_id = uid;

  delete from public.grocery_trips
   where user_id = uid;

  delete from public.meal_plans
   where user_id = uid;

  delete from public.pantry_items
   where user_id = uid;

  delete from public.personal_recipes
   where user_id = uid;

  delete from public.push_subscriptions
   where user_id = uid;

  delete from public.ai_calls
   where user_id = uid;

  delete from public.feedback
   where user_id = uid;

  delete from public.shared_plans
   where user_id = uid;

  delete from public.profiles
   where id = uid;

  delete from auth.users
   where id = uid;
end
$function$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
