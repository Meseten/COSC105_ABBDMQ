-- Push webhook: an INSERT on notifications calls the Vercel route.
-- The shared secret lives in Supabase Vault under "push_webhook_secret",
-- never in this file or the repository.

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_push_webhook()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  secret text;
begin
  select decrypted_secret
    into secret
    from vault.decrypted_secrets
   where name = 'push_webhook_secret'
   limit 1;

  if secret is null then
    return new;
  end if;

  perform net.http_post(
    url := 'https://cocicoci.vercel.app/api/push/notify',
    body := jsonb_build_object(
      'type', 'INSERT',
      'table', 'notifications',
      'schema', 'public',
      'record', row_to_json(new)
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', secret
    ),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

revoke all on function public.notify_push_webhook() from public, anon, authenticated;

drop trigger if exists notifications_push_webhook on public.notifications;
create trigger notifications_push_webhook
  after insert on public.notifications
  for each row execute function public.notify_push_webhook();
