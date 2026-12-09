# DSP Chapter Hub

Web-only Next.js app for the existing Delta Sigma Pi Supabase project. It uses **Supabase Auth**, the same account and database system as `DSPapp-web`. Clerk is reserved for a later phase.

## Run locally

1. `npm install`
2. Copy `.env.example` to `.env.local` and set the **same** Supabase URL and public anon key used by `DSPapp-web`.
3. `npm run dev`

The browser app is available at `http://localhost:3000`. `npm run build` and `npm run typecheck` verify the project. Do not put a Supabase service role key in a `NEXT_PUBLIC_` variable.

To enable every officer action for admin accounts in the shared Supabase project, apply [`supabase/migrations/20261117_admin_officer_access.sql`](supabase/migrations/20261117_admin_officer_access.sql) in the Supabase SQL Editor. The web app alone cannot change database permissions. This migration grants admins access to event review, appeal attendance recording, and point category reordering while retaining the VP Operations permission.

For the admin event details dialog's Delete action, also apply [`supabase/migrations/20261119000100_admin_delete_event.sql`](supabase/migrations/20261119000100_admin_delete_event.sql). It deletes the event and its attendance, registrations, appeals, and feedback together. Existing Google Calendar entries must be removed separately because the current events table does not store their Google event IDs.

The position-specific officer pages use the same Supabase project. Apply these migrations in order in the Supabase SQL Editor before using the new tools:

1. [`20261202000100_process_test_bank_submission.sql`](supabase/migrations/20261202000100_process_test_bank_submission.sql) adds the atomic Testbank review and point award function.
2. [`20261202000200_test_bank_reviewer_access.sql`](supabase/migrations/20261202000200_test_bank_reviewer_access.sql) lets scholarship officers, presidents, and admins read submissions and files.
3. [`20261202000300_officer_position_tools.sql`](supabase/migrations/20261202000300_officer_position_tools.sql) enables Marketing and Chancellor actions and closes voting when a candidate's vote ends.
4. [`20261202000400_member_test_bank.sql`](supabase/migrations/20261202000400_member_test_bank.sql) lets members browse approved files and submit new materials from their own private upload folder.

The Pledges and Census pages use the existing `pledges` and `users` tables. The migration files do not run automatically when the web app builds.

## Parity workflows added in December 2026

The new web app now includes a semester report PDF, a history-preserving semester reset, member and officer position editing, point category management, separate event and appeal review tabs, member event history and feedback, and the additional event and analytics views. Apply these migrations **in order** to the same Supabase project before using the corresponding controls:

1. `20261208000100_member_management.sql` — secured member updates and officer position reset.
2. `20261208000200_semester_rollover.sql` — president-only new semester boundary. This preserves old records. Do not call the old `restart_semester()` function, which deletes them.
3. `20261208000300_officer_cancel_event.sql` — event creator/admin cancellation.
4. `20261208000400_self_account_deletion.sql` — removes direct access to the broken legacy deletion function and exposes a self-only soft deletion that anonymizes the member profile and feedback.
5. `20261208000500_president_bid_night.sql` — restores president Bid Night administration access.
6. `20261208000600_appeal_evidence.sql` — private Storage bucket and policies for appeal evidence.
7. `20261208000700_category_management.sql` — admin and VP Operations category changes.
8. `20261208000800_leadership_reporting_access.sql` — leadership read access to participation and feedback for reports.
9. `20261208000900_revoke_anon_rpc_access.sql` — removes explicit anonymous execution grants from these RPCs and the legacy deletion function.
10. `20261208001000_feedback_access_and_house_spelling.sql` — grants president-level feedback moderation and unifies the legacy Teinken spelling under Tienken.
11. `20261208001100_remove_member_from_roster.sql` — secures roster removal by deactivating the member while retaining historical records.

The report can be generated for a selected date range and downloaded before resetting. VP Operations can view and download reports, member progress, and member feedback; only president-level leaders can reset the semester or moderate feedback. The reset changes `current_semester_started_at`, which the existing dashboard RPCs use for current totals; it does not remove events, attendance, appeals, or feedback. The account history view can still show attended events from previous semesters. Check the live schema and RLS policies before applying these migrations; repository migrations may differ from the hosted project.

### Password reset links

The sign-in form sends recovery emails with a redirect to the current site's `/reset-password` page. In the **same Supabase project** used by this app, open **Authentication → URL Configuration**. Set **Site URL** to the web app's `https://your-domain` address; an old Expo/mobile scheme can make the email link render as `#ZgotmplZ`, which only jumps within the email. Add each deployed site's `https://your-domain/reset-password` URL to the redirect allow list. Add `http://localhost:3000/reset-password` for local development (or the port you actually use). In **Authentication → Email Templates → Reset password**, the button must be a real link, for example:

```html
<a href="{{ .ConfirmationURL }}">Reset password</a>
```

`{{ .ConfirmationURL }}` verifies the recovery token and then redirects to the URL sent by the app. A button without an `href`, a link to an old mobile app scheme, or a hard-coded old site URL will not open this web app. After changing these settings, request a **new** reset email; existing links retain their original destination.

Run `npm run format` to format the source, or `npm run format:check` to check formatting without changing files.

## Current flows

- Member: existing Supabase sign in, intake-based sign up, password reset, overview, events and registration, check-in, point categories and leaderboard, appeals, Bid Night voting, news, account details, and a Test bank page with approved materials and personal submission status.
- Account settings: granular data consent and an account data download.
- Officer: overview, event creation, review queues, member directory, insights, Operations category order, Testbank reviews, Marketing campaigns and DSPatch link, Census, Pledges, and Bid Night management. Admins can open every officer page; position-specific pages also appear for their assigned officer roles.
- Desktop sidebar and mobile navigation use shadcn-style Button, Card, Input, and Badge components under `src/components/ui`.

The new app uses the existing dashboard RPCs, tables, RLS, and Storage configuration. It does not apply schema migrations or modify `DSPapp-web`.

## Release notes

This is a working web rebuild, not a replacement release. Apply the December 2026 migrations and verify all roles and database actions with test accounts before routing members to it. The report and analytics pages use the shared project's data and permissions.

The legacy voting flow checks a chapter room code in browser code; the new member voting screen preserves that behavior for compatibility. Move room-code verification into a secured database function before relying on it as an access control boundary. Account deletion is a soft deletion; it does not remove the Supabase Auth record or uploaded files. Complete removal needs a separate cleanup process.
