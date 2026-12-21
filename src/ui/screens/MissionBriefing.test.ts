import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { TARGET_HEADING } from "../../game/mission01.ts";
import MissionBriefing from "./MissionBriefing.svelte";

const profile = { name: "Ada", color: "indigo" };

describe("MissionBriefing (S3)", () => {
  it("states the doc 05 goal and success criteria without revealing solution steps", () => {
    render(MissionBriefing, { props: { profile, missionComplete: false } });

    expect(document.body.textContent).toContain(TARGET_HEADING);
    expect(screen.getByText(/Success looks like/)).toBeTruthy();
    expect(screen.getByText(/git status/)).toBeTruthy();
    expect(screen.getAllByText("index.html").length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("already a Git repository");
    // Briefing must not coach the interaction itself (solutions) — only the goal.
    expect(document.body.textContent?.toLowerCase()).not.toContain("drag");
    expect(document.body.textContent?.toLowerCase()).not.toContain("stage button");
  });

  it("links Start to the workspace and Back to HQ", () => {
    render(MissionBriefing, { props: { profile, missionComplete: false } });

    expect(screen.getByRole("link", { name: "Start mission" }).getAttribute("href")).toBe(
      "#/workspace",
    );
    expect(screen.getByRole("link", { name: "Back to HQ" }).getAttribute("href")).toBe("#/hq");
  });
});
