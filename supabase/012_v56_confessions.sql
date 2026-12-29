-- Shared anonymous posts. Run once in Supabase SQL Editor.
-- Members never receive author_id. Project administrators can still see it in the database.
create table if not exists public.confessions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'confession' check (char_length(kind) <= 20),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.confessions enable row level security;
revoke all on public.confessions from anon, authenticated;

create or replace function public.kl_confessions()
returns table (id uuid, kind text, body text, created_at timestamptz, can_delete boolean)
language sql security definer set search_path = public as $$
  select c.id, c.kind, c.body, c.created_at, c.author_id = auth.uid() or public.is_admin()
  from public.confessions c where auth.uid() is not null
  order by c.created_at desc limit 100 $$;

create or replace function public.kl_post_confession(p_kind text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid() and is_suspended) then
    raise exception 'Not allowed'; end if;
  insert into public.confessions (author_id, kind, body) values (auth.uid(), p_kind, trim(p_body));
end $$;

create or replace function public.kl_delete_confession(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.confessions where id = p_id and (author_id = auth.uid() or public.is_admin()) $$;

revoke execute on function public.kl_confessions(), public.kl_post_confession(text,text), public.kl_delete_confession(uuid) from public, anon;
grant execute on function public.kl_confessions(), public.kl_post_confession(text,text), public.kl_delete_confession(uuid) to authenticated;

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('post','comment','profile','confession'));
notify pgrst, 'reload schema';
