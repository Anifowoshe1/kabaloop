-- ============================================================================
-- KabaLoop V46: Full Platform Upgrade
--   1. Student Verification Requests + Admin Approval Queue
--   2. Real Follows Graph + Follow Notifications
--   3. Shared Campus Communities + Memberships
--   4. Shared Campus Events + RSVPs
--   5. Shared Campus Marketplace Listings
--   6. Expanded Audit Log & Notification Types
--
-- Run this migration AFTER 001_profiles.sql, 002_posts_storage.sql,
-- 003_messages_notifications.sql, and 004_moderation.sql.
--
-- Additive & idempotent: preserves all existing data, accounts, admins,
-- posts, comments, likes, chats, notifications, reports, blocks & audit log.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Safely expand CHECK constraints on notifications & moderation_audit_log
-- ----------------------------------------------------------------------------
do $$
declare
  c record;
begin
  -- Expand notifications.type to include 'follow' and 'verification'
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.notifications'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
  loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
  alter table public.notifications
    add constraint notifications_type_check
    check (type in ('like', 'comment', 'message', 'follow', 'verification'));

  -- Expand moderation_audit_log.action & target_type for V46 moderation actions
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.moderation_audit_log'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%action%'
        or pg_get_constraintdef(oid) ilike '%target_type%'
      )
  loop
    execute format('alter table public.moderation_audit_log drop constraint %I', c.conname);
  end loop;
  alter table public.moderation_audit_log
    add constraint moderation_audit_log_action_check
    check (action in (
      'report_review',
      'post_remove', 'post_restore',
      'comment_remove', 'comment_restore',
      'user_suspend', 'user_restore',
      'verification_approve', 'verification_reject',
      'community_remove', 'event_remove', 'listing_remove'
    ));
  alter table public.moderation_audit_log
    add constraint moderation_audit_log_target_type_check
    check (target_type in (
      'report', 'post', 'comment', 'profile',
      'verification', 'community', 'event', 'listing'
    ));
end $$;

-- ----------------------------------------------------------------------------
-- 2. Follows graph
-- ----------------------------------------------------------------------------
create table if not exists public.follows (
  follower_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);

alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select on public.follows to anon, authenticated;
grant insert (following_id), delete on public.follows to authenticated;

drop policy if exists "Follows are viewable" on public.follows;
create policy "Follows are viewable" on public.follows
  for select using (
    not public.is_blocked_with(follower_id)
    and not public.is_blocked_with(following_id)
  );

drop policy if exists "Users follow as themselves" on public.follows;
create policy "Users follow as themselves" on public.follows
  for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and public.is_active_user()
    and not public.is_blocked_with(following_id)
  );

drop policy if exists "Users unfollow their own follows" on public.follows;
create policy "Users unfollow their own follows" on public.follows
  for delete to authenticated
  using (follower_id = (select auth.uid()));

create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  blocked boolean;
begin
  if new.following_id <> new.follower_id then
    select exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = new.following_id and b.blocked_id = new.follower_id)
         or (b.blocker_id = new.follower_id and b.blocked_id = new.following_id)
    ) into blocked;
    if not blocked then
      insert into public.notifications (user_id, actor_id, type, detail)
      values (new.following_id, new.follower_id, 'follow', 'started following you');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists follow_notify on public.follows;
create trigger follow_notify
  after insert on public.follows
  for each row execute function public.notify_on_follow();

revoke execute on function public.notify_on_follow() from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Student Verification Requests
-- ----------------------------------------------------------------------------
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  department text not null check (char_length(department) between 2 and 120),
  level text not null default '' check (char_length(level) <= 40),
  method text not null default '' check (char_length(method) <= 100),
  school_email text not null default '' check (char_length(school_email) <= 160),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text not null default '' check (char_length(admin_note) <= 500),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists verification_user_idx on public.verification_requests (user_id, created_at desc);
create index if not exists verification_status_idx on public.verification_requests (status, created_at desc);
create unique index if not exists verification_one_pending_idx
  on public.verification_requests (user_id)
  where status = 'pending';

drop trigger if exists verification_requests_touch on public.verification_requests;
create trigger verification_requests_touch
  before update on public.verification_requests
  for each row execute function public.touch_updated_at();

alter table public.verification_requests enable row level security;
revoke all on public.verification_requests from anon, authenticated;
grant select, insert (full_name, department, level, method, school_email, note)
  on public.verification_requests to authenticated;

drop policy if exists "Users read own verification or admin reads all" on public.verification_requests;
create policy "Users read own verification or admin reads all" on public.verification_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Users submit own verification request" on public.verification_requests;
create policy "Users submit own verification request" on public.verification_requests
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user());

-- ----------------------------------------------------------------------------
-- 4. Shared Campus Communities & Memberships
-- ----------------------------------------------------------------------------
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  category text not null default 'Community' check (char_length(category) <= 40),
  description text not null default '' check (char_length(description) <= 400),
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists communities_created_idx on public.communities (created_at desc);

create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index if not exists community_members_user_idx on public.community_members (user_id);

alter table public.communities enable row level security;
alter table public.community_members enable row level security;

revoke all on public.communities, public.community_members from anon, authenticated;
grant select on public.communities, public.community_members to anon, authenticated;
grant insert (name, category, description), delete on public.communities to authenticated;
grant insert (community_id), delete on public.community_members to authenticated;

drop policy if exists "Active communities are public" on public.communities;
create policy "Active communities are public" on public.communities
  for select using (removed_at is null or public.is_admin());

drop policy if exists "Active users create communities" on public.communities;
create policy "Active users create communities" on public.communities
  for insert to authenticated
  with check (creator_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Creators delete own communities" on public.communities;
create policy "Creators delete own communities" on public.communities
  for delete to authenticated
  using (creator_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Community memberships are public" on public.community_members;
create policy "Community memberships are public" on public.community_members
  for select using (true);

drop policy if exists "Users join communities as themselves" on public.community_members;
create policy "Users join communities as themselves" on public.community_members
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Users leave communities" on public.community_members;
create policy "Users leave communities" on public.community_members
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 5. Shared Campus Events & RSVPs
-- ----------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  category text not null default 'Campus' check (char_length(category) <= 40),
  event_date date not null,
  event_time text not null default '' check (char_length(event_time) <= 40),
  location text not null default '' check (char_length(location) <= 140),
  description text not null default '' check (char_length(description) <= 600),
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists events_date_idx on public.events (event_date asc);

create table if not exists public.event_rsvps (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;

revoke all on public.events, public.event_rsvps from anon, authenticated;
grant select on public.events, public.event_rsvps to anon, authenticated;
grant insert (title, category, event_date, event_time, location, description), delete on public.events to authenticated;
grant insert (event_id), delete on public.event_rsvps to authenticated;

drop policy if exists "Active events are public" on public.events;
create policy "Active events are public" on public.events
  for select using (removed_at is null or public.is_admin());

drop policy if exists "Active users create events" on public.events;
create policy "Active users create events" on public.events
  for insert to authenticated
  with check (creator_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Creators delete own events" on public.events;
create policy "Creators delete own events" on public.events
  for delete to authenticated
  using (creator_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Event RSVPs are public" on public.event_rsvps;
create policy "Event RSVPs are public" on public.event_rsvps
  for select using (true);

drop policy if exists "Users RSVP as themselves" on public.event_rsvps;
create policy "Users RSVP as themselves" on public.event_rsvps
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Users remove own RSVP" on public.event_rsvps;
create policy "Users remove own RSVP" on public.event_rsvps
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 6. Shared Campus Marketplace Listings
-- ----------------------------------------------------------------------------
create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  category text not null default 'Other' check (char_length(category) <= 40),
  price_ngn integer not null default 0 check (price_ngn >= 0 and price_ngn <= 100000000),
  condition text not null default 'Used' check (condition in ('New', 'Like new', 'Used', 'Service')),
  location text not null default '' check (char_length(location) <= 120),
  description text not null default '' check (char_length(description) <= 800),
  is_sold boolean not null default false,
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists marketplace_created_idx on public.marketplace_listings (created_at desc);

alter table public.marketplace_listings enable row level security;
revoke all on public.marketplace_listings from anon, authenticated;
grant select on public.marketplace_listings to anon, authenticated;
grant insert (title, category, price_ngn, condition, location, description),
      update (title, price_ngn, condition, location, description, is_sold),
      delete on public.marketplace_listings to authenticated;

drop policy if exists "Active listings are public" on public.marketplace_listings;
create policy "Active listings are public" on public.marketplace_listings
  for select using (
    (removed_at is null and not public.is_blocked_with(seller_id))
    or seller_id = (select auth.uid())
    or public.is_admin()
  );

drop policy if exists "Active users create listings" on public.marketplace_listings;
create policy "Active users create listings" on public.marketplace_listings
  for insert to authenticated
  with check (seller_id = (select auth.uid()) and public.is_active_user());

drop policy if exists "Sellers update own listings" on public.marketplace_listings;
create policy "Sellers update own listings" on public.marketplace_listings
  for update to authenticated
  using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()));

drop policy if exists "Sellers delete own listings" on public.marketplace_listings;
create policy "Sellers delete own listings" on public.marketplace_listings
  for delete to authenticated
  using (seller_id = (select auth.uid()) or public.is_admin());

-- ----------------------------------------------------------------------------
-- 7. Admin RPCs for Student Verification & Extended Dashboard Stats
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
    'suspended_users', (select count(*) from public.profiles where is_suspended = true),
    'pending_verifications', (select count(*) from public.verification_requests where status = 'pending'),
    'communities', (select count(*) from public.communities where removed_at is null),
    'events', (select count(*) from public.events where removed_at is null),
    'listings', (select count(*) from public.marketplace_listings where removed_at is null and is_sold = false)
  );
end;
$$;

create or replace function public.admin_list_verifications(
  p_status text default 'all',
  p_limit int default 100
)
returns table (
  id uuid,
  user_id uuid,
  full_name text,
  department text,
  level text,
  method text,
  school_email text,
  note text,
  status text,
  admin_note text,
  created_at timestamptz,
  reviewed_at timestamptz,
  user_display_name text,
  user_username text,
  user_is_verified boolean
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
    vr.id,
    vr.user_id,
    vr.full_name,
    vr.department,
    vr.level,
    vr.method,
    vr.school_email,
    vr.note,
    vr.status,
    vr.admin_note,
    vr.created_at,
    vr.reviewed_at,
    coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.first_name || ' ' || p.last_name), ''), 'KabaLoop member') as user_display_name,
    coalesce(p.username, '') as user_username,
    coalesce(p.is_verified, false) as user_is_verified
  from public.verification_requests vr
  left join public.profiles p on p.id = vr.user_id
  where coalesce(p_status, 'all') = 'all' or vr.status = p_status
  order by case vr.status when 'pending' then 0 when 'approved' then 1 else 2 end, vr.created_at desc
  limit lim;
end;
$$;

create or replace function public.admin_review_verification(
  p_request_id uuid,
  p_decision text,
  p_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  target_uid uuid;
  clean_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select user_id into target_uid from public.verification_requests where id = p_request_id;
  if target_uid is null then
    raise exception 'Verification request not found';
  end if;

  update public.verification_requests
  set status = p_decision,
      admin_note = clean_note,
      reviewed_by = me,
      reviewed_at = now()
  where id = p_request_id;

  update public.profiles
  set is_verified = (p_decision = 'approved')
  where id = target_uid;

  insert into public.notifications (user_id, actor_id, type, detail)
  values (
    target_uid,
    me,
    'verification',
    case when p_decision = 'approved'
      then 'Your student verification was approved.'
      else 'Your student verification request was not approved.' || case when clean_note <> '' then ' Note: ' || clean_note else '' end
    end
  );

  insert into public.moderation_audit_log (admin_id, action, target_type, target_id, reason, metadata)
  values (
    me,
    case when p_decision = 'approved' then 'verification_approve' else 'verification_reject' end,
    'verification',
    p_request_id,
    clean_note,
    jsonb_build_object('user_id', target_uid)
  );
end;
$$;

revoke execute on function public.admin_get_dashboard_stats() from public, anon;
grant execute on function public.admin_get_dashboard_stats() to authenticated;

revoke execute on function public.admin_list_verifications(text, int) from public, anon;
grant execute on function public.admin_list_verifications(text, int) to authenticated;

revoke execute on function public.admin_review_verification(uuid, text, text) from public, anon;
grant execute on function public.admin_review_verification(uuid, text, text) to authenticated;
