-- Optimistic locking for group-board edits: every meal save must name the
-- version it started from. A later save on the same version fails instead of
-- silently overwriting the first cook.

alter table public.shared_plans
  add column if not exists version integer not null default 1;
