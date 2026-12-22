import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { createCommit } from "../git/commit.ts";
import { stageFile, writeFile } from "../git/repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "../git/seed.ts";
import type { RepositoryState } from "../git/types.ts";
import CommitGraph from "./CommitGraph.svelte";

function commitOn(
  state: RepositoryState,
  path: string,
  contents: string,
  id: string,
  timestamp: string,
): RepositoryState {
  return createCommit(stageFile(writeFile(state, path, contents), path), `Edit ${path}`, {
    id,
    author: "Ada",
    timestamp,
  });
}

/** main and feature have both committed since they split from the seed. */
function diverged(): RepositoryState {
  let state = seedPulseRepository();
  state = { ...state, branches: new Map(state.branches).set("feature", SEED_COMMIT_ID) };
  state = { ...state, head: { type: "branch", name: "feature" } };
  state = commitOn(state, "README.md", "feature\n", "f000001", "2026-01-02T10:00:00.000Z");
  const onMain = {
    ...state,
    head: { type: "branch", name: "main" } as const,
    workingTree: new Map(state.commits.get(SEED_COMMIT_ID)?.snapshot ?? []),
    index: new Map(state.commits.get(SEED_COMMIT_ID)?.snapshot ?? []),
  };
  return commitOn(onMain, "app.js", "main\n", "m000001", "2026-01-03T10:00:00.000Z");
}

describe("CommitGraph", () => {
  it("renders every reachable commit with its message, once", () => {
    render(CommitGraph, { props: { repository: diverged() } });

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Initial project")).toBeTruthy();
    expect(screen.getByText("Edit README.md")).toBeTruthy();
    expect(screen.getByText("Edit app.js")).toBeTruthy();
  });

  it("labels branches at their commits and marks HEAD", () => {
    render(CommitGraph, { props: { repository: diverged() } });

    expect(screen.getByText("feature")).toBeTruthy();
    expect(screen.getByText("main · HEAD")).toBeTruthy();
  });

  it("draws a forking lane when branches diverge", () => {
    const { container } = render(CommitGraph, { props: { repository: diverged() } });

    // The shared ancestor row has two incoming lanes: one straight, one curved.
    expect(container.querySelectorAll("path").length).toBeGreaterThan(0);
    expect(container.querySelectorAll("circle.dot")).toHaveLength(3);
  });

  it("highlights a selected commit", () => {
    render(CommitGraph, { props: { repository: diverged(), highlightCommitId: "m000001" } });

    expect(screen.getByText("Edit app.js").closest("li")?.className).toContain("highlight");
  });
});
