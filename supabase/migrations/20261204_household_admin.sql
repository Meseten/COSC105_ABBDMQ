-- Household owner tools: remove a cook and hand over ownership.
-- The pantry policies stay the same; only membership changes here.

create or replace function public.remove_household_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_house uuid;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  select household_id into v_house
    from public.household_members where user_id = v_uid;
  if v_house is null then
    raise exception 'You are not in a household.';
  end if;
  select owner_id into v_owner from public.households where id = v_house;
  if v_owner <> v_uid then
    raise exception 'Only the owner can remove a cook.';
  end if;
  if p_user = v_uid then
    raise exception 'Use Leave the household for your own seat.';
  end if;
  delete from public.household_members
   where household_id = v_house and user_id = p_user;
  if not found then
    raise exception 'That cook is not in this household.';
  end if;
end;
$$;

create or replace function public.transfer_household_ownership(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_house uuid;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.';
  end if;
  select household_id into v_house
    from public.household_members where user_id = v_uid;
  if v_house is null then
    raise exception 'You are not in a household.';
  end if;
  select owner_id into v_owner from public.households where id = v_house;
  if v_owner <> v_uid then
    raise exception 'Only the owner can hand over the household.';
  end if;
  if p_user = v_uid then
    raise exception 'Pick another cook.';
  end if;
  if not exists (
    select 1 from public.household_members
    where household_id = v_house and user_id = p_user
  ) then
    raise exception 'That cook is not in this household.';
  end if;

  update public.households set owner_id = p_user where id = v_house;
  update public.household_members
     set role = 'owner'
   where household_id = v_house and user_id = p_user;
  update public.household_members
     set role = 'member'
   where household_id = v_house and user_id = v_uid;
end;
$$;

-- Group-board invites also write a bell for the invited cook.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('follow', 'like', 'comment', 'save', 'follow_request', 'follow_accept', 'board_invite'));

create or replace function public.notify_board_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_actor uuid;
begin
  if tg_op = 'DELETE' then
    delete from public.notifications
     where kind = 'board_invite'
       and user_id = old.user_id
       and post_id = old.plan_id;
    return old;
  end if;

  select user_id into v_owner from public.shared_plans where id = new.plan_id;
  v_actor := coalesce(new.invited_by, v_owner);
  if v_actor is null or v_actor = new.user_id then
    return new;
  end if;

  insert into public.notifications (user_id, actor_id, kind, post_id)
  values (new.user_id, v_actor, 'board_invite', new.plan_id);
  return new;
end;
$$;

drop trigger if exists plan_collaborators_notify on public.plan_collaborators;
create trigger plan_collaborators_notify
  after insert or delete on public.plan_collaborators
  for each row execute function public.notify_board_invite();

revoke all on function public.remove_household_member(uuid) from public;
revoke all on function public.transfer_household_ownership(uuid) from public;
grant execute on function public.remove_household_member(uuid) to authenticated;
grant execute on function public.transfer_household_ownership(uuid) to authenticated;
