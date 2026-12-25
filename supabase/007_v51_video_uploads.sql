-- KabaLoop V51: Enable video uploads (MP4, WebM, MOV) up to 25 MB in post-images bucket
-- Safe and idempotent: preserves all existing photos, posts, and RLS policies.

update storage.buckets
set
  file_size_limit = 26214400, -- 25 MB
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
where id = 'post-images';
