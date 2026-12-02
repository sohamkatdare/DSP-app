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

This is a working web rebuild, not a replacement release. Verify all roles and database actions with test accounts before routing members to it. Account deletion and some legacy analytics still need parity work.

The legacy voting flow checks a chapter room code in browser code; the new member voting screen preserves that behavior for compatibility. Move room-code verification into a secured database function before relying on it as an access control boundary. The existing `delete_user_account(user_uuid)` function is `SECURITY DEFINER` and does not check `auth.uid() = user_uuid` in the repository migration. The new web app does not call it; fix and verify the live function before enabling account deletion.
