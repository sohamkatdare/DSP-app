# DSP web rebuild plan

> Current implementation phase: build the web UI with the existing Supabase Auth. Clerk integration and identity migration are deferred by request.

## Goal and boundary

Build the new member and officer web app in this repository. Use the **same Supabase project, database, Storage, and existing backend behavior** as `DSPapp-web`. Existing member profiles, attendance, points, appeals, and other records must remain in place. Treat the old app as the functional reference, not as code to copy wholesale. Do not use Expo or React Native in the new app.

This is a plan. No production database or authentication configuration has been changed.

## What the current repo shows

- `DSPapp-web` is an Expo Router / React Native Web app with member tabs (calendar, attendance, vote, points, news, account) and separate officer and president screens.
- Appeals are rendered on the account screen, though they are about missing event points. The points screen currently contains progress, categories, and leaderboard.
- Sign-in uses Supabase Auth. The login path checks auth, fetches a session, fetches a profile, and may invoke profile repair RPCs. A local 30-second login throttle and a web “remember me” path that stores the password add further failure modes. The web storage's base64 encoding is not encryption.
- Public tables and many RLS policies / SQL functions assume `users.user_id` is a UUID equal to `auth.uid()`. Some tables reference `auth.users(id)`. Clerk's default subject is a string ID, so connecting Clerk without a schema and policy migration would break data access.

## Proposed stack

- Next.js App Router, React, TypeScript, and a web-native component system (Tailwind CSS plus accessible, composable components such as shadcn/ui / Radix).
- Clerk for sign-in, sign-up, password recovery, email verification, and session handling.
- The existing Supabase project for Postgres, Storage, and existing RPCs, connected with Clerk's supported third-party auth integration. Keep authorization in Supabase RLS and server-side checks, not in hidden UI elements.
- Server-rendered initial pages where useful, with focused client components for forms, calendar interactions, voting, and live updates. Generate TypeScript database types from the actual schema and use shared validation for mutations.

## Implementation sequence

1. **Inventory and design.** Confirm the live Supabase schema, policies, functions, Storage rules, and feature behavior against repository migrations. Map every member, officer, and president route and its permission. Create a small design system, page map, and responsive layouts before porting features.
2. **Establish the web shell.** Scaffold Next.js in `dspapp-new`, set up Clerk, Supabase clients, protected routes, error/loading states, navigation, and CI. Desktop gets a persistent sidebar; narrow screens get a compact menu/bottom navigation where appropriate. Keep task labels and route names consistent across roles.
3. **Migrate identity without moving member data.** Import or link existing Supabase Auth users into Clerk through an admin-only migration, storing each existing UUID as a stable external ID. Test importing compatible bcrypt password hashes where available; provide a verified reset path for accounts that cannot be imported cleanly. Reconcile missing/duplicate profiles before cutover. Never link an existing profile to a new Clerk account on email match alone. New members receive a UUID profile ID during controlled onboarding.
4. **Bridge Clerk to the existing schema.** Enable Clerk as a Supabase third-party auth provider. Put the stable profile UUID in a trusted Clerk session claim. Add a database helper that resolves the current profile UUID from that claim for Clerk sessions and from `auth.uid()` for legacy Supabase sessions. Update active RLS policies, RPCs, Storage policies, and triggers that rely on `auth.uid()`. Move foreign keys that require `auth.users` to the stable public profile identity where needed for future Clerk-only users. Preserve the existing UUIDs and data rows. Test both issuers during the transition, including role checks and cross-user access denial.
5. **Rebuild the member workflow.** Lead with a useful dashboard: next event, check-in action, current points/progress, and pending tasks. Put event discovery/details/registration and attendance together. Make Points show category progress, earning history, leaderboard, **appealable events, appeal submission, and appeal status**. Keep Account for profile, privacy, and settings. Preserve news and voting, with clear eligibility and status explanations.
6. **Rebuild officer workflows.** Group event creation, approvals, attendance management, appeals review, member management, analytics, and specialized operations by task. Surface pending work and use consistent review states, confirmations, and audit details. Preserve the existing backend rules for point awards and voting.
7. **Verify and release.** Test auth migration with representative existing accounts, missing profiles, officers, pledges, and new sign-ups. Verify old points/attendance/appeals are unchanged, RLS blocks unauthorized access, and desktop/mobile layouts work at common widths. Run old and new apps in parallel against the same project during staged rollout; compare critical dashboard and point totals before redirecting users. Keep a rollback path for the new frontend and auth cutover.

## Acceptance criteria

- An existing member signs in through Clerk and sees the **same profile, points, attendance, appeals, and history** without importing anything manually.
- A new member can complete verification and onboarding once, then sign in and recover access reliably.
- A member can find a missing event under Points, submit evidence, and track the decision; an authorized officer can review it.
- Member, officer, and president routes are usable with keyboard and touch on desktop and mobile, and are protected by server checks and RLS.
- Existing event, attendance, points, newsletter, voting, and role behavior is accounted for in a feature parity checklist before old-app retirement.

## Decisions to validate during implementation

- The repository's migrations may differ from the live Supabase project, so inspect the live schema before applying any migration.
- Confirm whether all existing bcrypt hashes can be imported into Clerk and whether legacy OAuth/MFA users need a separate linking or reset flow.
- Determine which existing SQL functions are active; update those rather than blindly replaying historical migrations.
- Check hosting and domain settings before setting Clerk redirects, cookie scope, and email links.
