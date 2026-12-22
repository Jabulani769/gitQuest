import { describe, expect, it } from "vitest";
import { createAndSwitchBranch, switchBranch } from "./branches.ts";
import { createCommit } from "./commit.ts";
import { mergeBranch } from "./merge.ts";
import { formatGitReflog, getReflog } from "./reflog.ts";
import { stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";

function withSecondCommit() {
  let state = seedPulseRepository();
  state = stageFile(writeFile(state, "app.js", 'console.log("two");\n'), "app.js");
  return createCommit(state, "Second commit", {
    id: "b000001",
    author: "Maya",
    timestamp: "2026-01-02T09:00:00.000Z",
  });
}

describe("getReflog", () => {
  it("lists the seed commit as the initial entry", () => {
    const entries = getReflog(seedPulseRepository());

    expect(entries).toEqual([
      {
        commitId: SEED_COMMIT_ID,
        index: 0,
        action: "commit (initial)",
        message: "Initial project",
      },
    ]);
  });

  it("lists the newest commit first with sequential indices", () => {
    const entries = getReflog(withSecondCommit());

    expect(entries.map((entry) => entry.commitId)).toEqual(["b000001", SEED_COMMIT_ID]);
    expect(entries.map((entry) => entry.index)).toEqual([0, 1]);
  });

  it("keeps unreachable commits after their branch is gone", () => {
    let state = withSecondCommit();
    state = createAndSwitchBranch(state, "feature");
    state = stageFile(writeFile(state, "feature.txt", "lost work\n"), "feature.txt");
    state = createCommit(state, "Lost work", {
      id: "c000001",
      author: "Maya",
      timestamp: "2026-01-02T10:00:00.000Z",
    });
    state = switchBranch(state, "main");
    state = {
      ...state,
      branches: new Map([...state.branches].filter(([name]) => name !== "feature")),
    };

    expect(state.branches.has("feature")).toBe(false);
    expect(getReflog(state).map((entry) => entry.message)).toContain("Lost work");
  });

  it("labels merge commits and shows only the subject line", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = stageFile(writeFile(state, "feature.txt", "feature\n"), "feature.txt");
    state = createCommit(state, "Feature work\n\nLong body", {
      id: "c000001",
      author: "Maya",
      timestamp: "2026-01-02T09:00:00.000Z",
    });
    state = switchBranch(state, "main");
    state = stageFile(writeFile(state, "README.md", "# Main\n"), "README.md");
    state = createCommit(state, "Main work", {
      id: "d000001",
      author: "Maya",
      timestamp: "2026-01-02T09:10:00.000Z",
    });
    state = mergeBranch(state, "feature", {
      commitId: "e000001",
      author: "Maya",
      timestamp: "2026-01-02T09:20:00.000Z",
    }).state;

    const entries = getReflog(state);
    expect(entries[0]?.action).toBe("merge");
    expect(entries.find((entry) => entry.commitId === "c000001")?.message).toBe("Feature work");
  });

  it("is deterministic for the same state", () => {
    const state = withSecondCommit();
    expect(getReflog(state)).toEqual(getReflog(state));
  });
});

describe("formatGitReflog", () => {
  it("renders git-style lines", () => {
    expect(formatGitReflog(withSecondCommit())).toBe(
      [
        "b000001 HEAD@{0}: commit: Second commit",
        `${SEED_COMMIT_ID} HEAD@{1}: commit (initial): Initial project`,
      ].join("\n"),
    );
  });
});
