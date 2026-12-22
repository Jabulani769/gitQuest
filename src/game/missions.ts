/**
 * The mission path shown on Headquarters (designs/v2). Content follows the
 * curriculum map in docs/04: first commit -> branching -> merging -> pull
 * requests. Mission 01 is the only playable mission until the branching and
 * merging simulation exists, so later missions are catalogued (not faked).
 */

export type MissionStatus = "active" | "complete" | "next" | "locked";

export interface MissionDefinition {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  /** One short line for the path card (player-facing). */
  readonly detail: string;
  /** Short summary for tooltips / future briefing screens. */
  readonly summary: string;
  readonly skills: readonly string[];
  /** Sandbox challenge that practices this mission's skills, when one exists. */
  readonly practice?: string;
}

export const MISSION_PATH: readonly MissionDefinition[] = [
  {
    id: "first-commit",
    number: "01",
    title: "First commit",
    detail: "Simulator · now",
    summary: "Edit, stage and commit your first change.",
    skills: ["git status", "git add", "git commit"],
  },
  {
    id: "branching",
    number: "02",
    title: "Branching",
    detail: "Next up · coming soon",
    summary: "Create a branch so main stays safe.",
    skills: ["git branch", "git switch"],
    practice: "branch-and-commit",
  },
  {
    id: "merging",
    number: "03",
    title: "Merging",
    detail: "Locked",
    summary: "Bring your branch back into main.",
    skills: ["git merge"],
    practice: "merge-branch",
  },
  {
    id: "pull-requests",
    number: "04",
    title: "Pull requests",
    detail: "Locked",
    summary: "Ship a change through review.",
    skills: ["pull request", "review"],
  },
];

export function getMissionStatus(missionId: string, missionComplete: boolean): MissionStatus {
  if (missionId === "first-commit") {
    return missionComplete ? "complete" : "active";
  }
  if (missionId === "branching") {
    return missionComplete ? "next" : "locked";
  }
  return "locked";
}

/** Missions the path has revealed (1 initially, 2 once Mission 01 is done). */
export function countUnlockedMissions(missionComplete: boolean): number {
  return missionComplete ? 2 : 1;
}

export function getMission(missionId: string): MissionDefinition | undefined {
  return MISSION_PATH.find((mission) => mission.id === missionId);
}
