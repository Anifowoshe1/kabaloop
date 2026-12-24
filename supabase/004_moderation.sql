-- ============================================================================
-- KabaLoop V45: Moderation, Reporting, Blocking & Admin System
-- Run this migration AFTER 001_profiles.sql, 002_posts_storage.sql,
-- and 003_messages_notifications.sql.
--
-- Safety guarantees:
-- 1. Additive & idempotent: preserves all existing users, admins, posts,
--    comments, likes, conversations, messages, and notifications.
-- 2. Never relies on transaction-local settings (current_setting / set_config)
--    or user-editable JWT metadata (raw_user_meta_data).
-- 3. Admin privileges are checked strictly against public.profiles using
--    auth.uid() inside SECURITY DEFINER functions with locked search_path = ''.
-- 4. Ordinary admins CANNOT read private conversations or messages.
-- 5. Reports never expose reporter identity to other ordinary users and
--    never trigger automatic suspensions.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Schema additions on existing tables
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text not null default '';

alter table public.posts
  add column if not exists removed_at timestamptz,
  add column if not exists removed_by uuid references public.profiles(id) on delete set null,
  add column if not exists removal_reason text not null default '';

alter table public.comments
  add column if not exists removed_at timestamptz,
  add column if not exists removed_by uuid references public.profiles(id) on delete set null,
  add column if not exists removal_reason text not null default '';

create index if not exists posts_active_created_idx
  on public.posts (created_at desc)
  where removed_at is null;

create index if not exists comments_active_post_idx
  on public.comments (post_id, created_at)
  where removed_at is null;

create index if not exists profiles_suspended_idx
  on public.profiles (suspended_at desc)
  where is_suspended = true;

-- Reinforce column-level grants on profiles (keep existing editable fields,
-- explicitly exclude is_admin, is_verified, is_suspended, suspended_at, suspended_reason).
revoke update on public.profiles from anon, authenticated;
grant update (
  first_name, last_name, username, department, bio,
  avatar_url, cover_url, display_name, location, level, interests, website
) on public.profiles to authenticated;

-- Defense-in-depth trigger preventing direct privilege/suspension tampering
-- even if table grants are ever misconfigured in the future.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.is_admin is distinct from old.is_admin
       or new.is_verified is distinct from old.is_verified
       or new.is_suspended is distinct from old.is_suspended
       or new.suspended_at is distinct from old.suspended_at
       or new.suspended_reason is distinct from old.suspended_reason then
      raise exception 'Permission denied: privileged profile fields cannot be modified directly';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_privileged on public.profiles;
create trigger profiles_protect_privileged
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

revoke execute on function public.protect_profile_privileged_columns() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. New moderation tables
-- ----------------------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'profile')),
  target_id uuid not null,
  reason text not null check (reason in (
    'harassment',
    'threats',
    'spam_scam',
    'impersonation',
    'inappropriate_content',
    'privacy_violation',
    'other'
  )),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  resolution_note text not null default '' check (char_length(resolution_note) <= 1000),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Upgrade existing public.reports table in place (preserves all existing rows & columns)
alter table public.reports
  add column if not exists target_id uuid,
  add column if not exists resolution_note text not null default '',
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- Safely backfill V45 columns from legacy columns when present
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and column_name = 'post_id'
  ) then
    execute $q$
      update public.reports
      set target_id = coalesce(post_id, comment_id, target_user_id, message_id)
      where target_id is null
    $q$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and column_name = 'admin_note'
  ) then
    execute $q$
      update public.reports
      set resolution_note = coalesce(admin_note, '')
      where resolution_note = '' and admin_note is not null and admin_note <> ''
    $q$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and column_name = 'handled_by'
  ) then
    execute $q$
      update public.reports
      set reviewed_by = handled_by
      where reviewed_by is null and handled_by is not null
    $q$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and column_name = 'handled_at'
  ) then
    execute $q$
      update public.reports
      set reviewed_at = handled_at
      where reviewed_at is null and handled_at is not null
    $q$;
  end if;
end $$;

create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists reports_reporter_idx on public.reports (reporter_id, created_at desc);
create index if not exists reports_target_idx on public.reports (target_type, target_id);

create unique index if not exists reports_unique_open_idx
  on public.reports (reporter_id, target_type, target_id)
  where status in ('open', 'reviewing') and target_id is not null;

drop trigger if exists reports_touch on public.reports;
create trigger reports_touch
  before update on public.reports
  for each row execute function public.touch_updated_at();

create table if not exists public.moderation_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in (
    'report_review',
    'post_remove',
    'post_restore',
    'comment_remove',
    'comment_restore',
    'user_suspend',
    'user_restore'
  )),
  target_type text not null check (target_type in ('report', 'post', 'comment', 'profile')),
  target_id uuid not null,
  reason text not null default '' check (char_length(reason) <= 1000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx on public.moderation_audit_log (created_at desc);
create index if not exists audit_log_target_idx on public.moderation_audit_log (target_type, target_id);
create index if not exists audit_log_admin_idx on public.moderation_audit_log (admin_id);

-- ----------------------------------------------------------------------------
-- 3. Security helper functions (strictly tied to auth.uid() & public.profiles)
-- ----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select p.is_admin and not p.is_suspended
      from public.profiles p
      where p.id = (select auth.uid())
    ),
    false
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select not p.is_suspended
      from public.profiles p
      where p.id = (select auth.uid())
    ),
    false
  );
$$;

-- Only checks block relationships involving the CURRENT authenticated user,
-- so callers cannot probe whether two arbitrary other users blocked each other.
create or replace function public.is_blocked_with(other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null or other_user is null then false
    else exists (
      select 1
      from public.user_blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = other_user)
         or (b.blocker_id = other_user and b.blocked_id = (select auth.uid()))
    )
  end;
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke execute on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

revoke execute on function public.is_blocked_with(uuid) from public;
grant execute on function public.is_blocked_with(uuid) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Report target validation trigger (prevents invalid/self reports)
-- ----------------------------------------------------------------------------
create or replace function public.validate_report_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  exists_flag boolean := false;
begin
  if new.target_type = 'post' then
    select exists(select 1 from public.posts where id = new.target_id) into exists_flag;
    if not exists_flag then
      raise exception 'Reported post was not found';
    end if;
  elsif new.target_type = 'comment' then
    select exists(select 1 from public.comments where id = new.target_id) into exists_flag;
    if not exists_flag then
      raise exception 'Reported comment was not found';
    end if;
  elsif new.target_type = 'profile' then
    if new.target_id = new.reporter_id then
      raise exception 'You cannot report your own profile';
    end if;
    select exists(select 1 from public.profiles where id = new.target_id) into exists_flag;
    if not exists_flag then
      raise exception 'Reported profile was not found';
    end if;
  end if;
  new.details := left(btrim(coalesce(new.details, '')), 1000);
  return new;
end;
$$;

drop trigger if exists reports_validate_target on public.reports;
create trigger reports_validate_target
  before insert on public.reports
  for each row execute function public.validate_report_target();

revoke execute on function public.validate_report_target() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Enable RLS & define grants/policies for new tables
-- ----------------------------------------------------------------------------
alter table public.user_blocks enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_audit_log enable row level security;

revoke all on public.user_blocks, public.reports, public.moderation_audit_log from anon, authenticated;

-- user_blocks: users manage only their own block list
grant select, insert (blocked_id), delete on public.user_blocks to authenticated;

drop policy if exists "Users read own blocks" on public.user_blocks;
create policy "Users read own blocks" on public.user_blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));

drop policy if exists "Users create own blocks" on public.user_blocks;
create policy "Users create own blocks" on public.user_blocks
  for insert to authenticated
  with check (blocker_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Users remove own blocks" on public.user_blocks;
create policy "Users remove own blocks" on public.user_blocks
  for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- reports: authenticated users can submit and view only their OWN reports;
-- only admins can read all reports. No direct update/delete for anyone.
grant select, insert (target_type, target_id, reason, details) on public.reports to authenticated;

drop policy if exists "Users submit own reports" on public.reports;
create policy "Users submit own reports" on public.reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Users read own reports or admin reads all" on public.reports;
create policy "Users read own reports or admin reads all" on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());

-- moderation_audit_log: read-only for admins; strictly append-only via RPCs
grant select on public.moderation_audit_log to authenticated;

drop policy if exists "Admins read audit log" on public.moderation_audit_log;
create policy "Admins read audit log" on public.moderation_audit_log
  for select to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. Tighten existing RLS policies for blocks, removals & suspensions
--    (NOTE: conversations & messages remain STRICTLY participant-only;
--    NO admin select policy is added to private messages.)
-- ----------------------------------------------------------------------------

-- Posts
drop policy if exists "Posts are public" on public.posts;
create policy "Posts are public" on public.posts
  for select using (
    (
      removed_at is null
      and not public.is_blocked_with(author_id)
    )
    or (select auth.uid()) = author_id
    or public.is_admin()
  );

drop policy if exists "Users create their own posts" on public.posts;
create policy "Users create their own posts" on public.posts
  for insert to authenticated
  with check ((select auth.uid()) = author_id and public.is_active_user());

-- Comments
drop policy if exists "Comments are public" on public.comments;
create policy "Comments are public" on public.comments
  for select using (
    (
      removed_at is null
      and not public.is_blocked_with(author_id)
      and exists (
        select 1 from public.posts p
        where p.id = post_id
          and p.removed_at is null
          and not public.is_blocked_with(p.author_id)
      )
    )
    or (select auth.uid()) = author_id
    or public.is_admin()
  );

drop policy if exists "Users comment as themselves" on public.comments;
create policy "Users comment as themselves" on public.comments
  for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and public.is_active_user()
    and exists (
      select 1 from public.posts p
      where p.id = post_id
        and p.removed_at is null
        and not public.is_blocked_with(p.author_id)
    )
  );

-- Post likes
drop policy if exists "Users like as themselves" on public.post_likes;
create policy "Users like as themselves" on public.post_likes
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.is_active_user()
    and exists (
      select 1 from public.posts p
      where p.id = post_id
        and p.removed_at is null
        and not public.is_blocked_with(p.author_id)
    )
  );

-- Conversations (strictly participant-only, block & suspension enforced)
drop policy if exists "Members start conversations" on public.conversations;
create policy "Members start conversations" on public.conversations
  for insert to authenticated
  with check (
    (select auth.uid()) in (user_a, user_b)
    and public.is_active_user()
    and not public.is_blocked_with(
      case when (select auth.uid()) = user_a then user_b else user_a end
    )
  );

-- Messages (strictly participant-only, block & suspension enforced on insert)
drop policy if exists "Members send messages" on public.messages;
create policy "Members send messages" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_active_user()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (select auth.uid()) in (c.user_a, c.user_b)
        and not public.is_blocked_with(
          case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
        )
    )
  );

-- Update start_conversation() to enforce suspension & block checks
create or replace function public.start_conversation(other uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  a uuid;
  b uuid;
  cid uuid;
begin
  if me is null then raise exception 'Not logged in'; end if;
  if not public.is_active_user() then raise exception 'Your account is currently suspended'; end if;
  if other is null or other = me then raise exception 'Choose someone else to chat with'; end if;
  if public.is_blocked_with(other) then raise exception 'Messaging is unavailable between these accounts'; end if;
  a := least(me, other);
  b := greatest(me, other);
  select id into cid from public.conversations where user_a = a and user_b = b;
  if cid is null then
    insert into public.conversations (user_a, user_b) values (a, b)
    on conflict (user_a, user_b) do nothing returning id into cid;
    if cid is null then
      select id into cid from public.conversations where user_a = a and user_b = b;
    end if;
  end if;
  return cid;
end;
$$;
revoke execute on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated;

-- Update notification triggers to respect blocks
create or replace function public.notify_on_like() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid; snippet text; blocked boolean;
begin
  select author_id, left(body, 120) into owner, snippet from public.posts where id = new.post_id;
  if owner is not null and owner <> new.user_id then
    select exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = owner and b.blocked_id = new.user_id)
         or (b.blocker_id = new.user_id and b.blocked_id = owner)
    ) into blocked;
    if not blocked then
      insert into public.notifications (user_id, actor_id, type, post_id, detail)
      values (owner, new.user_id, 'like', new.post_id, coalesce(snippet, ''));
    end if;
  end if;
  return new;
end; $$;

create or replace function public.notify_on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid; blocked boolean;
begin
  select author_id into owner from public.posts where id = new.post_id;
  if owner is not null and owner <> new.author_id then
    select exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = owner and b.blocked_id = new.author_id)
         or (b.blocker_id = new.author_id and b.blocked_id = owner)
    ) into blocked;
    if not blocked then
      insert into public.notifications (user_id, actor_id, type, post_id, detail)
      values (owner, new.author_id, 'comment', new.post_id, left(new.body, 160));
    end if;
  end if;
  return new;
end; $$;

create or replace function public.on_new_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record; recipient uuid; blocked boolean;
begin
  select user_a, user_b into c from public.conversations where id = new.conversation_id;
  recipient := case when c.user_a = new.sender_id then c.user_b else c.user_a end;
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = recipient and b.blocked_id = new.sender_id)
       or (b.blocker_id = new.sender_id and b.blocked_id = recipient)
  ) into blocked;
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  if not blocked then
    insert into public.notifications (user_id, actor_id, type, conversation_id, detail)
    values (recipient, new.sender_id, 'message', new.conversation_id, left(new.body, 160));
  end if;
  return new;
end; $$;

revoke execute on function public.notify_on_like(), public.notify_on_comment(), public.on_new_message() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. Audited Admin RPC Functions
--    Every function verifies public.is_admin() first, uses locked
--    search_path = '', and writes atomically to moderation_audit_log.
-- ----------------------------------------------------------------------------

create or replace function public.admin_get_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  return jsonb_build_object(
    'members', (select count(*) from public.profiles),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'reviewing_reports', (select count(*) from public.reports where status = 'reviewing'),
    'removed_posts', (select count(*) from public.posts where removed_at is not null),
    'removed_comments', (select count(*) from public.comments where removed_at is not null),
    'suspended_users', (select count(*) from public.profiles where is_suspended = true)
  );
end;
$$;

create or replace function public.admin_list_reports(
  p_status text default 'all',
  p_limit int default 100
)
returns table (
  id uuid,
  target_type text,
  target_id uuid,
  reason text,
  details text,
  status text,
  resolution_note text,
  created_at timestamptz,
  reviewed_at timestamptz,
  reporter_id uuid,
  reporter_name text,
  reviewer_name text,
  target_author_id uuid,
  target_author_name text,
  target_author_username text,
  target_author_suspended boolean,
  target_author_is_admin boolean,
  target_preview text,
  target_image_url text,
  target_removed boolean,
  target_parent_post_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 100), 1), 200);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  return query
  select
    r.id,
    r.target_type,
    r.target_id,
    r.reason,
    r.details,
    r.status,
    r.resolution_note,
    r.created_at,
    r.reviewed_at,
    r.reporter_id,
    coalesce(nullif(btrim(rep.display_name), ''), nullif(btrim(rep.first_name || ' ' || rep.last_name), ''), 'KabaLoop member') as reporter_name,
    coalesce(nullif(btrim(rev.display_name), ''), nullif(btrim(rev.first_name || ' ' || rev.last_name), ''), '') as reviewer_name,
    case
      when r.target_type = 'post' then p.author_id
      when r.target_type = 'comment' then cm.author_id
      when r.target_type = 'profile' then prof.id
    end as target_author_id,
    coalesce(
      nullif(btrim(ta.display_name), ''),
      nullif(btrim(ta.first_name || ' ' || ta.last_name), ''),
      'Unknown user'
    ) as target_author_name,
    coalesce(ta.username, '') as target_author_username,
    coalesce(ta.is_suspended, false) as target_author_suspended,
    coalesce(ta.is_admin, false) as target_author_is_admin,
    case
      when r.target_type = 'post' then left(coalesce(p.body, ''), 400)
      when r.target_type = 'comment' then left(coalesce(cm.body, ''), 400)
      when r.target_type = 'profile' then left(coalesce(prof.bio, ''), 400)
    end as target_preview,
    case
      when r.target_type = 'post' then p.image_url
      else null
    end as target_image_url,
    case
      when r.target_type = 'post' then (p.removed_at is not null)
      when r.target_type = 'comment' then (cm.removed_at is not null)
      else false
    end as target_removed,
    case
      when r.target_type = 'comment' then cm.post_id
      else null
    end as target_parent_post_id
  from public.reports r
  left join public.profiles rep on rep.id = r.reporter_id
  left join public.profiles rev on rev.id = r.reviewed_by
  left join public.posts p on r.target_type = 'post' and p.id = r.target_id
  left join public.comments cm on r.target_type = 'comment' and cm.id = r.target_id
  left join public.profiles prof on r.target_type = 'profile' and prof.id = r.target_id
  left join public.profiles ta on ta.id = case
    when r.target_type = 'post' then p.author_id
    when r.target_type = 'comment' then cm.author_id
    when r.target_type = 'profile' then prof.id
  end
  where coalesce(p_status, 'all') = 'all' or r.status = p_status
  order by
    case r.status when 'open' then 0 when 'reviewing' then 1 when 'resolved' then 2 else 3 end,
    r.created_at desc
  limit lim;
end;
$$;

create or replace function public.admin_review_report(
  p_report_id uuid,
  p_status text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  prev_status text;
  clean_note text := left(btrim(coalesce(p_note, '')), 1000);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if p_status not in ('open', 'reviewing', 'resolved', 'dismissed') then
    raise exception 'Invalid report status';
  end if;
  select status into prev_status from public.reports where id = p_report_id;
  if prev_status is null then
    raise exception 'Report not found';
  end if;
  update public.reports
  set status = p_status,
      resolution_note = clean_note,
      reviewed_by = me,
      reviewed_at = now()
  where id = p_report_id;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'reports' and column_name = 'admin_note'
  ) then
    update public.reports
    set admin_note = clean_note,
        handled_by = me,
        handled_at = now()
    where id = p_report_id;
  end if;

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason, metadata)
  values (
    me,
    'report_review',
    'report',
    p_report_id,
    clean_note,
    jsonb_build_object('previous_status', prev_status, 'new_status', p_status)
  );
end;
$$;

create or replace function public.admin_remove_post(
  p_post_id uuid,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean_reason text := left(btrim(coalesce(p_reason, '')), 1000);
  target_author uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  select author_id into target_author from public.posts where id = p_post_id;
  if target_author is null then
    raise exception 'Post not found';
  end if;
  update public.posts
  set removed_at = now(),
      removed_by = me,
      removal_reason = clean_reason
  where id = p_post_id;

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason, metadata)
  values (
    me,
    'post_remove',
    'post',
    p_post_id,
    clean_reason,
    jsonb_build_object('author_id', target_author)
  );
end;
$$;

create or replace function public.admin_restore_post(
  p_post_id uuid,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean_reason text := left(btrim(coalesce(p_reason, '')), 1000);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  update public.posts
  set removed_at = null,
      removed_by = null,
      removal_reason = ''
  where id = p_post_id;
  if not found then
    raise exception 'Post not found';
  end if;

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason)
  values (me, 'post_restore', 'post', p_post_id, clean_reason);
end;
$$;

create or replace function public.admin_remove_comment(
  p_comment_id uuid,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean_reason text := left(btrim(coalesce(p_reason, '')), 1000);
  target_author uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  select author_id into target_author from public.comments where id = p_comment_id;
  if target_author is null then
    raise exception 'Comment not found';
  end if;
  update public.comments
  set removed_at = now(),
      removed_by = me,
      removal_reason = clean_reason
  where id = p_comment_id;

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason, metadata)
  values (
    me,
    'comment_remove',
    'comment',
    p_comment_id,
    clean_reason,
    jsonb_build_object('author_id', target_author)
  );
end;
$$;

create or replace function public.admin_restore_comment(
  p_comment_id uuid,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean_reason text := left(btrim(coalesce(p_reason, '')), 1000);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  update public.comments
  set removed_at = null,
      removed_by = null,
      removal_reason = ''
  where id = p_comment_id;
  if not found then
    raise exception 'Comment not found';
  end if;

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason)
  values (me, 'comment_restore', 'comment', p_comment_id, clean_reason);
end;
$$;

create or replace function public.admin_set_suspension(
  p_target_user_id uuid,
  p_suspend boolean,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target_is_admin boolean;
  clean_reason text := left(btrim(coalesce(p_reason, '')), 1000);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if p_target_user_id is null then
    raise exception 'Target user required';
  end if;
  if p_target_user_id = me then
    raise exception 'You cannot suspend or restore your own admin account';
  end if;
  select is_admin into target_is_admin from public.profiles where id = p_target_user_id;
  if target_is_admin is null then
    raise exception 'Profile not found';
  end if;
  if target_is_admin then
    raise exception 'Admin accounts cannot be suspended from the moderation panel';
  end if;

  update public.profiles
  set is_suspended = p_suspend,
      suspended_at = case when p_suspend then now() else null end,
      suspended_reason = case when p_suspend then clean_reason else '' end
  where id = p_target_user_id;

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason)
  values (
    me,
    case when p_suspend then 'user_suspend' else 'user_restore' end,
    'profile',
    p_target_user_id,
    clean_reason
  );
end;
$$;

create or replace function public.admin_list_removed_content(p_limit int default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
  posts_json jsonb;
  comments_json jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  select coalesce(jsonb_agg(row_to_json(x)), '[]'::jsonb) into posts_json
  from (
    select p.id, p.body, p.image_url, p.removed_at, p.removal_reason,
           coalesce(nullif(btrim(pr.display_name), ''), nullif(btrim(pr.first_name || ' ' || pr.last_name), ''), 'KabaLoop member') as author_name
    from public.posts p
    left join public.profiles pr on pr.id = p.author_id
    where p.removed_at is not null
    order by p.removed_at desc
    limit lim
  ) x;

  select coalesce(jsonb_agg(row_to_json(x)), '[]'::jsonb) into comments_json
  from (
    select c.id, c.post_id, c.body, c.removed_at, c.removal_reason,
           coalesce(nullif(btrim(pr.display_name), ''), nullif(btrim(pr.first_name || ' ' || pr.last_name), ''), 'KabaLoop member') as author_name
    from public.comments c
    left join public.profiles pr on pr.id = c.author_id
    where c.removed_at is not null
    order by c.removed_at desc
    limit lim
  ) x;

  return jsonb_build_object('posts', posts_json, 'comments', comments_json);
end;
$$;

create or replace function public.admin_list_suspended_users(p_limit int default 50)
returns table (
  id uuid,
  display_name text,
  username text,
  role text,
  suspended_at timestamptz,
  suspended_reason text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  return query
  select
    p.id,
    coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.first_name || ' ' || p.last_name), ''), 'KabaLoop member') as display_name,
    coalesce(p.username, '') as username,
    p.role,
    p.suspended_at,
    p.suspended_reason
  from public.profiles p
  where p.is_suspended = true
  order by p.suspended_at desc nulls last
  limit lim;
end;
$$;

-- Restrict execute permissions strictly to authenticated users (and every RPC
-- independently enforces public.is_admin() inside).
revoke execute on function public.admin_get_dashboard_stats() from public, anon;
grant execute on function public.admin_get_dashboard_stats() to authenticated;

revoke execute on function public.admin_list_reports(text, int) from public, anon;
grant execute on function public.admin_list_reports(text, int) to authenticated;

revoke execute on function public.admin_review_report(uuid, text, text) from public, anon;
grant execute on function public.admin_review_report(uuid, text, text) to authenticated;

revoke execute on function public.admin_remove_post(uuid, text) from public, anon;
grant execute on function public.admin_remove_post(uuid, text) to authenticated;

revoke execute on function public.admin_restore_post(uuid, text) from public, anon;
grant execute on function public.admin_restore_post(uuid, text) to authenticated;

revoke execute on function public.admin_remove_comment(uuid, text) from public, anon;
grant execute on function public.admin_remove_comment(uuid, text) to authenticated;

revoke execute on function public.admin_restore_comment(uuid, text) from public, anon;
grant execute on function public.admin_restore_comment(uuid, text) to authenticated;

revoke execute on function public.admin_set_suspension(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_suspension(uuid, boolean, text) to authenticated;

revoke execute on function public.admin_list_removed_content(int) from public, anon;
grant execute on function public.admin_list_removed_content(int) to authenticated;

revoke execute on function public.admin_list_suspended_users(int) from public, anon;
grant execute on function public.admin_list_suspended_users(int) to authenticated;
