-- React, pin, edit and delete chat messages. Run once in Supabase SQL Editor.
alter table public.messages add column if not exists edited_at timestamptz,
  add column if not exists pinned boolean not null default false,
  add column if not exists reactions jsonb not null default '{}';
create or replace function public.kl_message_action(p_id uuid, p_action text, p_value text default null)
returns void language plpgsql security definer set search_path = public as $$
declare m public.messages; c public.conversations; me uuid := auth.uid();
begin
  select * into m from public.messages where id = p_id for update;
  select * into c from public.conversations where id = m.conversation_id;
  if me is null or c.id is null or me not in (c.user_a, c.user_b) then raise exception 'Not allowed'; end if;
  if p_action = 'delete' and m.sender_id = me then
    delete from public.messages where id = p_id; return; end if;
  if exists (select 1 from public.profiles where id = me and is_suspended) or exists (select 1 from public.blocks
      where (blocker_id = c.user_a and blocked_id = c.user_b) or (blocker_id = c.user_b and blocked_id = c.user_a))
    then raise exception 'Not allowed'; end if;
  if p_action = 'react' and p_value in ('👍','❤️','😂','😮','😢','🙏') then
    update public.messages set reactions = case when reactions->>me::text = p_value then reactions - me::text
      else jsonb_set(reactions, array[me::text], to_jsonb(p_value)) end where id = p_id;
  elsif p_action = 'pin' then update public.messages set pinned = not pinned where id = p_id;
  elsif p_action = 'edit' and m.sender_id = me and m.media_type is null and char_length(trim(p_value)) between 1 and 2000 then
    update public.messages set body = trim(p_value), edited_at = now() where id = p_id;
  else raise exception 'Not allowed'; end if;
end $$;
revoke execute on function public.kl_message_action(uuid,text,text) from public, anon;
grant execute on function public.kl_message_action(uuid,text,text) to authenticated;
notify pgrst, 'reload schema';
