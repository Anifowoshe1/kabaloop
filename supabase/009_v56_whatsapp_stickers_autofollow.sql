-- KabaLoop V56: WhatsApp-style chat polish, user-created stickers, live notifications & auto-follow admin
-- Safe and idempotent: preserves all existing users, messages, follows, and RLS policies.

-- 1. Ensure Realtime is enabled for live chat and pop-up notifications
do $$
begin
  begin
    alter publication supabase_realtime add table public.messages;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.notifications;
  exception when duplicate_object then null;
  end;
end $$;

-- 2. Create public user-stickers bucket so members can create and save their own stickers
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-stickers',
  'user-stickers',
  true,
  2097152, -- 2 MB max per sticker
  array['image/webp', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "user_stickers_read" on storage.objects;
create policy "user_stickers_read" on storage.objects
  for select using (bucket_id = 'user-stickers');

drop policy if exists "user_stickers_insert_own" on storage.objects;
create policy "user_stickers_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'user-stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "user_stickers_delete_own" on storage.objects;
create policy "user_stickers_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'user-stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3. Auto-follow admin (Anifowoshehabib848@gmail.com) on sign-up + backfill all existing members
create or replace function public.auto_follow_admin_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin_uuid uuid;
begin
  select id into admin_uuid
  from auth.users
  where lower(email) = 'anifowoshehabib848@gmail.com'
  limit 1;

  if admin_uuid is not null and new.id <> admin_uuid then
    insert into public.follows (follower_id, following_id)
    values (new.id, admin_uuid)
    on conflict do nothing;
  end if;

  return new;
end $$;

drop trigger if exists trg_auto_follow_admin on public.profiles;
create trigger trg_auto_follow_admin
  after insert on public.profiles
  for each row
  execute function public.auto_follow_admin_on_signup();

-- One-time backfill for all current members
do $$
declare
  admin_uuid uuid;
begin
  select id into admin_uuid
  from auth.users
  where lower(email) = 'anifowoshehabib848@gmail.com'
  limit 1;

  if admin_uuid is not null then
    insert into public.follows (follower_id, following_id)
    select id, admin_uuid
    from public.profiles
    where id <> admin_uuid
    on conflict do nothing;
  end if;
end $$;
