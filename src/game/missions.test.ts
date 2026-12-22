import { describe, expect, it } from "vitest";
import { countUnlockedMissions, getMission, getMissionStatus, MISSION_PATH } from "./missions.ts";

describe("mission path catalog", () => {
  it("follows the docs/04 curriculum order", () => {
    expect(MISSION_PATH.map((mission) => mission.title)).toEqual([
      "First commit",
      "Branching",
      "Merging",
      "Pull requests",
    ]);
  });

  it("keeps Mission 01 active until it is complete", () => {
    expect(getMissionStatus("first-commit", false)).toBe("active");
    expect(getMissionStatus("first-commit", true)).toBe("complete");
  });

  it("reveals Branching after Mission 01 without claiming it is playable", () => {
    expect(getMissionStatus("branching", false)).toBe("locked");
    expect(getMissionStatus("branching", true)).toBe("next");
    expect(getMission("branching")?.detail).toBe("Next up · coming soon");
  });

  it("keeps later missions locked", () => {
    expect(getMissionStatus("merging", true)).toBe("locked");
    expect(getMissionStatus("pull-requests", true)).toBe("locked");
  });

  it("routes unpublished missions to sandbox practice", () => {
    expect(getMission("branching")?.practice).toBe("branch-and-commit");
    expect(getMission("merging")?.practice).toBe("merge-branch");
    expect(getMission("pull-requests")?.practice).toBeUndefined();
  });

  it("counts revealed missions", () => {
    expect(countUnlockedMissions(false)).toBe(1);
    expect(countUnlockedMissions(true)).toBe(2);
  });
});
