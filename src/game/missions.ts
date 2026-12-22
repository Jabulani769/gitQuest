/**
 * The mission path shown on Headquarters (designs/v2). Every sandbox challenge
 * is a mission card, so the whole curriculum is visible and explained instead
 * of hiding behind four story missions: the card carries the challenge's title,
 * goal and briefing, and opens that exact challenge. Mission 01 remains the
 * story mission in the HQ hero (briefing -> workspace -> debrief).
 *
 * Nothing is locked: career progression is recognition, not a gate (AGENTS.md,
 * docs/12 D-06). The path only distinguishes completed missions from open ones.
 */

import { SANDBOX_CHALLENGES } from "./sandbox.ts";

export type MissionStatus = "active" | "complete" | "available";

export interface MissionDefinition {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  /** One short player-facing line: what the mission asks you to do. */
  readonly detail: string;
  /** Situation briefing, for tooltips and the sandbox briefing modal. */
  readonly summary: string;
  /** Sandbox challenge that plays this mission. */
  readonly practice: string;
}

export const MISSION_PATH: readonly MissionDefinition[] = SANDBOX_CHALLENGES.map(
  (challenge, i) => ({
    id: challenge.id,
    number: String(i + 1).padStart(2, "0"),
    title: challenge.title,
    detail: challenge.goal,
    summary: challenge.briefing ?? challenge.goal,
    practice: challenge.id,
  }),
);

/**
 * Completed missions are done; the first not-yet-completed mission is the one
 * to try next; every other mission stays open for free exploration.
 */
export function getMissionStatus(missionId: string, completed: readonly string[]): MissionStatus {
  if (completed.includes(missionId)) {
    return "complete";
  }
  const firstOpen = MISSION_PATH.find((mission) => !completed.includes(mission.id));
  return firstOpen?.id === missionId ? "active" : "available";
}

/** Missions the player has finished (0 at the start). */
export function countCompletedMissions(completed: readonly string[]): number {
  return MISSION_PATH.filter((mission) => completed.includes(mission.id)).length;
}

export function getMission(missionId: string): MissionDefinition | undefined {
  return MISSION_PATH.find((mission) => mission.id === missionId);
}
