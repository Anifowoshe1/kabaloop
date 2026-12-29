-- KabaLoop V57: make chat attachments private.
-- RUN THIS ONLY AFTER the V57 website files are live (see V57_README.md).
-- Deletes nothing. Existing messages and files stay exactly as they are.
begin;

-- May the signed-in user read this chat file?
-- Yes if they uploaded it, or it was sent in a conversation they belong to.
-- The sender must be the file's owner, so nobody can gain access to another
-- person's file by putting its address into a message of their own.
create or replace function public.kl_can_read_chat_file(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    split_part(object_name, '/', 1) = auth.uid()::text
    or exists (
      select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
      where auth.uid() in (c.user_a, c.user_b)
        and m.sender_id::text = split_part(object_name, '/', 1)
        and split_part(m.media_url, '/storage/v1/object/public/chat-media/', 2) = object_name
    )
  )
$$;
revoke all on function public.kl_can_read_chat_file(text) from public, anon;
grant execute on function public.kl_can_read_chat_file(text) to authenticated;

drop policy if exists "chat_media_read" on storage.objects;
create policy "chat_media_read" on storage.objects for select to authenticated
  using (bucket_id = 'chat-media' and public.kl_can_read_chat_file(name));

-- This is what closes the public web addresses.
update storage.buckets set public = false where id = 'chat-media';

commit;
