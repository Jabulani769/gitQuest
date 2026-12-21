# 13 - Screen Inventory

Status: Draft for design handoff (Phase 0/1 planning). This document defines how many screens
GitQuest has, what each screen is for, and what is expected from it. Designs can be produced
against this list; agents implement against the designs.

Sources: docs/02-game-design.md, docs/05-first-mission-spec.md, docs/06-ux-and-visual-direction.md,
docs/07-technical-architecture.md, docs/11-mvp-and-delivery-roadmap.md.

## 0. Definitions and counts

- **Screen** - a full, routable view with its own layout.
- **Panel** - a persistent region inside a screen (e.g. terminal, source control).
- **Modal** - a short overlay task (e.g. commit message confirmation, settings).

**MVP (Phase 1): 5 screens.** **Full planned product: 13 screens.**

| # | Screen | Phase | One-line purpose |
| --- | --- | --- | --- |
| S1 | Profile Setup | MVP | Create the player's developer identity |
| S2 | Headquarters | MVP | Hub: player, project, missions, teammate inbox |
| S3 | Mission Briefing | MVP | Context and goal before entering the workspace |
| S4 | Project Workspace | MVP | Do the work: edit, stage, commit, terminal, graph |
| S5 | Mission Debrief | MVP | Outcome, evidence, retry or continue |
| S6 | Sandbox | 2 | Disposable repositories for free practice |
| S7 | Pull Requests | 3 | GitHub-style PR list |
| S8 | Pull Request Review | 3 | Diff review, comments, approve/request changes |
| S9 | Issues | 3 | Issue list and detail |
| S10 | Incident Center | 4 | Broken builds/incidents with logs and clues |
| S11 | Career Profile | 4 | Role, skills evidence, history |
| S12 | Commit History Explorer | 4 | Full commit graph, reflog-style recovery |
| S13 | Settings | Cross-phase | Accessibility, sound, keybinds, profile edits |

## 1. Cross-cutting expectations (all screens)

- **Low text** (D-09): short sentences, contextual hints, no walls of text.
- **Domain is the source of truth** (docs/07): screens render `RepositoryState`; they never
  keep their own Git truth.
- **Deterministic**: same state + same input = same output; no random UI behaviour.
- **States**: every screen defines loading, empty, error, and "returning player" variants.
- **Accessibility**: keyboard paths for every drag interaction, visible focus, contrast,
  reduced-motion support, screen-reader-readable terminal output.
- **Desktop-first**, responsive down to tablet; no mobile-first assumptions.
- **Tone**: concise, friendly, technically credible; no childish decoration.
- **No real Git or shell execution** anywhere in the client.

## 2. MVP screens (Phase 1) - detailed

### S1 - Profile Setup

- **Purpose:** create the developer identity before entering the company (D-08).
- **Contains:** display name input, avatar/color pick, one-line role intro, primary CTA.
- **Expected:**
  - Player can finish in under two minutes; sensible defaults; no account required.
  - Validation is inline and friendly; profile persists locally.
  - On submit, goes to S2 with a first-run state.
- **States:** fresh, invalid name, returning player (prefilled).
- **Accessibility:** labelled inputs, keyboard-only completion.

### S2 - Headquarters

- **Purpose:** the home hub that orients the player and recommends what to do next.
- **Contains:**
  - Player card: name, avatar, role, XP.
  - Project card: career project (Pulse) with "open" action.
  - Mission board: recommended Mission 01 plus optional missions - recommended, not locked.
  - Teammate inbox: short messages from Maya.
  - Navigation: workspace, sandbox (later), profile, settings.
- **Expected:**
  - Exactly one visually primary action for a new player: start Mission 01.
  - Returning players resume in-progress missions from saved state.
  - Recommendations never remove access to other activities (D-06).
- **States:** first run, returning, mission in progress, no missions available.
- **Accessibility:** mission cards are real buttons with clear focus order.

### S3 - Mission Briefing

- **Purpose:** set believable context and a clear goal before the workspace.
- **Contains:** mission title, 2-4 sentence context, one-sentence goal, success criteria in
  plain language, files involved preview, primary "Start" and secondary "Back".
- **Expected:**
  - Player can state what success looks like after reading (test with beginners).
  - Text is skimmable; details collapse behind an optional expander.
  - No hints or solutions revealed here.
- **States:** available, retry after failure (shows a brief reminder, not the solution).

### S4 - Project Workspace

- **Purpose:** where the player performs the work. This is the core screen of the game.
- **Panels:**
  - File explorer (project tree).
  - Editor (Mission 01: edit `index.html`; later: richer editor).
  - Source control: changed files (modified/staged), diff preview, stage/unstage,
    commit message input, commit button.
  - Commit graph: history visualisation.
  - Terminal: guided commands in Mission 01 (`git status` expected).
  - Mission tracker: goal, current step, hint button.
  - Teammate chat: contextual Maya messages.
- **Expected:**
  - Visual actions and terminal commands produce identical repository state (docs/08).
  - Staging supports drag-and-drop **and** a click/keyboard alternative.
  - Diff shows exactly what will be committed.
  - Commit requires a message; commit creates a snapshot from the index, not the working tree.
  - Unsupported commands/flags produce honest, helpful errors.
  - Recoverable mistakes (wrong file staged, empty commit) give feedback, not punishment.
- **States:** clean, modified, staged, partially staged, commit success, command error,
  mission step transitions.
- **Accessibility:** full keyboard parity, terminal output readable by screen readers.

### S5 - Mission Debrief

- **Purpose:** close the loop with honest feedback and next steps.
- **Contains:** outcome summary, what was demonstrated (understanding/application),
  the new commit shown in the graph, primary "Continue" and secondary "Back to HQ",
  retry action on failure.
- **Expected:**
  - Reflects actual evidence (e.g. staged intended change), not just completion.
  - No fake XP or mastery claims; failed missions explain what to inspect.
  - Completion persists and updates S2.
- **States:** success, partial, failure with retry.

## 3. Later screens (Phases 2-6) - brief

### S6 - Sandbox (Phase 2)
- Disposable repositories for free experimentation; reset/retry; optional challenges.
- Terminal-first practice for status/add/commit/diff/log/branch/switch/merge and a conflict.
- Expected: safe failure, no effect on career projects, resettable state.

### S7 - Pull Requests (Phase 3)
- List of simulated PRs with status, author, branch, review state.
- Expected: filters, clear state badges, open into S8.

### S8 - Pull Request Review (Phase 3)
- Diff view, inline comments, approve/request changes, merge strategies.
- Expected: review state drives PR state; teammate replies stay believable and bounded.

### S9 - Issues (Phase 3)
- Issue list and detail, assignment, labels, linked PRs.
- Expected: issues can create believable mission context.

### S10 - Incident Center (Phase 4)
- Active incidents, logs, clues, affected service; links into the workspace.
- Expected: investigation-first, no single "correct button" spoiler.

### S11 - Career Profile (Phase 4)
- Role, skill evidence, assistance usage, career history.
- Expected: mastery reflects demonstrated transfer (D-10), not XP alone.

### S12 - Commit History Explorer (Phase 4)
- Full graph, branch pointers, detached HEAD, reflog-style recovery entry points.
- Expected: readable graph at scale; supports recovery missions.

### S13 - Settings (cross-phase)
- Accessibility (reduced motion, font size, contrast), sound, keybinds, profile edit.
- Expected: applies instantly and persists; only the subset needed ships in the MVP.

## 4. What a design handoff must include

So agents can follow designs faithfully, each screen design should provide:

1. Layout wireframe: regions, grid, spacing, responsive breakpoints.
2. Component inventory with every state (default, hover, focus, active, disabled, error).
3. Design tokens: colour palette, typography scale, spacing scale, radii, shadows, motion.
4. Interaction notes: what happens on click, drag, keyboard, and terminal input.
5. Exact copy strings (including empty and error states).
6. Edge cases: long names, many files, partial staging, failed commands.
7. Accessibility notes: focus order, keyboard alternatives, labels, contrast.
8. Acceptance checklist: the observable conditions for "this screen is done".

If a design leaves something unspecified, agents record the assumption in the PR/notes rather
than inventing silently.

## 5. Traceability

| Screen | Primary source docs |
| --- | --- |
| S1 | 02 (player identity), 05 (intro), 12 (D-08) |
| S2 | 02 (headquarters), 06 (dashboard), 11 (Phase 1) |
| S3 | 05 (mission context), 03 (learning) |
| S4 | 02, 05, 06, 07, 08 |
| S5 | 03 (assessment), 05 (completion) |
| S6 | 02 (sandbox), 08 (commands), 11 (Phase 2) |
| S7-S9 | 02, 07 (GitHub surfaces), 08 (GitHub simulation), 09 (team) |
| S10 | 02 (incident center), 07, 11 (Phase 4) |
| S11 | 03 (assessment), 02 (career) |
| S12 | 08 (reflog/recovery), 11 (Phase 4) |
| S13 | 06 (UX), 10 (security) |
