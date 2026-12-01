-- Browser roles do not need table-wide destructive privileges. RLS does not
-- apply to TRUNCATE, and PostgREST has no legitimate use for TRUNCATE,
-- REFERENCES or TRIGGER. Keep SELECT/INSERT/UPDATE/DELETE grants and their
-- policies intact; remove only the operations the app never performs.

revoke truncate, references, trigger on all tables in schema public
  from anon, authenticated;