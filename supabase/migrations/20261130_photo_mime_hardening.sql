-- The browser now re-encodes every upload through a canvas to strip EXIF, so
-- animated GIF cannot take that privacy pass. Keep the server allowlist in
-- step with the client: JPEG, PNG and WebP only.
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'coci-photos';
