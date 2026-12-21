# 07 — Technical Architecture

## Status

Architecture direction only. Do not select frameworks, databases, hosting providers, or vendors without repository inspection and a separate technical decision. (Foundation toolchain and UI framework have since been decided — see `docs/adr/0001-foundation-toolchain.md` and `docs/adr/0002-ui-framework-svelte.md`.)

## 1. Architectural goals

- Deliver a responsive browser-based game.
- Keep game state deterministic and testable.
- Share one domain model across visual Git, guided commands, and real-Git missions.
- Isolate real Git execution from the application server.
- Support persistent player progress and project state.
- Make missions data-driven where practical.
- Keep AI teammate behaviour bounded, reproducible, and safe.
- Avoid coupling mission logic to UI components.

## 2. Suggested logical components

### Client application
Responsibilities:
- Company dashboard and navigation.
- Project workspace and editor.
- Visual Git interactions.
- Terminal UI.
- GitHub-style collaboration surfaces.
- Mission presentation and feedback.
- Accessibility and responsive behaviour.

### Application/API layer
Responsibilities:
- Authentication and player profiles.
- Mission availability and state.
- Save/load progress.
- Project and team state.
- Skill evidence.
- Sandbox lifecycle.
- Authorization and rate limiting.

### Game domain engine
Responsibilities:
- Mission state transitions.
- Objective evaluation.
- Career records.
- Skill evidence.
- Event processing.
- Adaptive hint selection.

### Simulated Git engine
Responsibilities:
- Repository state model.
- Files and content snapshots.
- Index/staging state.
- Commit graph and references.
- Branches and HEAD.
- Merge and conflict state.
- Remotes and synchronization.
- Command interpretation for supported commands.

### Team simulation service
Responsibilities:
- Teammate profiles and roles.
- Scheduled or event-driven teammate actions.
- Pull request and review behaviour.
- Simulated messages.
- Deterministic scenario generation.

### Real-Git execution service
Responsibilities:
- Provision isolated repositories.
- Run allowlisted Git operations or constrained shell commands.
- Enforce CPU, memory, disk, and time limits.
- Capture output and repository state.
- Destroy or reset disposable environments.

### Persistence layer
Store:
- Player identity and preferences.
- Mission progress.
- Skill evidence and assistance usage.
- Career project state.
- Sandbox metadata.
- Teammate and collaboration state.
- Audit and security events where appropriate.

## 3. Domain boundaries

Keep these concerns separate:
- User identity.
- Career progression.
- Mission definitions.
- Mission runtime state.
- Git repository semantics.
- GitHub collaboration semantics.
- Teammate simulation.
- Real execution infrastructure.

The UI must not be the source of truth for Git state.

## 4. Mission definitions

Prefer declarative mission definitions for objectives, initial state, triggers, valid outcomes, hints, and evidence. Complex mission behaviour may require tested code handlers.

Avoid embedding all mission logic in frontend components.

## 5. Event model

Consider domain events such as:
- `FileModified`
- `ChangeStaged`
- `CommitCreated`
- `BranchCreated`
- `BranchSwitched`
- `MergeStarted`
- `MergeConflictDetected`
- `MergeCompleted`
- `RemoteFetched`
- `ChangesPushed`
- `PullRequestOpened`
- `ReviewSubmitted`
- `MissionObjectiveCompleted`

Events should be derived from validated state transitions. Do not trust client-submitted claims that an action succeeded.

## 6. Persistence and recovery

- Save mission progress at meaningful checkpoints.
- Ensure actions are idempotent where possible.
- Handle refreshes and interrupted sessions.
- Separate career project persistence from disposable sandbox reset.
- Preserve a clear audit trail for real-Git environment lifecycle and security events.
- Avoid storing unnecessary command contents or sensitive code beyond what the game requires.

## 7. Testing strategy

- Unit-test Git domain semantics.
- Test command parsing and supported command behaviour.
- Test mission objective evaluation.
- Test deterministic teammate scenarios.
- Integration-test persistence and mission resume.
- Test real-Git adapter against disposable repositories.
- Security-test isolation boundaries.
- End-to-end test key missions and recovery paths.
- Accessibility-test drag alternatives, keyboard use, and terminal output.

## 8. Architecture decision process

Before implementation:
1. Inspect repository state and existing files.
2. Identify current stack and constraints.
3. Create an architecture decision record for major choices.
4. Prototype the simulated Git domain before building many missions.
5. Validate whether real-Git execution should be a separate worker service/container.
6. Avoid premature microservices; preserve logical boundaries even if the first implementation is a modular monolith.
