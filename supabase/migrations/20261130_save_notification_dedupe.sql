-- Saving a board can ring the owner once; unsaving removes that bell and a
-- resave cannot create a second one.
create unique index if not exists notifications_one_save
  on public.notifications (user_id, actor_id, post_id)
  where kind = 'save' and post_id is not null;

create or replace function public.delete_save_notification()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  delete from public.notifications n
   using public.shared_plans p
   where n.kind = 'save'
     and n.post_id = old.post_id
     and n.actor_id = old.user_id
     and p.id = old.post_id
     and n.user_id = p.user_id;
  return old;
end $$;

drop trigger if exists board_saves_delete_notification on public.board_saves;
create trigger board_saves_delete_notification
  after delete on public.board_saves
  for each row execute function public.delete_save_notification();
