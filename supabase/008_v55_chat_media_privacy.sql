-- KabaLoop V55: Chat media (photos, videos, voice notes, files, stickers)
-- Safe and idempotent: preserves all existing messages, users, and RLS policies.

-- 1. Add optional media columns to public.messages
alter table public.messages
  add column if not exists media_url text,
  add column if not exists media_type text,
  add column if not exists media_name text;

-- 2. Allow media-only messages with optional caption (1-2000 or empty with media)
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.messages'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%char_length(body)%';
  if c_name is not null then
    execute format('alter table public.messages drop constraint %I', c_name);
  end if;
end $$;

alter table public.messages
  drop constraint if exists messages_body_len_check;
alter table public.messages
  add constraint messages_body_len_check
  check (
    (media_url is null and char_length(body) between 1 and 2000)
    or (media_url is not null and char_length(body) between 0 and 2000)
  );

alter table public.messages
  drop constraint if exists messages_media_type_check;
alter table public.messages
  add constraint messages_media_type_check
  check (media_type is null or media_type in ('image','video','audio','file','sticker'));

-- 3. Create chat-media Storage bucket (25 MB limit)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media',
  'chat-media',
  true,
  26214400,
  array[
    'image/jpeg','image/png','image/webp','image/gif',
    'video/mp4','video/webm','video/quicktime',
    'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'application/zip'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 4. Storage RLS policies for chat-media
drop policy if exists "chat_media_read" on storage.objects;
create policy "chat_media_read" on storage.objects
  for select using (bucket_id = 'chat-media');

drop policy if exists "chat_media_insert_own" on storage.objects;
create policy "chat_media_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "chat_media_delete_own" on storage.objects;
create policy "chat_media_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
