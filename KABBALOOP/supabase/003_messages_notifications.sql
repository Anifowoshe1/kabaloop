-- KabaLoop: one-to-one chats and notifications (run after 002_posts_storage.sql)

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index if not exists conversations_user_b_idx on public.conversations (user_b);
create index if not exists conversations_last_idx on public.conversations (last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create index if not exists messages_sender_idx on public.messages (sender_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  type text not null check (type in ('like','comment','message')),
  post_id uuid references public.posts(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  detail text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_actor_idx on public.notifications (actor_id);
create index if not exists notifications_post_idx on public.notifications (post_id);
create index if not exists notifications_conversation_idx on public.notifications (conversation_id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;

revoke all on public.conversations, public.messages, public.notifications from anon, authenticated;
grant select, insert, delete on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

drop policy if exists "Members read conversations" on public.conversations;
create policy "Members read conversations" on public.conversations for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
drop policy if exists "Members start conversations" on public.conversations;
create policy "Members start conversations" on public.conversations for insert to authenticated
  with check ((select auth.uid()) in (user_a, user_b));
drop policy if exists "Members delete conversations" on public.conversations;
create policy "Members delete conversations" on public.conversations for delete to authenticated
  using ((select auth.uid()) in (user_a, user_b));

drop policy if exists "Members read messages" on public.messages;
create policy "Members read messages" on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)));
drop policy if exists "Members send messages" on public.messages;
create policy "Members send messages" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)));
drop policy if exists "Recipients mark messages read" on public.messages;
create policy "Recipients mark messages read" on public.messages for update to authenticated
  using (sender_id <> (select auth.uid()) and exists (select 1 from public.conversations c where c.id = conversation_id and (select auth.uid()) in (c.user_a, c.user_b)))
  with check (sender_id <> (select auth.uid()));

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users delete own notifications" on public.notifications;
create policy "Users delete own notifications" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- Find or create the conversation between the current user and another user.
create or replace function public.start_conversation(other uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid(); a uuid; b uuid; cid uuid;
begin
  if me is null then raise exception 'Not logged in'; end if;
  if other is null or other = me then raise exception 'Choose someone else to chat with'; end if;
  a := least(me, other); b := greatest(me, other);
  select id into cid from public.conversations where user_a = a and user_b = b;
  if cid is null then
    insert into public.conversations (user_a, user_b) values (a, b)
    on conflict (user_a, user_b) do nothing returning id into cid;
    if cid is null then select id into cid from public.conversations where user_a = a and user_b = b; end if;
  end if;
  return cid;
end $$;
revoke execute on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated;

-- Notification triggers (run as owner so they can write other users' notifications).
create or replace function public.notify_on_like() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid; snippet text;
begin
  select author_id, left(body, 120) into owner, snippet from public.posts where id = new.post_id;
  if owner is not null and owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, post_id, detail)
    values (owner, new.user_id, 'like', new.post_id, coalesce(snippet, ''));
  end if;
  return new;
end $$;

create or replace function public.notify_on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select author_id into owner from public.posts where id = new.post_id;
  if owner is not null and owner <> new.author_id then
    insert into public.notifications (user_id, actor_id, type, post_id, detail)
    values (owner, new.author_id, 'comment', new.post_id, left(new.body, 160));
  end if;
  return new;
end $$;

create or replace function public.on_new_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record; recipient uuid;
begin
  select user_a, user_b into c from public.conversations where id = new.conversation_id;
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  recipient := case when c.user_a = new.sender_id then c.user_b else c.user_a end;
  insert into public.notifications (user_id, actor_id, type, conversation_id, detail)
  values (recipient, new.sender_id, 'message', new.conversation_id, left(new.body, 160));
  return new;
end $$;

drop trigger if exists post_like_notify on public.post_likes;
create trigger post_like_notify after insert on public.post_likes for each row execute function public.notify_on_like();
drop trigger if exists comment_notify on public.comments;
create trigger comment_notify after insert on public.comments for each row execute function public.notify_on_comment();
drop trigger if exists message_after_insert on public.messages;
create trigger message_after_insert after insert on public.messages for each row execute function public.on_new_message();

revoke execute on function public.notify_on_like(), public.notify_on_comment(), public.on_new_message() from public, anon, authenticated;

-- Live updates
do $$ begin
  begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
end $$;
