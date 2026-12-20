# AGENTS.md — GitQuest Project Guidance

## Before making changes
- Read `README.md` and the relevant project context documents.
- Inspect the existing repository, stack, tests, and current implementation before proposing architecture or editing files.
- Identify whether a requirement is confirmed, proposed, or still open.
- Ask for clarification when an unresolved decision materially affects implementation.

## Product constraints
- GitQuest is a gameplay-first Git/GitHub learning game, not a text-heavy course.
- Keep player-facing text concise and contextual.
- Preserve open exploration; do not add arbitrary mission locks.
- Use career progression for narrative and mastery recognition, not to block all exploration.
- Simulated teammates are the initial approach.
- Use visual Git first, guided commands next, and isolated real Git for advanced transfer.
- Visual, simulated-terminal, and real-Git experiences must preserve consistent Git semantics.
- Evaluate demonstrated understanding, application, and transfer. Mission completion and XP alone are not mastery.

## Engineering practices
- Keep Git domain logic separate from UI components.
- Test repository state transitions and command semantics.
- Prefer a small vertical slice over broad incomplete implementation.
- Make mission scenarios deterministic where learning outcomes depend on specific states.
- Validate AI-selected teammate actions before applying state changes.
- Treat all player input and code as untrusted.
- Never execute arbitrary player commands on the application server.
- Real-Git execution requires isolated, disposable environments and a documented security review.

## Reporting
At the end of a task, report briefly:
- What changed.
- Tests run and results.
- Known limitations.
- Blockers or unresolved decisions.

Do not claim unimplemented functionality is complete.

## Git safety
Do not stage, commit, reset, clean, stash, restore, rebase, amend, or otherwise alter Git history or the working tree beyond the files explicitly required for the task unless the user explicitly asks.
