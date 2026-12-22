import { getHeadCommit, getHeadSnapshot } from "../git/repository.ts";
import { SEED_COMMIT_ID } from "../git/seed.ts";
import { getStatus } from "../git/status.ts";
import type { Commit, RepositoryState } from "../git/types.ts";
import {
  collectSkillEvidence,
  type EvidenceRule,
  makeSkillEvidence,
  type SkillEvidence,
} from "./evidence.ts";

/** Canonical task text from docs/05 (designs disagree; doc 05 wins, ruling 3). */
export const TARGET_HEADING = "Pulse — Your Work, Connected.";
export const MISSION_FILE = "index.html";
export const SUGGESTED_COMMIT_MESSAGE = "Update homepage heading";

/**
 * Evidence events recorded as the player acts. `stagedIndexHtml` is a
 * pre-commit checkpoint (ruling 8): after committing, the index matches HEAD
 * again, so the final clean state alone cannot prove staging happened.
 * `gitStatusViaGuidedChip` distinguishes selecting the guided `git status`
 * chip from typing it (docs/05 independent-vs-assisted rule).
 */
export interface Mission01Evidence {
  readonly openedIndexHtml: boolean;
  readonly editedIndexHtml: boolean;
  readonly stagedIndexHtml: boolean;
  readonly ranGitStatus: boolean;
  readonly gitStatusViaGuidedChip: boolean;
  readonly usedHint: boolean;
}

export function createEmptyEvidence(): Mission01Evidence {
  return {
    openedIndexHtml: false,
    editedIndexHtml: false,
    stagedIndexHtml: false,
    ranGitStatus: false,
    gitStatusViaGuidedChip: false,
    usedHint: false,
  };
}

export const recordOpenedIndexHtml = (evidence: Mission01Evidence): Mission01Evidence => ({
  ...evidence,
  openedIndexHtml: true,
});

export const recordEditedIndexHtml = (evidence: Mission01Evidence): Mission01Evidence => ({
  ...evidence,
  editedIndexHtml: true,
});

export const recordStagedIndexHtml = (evidence: Mission01Evidence): Mission01Evidence => ({
  ...evidence,
  stagedIndexHtml: true,
});

export function recordGitStatus(
  evidence: Mission01Evidence,
  viaGuidedChip: boolean,
): Mission01Evidence {
  return {
    ...evidence,
    ranGitStatus: true,
    gitStatusViaGuidedChip: evidence.gitStatusViaGuidedChip || viaGuidedChip,
  };
}

export const recordHintUsed = (evidence: Mission01Evidence): Mission01Evidence => ({
  ...evidence,
  usedHint: true,
});

export type Mission01Step = "edit" | "stage" | "commit" | "verify" | "done";

export interface MissionCheck {
  readonly id: "heading" | "staged" | "commit" | "clean" | "status";
  readonly label: string;
  readonly passed: boolean;
}

export interface Mission01Evaluation {
  readonly complete: boolean;
  readonly checks: readonly MissionCheck[];
  /** The player's own commit (HEAD when it is not the seed commit), if one exists. */
  readonly playerCommit: Commit | undefined;
  readonly headingInWorkingTree: boolean;
  readonly headingCommitted: boolean;
  readonly assistanceUsed: boolean;
}

function containsTargetHeading(contents: string | undefined): boolean {
  return contents?.includes(`<h1>${TARGET_HEADING}</h1>`) ?? false;
}

/**
 * Evaluate Mission 01 purely from repository state plus recorded evidence.
 * Never trusts UI claims about Git state (docs/07): every Git check reads
 * the repository itself; only action history (staged checkpoint, status run,
 * assistance) comes from evidence events.
 */
export function evaluateMission01(
  state: RepositoryState,
  evidence: Mission01Evidence,
  seedCommitId: string = SEED_COMMIT_ID,
): Mission01Evaluation {
  const headingInWorkingTree = containsTargetHeading(state.workingTree.get(MISSION_FILE));
  const headingInIndex = containsTargetHeading(state.index.get(MISSION_FILE));
  const headingCommitted = containsTargetHeading(getHeadSnapshot(state).get(MISSION_FILE));
  const headCommit = getHeadCommit(state);
  const playerCommit =
    headCommit !== undefined && headCommit.id !== seedCommitId ? headCommit : undefined;
  const clean = getStatus(state).clean;

  const checks: MissionCheck[] = [
    {
      id: "heading",
      label: "Edited the homepage heading",
      passed: headingInWorkingTree || headingCommitted,
    },
    {
      id: "staged",
      label: "Staged the intended change",
      passed: evidence.stagedIndexHtml && (headingInIndex || headingCommitted),
    },
    {
      id: "commit",
      label: "Created a commit with the intended change",
      passed: playerCommit !== undefined && headingCommitted,
    },
    {
      id: "clean",
      label: "Working tree is clean",
      passed: clean,
    },
    {
      id: "status",
      label: "Checked status with git status",
      passed: evidence.ranGitStatus,
    },
  ];

  return {
    complete: checks.every((check) => check.passed),
    checks,
    playerCommit,
    headingInWorkingTree,
    headingCommitted,
    assistanceUsed: evidence.usedHint || evidence.gitStatusViaGuidedChip,
  };
}

/** Current tracker step, derived the same way the evaluator derives checks. */
export function getMission01Step(
  state: RepositoryState,
  evidence: Mission01Evidence,
): Mission01Step {
  const evaluation = evaluateMission01(state, evidence);
  if (evaluation.complete) {
    return "done";
  }
  if (!evaluation.headingInWorkingTree && !evaluation.headingCommitted) {
    return "edit";
  }
  const indexEntry = getStatus(state).entries.find((entry) => entry.path === MISSION_FILE);
  const stagedNow = indexEntry?.staged ?? false;
  if (!evidence.stagedIndexHtml && !stagedNow) {
    return "stage";
  }
  if (!evaluation.headingCommitted) {
    return "commit";
  }
  return "verify";
}

/** One concise, contextual hint per step (docs/03 layer 1–2 only for M01). */
export const MISSION01_HINTS: Readonly<Record<Exclude<Mission01Step, "done">, string>> = {
  edit: "Change the heading in index.html to the text Maya asked for.",
  stage: "Stage index.html so the change is ready for the next commit.",
  commit: "Commit the staged change with a short message.",
  verify: "Run git status in the terminal to check the tree is clean.",
};

/** Guided terminal commands for Mission 01, in the order the steps need them. */
export const MISSION01_GUIDED_CHIPS: readonly string[] = [
  "git status",
  "git add index.html",
  `git commit -m "${SUGGESTED_COMMIT_MESSAGE}"`,
];

/** Maya's line for each Mission 01 step. */
export const MISSION01_MAYA_MESSAGES: Readonly<Record<Mission01Step, string>> = {
  edit: "Pulse is already a Git repository - set up before you joined. Change the placeholder heading in index.html to the text I gave you.",
  stage: "That looks right. Stage index.html when you're ready.",
  commit: "Now commit the staged change so it joins our history.",
  verify: "Last step: run git status in the terminal and check we're clean.",
  done: "That's your first contribution. Open the debrief when you're ready.",
};

/** How Mission 01 checks map to demonstrated skill (docs/03 §3). */
export const MISSION01_SKILL_RULES: readonly EvidenceRule[] = [
  {
    checkId: "heading",
    skill: "working-tree",
    dimension: "application",
    detail: "Edited a file in the working tree",
  },
  {
    checkId: "staged",
    skill: "staging",
    dimension: "application",
    detail: "Staged the intended change",
  },
  {
    checkId: "commit",
    skill: "committing",
    dimension: "application",
    detail: "Created a commit from the index",
  },
  {
    checkId: "status",
    skill: "status",
    dimension: "understanding",
    detail: "Interpreted git status",
  },
];

/**
 * Evidence demonstrated by the current Mission 01 state. Typing `git status`
 * instead of using the guided chip adds transfer evidence: the same concept
 * applied independently in the terminal (docs/03 §3).
 */
export function mission01SkillEvidence(
  state: RepositoryState,
  evidence: Mission01Evidence,
): readonly SkillEvidence[] {
  const evaluation = evaluateMission01(state, evidence);
  const entries = collectSkillEvidence("mission-01", evaluation, MISSION01_SKILL_RULES);
  const statusPassed = evaluation.checks.some((check) => check.id === "status" && check.passed);
  if (statusPassed && !evidence.gitStatusViaGuidedChip) {
    return [
      ...entries,
      makeSkillEvidence({
        source: "mission-01",
        skill: "terminal",
        dimension: "transfer",
        detail: "Ran git status without the guided chip",
      }),
    ];
  }
  return entries;
}
