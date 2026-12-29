-- Photos and editing for Campus Market. Run once in Supabase SQL Editor.
alter table public.marketplace_listings add column if not exists image_url text
  check (image_url is null or image_url like 'https://%');
grant insert (image_url) on public.marketplace_listings to authenticated;
grant update (title, category, price_ngn, condition, location, description, image_url, is_sold) on public.marketplace_listings to authenticated;
drop policy if exists "Sellers edit own listings" on public.marketplace_listings;
create policy "Sellers edit own listings" on public.marketplace_listings for update to authenticated
  using (seller_id = auth.uid()) with check (seller_id = auth.uid());
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('market','market',true,3145728,array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists "Own market photos" on storage.objects;
create policy "Own market photos" on storage.objects for all to authenticated
  using (bucket_id = 'market' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'market' and (storage.foldername(name))[1] = auth.uid()::text);
notify pgrst, 'reload schema';
