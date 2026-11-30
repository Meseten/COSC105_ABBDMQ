-- Search relevance, recipe photos and first-run onboarding.
-- Apply after 20261130_save_notification_dedupe.sql.

-- ---------------------------------------------------------------------------
-- 1. Typo-tolerant, relevance-ranked board and cook search.
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;

alter table public.shared_plans
  add column if not exists search_vector tsvector
  generated always as (to_tsvector('simple'::regconfig, coalesce(title, ''))) stored;

alter table public.profiles
  add column if not exists search_vector tsvector
  generated always as (to_tsvector('simple'::regconfig, coalesce(display_name, ''))) stored;

create index if not exists shared_plans_search_vector_idx
  on public.shared_plans using gin (search_vector);
create index if not exists shared_plans_title_trgm_idx
  on public.shared_plans using gin (title extensions.gin_trgm_ops);

create index if not exists profiles_search_vector_idx
  on public.profiles using gin (search_vector);
create index if not exists profiles_display_name_trgm_idx
  on public.profiles using gin (display_name extensions.gin_trgm_ops);

-- The caller passes both the raw term (for full-text/trigram scoring) and the
-- already escaped LIKE pattern (so %, _ and \ are literals, not wildcards).
-- Security invoker keeps the existing shared_plans RLS visibility rules.
create or replace function public.search_boards(p_term text, p_like text)
returns table (
  id uuid,
  title text,
  tags text[],
  like_count integer,
  created_at timestamptz,
  user_id uuid,
  plan jsonb,
  rank real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    b.id,
    b.title,
    coalesce(b.tags, '{}'::text[]) as tags,
    b.like_count,
    b.created_at,
    b.user_id,
    b.plan,
    (
      ts_rank(b.search_vector, websearch_to_tsquery('simple', coalesce(p_term, '')))
      + word_similarity(coalesce(p_term, ''), b.title)
      + 0.25 * similarity(b.title, coalesce(p_term, ''))
    )::real as rank
  from public.shared_plans b
  where b.hidden_at is null
    and length(btrim(coalesce(p_term, ''))) >= 2
    and (
      b.search_vector @@ websearch_to_tsquery('simple', coalesce(p_term, ''))
      or (p_like is not null and b.title ilike p_like escape E'\\')
      or (
        p_like is not null
        and coalesce(array_to_string(b.tags, ' '), '') ilike p_like escape E'\\'
      )
      or word_similarity(coalesce(p_term, ''), b.title) >= 0.35
      or similarity(b.title, coalesce(p_term, '')) >= 0.25
    )
  order by rank desc, b.created_at desc
  limit 20;
$$;

create or replace function public.search_cooks(p_term text, p_like text)
returns table (
  id uuid,
  display_name text,
  xp integer,
  plan_count integer,
  avatar_url text,
  rank real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    p.id,
    p.display_name,
    p.xp,
    p.plan_count,
    p.avatar_url,
    (
      ts_rank(p.search_vector, websearch_to_tsquery('simple', coalesce(p_term, '')))
      + word_similarity(coalesce(p_term, ''), p.display_name)
      + 0.25 * similarity(p.display_name, coalesce(p_term, ''))
    )::real as rank
  from public.profiles p
  where length(btrim(coalesce(p_term, ''))) >= 2
    and (
      p.search_vector @@ websearch_to_tsquery('simple', coalesce(p_term, ''))
      or (p_like is not null and p.display_name ilike p_like escape E'\\')
      or word_similarity(coalesce(p_term, ''), p.display_name) >= 0.35
      or similarity(p.display_name, coalesce(p_term, '')) >= 0.25
    )
  order by rank desc, p.xp desc
  limit 12;
$$;

revoke execute on function public.search_boards(text, text) from public;
revoke execute on function public.search_cooks(text, text) from public;
grant execute on function public.search_boards(text, text) to anon, authenticated;
grant execute on function public.search_cooks(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Optional cookbook photo, using the existing coci-photos bucket.
-- ---------------------------------------------------------------------------
alter table public.personal_recipes
  add column if not exists photo_url text;

-- ---------------------------------------------------------------------------
-- 3. One-time first-run sheet. Existing accounts are treated as settled;
--    profiles created after this migration start with NULL and see it once.
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists onboarded_at timestamptz;

update public.profiles
   set onboarded_at = now()
 where onboarded_at is null;

grant update (onboarded_at) on public.profiles to authenticated;
