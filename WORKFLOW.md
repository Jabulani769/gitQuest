# Workflow

How work gets done in this repo, tuned for AI agents and small, verifiable increments.
Companion docs: [AGENTS.md](AGENTS.md) (rules), [README.md](README.md) (product context),
`docs/01-12` (design context), [docs/adr/](docs/adr/) (technical decisions).

## The loop

1. **Orient** - Read `AGENTS.md`, `README.md`, the relevant `docs/NN-*.md`, and the code you will touch.
   Use the `explore` subagent for searches instead of reading the whole repo.
2. **Plan** - State the smallest next increment: one behavior, one component, one mission.
   If a requirement is ambiguous or docs conflict, ask, or record the assumption explicitly.
3. **Red** - Write a failing test for the behavior first.
4. **Green** - Implement the minimum that makes it pass.
5. **Refactor** - Tidy up while the tests stay green.
6. **Verify** - Run `npm run check`. Never report success without it.
7. **Report** - What changed, tests run and results, known limitations, blockers (per `AGENTS.md`).

## Definition of done

- New behavior is covered by a test that failed before the change.
- `npm run check` passes (typecheck + lint + tests).
- No secrets, no arbitrary shell, no real Git execution on player input.
- If a product or technical decision changed, update `docs/12-decisions-and-open-questions.md`
  and its change-control steps.

## Commands

| Command                 | Purpose                                        |
| ----------------------- | ---------------------------------------------- |
| `npm install`           | Install dependencies                           |
| `npm test`              | Run all tests once                             |
| `npm run test:watch`    | Re-run tests on change (use while developing)   |
| `npm run test:coverage` | Tests with V8 coverage                         |
| `npm run typecheck`     | Strict TypeScript check                        |
| `npm run lint`          | Biome lint + format check                      |
| `npm run lint:fix`      | Auto-fix lint/format issues                    |
| `npm run check`         | **The gate**: typecheck, lint, and tests        |

## Architecture rules

- `src/git/` is the pure domain: no DOM, no UI, no network, no framework imports.
- The UI is never the source of truth for Git state (docs/07).
- Keep logic deterministic: inject clocks, ids, and randomness instead of calling them directly.
- Unsupported Git commands and flags must produce honest, helpful errors (docs/08).
- Visual, terminal, and real-Git modes share one semantic model.

## Test layout

- Unit tests are colocated: `src/git/repository.test.ts`.
- Integration and end-to-end tests go in `tests/`.
- File names end in `.test.ts`. Name tests for behavior, not implementation.
- Use coverage to find gaps, not as a target to game.

## Working with subagents

- `explore` - fast search and reading ("where is X handled?"). Give it a scope and one question.
- `general` - independent multi-step work that can run in parallel with yours.
  Subagents start with fresh context: include every file path, rule, and expected output they need.
- Keep tasks non-overlapping: never let two agents edit the same files at once.
- Suggested models: main agent **Muse Ember 1.1 Free** or **DeepSeek V4.1 Flash**;
  subagents **Hy4 flash** or **Flint 1.1**; visual checks **Nemotron 3.5 Super VL**.
  Avoid `qwen2.5:1.5b` for real work.

## Git hygiene

- Do not commit, amend, rebase, or rewrite history unless the user explicitly asks (`AGENTS.md`).
- One concern per commit when commits are requested.
- Never commit generated output (`node_modules/`, `dist/`, `coverage/`).

## Current phase

Phase 2 - Foundational Git sandbox (docs/11) is implemented, on top of the
Phase 1 Mission 01 slice. The simulated Git domain in `src/git/` covers status,
add, commit, diff, log, branch, switch/checkout, merge and conflict resolution;
S6 Sandbox, sandbox challenges, layered hints and the skill evidence framework
are in place ([PLAN.md](PLAN.md) §9). Backend, database, and auth remain open
(docs/12 §4).
