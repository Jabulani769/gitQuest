import { describe, expect, it } from "vitest";
import { createCommit } from "./commit.ts";
import { layoutCommitGraph, orderCommits } from "./graph.ts";
import { mergeBranch } from "./merge.ts";
import { stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";
import type { RepositoryState } from "./types.ts";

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

/** main commits first, feature commits later while main stays behind. */
function diverged(): RepositoryState {
  let state = seedPulseRepository();
  state = { ...state, branches: new Map(state.branches).set("feature", SEED_COMMIT_ID) };
  state = { ...state, head: { type: "branch", name: "feature" } };
  state = commitOn(state, "README.md", "feature\n", "f000001", "2026-01-02T10:00:00.000Z");
  const mainState = {
    ...state,
    head: { type: "branch", name: "main" } as const,
    workingTree: new Map(state.commits.get(SEED_COMMIT_ID)?.snapshot ?? []),
    index: new Map(state.commits.get(SEED_COMMIT_ID)?.snapshot ?? []),
  };
  return commitOn(mainState, "app.js", "main\n", "m000001", "2026-01-03T10:00:00.000Z");
}

describe("orderCommits", () => {
  it("lists a linear history newest first", () => {
    const state = commitOn(
      seedPulseRepository(),
      "README.md",
      "next\n",
      "c2",
      "2026-01-02T10:00:00.000Z",
    );

    expect(orderCommits(state)).toEqual(["c2", SEED_COMMIT_ID]);
  });

  it("includes commits on branches that HEAD cannot reach", () => {
    expect(orderCommits(diverged())).toContain("f000001");
  });

  it("keeps children before parents even with out-of-order timestamps", () => {
    const parent = seedPulseRepository();
    const child = createCommit(stageFile(writeFile(parent, "a.txt", "a"), "a.txt"), "Child", {
      id: "child",
      author: "Ada",
      timestamp: "2025-01-01T00:00:00.000Z",
    });

    expect(orderCommits(child)).toEqual(["child", SEED_COMMIT_ID]);
  });

  it("is deterministic", () => {
    const state = diverged();
    expect(orderCommits(state)).toEqual(orderCommits(state));
  });
});

describe("layoutCommitGraph", () => {
  it("keeps a linear history in a single lane", () => {
    const state = commitOn(
      seedPulseRepository(),
      "README.md",
      "next\n",
      "c2",
      "2026-01-02T10:00:00.000Z",
    );

    const layout = layoutCommitGraph(state);
    expect(layout.rows.map((row) => row.lane)).toEqual([0, 0]);
    expect(layout.laneCount).toBe(1);
  });

  it("opens a second lane when a branch diverges", () => {
    const layout = layoutCommitGraph(diverged());
    const seedRow = layout.rows.find((row) => row.commitId === SEED_COMMIT_ID);

    expect(layout.rows.map((row) => row.commitId)).toEqual(["m000001", "f000001", SEED_COMMIT_ID]);
    expect(layout.rows.map((row) => row.lane)).toEqual([0, 1, 0]);
    expect(seedRow?.incoming).toEqual([0, 1]);
    expect(layout.laneCount).toBe(2);
  });

  it("draws both parents out of a merge commit", () => {
    let state = seedPulseRepository();
    state = { ...state, branches: new Map(state.branches).set("feature", SEED_COMMIT_ID) };
    state = { ...state, head: { type: "branch", name: "feature" } };
    state = commitOn(state, "README.md", "feature\n", "f000001", "2026-01-02T10:00:00.000Z");
    state = {
      ...state,
      head: { type: "branch", name: "main" },
      workingTree: new Map(state.commits.get(SEED_COMMIT_ID)?.snapshot ?? []),
      index: new Map(state.commits.get(SEED_COMMIT_ID)?.snapshot ?? []),
    };
    state = commitOn(state, "app.js", "main\n", "m000001", "2026-01-03T10:00:00.000Z");
    state = mergeBranch(state, "feature", {
      commitId: "merge01",
      author: "Ada",
      timestamp: "2026-01-04T10:00:00.000Z",
    }).state;

    const layout = layoutCommitGraph(state);
    const mergeRow = layout.rows.find((row) => row.commitId === "merge01");

    expect(mergeRow?.lane).toBe(0);
    expect(mergeRow?.outgoing).toEqual([0, 1]);
  });

  it("is deterministic", () => {
    const state = diverged();
    expect(layoutCommitGraph(state)).toEqual(layoutCommitGraph(state));
  });
});
