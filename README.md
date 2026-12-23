# KabaLoop homepage prototype

A responsive social-community homepage concept for Kogi State University, Kabba.

## Run it
1. Extract the ZIP.
2. Open `index.html` in a browser, or open the folder in VS Code.
3. Optional: use the VS Code Live Server extension for a local preview.

## What's included
- Light mode as the default, based on the original homepage direction
- One-click dark/light theme toggle in the top navigation
- Responsive desktop, tablet and mobile layouts
- KabaLoop purple, pink, orange and cyan brand palette
- Campus stories, feed cards, trending panel, events and campus business panels
- Feed filters (For you, Trending, Following)
- Like buttons with local counters
- Create-post modal that adds a local preview post
- Mobile bottom navigation

## Important
This is a frontend prototype. Posts, likes and preview posts are stored only in the current page session. Login, real student verification, database persistence, image/video uploads, live chat, notifications, moderation and admin tools need a backend and are not connected yet.

KabaLoop is an independent community concept and is not represented as an official university platform.


## Account pages (new in this build)
- Open `auth.html` for the login and create-account experience.
- Account roles: KSU Kabba student, lecturer/staff, campus business, and general community member.
- Student verification is presented as a separate review process, not an automatic badge.
- The forms are frontend previews only. They do not create accounts or transmit/store passwords.
- The light/dark preference is shared between the homepage and account page in the same browser.


## Motion and animation update
- Animated ambient colour orbs, entrance transitions, logo pulse, subtle shimmer, hover interactions and button sheen added to `auth.html`.
- Respects the operating system's reduced-motion preference.


## Homepage motion refinement
- Added restrained hover feedback, a gentle hero entrance, and slow hero-orbit movement.
- No constant flashy effects or distracting looping elements; respects reduced-motion preferences.


## Icon system update
- Replaced decorative emoji icons in homepage and account UI with Lucide outline icons.
- Added Lucide rendering for dynamically-created preview posts.
- Removed emoji decoration from sample feed copy and section headings.
- Lucide loads from its public CDN, so an internet connection is needed for icon assets.


## Multi-page navigation and typography update
- Added dedicated Explore, Cruise & Confessions, Campus Events, Marketplace, Messages and Profile pages.
- Shared navigation works across desktop and mobile layouts.
- Updated typography to Manrope for interface text and Plus Jakarta Sans for headings and brand display.
- Replaced legacy decorative symbols with Lucide icon markup across the shared navigation and page chrome.
- Every page shares the light/dark theme preference.
- New pages contain clearly labelled sample/preview content; they are not connected to a live campus database or messaging backend.


## Lucide icon loading fix
All pages now use a pinned Lucide UMD build instead of the ambiguous `@latest` package root. The script uses the explicit `dist/umd/lucide.min.js` path and falls back to jsDelivr if the unpkg request fails. Icon initialization checks `window.lucide` before calling `createIcons()`, preventing a `lucide is not defined` exception when a CDN is unavailable. An unrelated malformed CSS pseudo-element declaration on the homepage was also corrected. An internet connection is still required to load the hosted icon library.

## V12 Home Feed update
- The Home Feed now supports local post creation with optional image previews (up to 2 MB per image).
- New posts are saved in the current browser using local storage and reappear on reload.
- Likes, comment threads, and share/copy actions are interactive local previews.
- Story shortcuts respond to clicks; the first opens the post composer.
- These interactions are frontend demonstrations only. A shared live community requires authentication, a database, file storage, and backend/API integration.


## V15 Confessions & Cruise
- Anonymous-style confession, cruise and campus question composer.
- Local browser storage for posts created in this prototype.
- Feed filters, latest/popular sorting, likes and comment previews.
- Report action preview and visible community safety reminders.
- Sample posts are labelled as community preview content.
- This is not real anonymity or server-side moderation; production use requires authentication, backend storage, moderation workflows and privacy controls.


## V19 Notifications & Activity Centre
- Added a dedicated Notifications page and navigation links across the site.
- Activity feed includes sample likes, comments, mentions, follows, messages and campus-event updates.
- Filter activity by all, unread or mentions; mark individual/all items as read; remove individual alerts or clear the feed.
- Notification category preferences are stored in the browser.
- Demo activity is local sample data, not live notifications; production alerts require backend event delivery and user accounts.


## V20 Settings & Preferences
- Added a dedicated Settings page and shortcuts across the site.
- Theme, reduced-motion, notification category and privacy-preview preferences.
- Reset local preferences and clear local activity preview actions.
- Settings are browser-local previews, not server-side account controls.

## V21 Profile customisation
- Added an Edit Profile page for display name, username, profile type, bio, campus details, interests and an optional website link.
- Added profile-photo and cover-image previews with a 2 MB per-image limit.
- Profile details are saved in local storage and displayed on the Profile page.
- These are local frontend previews; real accounts, image storage and privacy enforcement require backend integration.


## V22 Campus Communities
- Added a dedicated Campus Communities page with academic, creative, lifestyle and career group discovery.
- Filter communities by category and join/leave a group.
- Membership state is saved in local browser storage for this prototype.

## V23 Saved Posts
- Added a Saved Posts page and Save controls to home feed posts, including posts created in the local composer.
- Saved post snapshots are stored in local browser storage and can be removed from the saved collection.
- Added Communities and Saved Posts navigation links across the existing pages.
- These features are frontend previews; shared memberships and saved collections require user accounts and backend storage.


## V24 People Directory
- Added a People directory with searchable sample profiles for students, creators and campus businesses.
- Filter profiles by category and follow/unfollow profiles.
- Following state is saved in local browser storage. Profiles are sample content, not verified real users.

## V25 Campus Polls
- Added a Campus Polls page with sample polls, one-vote-per-poll local voting and percentage results.
- Users can create a poll with a question and two to four options.
- Polls and votes are saved in local browser storage on the current device only.
- Added People and Campus polls links to the desktop navigation across the site.
- These are frontend previews; shared profiles, real accounts, campus-wide voting and moderation require a backend.


## V26 Study Hub
- Added a Study Hub with searchable sample learning resources and category filters.
- Save and remove resources locally in the browser.
- Resource entries are sample previews; no official course documents are hosted.

## V27 Campus Q&A
- Added a campus question board with topic filters, question submission and helpful votes.
- New questions and votes are saved locally on the current device.
- Questions and answers are not shared across users; production requires accounts, backend storage, moderation and reporting.


## V28 Lost & Found
- Added a Lost & Found board with lost/found listings, search and category/status filters.
- Users can publish local listings and mark their own listings resolved or reopen them.
- Added safety guidance to avoid exposing sensitive personal information and to verify ownership safely.
- Listings are stored in browser local storage; sample listings are demonstrations.

## V29 Opportunities Board
- Added an opportunities directory for internships, scholarships, competitions, volunteering and student jobs.
- Search and filter sample opportunities, sort by target date and save/unsave listings locally.
- Added scam-awareness guidance: verify organisers independently and never pay to secure an opportunity.
- Listings are illustrative previews, not verified or live openings.
- Added navigation links for both features across the site.


## V30 Study Planner
- Personal task planner for assignments, classes, reading, revision and exams.
- Add due dates and priorities, mark tasks complete, filter open/completed and delete tasks.
- Data is stored locally in the current browser only.

## V31 KabaLoop Help Desk
- Frontend support-request form with categories and priority.
- Review locally saved requests on the same device.
- Clearly explains that no live support team is notified in this prototype.
- Do not enter passwords or sensitive information.

Both pages are frontend demonstrations. Shared accounts, real support ticket routing and secure server storage are still required for production.


## V32 Student Verification Centre
- Added a student verification application preview with department, level, verification method and optional school email.
- Applications are saved locally and clearly marked as drafts; no evidence files are uploaded and no staff are notified.
- Includes privacy guidance and clarifies that a badge would not imply university endorsement.

## V33 Safety & Reporting Centre
- Added a safety report form for harassment, threats, scams, impersonation, inappropriate content and privacy concerns.
- Added a local blocked-account list with remove controls.
- Includes practical safety guidance and urgent-risk direction.
- Reports and block lists are browser-local demos; they do not enforce blocks or notify moderators.
- Added both pages to desktop and mobile navigation across the project.


## V34 Admin Dashboard (prototype)
- Added an administrator dashboard concept with local counts for verification drafts and safety reports.
- Shows local submissions only; does not provide real admin access, approve accounts or moderate live content.
- Production admin roles and moderation must be enforced by the backend, never by frontend-only controls.

## V35 Guidelines & Legal Centre
- Added draft community guidelines, privacy principles and terms-of-use planning checklist.
- These are not final legal documents and require review for the jurisdictions where the platform will operate.

## V36 Creator Studio
- Added a creator idea board with local save/delete actions and content-safety reminders.
- Ideas are stored in the current browser; there is no media publishing service.

## V37 My Activity
- Added a local activity snapshot and shortcuts to saved posts, communities, planner and settings.
- Counts are based on browser storage keys and are not authoritative account analytics.

## V38–V39 Final frontend polish
- Added visible keyboard focus styles and reduced-motion support across pages.
- Added responsive metadata where missing and consistent polish styles.
- Reviewed local navigation references and script syntax for the final frontend bundle.

## Remaining work before a real public launch
1. Backend and database: accounts, profiles, posts, comments, reactions, follows, groups, polls, events, listings and support tickets.
2. Secure authentication: email verification, password reset, session management and optional MFA.
3. Role-based authorisation: student, lecturer/staff, business, general user, moderator and administrator.
4. Real-time services: messages, notifications, media uploads and moderation queues.
5. Student verification review: protected evidence upload, reviewer access, retention/deletion policy and audit trail.
6. Safety operations: server-enforced blocks, report handling, moderation decisions, appeals and escalation procedures.
7. Legal and compliance: final privacy policy, terms, cookie/analytics choices, community rules and age/eligibility policy.
8. Deployment: domain, HTTPS, environment secrets, backups, monitoring, rate limits and incident response.
9. Testing: accessibility, mobile browsers, load/security testing, data export/deletion and a closed student pilot.

This ZIP is a consolidated frontend prototype. Browser-local data is not shared between users or devices. No feature should be described as live until its backend and operational workflow have been implemented and tested.


## Mobile and feed quality fixes
- Replaced long, overcrowded mobile navigation bars with a consistent five-item navigation: Home, Explore, Create, Chats and Profile.
- Added safe-area spacing for modern phones and ensured page content is not hidden behind the fixed navigation.
- The Create tab opens the existing post composer from any page.
- Replaced empty verified markers with visible Lucide badge-check icons and accessible labels.
- Reworked the homepage's oversized gradient post artwork into compact, readable post visuals with no overlapping headline text.
- Kept desktop sidebar navigation intact.

## V42 Navigation and profile photo corrections
- Removed Create from the mobile bottom navigation on every page; it now shows Home, Explore, Chats and Profile.
- Homepage only: the mobile top bar has a Create Post button (opens the existing composer) next to Join KabaLoop. The homepage feed composer and the rest of the homepage are unchanged.
- Removed the Join KabaLoop button from the top bar of every other page.
- Profile: the profile picture is still the main image. The cover photo can now be changed or removed directly on the profile page, and Edit Profile has a Remove option for the cover photo.

## V43 Homepage Create tab and quality fixes
- Homepage only: Create is back in the mobile bottom navigation (Home, Explore, Create, Chats, Profile) and opens the post composer directly. The Create Post button was removed from the homepage top bar. Every other page keeps the four-item bottom navigation.
- Fixed JavaScript errors on Help Desk, Study Planner, Campus Q&A and Study Hub caused by leftover People/Study Hub scripts (filter buttons could crash).
- Fixed the sideways scroll and clipped bell icon in the mobile top bar on narrow phones (360px).
- Login page: bottom-navigation icons now render.
- Removed internal version labels (V26–V37) from page headings.
- Activity, Admin, Creator Studio and Legal pages: the bottom navigation now follows dark mode.

## V44 updates
- Homepage light mode: logo text and hero heading are now readable; dark mode unchanged.
- Homepage top bar: Messages and Notifications open their pages; the logo links to the homepage; event and campus-plug buttons open Events and Marketplace.
- Activity, Admin, Creator Studio and Legal now use the same header, sidebar, cards and bottom navigation as the rest of the site.
- Admin Dashboard is no longer linked in any navigation (the page still exists at admin.html and is marked noindex). This is not real access control; that needs a backend.
- Login page: app bottom navigation removed; "Forgot password?" opens the Help Desk and "community guidelines" opens the Legal page.
- Desktop sidebar is grouped into Main, Community, Study & growth, You, and Help & safety.
- Fixed the search icon position in the top bar search box on desktop.

## Accounts (Supabase)
- Sign-up, login, log out and password reset use Supabase Auth (project `bzeirednjrrfocgrjhpq`, West EU).
- `js/kl-supabase.js` creates the client (`window.kl`) with the public publishable key and swaps "Join KabaLoop" / "Create account" links for "My profile" when signed in.
- `supabase/001_profiles.sql` creates `public.profiles` (one row per account, filled by a trigger from sign-up details) with row-level security: anyone can read profiles, users can edit only their own, and nobody can set `is_verified` / `is_admin` from the browser.
- Email confirmation is currently off so students can join immediately. Supabase's built-in email sender only delivers a few emails per hour, so password-reset emails need a custom SMTP provider before launch.
- Posts, likes, comments, profile details and profile/cover photos are shared through Supabase (`supabase/002_posts_storage.sql`). Homepage posts made while logged in appear for everyone; liking, commenting and posting ask visitors to log in first. Photos go to the `avatars`, `covers` and `post-images` storage buckets (2 MB max).
- Chats and notifications are live for logged-in users (`supabase/003_messages_notifications.sql`). Search a name on the Messages page, or tap a post author's name, to start a one-to-one chat; new messages arrive without refreshing. Likes, comments and messages create notifications through database triggers, and the bell and Chats icons show unread counts. Only the two people in a chat can read it, and users can only read their own notifications. Logged-out visitors still see the demo chats.
- The built-in sample posts are still static, and communities, events and the marketplace still use browser storage.
