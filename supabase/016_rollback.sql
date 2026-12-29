-- Emergency undo of 016. WARNING: this makes chat files public again.
begin;
drop policy if exists "chat_media_read" on storage.objects;
create policy "chat_media_read" on storage.objects for select using (bucket_id = 'chat-media');
update storage.buckets set public = true where id = 'chat-media';
commit;
