# 05 — Mission Specification: First Commit

## Status

Concept specification. Not yet implemented or playtested.

## Mission metadata

- **ID:** M01
- **Title:** First Commit
- **Career context:** Intern Developer
- **Estimated duration:** 8–12 minutes (initial hypothesis; validate through playtesting)
- **Interaction mode:** Visual Git simulation, then first guided terminal command
- **Project:** Pulse web application
- **Company:** Northstar Labs (working fictional names)

## 1. Narrative setup

The player has joined Northstar Labs as an intern developer. The team is building a web application called Pulse.

The team lead, Maya, assigns a small homepage update and gives the player access to the existing project repository.

Keep dialogue brief. Do not display a long tutorial or documentation panel.

Suggested dialogue:
- “Welcome aboard! I've got a small homepage update for you. Take a look at the project and make yourself familiar with it.”
- “The homepage still has a placeholder heading. Change it to ‘Pulse — Your Work, Connected.’”

## 2. Starting repository state

The repository must already contain at least one initial commit. The player's commit is their first contribution, not necessarily the repository's first commit.

Example files:
- `index.html`
- `style.css`
- `app.js`
- `README.md`

Initial branch: `main`.

The initial project should be small enough to explore quickly. Avoid unnecessary code complexity.

## 3. Gameplay sequence

### Step A — Explore
Player opens the project and inspects files. They can open `index.html`.

Learning evidence:
- Recognizes that a repository contains project files.
- Locates the file relevant to the task.

### Step B — Edit
Player changes the homepage heading to the requested text.

The application or preview should reflect the change.

Learning evidence:
- Understands that editing a file changes the working directory.
- Sees that editing does not automatically create a commit.

### Step C — Inspect changes
Source-control UI displays `index.html` as modified and presents a concise diff.

Learning evidence:
- Identifies a modified file.
- Interprets a simple added/removed line.

### Step D — Stage
Player stages `index.html` using drag-and-drop, with a click/tap alternative for accessibility.

The UI moves the change into a visually distinct staging area. This is a conceptual representation only; do not imply Git physically moves the file.

Learning evidence:
- Understands that staging selects changes for the next commit.

### Step E — Commit
Player creates a commit with a suggested but editable message: `Update homepage heading`.

The commit is added to the repository history.

Learning evidence:
- Understands that a commit records a snapshot of staged changes.
- Understands the purpose of a commit message.

### Step F — First terminal interaction
Maya asks the player to verify the repository state.

The player selects or enters `git status` in a guided terminal.

Expected clean-state output:
```text
On branch main
nothing to commit, working tree clean
```

Learning evidence:
- Connects the visual repository state to a real Git command.
- Understands that `git status` inspects repository state.

## 4. Completion conditions

The mission succeeds when:
- The requested heading is present.
- The intended file change is staged.
- A commit is created with the intended content.
- The repository has a clean working tree after the commit.
- The player has inspected status using the guided terminal interaction.

Do not award full mastery solely for pressing the commit button. Record which actions were performed independently versus with assistance.

## 5. Feedback and rewards

On completion:
- Show the new commit in the history graph.
- Show a concise mission-complete screen.
- Acknowledge the player's first contribution.
- Record evidence for repository, working-tree, staging, commit, and status skills.

XP may be awarded as a secondary reward. XP must not be treated as mastery evidence.

## 6. Failure and recovery

There should be no punitive failure for this beginner mission.

Possible recoverable mistakes:
- Player stages the wrong file.
- Player stages no file.
- Player attempts to commit with no staged changes.
- Player edits the wrong content.
- Player is unsure what to do next.

Provide contextual hints and allow undo/retry. Do not silently perform the player's intended action.

## 7. UX constraints

- No long explanation screens.
- Keep dialogue to one or two short sentences at a time.
- Show the relevant file and diff visually.
- Make drag-and-drop optional; provide click/tap and keyboard alternatives.
- Use subtle feedback, not noisy animations.
- Do not force the player to read Git definitions.
- Do not introduce GitHub account setup in this mission.

## 8. Technical notes

The visual interaction and terminal command must operate on the same underlying repository model. The `git status` result must be derived from the actual simulated state, not hard-coded independently.

If a real-Git implementation is later used for this mission, its output should match the same expected learning outcome.
