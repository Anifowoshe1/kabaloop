-- Personal sticker collections. Run once in Supabase SQL Editor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers','stickers',false,1048576,array['image/webp','image/png'])
on conflict (id) do nothing;
drop policy if exists "Own stickers" on storage.objects;
create policy "Own stickers" on storage.objects for all to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = auth.uid()::text);
