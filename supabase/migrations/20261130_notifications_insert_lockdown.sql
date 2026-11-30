-- Older deployments had notifications_insert_own_actor after the first policy
-- was replaced. Server triggers are now the only writer, so remove that path
-- and let a cook update only the read flag on their own rows.
drop policy if exists notifications_insert_any on public.notifications;
drop policy if exists notifications_insert_own_actor on public.notifications;
revoke insert on public.notifications from anon, authenticated;
revoke update on public.notifications from anon, authenticated;
grant update (is_read) on public.notifications to authenticated;
