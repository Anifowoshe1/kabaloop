-- Profiles: one row per KabaLoop account, created automatically on sign-up.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  username text unique,
  role text not null default 'general' check (role in ('student','lecturer','business','general')),
  department text not null default '',
  bio text not null default '',
  avatar_url text,
  cover_url text,
  is_verified boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone" on public.profiles
  for select using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Users must not be able to grant themselves verification or admin rights.
revoke update on public.profiles from anon, authenticated;
grant update (first_name, last_name, username, department, bio, avatar_url, cover_url) on public.profiles to authenticated;
grant select on public.profiles to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(meta->>'role', 'general');
begin
  if r not in ('student','lecturer','business','general') then r := 'general'; end if;
  insert into public.profiles (id, first_name, last_name, role, department)
  values (new.id, left(coalesce(meta->>'first_name',''), 60), left(coalesce(meta->>'last_name',''), 60), r, left(coalesce(meta->>'department',''), 120));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Trigger-only functions must not be callable through the public API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
