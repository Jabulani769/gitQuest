import { createAndSwitchBranch, switchBranch } from "../git/branches.ts";
import { createCommit } from "../git/commit.ts";
import { getHeadCommit, stageFile, writeFile } from "../git/repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "../git/seed.ts";
import { getStatus } from "../git/status.ts";
import type { RepositoryState } from "../git/types.ts";
import {
  ADVANCED_SANDBOX_CHALLENGES,
  ADVANCED_SANDBOX_SKILL_RULES,
  type AdvancedSandboxSeedId,
  evaluateAdvancedChallenge,
  seedAdvancedSandboxRepository,
} from "./advancedChallenges.ts";
import {
  evaluateTierEhChallenge,
  seedTierEhRepository,
  TIER_EH_CHALLENGES,
  TIER_EH_SKILL_RULES,
  type TierEhSeedId,
} from "./advancedTiers.ts";
import { collectSkillEvidence, type EvidenceRule, type SkillEvidence } from "./evidence.ts";

/**
 * Disposable sandbox practice (docs/04 §4, docs/13 S6). A sandbox session owns
 * its own repository state: nothing here reads or writes career progress, and
 * sandbox commands never touch Mission 01 evidence. The repository is
 * disposable (PLAN.md §9.4): a reload starts a fresh workspace. Only the list
 * of completed challenge ids is carried in and out of persistence, so the
 * mission path can show what the player has already practiced.
 */

export const SANDBOX_SEED_IDS = ["basics", "branches", "conflict"] as const;
export type SandboxSeedId =
  (typeof SANDBOX_SEED_IDS)[number] | AdvancedSandboxSeedId | TierEhSeedId;

export interface SandboxChallenge {
  readonly id: string;
  readonly title: string;
  /** One short player-facing sentence. */
  readonly goal: string;
  /**
   * Situation briefing shown in a modal before a challenge whose starting
   * state needs explaining (what happened / what to do). Omitted when the
   * goal is self-explanatory.
   */
  readonly briefing?: string;
  readonly seedId: SandboxSeedId;
  /** Layered hints (docs/03 §6): nudge, concept, command. */
  readonly hints: readonly string[];
}

export const SANDBOX_CHALLENGES: readonly SandboxChallenge[] = [
  {
    id: "first-commit",
    title: "Make a commit",
    goal: "Edit a file, stage it, and commit it.",
    seedId: "basics",
    hints: [
      "Open a file in the explorer and change one line.",
      "Staging picks exactly what the next commit will contain.",
      'Try: git add <file>, then git commit -m "Sandbox change"',
    ],
  },
  {
    id: "branch-and-commit",
    title: "Work on a branch",
    goal: "Create a branch, commit on it, and return to main.",
    briefing:
      "A branch is a movable pointer to a commit, not a copy of the folder. You will commit on a branch, then switch back to main and see that main did not move.",
    seedId: "basics",
    hints: [
      "Create and switch to a branch in one step.",
      "A commit advances the branch you are on, not every branch.",
      'Try: git switch -c feature, edit a file, git add <file>, git commit -m "Feature work", git switch main',
    ],
  },
  {
    id: "merge-branch",
    title: "Merge a branch",
    goal: "Merge feature into main without losing either change.",
    briefing:
      "main and feature both moved since they split: main added main.txt, feature added feature.txt. A fast-forward is impossible, so Git will combine both histories into a merge commit.",
    seedId: "branches",
    hints: [
      "main and feature both moved: check the commit graph.",
      "A merge combines two histories; a fast-forward is not possible here.",
      "Try: git merge feature",
    ],
  },
  {
    id: "resolve-conflict",
    title: "Resolve a conflict",
    goal: "Merge feature, resolve the conflict, and commit the result.",
    briefing:
      "main and feature edited the same lines of README.md. When you merge, Git stops rather than guessing and writes conflict markers into the file. You choose the final text, then finish the merge.",
    seedId: "conflict",
    hints: [
      "The merge stopped: status shows unmerged paths.",
      "Edit the file to remove the markers, then stage it to mark it resolved.",
      'Try: git merge feature, edit README.md, git add README.md, git commit -m "Resolve conflict"',
    ],
  },
  ...ADVANCED_SANDBOX_CHALLENGES,
  ...TIER_EH_CHALLENGES,
];

export function getSandboxChallenge(challengeId: string): SandboxChallenge | undefined {
  return SANDBOX_CHALLENGES.find((challenge) => challenge.id === challengeId);
}

function commitFile(
  state: RepositoryState,
  path: string,
  contents: string,
  id: string,
  message: string,
): RepositoryState {
  return createCommit(stageFile(writeFile(state, path, contents), path), message, {
    id,
    author: "Maya",
    timestamp: "2026-01-01T10:00:00.000Z",
  });
}

/**
 * Deterministic starting repositories. `branches` and `conflict` both have a
 * moved main and feature so merging is a real three-way operation.
 */
export function seedSandboxRepository(seedId: SandboxSeedId): RepositoryState {
  switch (seedId) {
    case "basics":
      return seedPulseRepository();
    case "branches": {
      let state = seedPulseRepository();
      state = createAndSwitchBranch(state, "feature");
      state = commitFile(state, "feature.txt", "Feature file\n", "f000001", "Add feature file");
      state = switchBranch(state, "main");
      return commitFile(state, "main.txt", "Main file\n", "m000001", "Add main file");
    }
    case "conflict": {
      let state = seedPulseRepository();
      state = createAndSwitchBranch(state, "feature");
      state = commitFile(
        state,
        "README.md",
        "# Pulse\n\nFeature notes.\n",
        "f000001",
        "Feature notes",
      );
      state = switchBranch(state, "main");
      return commitFile(state, "README.md", "# Pulse\n\nMain notes.\n", "m000001", "Main notes");
    }
    case "cherry-pick":
    case "detached":
    case "diverged":
    case "push":
    case "rebase-conflict":
    case "rebase-linear":
    case "regression":
    case "remotes":
    case "stash":
    case "strategy":
      return seedTierEhRepository(seedId);
    default:
      return seedAdvancedSandboxRepository(seedId);
  }
}

export interface SandboxSession {
  readonly seedId: SandboxSeedId;
  readonly challengeId: string | null;
  readonly repository: RepositoryState;
  readonly completed: readonly string[];
  /** How many hint layers are visible for the active challenge. */
  readonly hintsRevealed: number;
}

export interface SandboxSessionOptions {
  readonly seedId?: SandboxSeedId;
  readonly challengeId?: string | null;
  /** Previously completed challenge ids, restored from saved progress. */
  readonly completed?: readonly string[];
}

export function createSandboxSession(options: SandboxSessionOptions = {}): SandboxSession {
  const challenge =
    options.challengeId === undefined || options.challengeId === null
      ? undefined
      : getSandboxChallenge(options.challengeId);
  if (
    options.challengeId !== undefined &&
    options.challengeId !== null &&
    challenge === undefined
  ) {
    throw new Error(`Unknown sandbox challenge '${options.challengeId}'.`);
  }
  const seedId = challenge?.seedId ?? options.seedId ?? "basics";
  return {
    seedId,
    challengeId: challenge?.id ?? null,
    repository: seedSandboxRepository(seedId),
    completed: [...(options.completed ?? [])],
    hintsRevealed: 0,
  };
}

/** Reseed the current scenario, keeping the challenge and completed list. */
export function resetSandbox(session: SandboxSession): SandboxSession {
  return {
    ...session,
    repository: seedSandboxRepository(session.seedId),
    hintsRevealed: 0,
  };
}

/** Switch to a challenge's scenario, keeping the completed list. */
export function startSandboxChallenge(
  session: SandboxSession,
  challengeId: string,
): SandboxSession {
  const challenge = getSandboxChallenge(challengeId);
  if (challenge === undefined) {
    throw new Error(`Unknown sandbox challenge '${challengeId}'.`);
  }
  return {
    seedId: challenge.seedId,
    challengeId: challenge.id,
    repository: seedSandboxRepository(challenge.seedId),
    completed: session.completed,
    hintsRevealed: 0,
  };
}

/** Reveal the next hint layer; stops at the last one. */
export function revealSandboxHint(session: SandboxSession): SandboxSession {
  const challenge =
    session.challengeId === null ? undefined : getSandboxChallenge(session.challengeId);
  if (challenge === undefined || session.hintsRevealed >= challenge.hints.length) {
    return session;
  }
  return { ...session, hintsRevealed: session.hintsRevealed + 1 };
}

export interface SandboxCheck {
  readonly id: string;
  readonly label: string;
  readonly passed: boolean;
}

export interface SandboxChallengeEvaluation {
  readonly challengeId: string;
  readonly complete: boolean;
  readonly checks: readonly SandboxCheck[];
}

/**
 * Evaluate the active challenge purely from repository state - never from the
 * player's command history, so a state reached another way still counts.
 */
export function evaluateSandboxChallenge(
  session: SandboxSession,
): SandboxChallengeEvaluation | null {
  if (session.challengeId === null) {
    return null;
  }
  const state = session.repository;
  const head = getHeadCommit(state);
  const clean = getStatus(state).clean;
  let checks: SandboxCheck[];
  switch (session.challengeId) {
    case "first-commit":
      checks = [
        {
          id: "commit",
          label: "Created a commit",
          passed: head !== undefined && head.id !== SEED_COMMIT_ID,
        },
        { id: "clean", label: "Working tree is clean", passed: clean },
      ];
      break;
    case "branch-and-commit": {
      const otherBranch = [...state.branches.entries()].find(([name]) => name !== "main");
      const otherCommitId = otherBranch?.[1];
      const mainCommitId = state.branches.get("main");
      checks = [
        {
          id: "branch",
          label: "Created a branch",
          passed: otherBranch !== undefined,
        },
        {
          id: "commit",
          label: "Committed on the branch",
          passed: otherCommitId !== undefined && otherCommitId !== mainCommitId,
        },
        {
          id: "back",
          label: "Returned to main",
          passed: state.head.type === "branch" && state.head.name === "main" && clean,
        },
      ];
      break;
    }
    case "merge-branch":
      checks = [
        {
          id: "merged",
          label: "Created a merge commit",
          passed: (head?.parents.length ?? 0) >= 2,
        },
        {
          id: "both-changes",
          label: "Kept both branch changes",
          passed:
            head?.snapshot.has("feature.txt") === true && head.snapshot.has("main.txt") === true,
        },
        { id: "clean", label: "Working tree is clean", passed: clean },
      ];
      break;
    case "resolve-conflict":
      checks = [
        {
          id: "merged",
          label: "Committed the merge",
          passed: (head?.parents.length ?? 0) >= 2,
        },
        {
          id: "no-markers",
          label: "Removed the conflict markers",
          passed:
            !(state.workingTree.get("README.md") ?? "").includes("<<<<<<<") &&
            !(state.workingTree.get("README.md") ?? "").includes(">>>>>>>"),
        },
        { id: "clean", label: "Working tree is clean", passed: clean },
      ];
      break;
    case "cherry-pick":
    case "detached-head":
    case "pull-rebase":
    case "push-upstream":
    case "rebase-conflict":
    case "rebase-linear":
    case "regression":
    case "remote-fetch":
    case "stash-resume":
    case "strategy": {
      checks = evaluateTierEhChallenge(session.challengeId, state) ?? [];
      break;
    }
    default: {
      const advanced = evaluateAdvancedChallenge(session.challengeId, state);
      return advanced === null
        ? null
        : {
            challengeId: session.challengeId,
            complete: advanced.complete,
            checks: advanced.checks,
          };
    }
  }
  return {
    challengeId: session.challengeId,
    complete: checks.every((check) => check.passed),
    checks,
  };
}

/** How each sandbox challenge maps to demonstrated skill (docs/03 §3). */
export const SANDBOX_SKILL_RULES: Readonly<Record<string, readonly EvidenceRule[]>> = {
  "first-commit": [
    {
      checkId: "commit",
      skill: "committing",
      dimension: "application",
      detail: "Committed a change in the sandbox",
    },
  ],
  "branch-and-commit": [
    {
      checkId: "branch",
      skill: "branching",
      dimension: "application",
      detail: "Created a branch",
    },
    {
      checkId: "back",
      skill: "branching",
      dimension: "understanding",
      detail: "Returned to main after committing elsewhere",
    },
  ],
  "merge-branch": [
    {
      checkId: "merged",
      skill: "merging",
      dimension: "application",
      detail: "Merged a branch in the sandbox",
    },
    {
      checkId: "both-changes",
      skill: "merging",
      dimension: "understanding",
      detail: "Kept both branch changes",
    },
  ],
  "resolve-conflict": [
    {
      checkId: "merged",
      skill: "merging",
      dimension: "application",
      detail: "Committed a merge",
    },
    {
      checkId: "no-markers",
      skill: "conflict-resolution",
      dimension: "application",
      detail: "Resolved conflict markers",
    },
  ],
  ...ADVANCED_SANDBOX_SKILL_RULES,
  ...TIER_EH_SKILL_RULES,
};

/** Skill evidence demonstrated by the active sandbox challenge. */
export function sandboxSkillEvidence(session: SandboxSession): readonly SkillEvidence[] {
  const evaluation = evaluateSandboxChallenge(session);
  if (evaluation === null) {
    return [];
  }
  return collectSkillEvidence(
    `sandbox:${evaluation.challengeId}`,
    evaluation,
    SANDBOX_SKILL_RULES[evaluation.challengeId] ?? [],
  );
}

/** Add the active challenge to the completed list once its checks all pass. */
export function recordChallengeCompletion(session: SandboxSession): SandboxSession {
  const evaluation = evaluateSandboxChallenge(session);
  if (
    evaluation === null ||
    !evaluation.complete ||
    session.challengeId === null ||
    session.completed.includes(session.challengeId)
  ) {
    return session;
  }
  return { ...session, completed: [...session.completed, session.challengeId] };
}
