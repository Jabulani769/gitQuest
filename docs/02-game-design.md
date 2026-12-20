# 02 — Game Design

## 1. Core fantasy

The player joins a software company as an intern developer and grows into a trusted engineer by contributing to real-feeling projects, collaborating with colleagues, and handling increasingly complex engineering situations.

The company is the persistent narrative setting. Missions are the units of gameplay.

## 2. World structure

The game combines two connected environments:

### Development operations
- Build and modify product features.
- Work in project repositories.
- Create branches and commits.
- Submit and review pull requests.
- Coordinate with teammates.
- Prepare releases.

### Incident operations
- Investigate broken features or deployments.
- Inspect commit history and diffs.
- Identify problematic changes.
- Resolve merge conflicts.
- Recover lost or incorrect work.
- Restore a safe project state.

These are not separate games. They are two types of work in the same company.

## 3. Career plus mission structure

Use a continuous career narrative with individual missions and operations.

Proposed career stages:
1. Intern Developer
2. Junior Developer
3. Software Developer
4. Senior Developer
5. Technical Lead

These are narrative/progression labels, not hard gates on exploration.

Players can explore any available mission. Career milestones and mastery records reflect demonstrated competencies. A player may attempt an advanced operation before they are ready.

## 4. Core gameplay loop

1. **Trigger:** A feature request, teammate action, review comment, or incident occurs.
2. **Orient:** The player sees the relevant project state and a concise objective.
3. **Investigate:** Inspect files, branches, diffs, history, remote state, or teammate activity.
4. **Act:** Use visual Git interactions, guided commands, or a real terminal depending on the mission.
5. **Observe:** The repository and application respond to the player's action.
6. **Recover or improve:** If the action fails, the player can inspect the result, use a hint, retry, or recover.
7. **Reflect briefly:** Provide a concise outcome and a useful explanation only where needed.
8. **Persist:** Save the project state and update demonstrated-skill evidence.

## 5. Main game spaces

### Company headquarters
A dashboard showing:
- Current role and profile.
- Active projects.
- Team activity.
- Available missions.
- Recent events and incidents.
- Progress and demonstrated skills.

Do not overload the dashboard. Reveal information contextually.

### Project workspace
- File explorer.
- Code editor or focused code-editing surface.
- Source-control panel.
- Branch and commit visualization.
- Mission-specific context.

### Team workspace
- Simulated teammate activity.
- Pull requests and review conversations.
- Issues and task assignments.
- Short contextual messages.

### Incident center
- Active engineering incidents.
- Logs and project state clues.
- Investigation tools.
- Recovery tasks.

### Sandbox
An always-available disposable practice area where players can experiment without affecting career projects.

## 6. Game mechanics

### Missions
Self-contained scenarios with a clear goal, realistic context, and a meaningful outcome. Missions should not feel like a sequence of quiz questions.

### Boss operations
Larger scenarios combining several previously learned concepts, such as developing a feature, resolving a conflict, reviewing a teammate's work, and preparing a release.

### Team events
Simulated teammate actions create realistic conditions: new commits, branch divergence, review requests, conflicting edits, and release changes.

### Consequences
Actions should change the simulated repository and, where relevant, the product's state. Avoid fake consequences that do not follow the Git model.

### Recovery
Mistakes should be recoverable. Teach the player how to inspect and repair state rather than simply resetting the mission.

### Sandbox
Free experimentation with resettable repositories, optional challenges, and no career-project risk.

## 7. Reward design

Use rewards to acknowledge effort and mastery, not to substitute for learning.

Possible rewards:
- XP for meaningful progress.
- Skill endorsements for demonstrated capabilities.
- Career milestones.
- Mission records.
- Cosmetic profile customizations, kept secondary.

Do not reward command spam, repeated trivial actions, or blind completion. Avoid punitive streaks and shame-based mechanics.

## 8. Mission quality bar

Every mission must:
- Have a believable reason to exist in the company.
- Require the player to do something, not just read.
- Have a clear success condition.
- Produce observable repository or product consequences.
- Reuse at least one previously introduced concept where appropriate.
- Offer concise contextual help.
- Permit safe retry or recovery.
- Record evidence of the skills actually demonstrated.
- Avoid unnecessary exposition and repetitive quiz gates.
