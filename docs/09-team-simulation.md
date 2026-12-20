# 09 — Simulated Team and Company World

## 1. Decision

Use simulated AI-controlled teammates for the initial product. Real multiplayer is not part of the initial scope.

Teammates should behave like believable colleagues whose work creates realistic Git/GitHub situations.

## 2. Team roles

Possible initial team:
- **Maya — Team lead:** Assigns work, gives concise feedback, reviews progress, and helps coordinate priorities.
- **Frontend developer:** Works on UI branches and can create overlapping file changes.
- **Backend developer:** Works on API or service changes.
- **QA engineer:** Reports bugs, checks changes, and provides review feedback.
- **Senior engineer:** Reviews complex pull requests and can provide optional guidance.

Names and personalities are placeholders and can change during narrative design.

## 3. Teammate behaviours

Teammates may:
- Create commits on their own branches.
- Push changes to simulated remotes.
- Open pull requests.
- Request reviews.
- Leave review comments.
- Modify the same file as the player.
- Introduce a merge conflict.
- Report a regression.
- Ask the player to review or cherry-pick a fix.
- Update a shared branch while the player is working.

## 4. Simulation rules

- Teammate actions must be grounded in the current repository state.
- Avoid random events that feel arbitrary or impossible to diagnose.
- Mission-critical events should be deterministic or reproducibly seeded.
- The player should have enough evidence to understand and resolve the situation.
- Teammates must not silently undo player work.
- Teammate activity should not create unbounded or confusing background changes.
- Provide clear indications when a teammate has changed shared state.

## 5. AI usage

AI may generate dialogue or select among bounded actions, but it must not directly mutate repository state without validation.

Recommended pattern:
1. Scenario defines permitted teammate actions.
2. AI selects or phrases an action within the allowed set.
3. Domain engine validates the action against repository rules.
4. State transition is applied deterministically.
5. Player receives an event or message.

Use scripted behaviours for critical learning scenarios. AI should add variation, not undermine reproducibility.

## 6. Dialogue and personality

- Keep dialogue short and natural.
- Avoid making every teammate a tutorial narrator.
- Allow believable disagreement and review feedback.
- Use humour sparingly.
- Do not use insulting or shaming feedback.
- Keep hints separate from ordinary teammate dialogue.

## 7. Future multiplayer

Real multiplayer may be considered later, but it is not an MVP requirement. Do not design the initial system around a complex real-time multiplayer architecture unless a clear technical need emerges.
