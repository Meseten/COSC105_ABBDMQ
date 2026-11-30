-- Cursor pagination for board comments.
create index if not exists post_comments_post_created_id_idx
  on public.post_comments (post_id, created_at desc, id desc);
