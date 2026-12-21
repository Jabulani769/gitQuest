# PLAN.md — GitQuest delivery plan

Status: Approved 2026-12-20. Rulings in §7 are final for this plan; changing them
requires updating this file and the affected ADR/doc (docs/12 change control).

## 1. Goal of this plan

Ship the first playable vertical slice (docs/11 Phase 1): Mission 01 "First Commit"
(docs/05) playable end-to-end in the browser, simulation-first (no real Git, no
shell execution), with `src/git/` as the sole source of Git truth.

Smallest playable loop: seeded Pulse repo (initial commit on `main`, placeholder
heading) → edit `index.html` heading to `Pulse — Your Work, Connected.` → inspect
diff → stage → commit (snapshot from index) → guided `git status` shows clean.
One learning outcome: distinguish repo files → working-tree edit → modified/diff →
staging → commit snapshot → clean status, and connect it to `git status`.

## 2. Constraints carried into every increment

- Gameplay-first, low player-facing text; no arbitrary mission locks (D-06).
- Visual, guided-terminal, and future real-Git modes share one semantic model.
- UI never owns Git state; screens render `RepositoryState` from `src/git/`.
- Deterministic domain: ids, author, timestamps are injected; no `Date.now()` or
  randomness inside `src/git/` or mission logic.
- No real Git/shell in the client. Simulated commands are an allowlist
  (`git status`, `git add`, `git commit`) parsed in the domain; unsupported
  commands/flags produce honest, helpful errors.
- Gate after every increment: `npm run check` (typecheck incl. `svelte-check`,
  Biome lint, unit + component tests) must be green before moving on.
- No git commits unless explicitly requested.

## 3. Screen → increment map

MVP screens are S1–S5 (docs/13). "Needed first" = minimum subset that makes the
Mission 01 loop playable; the rest is explicitly deferred.

| Screen | Increment | Needed for M01 loop | Deferred |
|---|---|---|---|
| S1 Profile Setup | I3 | Name (2–30 chars, inline validation), colour pick → initials avatar, defaults, persists locally, Enter submits | Avatar art, profile editing (S13) |
| S2 Headquarters | I3 | Player card, Pulse card, one primary action (Start Mission 01), Maya inbox (1 message), non-gating copy: "Explore any mission that's available." | Other missions, incidents, XP display |
| S3 Mission Briefing | I3 | Title/context/goal, success criteria, `index.html` chip, Start/Back, no hints/solutions | "More detail" expander content |
| S4 Project Workspace | I4 | File explorer; minimal `textarea` editor (`index.html`); source control (changes/staged, stage/unstage click+keyboard, diff, message prefilled `Update homepage heading`, commit button); commit graph; accessible terminal (`git status`, guided chips, `aria-live` output, honest errors); mission tracker + hint; scripted Maya chat | Drag-and-drop (click/keyboard is primary), preview pane, partial staging, multi-file richness, CodeMirror/xterm |
| S5 Mission Debrief | I5 | Evidence checklist **derived from repository state + recorded evidence events** (never a commit chip when no commit exists), new-commit chip only when a player commit exists, Continue/Back to HQ, Try again when incomplete. No XP | Mastery scoring, career update beyond completion flag |
| S6–S13 | — | Out of scope for this plan | Docs/11 Phases 2–6 |

## 4. Increments

Each increment is small, testable, and independently verifiable. `npm run check`
green is the exit gate for every one.

### I0 — Scaffolding + toolchain *(docs/11 Phase 0)*
- Install: `svelte@5.62.0`, `svelte-spa-router@5.1.1` (hash routing),
  `vite@8.4.4`, `@sveltejs/vite-plugin-svelte@7.3.3`, `svelte-check@4.8.1`,
  `@testing-library/svelte@5.4.2`, `@testing-library/user-event@14.6.15`,
  `jsdom@31.3.0`, `@fontsource/space-grotesk`, `@fontsource/inter`,
  `@fontsource/jetbrains-mono` (exact versions recorded at install time),
  `@sveltejs/ts-content-mapper@0.2.1` (required by svelte-check under
  TypeScript 7; discovered during I0).
- `vite.config.ts`, `svelte.config.js`, root `index.html`, `src/main.ts`,
  `src/App.svelte` shell, `src/ui/tokens.css` (both token sets from
  `theme-colors.xlsx`; dark default, `data-theme` on `<html>`).
- Scripts: `dev`, `build`, `preview`; `typecheck` gains `svelte-check`.
- Fix `package.json` engines to `>=26`. Status-sync stale doc lines (WORKFLOW
  "Current phase", docs/07 status, docs/12 §4) — no decision changes.
- Vitest split: `unit` project (node) + `component` project (jsdom, Svelte plugin).
- *Assumptions:* routing = svelte-spa-router hash routes
  (`#/`, `#/hq`, `#/briefing`, `#/workspace`, `#/debrief`).
- *Exit:* placeholder shell renders via `npm run dev`; `npm run check` green.

### I1 — Git domain completion *(docs/11 Phase 0 exit)*
- `Commit` extended with `author` + `timestamp` (both injected).
- Full-tree index semantics: seeded index = initial snapshot; unstaging a tracked
  file restores its HEAD version; commit snapshot = index. Existing tests updated.
- `commit(state, message, {id, author, timestamp})` — rejects empty message and
  no-change commits; parent = previous HEAD; advances branch (or detached HEAD).
- `getStatus(state)`, `diffLines`/`getStagedDiff`/`getWorkingDiff` — derived only.
- `seedPulseRepository()` — flat tree per doc 05 (`index.html`, `style.css`,
  `app.js`, `README.md`), placeholder heading, initial commit on `main`,
  deterministic injected defaults (id/author/timestamp overridable).
- `executeGitCommand` allowlist: `git status` (clean output exactly
  `On branch main\nnothing to commit, working tree clean`), `git add <path>`,
  `git commit -m "..."`; typo suggestion (e.g. `comit` → "Did you mean 'commit'?").
- *Exit:* domain tests prove visual/command parity and the full I1 loop;
  `npm run check` green.

### I2 — Mission logic + persistence
- `src/game/mission01.ts`: target heading constant (doc 05 wins over designs),
  evidence record (opened/edited/staged/status-inspected/hint-used/guided-vs-typed),
  pure `evaluateMission01(state, evidence)` → per-criterion checks. "Staged" is a
  pre-commit checkpoint evidence event; final state must be clean.
- `src/game/persistence.ts`: versioned (v1) serialization of profile + repository
  (Maps ⇄ arrays) + evidence; pure round-trip functions, corrupt-data errors.
- *Exit:* unit tests for evaluator criteria and serialization round-trip;
  `npm run check` green.

### I3 — App shell, tokens, S1–S3
- Routing via svelte-spa-router; App owns profile/repository/evidence state and
  persists to `localStorage` (guest-only; backend/auth stay open questions).
- Tokens + `@fontsource` fonts (no runtime network). Desktop-first layout.
  AMENDED 2026-12-20: light/dark toggle ships in TopNav now (dark default,
  stored choice under the separate `ui-preferences` key wins; no
  `prefers-color-scheme` yet). The Settings screen (S13) remains deferred —
  only the toggle was pulled forward into the MVP.
- S1, S2, S3 per §3 with component tests (validation, navigation, primary action).
- *Exit:* new player can go S1 → S2 → S3 → (stub) workspace; reload keeps profile;
  `npm run check` green.

### I4 — S4 Project Workspace (playable loop)
- Panels per §3; all actions call domain functions through App callbacks
  (editor → `writeFile`, Stage → `stageFile`, Unstage → `unstageFile`,
  Commit → `commit`, terminal → `executeGitCommand`). Diff shows exactly what
  will be committed. Keyboard/click parity for every action; terminal output in
  an `aria-live` region; mission tracker + layered hint; Maya messages scripted
  per step (1–2 sentences).
- *Exit:* Mission 01 completable in-browser; component tests for staging/commit/
  terminal/error states; keyboard-only playthrough works; `npm run check` green.

### I5 — S5 Debrief + resume + e2e
- S5 success/incomplete states from evaluator; commit chip only if a player
  commit exists; completion persisted and reflected on S2.
- Refresh/resume mid-mission verified (localStorage reload restores repo+evidence).
- Playwright e2e (`@playwright/test`, separate config, not part of `check` until
  stable): full M01 happy path.
- Doc status-sync leftovers if any.
- *Exit:* docs/11 Phase 1 exit criteria (new player completes M01 without long
  reading — playtest itself is I6; refresh/resume works; mission state derived
  from Git engine; drag alternatives exist); `npm run check` green; e2e green
  or its failure documented as a limitation.

### I6 — Playtesting *(owner-run; not executed in this plan's build increments)*
- Beginner / some-Git / experienced sessions per docs/11 §4; observe hesitation,
  staging-vs-commit understanding, terminal transition. Fixes only; no new scope.

## 5. Test strategy

- **Unit** (Vitest `unit` project, node, colocated `*.test.ts`): domain transitions,
  status/diff derivation, command parsing/errors, mission evaluation, persistence.
  Written Red-first per WORKFLOW.
- **Component** (Vitest `component` project, jsdom, Testing Library + user-event):
  screen states, validation, keyboard paths, terminal `aria-live` output.
- **E2E** (Playwright, I5): M01 happy path + reload-resume. Separate from the
  `check` gate until stable.
- **Gate:** `npm run check` after every increment. Coverage via V8 to find gaps,
  not as a target.

## 6. Repo layout after this plan

```
index.html  vite.config.ts  svelte.config.js  vitest.config.ts
src/
  main.ts  App.svelte
  git/        # pure domain: types, repository, commit/status/diff/commands/seed
  game/       # framework-free mission + persistence logic
  ui/         # screens/ (S1–S5), tokens.css, app.css
  components/ # shared widgets when reused
tests/e2e/    # Playwright specs
```

## 7. Rulings applied (2026-12-20, final)

1. This plan approved; increments I0–I6 as above.
2. Routing: `svelte-spa-router@5.1.1` hash-based.
3. Doc 05 wins content conflicts: heading `Pulse — Your Work, Connected.`;
   flat seed tree. Designs are visual reference only.
4. Minimal custom editor/terminal for M01; no CodeMirror/xterm yet.
5. Desktop-first v1; mobile designs are reference for a later increment.
6. Full-tree index semantics (see I1).
7. localStorage-only guest profile; backend/auth remain open.
8. "Staged" = pre-commit checkpoint evidence; final state clean.
9. Dark theme first; `theme-colors.xlsx` tokens canonical (e.g. light bg
   `#EEF0F6`); both token sets defined, dark shipped; fonts via `@fontsource`.
   AMENDED 2026-12-20: light/dark toggle in TopNav (MVP); persistence under
   `ui-preferences`, default dark, no `prefers-color-scheme`. S13 Settings
   screen itself remains deferred. Text-entry borders use `--muted`
   (measured `--border-strong` contrast 1.59:1 light / 2.90:1 dark vs
   surface, below 3:1; all text pairs pass 4.5:1 in both themes).
10. No XP in M01 debrief — evidence list only.
11. S2 copy: "Explore any mission that's available."
12. S5b: never render a commit chip when no commit exists; evidence derived
    from actual repository state.
13. `Commit.author`/`Commit.timestamp` injected; no `Date.now()`/randomness
    in domain.
14. D-11 (persistent career project + sandbox): decided for MVP via local
    persistence; still "proposed" product-wide.
15. `package.json` engines `>=26`.
16. Status-sync stale docs only (WORKFLOW current phase, docs/07 status,
    docs/12 §4). Doc 03 Stage C naming left for Phase 2.

## 8. Explicitly out of scope here

Backend/DB/auth/hosting, real Git execution, GitHub simulation (PRs/issues),
sandbox S6, multiplayer, live AI dialogue (Maya is scripted), analytics,
monetization, localization. Each arrives only with its phase ADR (docs/11).

## 9. Phase 2 — Foundational Git sandbox (docs/11 Phase 2)

Status: in progress. Baseline: Phase 1 complete and checkpointed (`540f128`).

### 9.1 Definition of done (per increment)

- New behavior covered by a test that failed before the change (TDD, WORKFLOW.md).
- `npm run check` green; no skipped or focused tests.
- No nondeterminism in `src/git/` or `src/game/` (ids, clocks, seeds injected).
- The UI never owns Git state; unsupported commands/flags return honest errors.
- PLAN.md row updated with evidence (test names/counts, commit hash) and a commit created.

### 9.2 docs/11 Phase 2 exit criteria

| Criterion | Evidence |
|---|---|
| Player can independently perform foundational workflows | e2e `tests/e2e/sandbox.spec.ts` happy path (edit → status → add → commit → challenge complete) and conflict resolution; command allowlist unit tests in `src/git/commands.test.ts` for diff/log/branch/switch/checkout/merge |
| Common mistakes are recoverable | e2e conflict resolution + reset confirmation; `src/git/merge.test.ts` covers abort and retry; unsupported commands return honest errors |
| Domain tests cover supported operations | Per-command suites: `src/git/{commands,diff,log,branches,merge,commit,status,repository,seed}.test.ts`, including conflicting merges |
| Deliverables: disposable sandboxes, contextual hints, evidence framework | `src/game/sandbox.test.ts` (20), `src/game/evidence.test.ts` (10), `src/ui/screens/Sandbox.test.ts` (10) |

Final gate after P2-7: `npm run check` 251 tests / 23 files; `npm run test:e2e` 6/6.

### 9.3 Increment status

| Increment | Scope | Status | Evidence |
|---|---|---|---|
| P2-1 | Domain commands: `diff`, `log`, `branch`, `switch` (+ `checkout` subset), `merge` (fast-forward + clean three-way); honest errors for unsupported flags | ✅ | `src/git/{diff,log,branches,merge,commands}.test.ts`; 127 git domain tests; gate 195 passed; commit `feat(git): add diff, log, branch, switch, checkout and merge commands` |
| P2-2 | Conflict model: merge state, conflict entries, conflict-aware `status`, resolve (edit + add + commit), abort/retry | ✅ | Conflict/abort/resolve tests in `src/git/{merge,commands,status}.test.ts` + persistence round-trip; gate 209 passed; commit `feat(git): model merge conflicts with resolve, abort and status` |
| P2-3 | Sandbox: disposable seeded repositories, reset, optional challenges, zero effect on career state | ✅ | `src/game/sandbox.test.ts` (20 tests: deterministic seeds, reset, challenge switching, 3-layer hints, state-derived evaluation, completion); gate 229 passed; commit `feat(game): add disposable sandbox sessions and challenges` |
| P2-4 | Evidence framework: generalised mission evaluation + Understanding/Application/Transfer skill evidence, persisted | ✅ | `src/game/evidence.test.ts` (dedupe/sort, rule collection, M01 mapping incl. typed-status transfer, sandbox mapping); persistence round-trip + legacy default in `src/game/persistence.test.ts`; gate 241 passed; commit `feat(game): add skill evidence framework and persist it` |
| P2-5 | S6 Sandbox screen: terminal-first workspace, repo graph, challenge list, layered hints, reset confirmation | ✅ | `src/ui/screens/Sandbox.svelte` + 9 component tests in `Sandbox.test.ts`; `#/sandbox` route in App; TopNav link (HQ test updated); gate 250 passed; commit `feat(ui): add the S6 sandbox screen` |
| P2-6 | Tests: S6 component tests; e2e sandbox happy path, conflict resolution, reset | ✅ | 9 S6 component tests; `tests/e2e/sandbox.spec.ts` 3/3 (happy path + career isolation, conflict resolution, reset confirmation); full e2e 6/6; gate 250 passed; commit `test(e2e): cover the sandbox happy path, conflict and reset` |
| P2-7 | Phase exit review: re-read docs/11 criteria, status-sync docs, completion report | ✅ | §9.2 criteria mapped to evidence; WORKFLOW current phase synced; S6 skill display added in review; gate 251 passed, e2e 6/6; commit `docs: close out Phase 2 and sync status` |

Amendments/assumptions recorded during Phase 2 are appended to §9.4 as they are
decided (designs have no S6 screen yet: the existing visual language, docs/06 and
`src/ui/tokens.css` are followed).

### 9.4 Recorded assumptions

- Sandbox sessions are in-memory and disposable: they are not written to the
  career save (zero effect on career state), so a reload starts a fresh
  sandbox workspace. Revisit only if playtesting asks for sandbox resume.
- No S6 Sandbox design exists yet; S6 follows the existing visual language
  (docs/06, `src/ui/tokens.css`) and the S4 workspace panel/terminal patterns.
  After owner feedback the screen mirrors the S4 workspace presentation
  (breadcrumb header, editor above terminal, same panel/terminal/graph styling
  and tokens); behaviour and accessible names are unchanged.
- `git switch` is deliberately conservative: it requires a fully clean tree
  (including untracked files) and restores the target snapshot. Carrying
  uncommitted changes across branches is not supported in Phase 2.
- Merge conflicts use a simplified index: conflicted paths keep HEAD's version
  until staged (real Git uses multiple index stages). Status reports unmerged
  paths separately, and `git add` marks a path resolved.
- Merge-base selection for criss-cross histories picks the first common
  ancestor by breadth-first distance (deterministic, documented in code).
