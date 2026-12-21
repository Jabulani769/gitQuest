import { SEED_COMMIT_ID } from "../git/seed.ts";
import type { RepositoryState } from "../git/types.ts";
import { evaluateMission01, type Mission01Evidence } from "./mission01.ts";

/**
 * Presentational career figures derived from real game state for the v2
 * screens (XP, level, badges, skills, activity). No hidden progression rules:
 * every number traces back to the Mission 01 evaluation or the repository.
 */

export const XP_PER_LEVEL = 100;

export interface CareerStats {
  readonly level: number;
  readonly xp: number;
  readonly xpIntoLevel: number;
  readonly xpForNextLevel: number;
  readonly dayStreak: number;
  readonly commits: number;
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

export type ActivityTone = "amber" | "teal" | "purple" | "mint";

export interface ActivityItem {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly tone: ActivityTone;
}

/**
 * XP: the four mission-progress checks (heading, staged, commit, status) are
 * worth 25 each, so a completed Mission 01 is exactly one level. The "clean
 * tree" check is part of completion but not of XP (a fresh repo is clean).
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

export function getCareerBadges(
  state: RepositoryState,
  evidence: Mission01Evidence,
): readonly CareerBadge[] {
  const evaluation = evaluateMission01(state, evidence);
  return [
    { id: "hello", label: "Hello, Northstar", status: "earned" },
    {
      id: "first-commit",
      label: "First commit",
      status: evaluation.complete ? "earned" : "in-progress",
    },
    { id: "branch-out", label: "Branch out", status: "locked" },
    { id: "merge-master", label: "Merge master", status: "locked" },
    { id: "pr-approved", label: "PR approved", status: "locked" },
    { id: "conflict-crusher", label: "Conflict crusher", status: "locked" },
  ];
}

export function getCareerStats(state: RepositoryState, evidence: Mission01Evidence): CareerStats {
  const xp = missionXp(state, evidence);
  const badges = getCareerBadges(state, evidence);
  const passed = missionChecksPassed(state, evidence);
  return {
    level: 1 + Math.floor(xp / XP_PER_LEVEL),
    xp,
    xpIntoLevel: xp % XP_PER_LEVEL,
    xpForNextLevel: XP_PER_LEVEL,
    // No date history exists yet: a fresh save is always day one.
    dayStreak: 1,
    commits: playerCommits(state).length,
    badgesEarned: badges.filter((badge) => badge.status === "earned").length,
    badgesTotal: badges.length,
    // Git skills mirror the mission checks that exercise each command family.
    commitSkill: Math.round((passed / 4) * 100),
    branchSkill: 0,
    mergeSkill: 0,
  };
}

/** Recent activity timeline, newest first (v2 profile screen). */
export function getRecentActivity(
  state: RepositoryState,
  evidence: Mission01Evidence,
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
