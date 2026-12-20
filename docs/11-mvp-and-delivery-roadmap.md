# 11 — MVP and Delivery Roadmap

## 1. Delivery philosophy

Build a small, playable vertical slice before building the entire curriculum.

The goal is to validate that the experience is fun, understandable, and technically coherent.

Do not implement 30 missions before validating the Git engine and first mission.

## 2. Suggested phases

### Phase 0 — Discovery and technical spike
Deliverables:
- Inspect and document repository and stack (once repository exists).
- Finalize product name later; keep GitQuest provisional.
- Create initial UX flows.
- Define Git domain model.
- Prototype working tree, staging, commit graph, and branch references.
- Test the same state through visual UI and simulated `git status` / `git add` / `git commit`.

Exit criteria:
- Core repository model is coherent.
- State transitions are unit-tested.
- A small prototype demonstrates visual/command parity.

### Phase 1 — First playable vertical slice
Deliverables:
- Player profile setup.
- Company headquarters.
- One persistent career project.
- One simulated teammate.
- Project file explorer and simple editor.
- Visual staging and commit interaction.
- Commit graph.
- Guided `git status`.
- Mission completion and saved progress.

Exit criteria:
- A new player can complete Mission 01 without long reading.
- Refresh/resume works.
- Mission state is derived from the Git engine.
- Accessibility alternatives exist for drag-and-drop.

### Phase 2 — Foundational Git sandbox
Deliverables:
- Disposable sandbox repositories.
- Status, add, commit, diff, log, branch, switch, merge.
- Basic conflict scenario.
- Contextual hints.
- Mission and skill evidence framework.

Exit criteria:
- Player can independently perform foundational workflows.
- Common mistakes are recoverable.
- Domain tests cover supported operations.

### Phase 3 — GitHub collaboration simulation
Deliverables:
- Remote repositories.
- Fetch, pull, push.
- Simulated pull requests.
- Diff review and comments.
- Issues and basic fork workflow.
- Teammate contributions.

Exit criteria:
- Player can complete a realistic feature branch and pull request workflow.

### Phase 4 — Advanced Git and recovery
Deliverables:
- Rebase, reset, revert, stash, cherry-pick, reflog.
- Advanced incident missions.
- Mastery and transfer assessments.

Exit criteria:
- Advanced operations have tested semantics and clear safety explanations.

### Phase 5 — Isolated real Git
Deliverables:
- Isolated real-Git execution infrastructure.
- Seeded repositories.
- Real command terminal.
- State-based evaluation.
- Resource limits, cleanup, monitoring, and security review.

Exit criteria:
- Real-Git missions are safe, repeatable, and meaningfully improve transfer.

### Phase 6 — Expand curriculum and polish
Deliverables:
- Full mission set.
- More teammate scenarios.
- Release and CI concepts.
- UX polish, accessibility, performance, analytics, and playtesting.

## 3. MVP scope recommendation

The first MVP should prove:
- The company setting is engaging.
- Visual Git interactions are understandable.
- The simulated Git engine is semantically credible.
- Players can transition from visual action to a command.
- Progress is saved.
- One teammate can create believable context.

Do not include public multiplayer, real GitHub account linking, arbitrary shell access, a large AI agent framework, or all advanced Git commands in the first MVP.

## 4. Validation

Run usability sessions with:
- Complete Git beginners.
- People who know a few Git commands.
- Developers who regularly use Git.

Observe:
- Where players hesitate.
- Whether they understand staging versus committing.
- Whether they can predict the effect of an action.
- Whether they understand the commit graph.
- Whether the terminal transition feels natural.
- Whether they enjoy the experience without being prompted to read long text.

Measure task success and transfer, not just session length or XP.
