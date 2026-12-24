-- ============================================================================
-- KabaLoop V47: Anonymous Verification Notifications
-- Additive & idempotent: preserves all existing data, accounts, admins,
-- posts, comments, likes, chats, notifications, reports, blocks & audit log.
--
-- What this does:
-- 1. Updates admin_review_verification() so verification notifications are
--    sent as system messages (actor_id = null) instead of exposing the
--    reviewing administrator's personal full name.
-- 2. Keeps moderation_audit_log.admin_id populated so admins still have full
--    internal accountability.
-- 3. Clears actor_id on any existing 'verification' notifications so older
--    notices also appear from "KabaLoop" rather than a personal name.
-- ============================================================================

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

  -- actor_id is intentionally NULL so the member sees "KabaLoop" rather than
  -- the reviewing administrator's personal full name.
  insert into public.notifications (user_id, actor_id, type, detail)
  values (
    target_uid,
    null,
    'verification',
    case when p_decision = 'approved'
      then 'Your account has been verified as a KabaLoop student.'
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

revoke execute on function public.admin_review_verification(uuid, text, text) from public, anon;
grant execute on function public.admin_review_verification(uuid, text, text) to authenticated;

-- Remove personal actor_id from any previously sent verification notifications
update public.notifications
set actor_id = null
where type = 'verification' and actor_id is not null;
