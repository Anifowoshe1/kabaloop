# KabaLoop V46 Setup Guide — Full Platform Release

V46 ships all major remaining platform milestones in **one additive, idempotent migration** (`supabase/005_v46_full_platform.sql`):

1. **Student Verification** (`verification.html` + **Verifications** tab in `admin.html`)
2. **Real Follows & People Directory** (`people.html` + follow notifications)
3. **Shared Campus Communities** (`communities.html` — create, join/leave, delete own)
4. **Shared Campus Events** (`events.html` — create, RSVP, delete own)
5. **Shared Campus Marketplace** (`marketplace.html` — create listing, mark sold, message seller, delete own)
6. **Admin-only Sidebar Link** (`js/kl-supabase.js` — shows **Admin console** in the sidebar *only* for verified admins; RLS still enforces all security)

## Step 1: Run `005_v46_full_platform.sql` in Supabase
1. Open your Supabase project → **SQL Editor** → **`+`** (new query).
2. Open `supabase/005_v46_full_platform.sql`, press **`Ctrl+A`** → **`Ctrl+C`**.
3. Paste into the SQL Editor and click **Run** (if the warning popup appears for `drop policy if exists`, click **Run query**).
4. Confirm **`Success. No rows returned`**.

All existing users, admin status, posts, comments, likes, chats, notifications, reports, blocks, and audit log entries are **preserved**.

## Step 2: Upload the V46 files to GitHub
Remember that GitHub's web uploader skips subfolders when dragged alongside top-level files! Upload in **two quick batches**:
1. Main repo (`https://github.com/Anifowoshe1/kabaloop`): **Add file → Upload files** → drag:
   - `admin.html`
   - `communities.html`
   - `events.html`
   - `marketplace.html`
   - `notifications.html`
   - `people.html`
   - `verification.html`
   - `SUPABASE_V46_SETUP.md`
2. **`js` folder** (`https://github.com/Anifowoshe1/kabaloop/tree/main/js`): **Add file → Upload files** → drag:
   - `kl-supabase.js`
3. *(Backup)* **`supabase` folder** (`https://github.com/Anifowoshe1/kabaloop/tree/main/supabase`): **Add file → Upload files** → drag:
   - `005_v46_full_platform.sql`

Wait 1–2 minutes, then press **`Ctrl+Shift+R`** on your live site.

## Pre-Launch Checklist (Before Opening Publicly to All Students)
- Configure a **custom SMTP provider** in Supabase Authentication → Email (built-in sender is rate-limited).
- Enable **Email Confirmation** in Supabase Auth settings.
- Review and finalize `legal.html` (Privacy Policy, Terms of Use, Community Guidelines) for your jurisdiction.
- Test with a second account in Incognito: sign up, submit a verification request, approve it in `admin.html`, follow someone, join a community, RSVP to an event, and post a marketplace listing.
