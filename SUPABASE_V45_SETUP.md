# KabaLoop V45 Setup Guide — Moderation, Reporting, Blocking & Admin Console

This release adds **database-enforced** reporting, blocking, soft content removal, account suspension, and an audited administrator dashboard. Existing user accounts, admin flags, posts, comments, likes, conversations, messages, and notifications are **preserved**.

## 1. Apply the SQL Migration in Supabase

1. Open your Supabase project dashboard (`bzeirednjrrfocgrjhpq`).
2. Go to **SQL Editor** → **New query**.
3. Open `supabase/004_moderation.sql`, copy the entire file, and paste it into the SQL Editor.
4. Click **Run**.
   - The script is **additive and idempotent** — it uses `add column if not exists`, `create table if not exists`, `create index if not exists`, and `drop policy if exists` / `create policy`.
   - It does **not** truncate, drop, or overwrite any existing rows in `profiles`, `posts`, `comments`, `post_likes`, `conversations`, `messages`, or `notifications`.
   - It does **not** reset `is_admin` on your existing admin account.

## 2. Verify Your Existing Admin Account

Run this read-only query in the Supabase SQL Editor to confirm your admin account is preserved:

```sql
select id, first_name, last_name, username, is_admin, is_suspended
from public.profiles
where is_admin = true;
```

Only if you ever need to grant admin access to another trusted account, run this manually in the SQL Editor (replace the email):

```sql
update public.profiles p
set is_admin = true
from auth.users u
where u.id = p.id
  and u.email = 'trusted-admin@example.com';
```

Ordinary users can never set `is_admin`, `is_verified`, `is_suspended`, `suspended_at`, or `suspended_reason` from the browser. Both column-level grants and a `BEFORE UPDATE` trigger block direct modification.

## 3. Security Verification Checklist (Run After Applying SQL)

1. **Ordinary user cannot access admin console or RPCs**:
   - Sign in with a normal (non-admin) account and open `admin.html`.
   - Confirm you see **Administrator access required**.
   - Confirm calling `supabase.rpc('admin_get_dashboard_stats')` or `supabase.rpc('admin_list_reports')` returns `Admin access required`.
2. **Ordinary user cannot read other people's reports**:
   - Submit a report as User A; sign in as User B and check `safety.html` → User A's report must **not** appear.
3. **Database-enforced blocking**:
   - Block User B as User A (from a post on `index.html`, from `messages.html`, or from `safety.html`).
   - Confirm User B's posts and comments disappear from User A's feed on reload.
   - Confirm neither user can send new messages to the other or call `start_conversation`.
   - Unblock User B from `safety.html` or `messages.html` and confirm access resumes.
4. **Private message privacy for admins**:
   - Sign in as an admin and open `admin.html` — confirm there is **no** private-message viewer.
   - Confirm `conversations` and `messages` RLS policies remain strictly `(select auth.uid()) in (user_a, user_b)`.
5. **Moderation & audit trail**:
   - Open `admin.html` as your admin account.
   - Mark a test report `reviewing` or `dismissed` and confirm a row appears in the **Audit log** tab.
   - Test removing a post/comment and restoring it from the **Removed content** tab.
   - Test suspending a non-admin test account (confirm it cannot post, comment, like, or message) and restoring it from the **Suspended accounts** tab.
6. **Existing flows unaffected**:
   - Verify sign-in/sign-out, creating/deleting your own posts, liking, commenting, 1:1 messaging, and notifications still work as before.

## 4. Deploy Updated Frontend

Upload/push all updated files to your GitHub Pages repository (`Anifowoshe1/kabaloop`), especially:
- `js/kl-supabase.js`
- `js/kl-moderation.js` *(new)*
- `index.html`
- `messages.html`
- `safety.html`
- `admin.html`
- `profile.html`
- `questions.html`, `study-hub.html`, `verification.html` *(fixed duplicate `</main>` tag)*
- `supabase/004_moderation.sql` *(new)*
- `SUPABASE_V45_SETUP.md` *(new)*

## 5. Rollback Notes

If you ever need to revert frontend changes, redeploy the previous commit. To temporarily remove moderation RPCs without deleting data, you can revoke execute privileges on `admin_*` functions in the SQL Editor while keeping `reports`, `user_blocks`, and `moderation_audit_log` intact.
