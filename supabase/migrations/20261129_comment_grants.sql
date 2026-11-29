-- coci 20261129: S11 in SECURITY.md.
-- post_comments_edit_own allows an owner to update their row, and the table
-- grant covered every column, so post_id, parent_comment_id and photo_url
-- could be changed after insert. The app only ever edits the body, so the
-- column grant now says exactly that.

revoke update on public.post_comments from anon, authenticated;
grant update (body) on public.post_comments to authenticated;
