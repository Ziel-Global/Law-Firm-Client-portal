# SAS Associates Client Portal

This is a standalone client-facing app. It shares the existing Supabase project with the firm operations app, but it is deployed independently and has no access to internal screens.

Everything needed by the portal lives inside this folder: its React UI, styles, Supabase client, package manifest, lockfile, and environment template. It does **not** import any code, components, images, or configuration from the firm operations app.

## Run locally

1. Copy `.env.example` to `.env`.
2. Add the same `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` used by the firm app. Use a publishable key only — never a service-role key.
3. Run `npm install` and `npm run dev` from this folder.

## Move to its own repository

You can move or copy this entire `client-portal` folder to a new location, then run:

```bash
git init
npm ci
cp .env.example .env
npm run dev
```

Set the two Supabase values in `.env`, then deploy it as its own Vite app. It will continue using the same database and authentication project, while remaining a completely separate frontend.

The portal relies on the existing client portal RLS migration. A client must have a `profiles.role` of `client`, an active profile, and a matching `clients.user_id` record before they can see anything.

## Included client functionality

- Email/password sign-in
- Personal case list and case summary
- Upcoming hearings
- Explicitly shared documents, with download only when staff permits it
- Secure sign-out

Supabase RLS remains the source of truth for access. The browser app never contains a service-role key.
