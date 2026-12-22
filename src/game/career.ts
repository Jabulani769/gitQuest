import { SEED_COMMIT_ID } from "../git/seed.ts";
import type { RepositoryState } from "../git/types.ts";
import { evaluateMission01, type Mission01Evidence } from "./mission01.ts";
import { getMission, MISSION_PATH } from "./missions.ts";

/**
 * Presentational career figures derived from real game state for the v2
 * screens (XP, level, badges, skills, activity). No hidden progression rules:
 * every number traces back to the Mission 01 evaluation, the sandbox's
 * completed-challenge list, or the repository.
 */

export const XP_PER_LEVEL = 100;
/** XP for each completed practice mission (Mission 01 earns its own 100). */
export const XP_PER_MISSION = 10;

export interface CareerStats {
  readonly level: number;
  readonly xp: number;
  readonly xpIntoLevel: number;
  readonly xpForNextLevel: number;
  readonly dayStreak: number;
  readonly commits: number;
  readonly missionsCompleted: number;
  readonly missionsTotal: number;
  readonly badgesEarned: number;
  readonly badgesTotal: number;
  readonly commitSkill: number;
  readonly branchSkill: number;
  readonly mergeSkill: number;
}

export type BadgeStatus = "earned" | "in-progress" | "locked";

export interface CareerBadge {
  readonly id: string;
  readonly label: string;
  readonly status: BadgeStatus;
}

/** Badge icon paths (24x24), shared by the profile and the celebration. */
export const BADGE_ICONS: Readonly<Record<string, string>> = {
  hello: "m12 2 2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2Z",
  "first-commit": "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM2 12h6m8 0h6",
  "branch-out":
    "M6 3v12m0 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-2 0c-4 0-6 3-6 6v3",
  "merge-master":
    "M6 3v12m0 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12-6a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-2 3c-4 0-6-3-6-6V3",
  "conflict-crusher": "M13 2 4 14h6l-1 8 9-12h-6l1-8Z",
  "history-keeper": "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2",
  "rebase-ranger": "M6 3v18M6 7h8a4 4 0 0 1 0 8H6M3 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z",
  "remote-pilot": "M12 16V4m0 0-4 4m4-4 4 4M5 20h14",
  "recovery-agent": "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2",
  "pr-approved":
    "M7 7h10M7 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm0-10a2 2 0 1 1 4 0 2 2 0 0 1-4 0ZM5 9v8m14-8v4",
};

export type ActivityTone = "amber" | "teal" | "purple" | "mint";

export interface ActivityItem {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: ActivityTone;
}

/**
 * XP: the four mission-progress checks (heading, staged, commit, status) are
 * worth 25 each, so a completed Mission 01 is exactly one level. Each completed
 * practice mission adds a smaller amount so the level keeps moving.
 */
const XP_CHECKS: ReadonlySet<string> = new Set(["heading", "staged", "commit", "status"]);

function missionChecksPassed(state: RepositoryState, evidence: Mission01Evidence): number {
  return evaluateMission01(state, evidence).checks.filter(
    (check) => XP_CHECKS.has(check.id) && check.passed,
  ).length;
}

function missionXp(state: RepositoryState, evidence: Mission01Evidence): number {
  return missionChecksPassed(state, evidence) * 25;
}

/** Player commits: everything in history after the seeded initial commit. */
function playerCommits(state: RepositoryState) {
  return [...state.commits.values()].filter((commit) => commit.id !== SEED_COMMIT_ID);
}

/** Challenge families behind each skill bar (mirrors the sandbox catalog). */
const BRANCH_CHALLENGES = [
  "branch-and-commit",
  "g04-dont-touch-production",
  "g05-two-versions",
  "g06-bring-it-together",
  "detached-head",
] as const;
const MERGE_CHALLENGES = [
  "merge-branch",
  "g06-bring-it-together",
  "g07-real-merge",
  "g08-same-line",
  "g09-abort-and-retry",
  "g10-parallel-edits",
] as const;

function percentCompleted(completed: ReadonlySet<string>, ids: readonly string[]): number {
  const done = ids.filter((id) => completed.has(id)).length;
  return Math.round((done / ids.length) * 100);
}

/**
 * Badge status for a challenge family: earned once any member is complete,
 * available ("in progress") once Mission 01 is done, locked before that.
 */
function challengeBadge(
  ids: readonly string[],
  completed: ReadonlySet<string>,
  prerequisiteMet: boolean,
): BadgeStatus {
  if (ids.some((id) => completed.has(id))) {
    return "earned";
  }
  return prerequisiteMet ? "in-progress" : "locked";
}

export function getCareerBadges(
  state: RepositoryState,
  evidence: Mission01Evidence,
  completed: readonly string[] = [],
): readonly CareerBadge[] {
  const missionComplete = evaluateMission01(state, evidence).complete;
  const done = new Set(completed);
  return [
    { id: "hello", label: "Hello, Northstar", status: "earned" },
    {
      id: "first-commit",
      label: "First commit",
      status: missionComplete ? "earned" : "in-progress",
    },
    {
      id: "branch-out",
      label: "Branch out",
      status: challengeBadge(
        ["branch-and-commit", "g04-dont-touch-production"],
        done,
        missionComplete,
      ),
    },
    {
      id: "merge-master",
      label: "Merge master",
      status: challengeBadge(
        ["merge-branch", "g06-bring-it-together", "g07-real-merge"],
        done,
        missionComplete,
      ),
    },
    {
      id: "conflict-crusher",
      label: "Conflict crusher",
      status: challengeBadge(
        ["resolve-conflict", "g08-same-line", "g09-abort-and-retry"],
        done,
        missionComplete,
      ),
    },
    {
      id: "history-keeper",
      label: "History keeper",
      status: challengeBadge(
        ["g11-wrong-message", "g12-unstage-safely", "g13-discard-bad-edit", "g14-revert-shared"],
        done,
        missionComplete,
      ),
    },
    {
      id: "rebase-ranger",
      label: "Rebase ranger",
      status: challengeBadge(
        ["rebase-linear", "rebase-conflict", "strategy", "pull-rebase"],
        done,
        missionComplete,
      ),
    },
    {
      id: "remote-pilot",
      label: "Remote pilot",
      status: challengeBadge(["remote-fetch", "push-upstream"], done, missionComplete),
    },
    {
      id: "recovery-agent",
      label: "Recovery agent",
      status: challengeBadge(
        ["g15-where-did-it-go", "detached-head", "regression"],
        done,
        missionComplete,
      ),
    },
    // Pull requests have no simulation yet, so this one stays honest.
    { id: "pr-approved", label: "PR approved", status: "locked" },
  ];
}

export function getCareerStats(
  state: RepositoryState,
  evidence: Mission01Evidence,
  completed: readonly string[] = [],
): CareerStats {
  const practiceXp = completed.filter((id) => id !== "first-commit").length * XP_PER_MISSION;
  const xp = missionXp(state, evidence) + practiceXp;
  const badges = getCareerBadges(state, evidence, completed);
  const done = new Set(completed);
  const passed = missionChecksPassed(state, evidence);
  return {
    level: 1 + Math.floor(xp / XP_PER_LEVEL),
    xp,
    xpIntoLevel: xp % XP_PER_LEVEL,
    xpForNextLevel: XP_PER_LEVEL,
    // No date history exists yet: a fresh save is always day one.
    dayStreak: 1,
    commits: playerCommits(state).length,
    missionsCompleted: MISSION_PATH.filter((mission) => done.has(mission.id)).length,
    missionsTotal: MISSION_PATH.length,
    badgesEarned: badges.filter((badge) => badge.status === "earned").length,
    badgesTotal: badges.length,
    // Git skills mirror the mission checks and the practice families.
    commitSkill: Math.round((passed / 4) * 100),
    branchSkill: percentCompleted(done, BRANCH_CHALLENGES),
    mergeSkill: percentCompleted(done, MERGE_CHALLENGES),
  };
}

/** Recent activity timeline, newest first (v2 profile screen). */
export function getRecentActivity(
  state: RepositoryState,
  evidence: Mission01Evidence,
  completed: readonly string[] = [],
): readonly ActivityItem[] {
  const evaluation = evaluateMission01(state, evidence);
  const inProgress =
    evidence.openedIndexHtml ||
    evidence.editedIndexHtml ||
    evidence.stagedIndexHtml ||
    evidence.ranGitStatus ||
    evaluation.playerCommit !== undefined;

  const items: ActivityItem[] = [
    {
      id: "mission",
      title: evaluation.complete
        ? "Completed Mission 01"
        : inProgress
          ? "Started Mission 01"
          : "Mission 01 available",
      detail: evaluation.complete
        ? "First commit · complete"
        : inProgress
          ? "First commit · in progress"
          : "First commit · ready when you are",
      tone: "amber",
    },
  ];

  for (const id of [...completed].reverse().slice(0, 3)) {
    const mission = getMission(id);
    if (mission !== undefined) {
      items.push({
        id: `completed-${id}`,
        title: `Completed: ${mission.title}`,
        detail: `Sandbox · mission ${mission.number}`,
        tone: "purple",
      });
    }
  }

  for (const commit of playerCommits(state).reverse().slice(0, 2)) {
    items.push({
      id: `commit-${commit.id}`,
      title: `Committed: ${commit.message}`,
      detail: `${commit.id.slice(0, 7)} · on main`,
      tone: "teal",
    });
  }

  if (evidence.openedIndexHtml) {
    items.push({
      id: "pulse",
      title: "Opened Pulse",
      detail: "Your first project",
      tone: "purple",
    });
  }

  items.push({
    id: "joined",
    title: "Joined Northstar Labs",
    detail: "Intern Developer",
    tone: "mint",
  });

  return items.slice(0, 5);
}
