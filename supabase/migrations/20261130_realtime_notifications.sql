-- coci 20261130: live notifications.
-- The bell already subscribes through Supabase Realtime; the table has to be
-- in the publication or the channel stays silent.

do $function$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end
$function$;
