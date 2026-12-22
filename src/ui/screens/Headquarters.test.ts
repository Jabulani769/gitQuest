import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { getCareerStats } from "../../game/career.ts";
import { createEmptyEvidence } from "../../game/mission01.ts";
import { seedPulseRepository } from "../../git/seed.ts";
import Headquarters from "./Headquarters.svelte";

const profile = { name: "Ada", color: "indigo" };
const stats = getCareerStats(seedPulseRepository(), createEmptyEvidence());

function renderHq(overrides: Record<string, unknown> = {}) {
  render(Headquarters, {
    props: {
      profile,
      missionComplete: false,
      missionInProgress: false,
      missionStep: "edit",
      stats,
      ...overrides,
    },
  });
}

describe("Headquarters (S2, v2 design)", () => {
  it("shows exactly one primary mission action for a new player", () => {
    renderHq();

    const start = screen.getByRole("link", { name: "Start mission" });
    expect(start.getAttribute("href")).toBe("#/briefing");
    expect(document.body.textContent).not.toContain("appear as you progress");
  });

  it("labels the action Continue while the mission is in progress", () => {
    renderHq({ missionInProgress: true, missionStep: "stage" });

    expect(screen.getByRole("link", { name: "Continue mission" })).toBeTruthy();
    expect(document.body.textContent).toContain("Step 2 of 4");
  });

  it("shows a completed state after Mission 01", () => {
    renderHq({ missionComplete: true, missionInProgress: true, missionStep: "done" });

    expect(screen.getAllByText("Completed").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Review mission" })).toBeTruthy();
    expect(document.body.textContent).toContain("Simulator · complete");
  });

  it("renders the welcome heading, Pulse project card and inbox preview", () => {
    renderHq();

    expect(document.body.textContent).toContain("Welcome to Northstar, Ada.");
    expect(screen.getByRole("link", { name: "Open project" }).getAttribute("href")).toBe(
      "#/workspace",
    );
    expect(document.body.textContent).toContain("Hey Ada! Got a quick one for you on the homepage");
    expect(screen.getByText("Mission path")).toBeTruthy();
    expect(screen.getByText("1 of 4 unlocked")).toBeTruthy();
    expect(document.body.textContent).toContain("Not started");
  });

  it("keeps the inbox stacked under the player card in the left rail", () => {
    renderHq();

    const player = screen.getByRole("region", { name: "Your profile summary" });
    const inbox = screen.getByRole("region", { name: "Inbox" });
    expect(inbox.parentElement).toBe(player.parentElement);
    expect(inbox.parentElement?.classList.contains("left")).toBe(true);
  });

  it("shows the in-progress chip and step progress without claiming completion", () => {
    renderHq({ missionInProgress: true, missionStep: "commit" });

    expect(document.body.textContent).toContain("In progress");
    expect(document.body.textContent).not.toContain("Not started");
    expect(screen.getByRole("progressbar", { name: "XP progress" })).toBeTruthy();
    expect(screen.getAllByText("Mission path").length).toBe(1);
  });

  it("reveals the next mission in the path once Mission 01 is complete", () => {
    renderHq({ missionComplete: true, missionInProgress: true, missionStep: "done" });

    expect(screen.getByText("2 of 4 unlocked")).toBeTruthy();
    expect(screen.getByText(/Next up · coming soon/)).toBeTruthy();
    expect(screen.getAllByText("Locked")).toHaveLength(2);
  });

  it("links to the Phase 2 sandbox now that it is available", () => {
    renderHq();

    const sandbox = screen.getByRole("link", { name: "Sandbox" });
    expect(sandbox.getAttribute("href")).toBe("#/sandbox");
    expect(screen.getByText("Intern Developer")).toBeTruthy();
  });

  it("routes unpublished Branching and Merging missions to sandbox practice", async () => {
    const onPractice = vi.fn();
    renderHq({ onPractice });

    const branching = screen.getByRole("link", { name: /Branching/ });
    expect(branching.getAttribute("href")).toBe("#/sandbox");
    await fireEvent.click(branching);
    expect(onPractice).toHaveBeenCalledWith("branch-and-commit");

    await fireEvent.click(screen.getByRole("link", { name: /Merging/ }));
    expect(onPractice).toHaveBeenCalledWith("merge-branch");
  });
});
