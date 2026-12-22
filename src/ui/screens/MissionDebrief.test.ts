import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import {
  createEmptyEvidence,
  type Mission01Evidence,
  recordGitStatus,
  recordStagedIndexHtml,
  TARGET_HEADING,
} from "../../game/mission01.ts";
import { createCommit } from "../../git/commit.ts";
import { stageFile, writeFile } from "../../git/repository.ts";
import { seedPulseRepository } from "../../git/seed.ts";
import type { RepositoryState } from "../../git/types.ts";
import MissionDebrief from "./MissionDebrief.svelte";

const PROFILE = { name: "Ada", color: "indigo" };

function committedRepo(): { repository: RepositoryState; evidence: Mission01Evidence } {
  const seeded = seedPulseRepository();
  const edited = writeFile(
    seeded,
    "index.html",
    (seeded.workingTree.get("index.html") ?? "").replace("Welcome to Pulse", TARGET_HEADING),
  );
  const staged = stageFile(edited, "index.html");
  const committed = createCommit(staged, "Update homepage heading", {
    id: "f00dbabe1234",
    author: "Ada",
    timestamp: "2026-01-02T10:00:00.000Z",
  });
  return { repository: committed, evidence: recordStagedIndexHtml(createEmptyEvidence()) };
}

describe("MissionDebrief (S5)", () => {
  it("shows success evidence derived from state, with the player commit chip and no XP", () => {
    const { repository, evidence } = committedRepo();
    const withStatus = recordGitStatus(evidence, false);

    render(MissionDebrief, { props: { profile: PROFILE, repository, evidence: withStatus } });

    expect(screen.getByText(/Success/).textContent).toContain("Success");
    expect(screen.getByRole("heading", { name: "Heading shipped" })).toBeTruthy();
    expect(document.body.textContent).toContain("Update homepage heading");
    expect(document.body.textContent).toContain("f00dbab");
    expect(document.body.textContent).not.toMatch(/\bXP\b/);
    expect(screen.getByRole("link", { name: "Continue" }).getAttribute("href")).toBe("#/hq");
  });

  it("never renders a commit chip when no player commit exists", () => {
    render(MissionDebrief, {
      props: {
        profile: PROFILE,
        repository: seedPulseRepository(),
        evidence: createEmptyEvidence(),
      },
    });

    expect(screen.getByRole("heading", { name: "Almost there" })).toBeTruthy();
    expect(document.body.textContent).not.toContain("Update homepage heading");
    // Only the seed commit appears in the mini history.
    expect(screen.getAllByText(/Initial project/).length).toBe(1);
    expect(screen.getByRole("link", { name: "Try again" }).getAttribute("href")).toBe(
      "#/workspace",
    );
  });

  it("shows the commit chip but stays incomplete until git status has been run", () => {
    const { repository, evidence } = committedRepo();

    render(MissionDebrief, { props: { profile: PROFILE, repository, evidence } });

    expect(screen.getByRole("heading", { name: "Almost there" })).toBeTruthy();
    expect(document.body.textContent).toContain("Update homepage heading");
    expect(document.body.textContent).toContain("Checked status with git status");
  });
});
