# Kodelith

Kodelith is a browser-based coding workspace with an HTML, CSS and JavaScript editor, project/file management, responsive live preview, local recovery, and optional account-based cloud sync.

## Repository and production backend

The GitHub repository contains the browser application, desktop wrapper, core database bootstrap, tracked Supabase migrations, and Edge Function source. The live production Supabase project has additional historical schema and migrations; **the checked-in `supabase/setup.sql` is a core bootstrap, not a complete production database export**. A fresh Supabase project will need the full current schema, policies, triggers, and migration history before every account, social, deployment, Bin, and economy feature can work.

Do not use this partial bootstrap as a replacement for an existing production database. It does not delete users or project rows, but it is not a full backup or migration plan.

## Authentication and Edge Functions

Kodelith uses issued usernames and an invitation-based activation flow. Users sign in with their username and password through the `username-login` Edge Function; it is not ordinary public email/password signup. Password recovery is handled through `password-recovery` and an Operator-issued one-time PIN. Admin-only functions validate the signed-in user and the server-side admin role themselves.

The tracked Edge Function entrypoints are under `supabase/functions/`. The functions that perform their own bearer-token checks are configured with `verify_jwt = false`; each function must continue to validate the caller before accessing privileged data. Never put a Supabase service-role key, secret key, GitHub token, or database password in browser code or a public repository.

## Local checks

The browser app is static and can be published with GitHub Pages. The desktop wrapper uses Electron. The `.github/workflows/` directory contains automated source checks and desktop build workflows.

The Supabase publish function requires its configured GitHub token in Supabase Function Secrets. Keep both configured GitHub Pages origins in the relevant function CORS allowlists when changing the canonical site host.

## Backups and user data

Browser workspaces are stored locally and signed-in projects synchronize to the user's Supabase account. Keep the existing database, account, and project data when deploying code updates. Database migrations should be additive or narrowly scoped; never replace the live database with a fresh bootstrap when upgrading Kodelith.
