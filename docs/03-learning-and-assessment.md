# 03 — Learning and Assessment

## 1. Learning philosophy

GitQuest teaches through doing. The player should encounter a problem, explore the environment, try an operation, see what happens, and gradually form a correct mental model.

Do not front-load long explanations. Prefer:
- Short contextual dialogue.
- Visual state changes.
- Interactive demonstrations.
- Small, optional hints.
- Consequences that reveal why an operation matters.
- Brief explanations after meaningful actions.

## 2. Progressive interaction model

### Stage A: Visual understanding
Introduce concepts through visual interaction:
- Files changing in a working directory.
- Selecting changes for staging.
- Creating commits.
- Viewing commit history.
- Creating and switching branches.
- Visualizing merges and conflicts.

The visual representation must preserve Git's real semantics. For example, staging selects content for the next commit; it does not move a file into a separate physical folder.

### Stage B: Guided command interaction
Introduce the command line gradually:
- Show a command palette or relevant command options.
- Let the player select or assemble commands.
- Transition to typing commands.
- Give contextual feedback without immediately revealing every answer.
- Show how the command changes repository state.

### Stage C: Independent terminal
For advanced practice:
- Player types actual Git commands.
- Hints are available but not forced.
- The player investigates state independently.
- Tasks require selecting an appropriate workflow, not merely copying a command.

### Real-Git transfer
Advanced missions run against isolated real Git repositories. The player uses authentic Git behaviour and learns to transfer visual understanding into actual workflows.

## 3. Three dimensions of competence

Track separately:

### Understanding
Can the player explain or correctly interpret what is happening? Evidence may include interpreting status output, identifying branch relationships, or predicting the result of an operation.

### Application
Can the player perform the operation successfully? Evidence includes staging the intended changes, creating a commit, switching branches, pushing safely, or resolving a conflict.

### Transfer
Can the player apply the same concept in a different context or interaction mode? For example, after using a visual branch interface, can they create and switch branches in a terminal?

Do not infer mastery from one successful action alone.

## 4. Assessment principles

- Assess through realistic tasks and observable outcomes.
- Do not rely on multiple-choice quizzes as the primary assessment.
- A quiz may be used sparingly when it is the most natural interaction, but it must not replace practical demonstration.
- Completion is not mastery.
- Repeated hints, retries, and copied commands should be reflected in the evidence, but should not shame or block the player.
- Assess both successful execution and safe decision-making.
- Revisit concepts naturally in later missions.

## 5. Adaptive assistance

The game may adapt assistance based on player behaviour:
- If the player struggles with branching, offer a later optional branch-focused operation.
- If they repeatedly use hints, make the next relevant hint more discoverable.
- If they demonstrate competence, reduce prompts and increase task independence.
- If they already know a concept, avoid forcing repetitive beginner content.

Adaptation should be transparent enough not to feel arbitrary. Do not silently prevent exploration.

## 6. Hint design

Hints should be layered:
1. **Nudge:** Point to the relevant part of the interface.
2. **Concept hint:** Briefly explain what kind of operation is needed.
3. **Command or action hint:** Show a relevant command or interaction.
4. **Worked example:** Demonstrate a safe example when the player explicitly requests it.

Hints should be optional, contextual, and concise.

## 7. Retention and transfer

Reintroduce concepts in varied contexts:
- Staging appears in a feature task and a recovery task.
- Branching appears in feature development and parallel team work.
- Commit history appears in debugging and release investigation.
- Rebase and merge are compared through realistic collaboration situations.
- Reset, revert, and reflog are taught through distinct recovery needs.

The goal is durable, transferable skill rather than short-term recall.
