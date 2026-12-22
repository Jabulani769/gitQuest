import { describe, expect, it } from "vitest";
import { countCompletedMissions, getMission, getMissionStatus, MISSION_PATH } from "./missions.ts";
import { SANDBOX_CHALLENGES } from "./sandbox.ts";

describe("mission path catalog", () => {
  it("turns every sandbox challenge into a mission card, in sandbox order", () => {
    expect(MISSION_PATH.map((mission) => mission.id)).toEqual(
      SANDBOX_CHALLENGES.map((challenge) => challenge.id),
    );
    expect(MISSION_PATH).toHaveLength(SANDBOX_CHALLENGES.length);
  });

  it("explains each mission with the challenge title, goal and briefing", () => {
    const first = SANDBOX_CHALLENGES[0];
    expect(first).toBeDefined();
    const mission = getMission(first?.id ?? "");
    expect(mission?.title).toBe(first?.title);
    expect(mission?.detail).toBe(first?.goal);
    expect(mission?.summary).toBe(first?.briefing ?? first?.goal);
    expect(mission?.practice).toBe(first?.id);
  });

  it("keeps every mission open: no locks, only complete/active/available", () => {
    expect(getMissionStatus(MISSION_PATH[0]?.id ?? "", [])).toBe("active");
    expect(getMissionStatus(MISSION_PATH[1]?.id ?? "", [])).toBe("available");
    expect(getMissionStatus(MISSION_PATH[1]?.id ?? "", [MISSION_PATH[0]?.id ?? ""])).toBe("active");
  });

  it("marks practiced missions complete and moves the next suggestion on", () => {
    const first = MISSION_PATH[0]?.id ?? "";
    const second = MISSION_PATH[1]?.id ?? "";

    expect(getMissionStatus(first, [first])).toBe("complete");
    expect(getMissionStatus(second, [first])).toBe("active");
    expect(countCompletedMissions([first, second])).toBe(2);
    expect(countCompletedMissions([])).toBe(0);
  });
});
