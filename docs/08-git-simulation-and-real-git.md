# 08 — Git Simulation and Real Git

## 1. Decision

Use a hybrid learning environment:
1. Simulated Git for visual foundational gameplay.
2. Guided command interaction over the same simulated repository model.
3. Real Git in isolated environments for advanced practical transfer.

## 2. One semantic model

The visual UI and simulated terminal must operate on the same repository state.

Do not create separate logic where:
- The visual interface says a file is staged but `git status` says it is not.
- The visual commit graph differs from command output.
- The visual branch pointer and terminal branch disagree.
- A visual merge succeeds when the equivalent Git operation would fail.

## 3. Simulated repository model

At minimum, model:
- Repository identity and configuration.
- Working tree file contents and status.
- Index/staging state.
- Commit objects with parent relationships, tree snapshots, author metadata, timestamps, and messages.
- Branch references.
- HEAD, including attached and detached states when supported.
- Tags.
- Remote references and remote-tracking branches.
- Merge state and conflict entries.
- Stash entries if supported.
- Reflog-like reference movement history for recovery missions.

The internal implementation may simplify storage, but observable behaviour must be coherent and clearly documented.

## 4. Command support

Start with a deliberately scoped command set. Suggested foundational commands:
- `git init`
- `git clone` (simulated remote source)
- `git status`
- `git add`
- `git commit`
- `git diff`
- `git log`
- `git show`
- `git branch`
- `git switch`
- `git checkout` for selected compatible workflows
- `git merge`
- `git remote`
- `git fetch`
- `git pull`
- `git push`

Advanced commands to add with explicit semantics and tests:
- `git rebase`
- `git reset`
- `git revert`
- `git restore`
- `git stash`
- `git cherry-pick`
- `git reflog`
- `git tag`
- `git blame`

Do not pretend to support arbitrary Git flags. Unsupported commands and flags must produce honest, helpful errors.

## 5. GitHub simulation

Model GitHub-style collaboration separately from core Git:
- Hosted repository identity and permissions.
- Pull requests as proposed changes between branches.
- Diff views and review comments.
- Review states.
- Issues and assignments.
- Fork relationships.
- Checks and status results.
- Merge strategies and branch protection concepts.
- Releases and tags.

Clearly distinguish Git operations from GitHub platform actions.

## 6. Real-Git progression

Advanced missions should use actual Git in a disposable repository.

The real-Git adapter should:
- Create a fresh isolated workspace per mission or player session.
- Seed known repository states.
- Execute Git in the isolated environment.
- Capture stdout, stderr, exit status, and resulting repository state.
- Evaluate outcomes using repository inspection, not just command strings.
- Support reset/retry without affecting other players.
- Enforce resource and time limits.
- Clean up environments reliably.

## 7. Parity and transfer

Before a concept is considered learned:
- The player should understand its visual representation.
- The player should use the corresponding command or action.
- Advanced missions should test the concept with real Git where appropriate.

Do not require every beginner action to run against real Git. Use real Git when authenticity adds learning value.

## 8. Git semantic correctness

Pay particular attention to:
- Staging individual paths and partial changes.
- Commit snapshots and parent relationships.
- Branches as references, not separate copies of folders.
- HEAD and detached HEAD.
- Fast-forward versus non-fast-forward merges.
- Three-way merge and conflict states.
- Merge versus rebase history effects.
- Differences between reset and revert.
- Fetch versus pull.
- Local branches versus remote-tracking branches.
- Safe handling of shared history.

Simplifications must be explicit and must not teach false concepts.
