# ADR 0003 - Progress backend: Supabase with anonymous auth

- **Status:** Accepted (2026-12-22)
- **Deciders:** project owner + implementation agent
- **Related:** docs/07-technical-architecture.md, docs/12-decisions-and-open-questions.md, docs/14-progress-backend.md

## Context

GitQuest is a Vercel-hosted Svelte SPA. The team lead needs to monitor each
teammate's progress, but players are non-technical and must not be asked for an
email or password. Local gameplay already persists in `localStorage`; the
backend is a monitoring copy, not the source of truth for the game.

## Decision

- **Backend, database, auth:** Supabase project `jumfwlguhmpoafwajfqd`
  (`https://jumfwlguhmpoafwajfqd.supabase.co`).
- **Identity:** Supabase anonymous sign-in plus a display name (2-30 chars)
  stored in `public.players`; no email or password.
- **Progress:** one `public.progress` row per player + challenge, upserted as a
  challenge starts and completes. Evidence, hint count and attempts are kept
  for the team lead.
- **Access control:** RLS on both tables, policies only `TO authenticated` for
  the player's own rows. No anon policies, no delete policy, no `SECURITY
  DEFINER` shortcuts.
- **Owner visibility:** a `security_invoker` view `public.team_progress`
  (player, completed count, last active) queried from the Supabase dashboard.
  No admin UI in this increment.
- **Client:** `@supabase/supabase-js` (pinned) with only the publishable key,
  supplied as `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`. Sync is
  fire-and-forget with a `localStorage` retry queue; it never blocks gameplay.
- **Hosting:** unchanged - Vercel.

## Consequences

- The client ships a public key only; the secret/service-role key never leaves
  the owner's machine.
- Players need no account, but anonymous identity is per browser profile:
  clearing storage loses the link to the server rows.
- Progress is client-reported for monitoring. It is not tamper-proof
  assessment evidence; mastery continues to be evaluated from gameplay.
- Anonymous sign-ins must stay enabled in the Supabase dashboard, or the join
  step silently degrades to local-only play.
- The owner reads progress in the dashboard; no admin surface is built yet.

## Alternatives considered

- **Own API + Postgres:** full control, but more infrastructure and auth code
  than a monitoring mirror needs.
- **GitHub OAuth:** natural for Git learners, but adds an account step for
  non-technical teammates in the MVP.
- **Local-only progress:** already implemented, but gives the team lead no
  visibility.
- **Firebase or another BaaS:** viable; Supabase's Postgres + RLS fit the
  relational progress model directly.
