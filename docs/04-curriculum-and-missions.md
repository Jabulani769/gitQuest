# 04 — Curriculum and Mission Architecture

## 1. Curriculum goal

Cover the high-value Git and GitHub workflows required for ordinary individual and team software development. The target is practical proficiency, not exhaustive command coverage.

The player may explore available missions freely. Suggested career stages provide narrative structure, not rigid lesson locks.

## 2. Proposed core mission map

The following is an initial 30-mission architecture. Mission names and exact order are provisional and should be validated through prototyping.

### Stage 1 — Intern Developer: Repository foundations

1. **First Commit** — Inspect an existing project, edit a file, stage the change, commit, and inspect status.
2. **What Changed?** — Compare working-tree changes using diffs.
3. **The Project Timeline** — Inspect commit history and understand snapshots.
4. **Clean Desk** — Understand tracked, untracked, modified, and ignored files; introduce `.gitignore`.
5. **A Better Snapshot** — Practice focused staging and meaningful commit messages.

Concepts: repository, working directory, staging area, commits, `status`, `add`, `commit`, `diff`, `log`, `.gitignore`.

### Stage 2 — Junior Developer: Branches and remotes

6. **Don't Touch Production** — Create and switch branches for isolated feature work.
7. **Two Versions, One Product** — Compare branches and understand branch pointers.
8. **Bring It Together** — Merge a feature branch into the main line.
9. **The Shared Repository** — Understand local versus remote repositories; clone a project.
10. **Ship Your Work** — Push a branch and fetch/pull remote changes.

Concepts: `branch`, `switch`, `checkout` as appropriate, merge, clone, remote, `fetch`, `pull`, `push`, upstream tracking.

### Stage 3 — Software Developer: GitHub collaboration

11. **Open for Review** — Open a pull request from a feature branch.
12. **Review Requested** — Read a diff, leave review comments, and respond to feedback.
13. **The Issue Tracker** — Use issues, labels, assignments, and links between issues and pull requests.
14. **A Fork in the Road** — Understand forks and contribute to a repository without direct write access.
15. **Team Sync** — Handle teammates' remote changes and keep a branch up to date.

Concepts: GitHub repositories, pull requests, reviews, issues, forks, permissions, collaboration etiquette, branch protection as a concept.

### Stage 4 — Senior Developer: Conflicts and recovery

16. **Same Line, Different Ideas** — Encounter and resolve a merge conflict.
17. **Behind the Team** — Understand divergence and synchronize a feature branch.
18. **Rewrite or Reconcile?** — Compare merge and rebase, including when not to rewrite shared history.
19. **The Wrong Commit** — Choose between amend, revert, and reset for different situations.
20. **Where Did It Go?** — Use reflog to investigate and recover a lost commit or branch reference.
21. **Pause the Feature** — Stash work safely and resume it later.
22. **One Commit, Different Branch** — Use cherry-pick for a targeted change.

Concepts: conflict markers, merge, rebase, reset modes, revert, amend, reflog, stash, cherry-pick, safe history practices.

### Stage 5 — Technical Lead: Real workflows and release operations

23. **Release Candidate** — Prepare a release branch or release workflow.
24. **Mark the Milestone** — Create and inspect tags.
25. **The Regression** — Use history, `diff`, `show`, and `blame` to investigate a regression.
26. **Hotfix Under Pressure** — Make and integrate a targeted fix safely.
27. **Protect the Main Line** — Work with review requirements, branch protection concepts, and quality checks.
28. **Automated Gatekeeper** — Understand the role of GitHub Actions and CI checks in pull requests.
29. **The Open-Source Contribution** — Complete a contribution workflow in a simulated external repository.
30. **Release Day** — Capstone combining branches, commits, remote synchronization, pull requests, reviews, conflict handling, and release preparation.

## 3. Optional operations

Optional missions should deepen knowledge without blocking the main career:
- Diagnose a detached HEAD situation.
- Recover from a mistaken branch deletion.
- Compare `fetch` and `pull`.
- Inspect a merge commit.
- Handle binary or rename conflicts.
- Use tags and release notes.
- Configure SSH authentication conceptually and, in a safe environment, practically.
- Understand signed commits at a conceptual level.
- Explore submodules as an advanced optional topic.
- Investigate a repository with a messy history.

## 4. Sandbox challenges

Always available:
- Create a repository from scratch.
- Stage selected files.
- Create branches and commits.
- Intentionally create merge conflicts.
- Practice reset/revert/reflog in disposable repositories.
- Experiment with remote repositories.
- Try commands without career consequences.

## 5. Mission design template

Every mission specification should include:
- Mission ID and title.
- Career context.
- Trigger/story setup.
- Starting repository state.
- Player objective.
- Allowed interaction mode(s).
- Expected actions and valid alternative approaches.
- Success conditions.
- Failure states and recovery paths.
- Skills and concepts introduced.
- Skills reused.
- Hint ladder.
- Assessment evidence.
- Persistence and reset rules.
- Accessibility requirements.
- Test cases.

## 6. Curriculum coverage checks

Before release, verify the curriculum provides practical exposure to:
- Repository setup and cloning.
- Status, diff, log, show.
- Staging and commits.
- `.gitignore`.
- Branch creation, switching, comparison, and deletion.
- Merge and conflict resolution.
- Remote configuration, fetch, pull, push.
- Pull requests and code review.
- Issues and forks.
- Merge versus rebase.
- Reset, revert, amend, reflog, stash, cherry-pick.
- Tags and release workflows.
- Basic CI/GitHub Actions concepts.
- Safe collaboration and history hygiene.

Do not claim comprehensive GitHub mastery merely because the player completes all 30 missions.
