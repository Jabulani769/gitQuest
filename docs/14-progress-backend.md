# 14 - Progress backend runbook

How teammate progress reaches the team lead. Decision: ADR 0003. The Supabase
project is `jumfwlguhmpoafwajfqd` (`https://jumfwlguhmpoafwajfqd.supabase.co`).

## 1. How it works

1. First run: the player enters a display name on the join screen. The client
   signs in anonymously (Supabase Auth) and upserts one `players` row.
2. Starting or completing Mission 01 or a sandbox challenge upserts one
   `progress` row per player + challenge (`unique (player_id, challenge_id)`).
3. Sends are fire-and-forget. Failures are kept in the localStorage queue
   `gitquest:v1:progress-queue` and retried on the next save, on completion, and
   on the browser `online` event.
4. The owner reads `team_progress` (or the tables) in the Supabase dashboard.
   The dashboard runs as `postgres`, which bypasses RLS.

Gameplay never waits for the network. Without `VITE_*` env vars the adapter is
a no-op and the game is local-only.

## 2. Environment variables

Client-visible (Vite inlines them at build time):

```sh
VITE_SUPABASE_URL=https://jumfwlguhmpoafwajfqd.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

- Local: copy `.env.example` to `.env.local` (gitignored) and fill both values.
- Vercel: Project -> Settings -> Environment Variables, add both for
  Production (and Preview if wanted).
- **Never** put the secret/service-role key in `.env.local`'s VITE variables,
  in Vercel, in the repo, or in `dist/`. The client only needs the publishable
  key; RLS enforces access.

## 3. Schema and policy review

Migration source of truth: `supabase/migrations/20261222000000_progress_backend.sql`
(applied to the project through the Supabase MCP `execute_sql`).

- `players`: `id uuid` PK -> `auth.users`, `display_name` (2-30 chars),
  `created_at`.
- `progress`: identity PK, `player_id` -> `players`, `challenge_id`, `status`
  (`started`/`completed`), `evidence jsonb`, `hints_used`, `attempts`,
  `updated_at` (trigger-maintained), `unique (player_id, challenge_id)`.
- Indexes on `progress(player_id)` and `progress(challenge_id)`.
- RLS enabled on both tables.

| Table | Policy | Role | USING | WITH CHECK |
| --- | --- | --- | --- | --- |
| players | `players_select_own` | authenticated | `auth.uid() = id` | - |
| players | `players_insert_own` | authenticated | - | `auth.uid() = id` |
| players | `players_update_own` | authenticated | `auth.uid() = id` | `auth.uid() = id` |
| progress | `progress_select_own` | authenticated | `auth.uid() = player_id` | - |
| progress | `progress_insert_own` | authenticated | - | `auth.uid() = player_id` |
| progress | `progress_update_own` | authenticated | `auth.uid() = player_id` | `auth.uid() = player_id` |

No policy targets `anon`; there is no delete policy. Anonymous sign-in users
carry the `authenticated` Postgres role, so the policies still identify them by
`auth.uid()`. The `team_progress` view is `security_invoker`, so API callers see
only rows RLS allows; the dashboard sees everything.

`get_advisors(type: "security")` returns no findings. Performance advisors only
report INFO-level "unused index" on the empty tables - expected until data
arrives.

## 4. Owner queries (Supabase dashboard -> SQL editor)

```sql
-- Per-teammate progress
select * from public.team_progress order by completed desc, last_active desc nulls last;

-- One teammate's challenge detail
select challenge_id, status, hints_used, attempts, updated_at
from public.progress
where player_id = (select id from public.players where display_name = 'Ada')
order by updated_at desc;

-- Who was active recently
select p.display_name, max(pr.updated_at) as last_active
from public.players p
join public.progress pr on pr.player_id = p.id
group by p.display_name
having max(pr.updated_at) > now() - interval '1 day';
```

## 5. Deploy / redeploy (owner steps)

1. Vercel -> GitQuest project -> Settings -> Environment Variables.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (Production).
   Get the publishable key from Supabase -> Project Settings -> API Keys.
3. Deployments -> latest -> **Redeploy**. Vite inlines env vars at build time,
   so an existing deployment will not pick them up without a rebuild.
4. Open https://gitkwest.vercel.app in a fresh browser profile, enter a name,
   complete a challenge, then run the `team_progress` query.

## 6. Verification checklist

```sh
npm run check
npm run test:e2e
npm run build
grep -r "sb_secret" dist/          # only the SDK's key-format guard string
grep -rE "sb_secret_[A-Za-z0-9_-]{20,}" dist/   # must print nothing (real key check)
```

The literal `sb_secret` match comes from `@supabase/supabase-js` checking API-key
prefixes; it contains no key material. The regex check above is the one that
proves no secret key is bundled. `grep -r "service_role" dist/` must also be empty.

Supabase: `get_advisors(type: "security")` should stay empty after schema changes.

### Verification log (2026-12-22)

- Security advisors: no findings. Performance: only INFO "unused index" on the empty tables.
- Policy introspection: 6 policies, every one `TO authenticated`, with `USING` and
  `WITH CHECK` matching the table above; no delete or anon policy.
- `progress` constraints include `UNIQUE (player_id, challenge_id)`; the
  `progress_touch_updated_at` trigger exists; `team_progress` has
  `security_invoker=true`.
- Probe (temporary player, removed afterwards): two upserts for the same
  challenge left exactly one row (`completed`, latest hints); `team_progress`
  returned `completed = 1` for that player.
- Real client link (temporary authenticated test user, removed afterwards):
  the built site joined as "Probe Player" and completed
  `sandbox:branch-and-commit`. The database held exactly one progress row after
  the first run, and still exactly one row after a second run with a newer
  `updated_at` (upsert update + trigger). `team_progress` showed
  `completed = 1`. Unauthenticated reads were denied (`42501`) for both
  `players` and `team_progress`.
- Live anonymous sign-in: still disabled on the project at the time of writing
  (`422 anonymous_provider_disabled`), so the join screen could not be verified
  against the real auth service. Local-only play is unaffected.

## 7. Troubleshooting

- **No rows appear**: confirm the join step ran and the browser has env vars in
  the deployed build. Check the console for one quiet sync warning; inspect
  `localStorage["gitquest:v1:progress-queue"]`.
- **`422 anonymous_provider_disabled`**: anonymous sign-ins are off. Enable them
  in Supabase -> Authentication -> Sign In / Providers -> Anonymous sign-ins.
- **Rows visible only to oneself in the API**: expected - RLS scopes players to
  their own rows; use the dashboard for the team view.
- **Corrupt queue**: clear the `gitquest:v1:progress-queue` key; gameplay is
  unaffected.

## 8. Known limitations

- Anonymous identity is per browser profile; there is no cross-device recovery.
- Display names are not unique; the owner view groups by player.
- Progress is client-reported for monitoring, not tamper-proof assessment.
- No admin UI, no delete policy (cleanup is a dashboard SQL task).
- Join-screen sign-in is only verifiable once anonymous sign-ins are enabled.
