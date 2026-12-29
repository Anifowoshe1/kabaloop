-- Comment replies and likes. Run once in Supabase SQL Editor.
alter table public.comments add column if not exists parent_id uuid references public.comments(id) on delete cascade;
create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);
alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon, authenticated;
grant select on public.comment_likes to anon, authenticated;
grant insert, delete on public.comment_likes to authenticated;
drop policy if exists "Read likes on visible comments" on public.comment_likes;
create policy "Read likes on visible comments" on public.comment_likes for select
  using (exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "Like as yourself" on public.comment_likes;
create policy "Like as yourself" on public.comment_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "Remove own like" on public.comment_likes;
create policy "Remove own like" on public.comment_likes for delete to authenticated using (user_id = auth.uid());
notify pgrst, 'reload schema';
