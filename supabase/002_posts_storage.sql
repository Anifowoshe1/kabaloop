-- Extra profile fields used by the Edit profile page.
alter table public.profiles
  add column if not exists display_name text not null default '',
  add column if not exists location text not null default '',
  add column if not exists level text not null default '',
  add column if not exists interests text not null default '',
  add column if not exists website text not null default '';
grant update (first_name, last_name, username, department, bio, avatar_url, cover_url,
              display_name, location, level, interests, website) on public.profiles to authenticated;

-- Posts, likes and comments.
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  image_url text,
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or image_url is not null)
);
create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists posts_author_idx on public.posts (author_id);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_likes_user_idx on public.post_likes (user_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);
create index if not exists comments_author_idx on public.comments (author_id);

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.comments enable row level security;

revoke all on public.posts, public.post_likes, public.comments from anon, authenticated;
grant select on public.posts, public.post_likes, public.comments to anon, authenticated;
grant insert (body, image_url), delete on public.posts to authenticated;
grant insert (post_id), delete on public.post_likes to authenticated;
grant insert (post_id, body), delete on public.comments to authenticated;

drop policy if exists "Posts are public" on public.posts;
create policy "Posts are public" on public.posts for select using (true);
drop policy if exists "Users create their own posts" on public.posts;
create policy "Users create their own posts" on public.posts for insert to authenticated with check ((select auth.uid()) = author_id);
drop policy if exists "Users delete their own posts" on public.posts;
create policy "Users delete their own posts" on public.posts for delete to authenticated using ((select auth.uid()) = author_id);

drop policy if exists "Likes are public" on public.post_likes;
create policy "Likes are public" on public.post_likes for select using (true);
drop policy if exists "Users like as themselves" on public.post_likes;
create policy "Users like as themselves" on public.post_likes for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users remove their own likes" on public.post_likes;
create policy "Users remove their own likes" on public.post_likes for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Comments are public" on public.comments;
create policy "Comments are public" on public.comments for select using (true);
drop policy if exists "Users comment as themselves" on public.comments;
create policy "Users comment as themselves" on public.comments for insert to authenticated with check ((select auth.uid()) = author_id);
drop policy if exists "Users delete their own comments" on public.comments;
create policy "Users delete their own comments" on public.comments for delete to authenticated using ((select auth.uid()) = author_id);

-- Public image buckets: files live under a folder named after the uploader's user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars','avatars',true,2097152,array['image/jpeg','image/png','image/webp','image/gif']),
       ('covers','covers',true,2097152,array['image/jpeg','image/png','image/webp','image/gif']),
       ('post-images','post-images',true,2097152,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "KabaLoop users upload own images" on storage.objects;
create policy "KabaLoop users upload own images" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars','covers','post-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "KabaLoop users update own images" on storage.objects;
create policy "KabaLoop users update own images" on storage.objects for update to authenticated
  using (bucket_id in ('avatars','covers','post-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "KabaLoop users delete own images" on storage.objects;
create policy "KabaLoop users delete own images" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars','covers','post-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
