import { describe, expect, it } from "vitest";
import { createAndSwitchBranch, switchBranch } from "./branches.ts";
import { createCommit } from "./commit.ts";
import { isAncestor, mergeBranch } from "./merge.ts";
import { getHeadCommit, getHeadSnapshot, stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";
import { amendCommit, resetPaths, resetRepository, restorePath, revertCommit } from "./undo.ts";

const REVERT_OPTIONS = {
  id: "rev0001",
  author: "Ada",
  timestamp: "2026-01-02T11:00:00.000Z",
};

function withBadCommit() {
  const seeded = seedPulseRepository();
  const originalApp = seeded.workingTree.get("app.js") ?? "";
  const edited = stageFile(writeFile(seeded, "app.js", 'throw new Error("bug");\n'), "app.js");
  return {
    originalApp,
    state: createCommit(edited, "Introduce bug", {
      id: "bad0001",
      author: "Maya",
      timestamp: "2026-01-02T10:00:00.000Z",
    }),
  };
}

const AMEND_OPTIONS = {
  id: "amend01",
  author: "Ada",
  timestamp: "2026-01-02T10:00:00.000Z",
};

describe("amendCommit", () => {
  it("rewrites the last commit message and moves the branch pointer", () => {
    const seeded = seedPulseRepository();
    const oldHead = getHeadCommit(seeded);

    const amended = amendCommit(seeded, { ...AMEND_OPTIONS, message: "Describe the change" });
    const newHead = getHeadCommit(amended);

    expect(newHead?.id).toBe("amend01");
    expect(newHead?.message).toBe("Describe the change");
    expect(newHead?.parents).toEqual(oldHead?.parents);
    expect(newHead?.snapshot).toEqual(oldHead?.snapshot);
    expect(amended.branches.get("main")).toBe("amend01");
  });

  it("keeps the existing message when no replacement is given", () => {
    const amended = amendCommit(seedPulseRepository(), AMEND_OPTIONS);

    expect(getHeadCommit(amended)?.message).toBe("Initial project");
  });

  it("includes staged changes in the amended snapshot", () => {
    const edited = stageFile(
      writeFile(seedPulseRepository(), "README.md", "# Pulse amended\n"),
      "README.md",
    );

    const amended = amendCommit(edited, { ...AMEND_OPTIONS, message: "Fold in README" });

    expect(getHeadCommit(amended)?.snapshot.get("README.md")).toBe("# Pulse amended\n");
  });

  it("keeps the replaced commit in the object store for recovery", () => {
    const amended = amendCommit(seedPulseRepository(), { ...AMEND_OPTIONS, message: "New" });

    expect(amended.commits.has(SEED_COMMIT_ID)).toBe(true);
  });

  it("amends a detached HEAD by moving it", () => {
    const detached = {
      ...seedPulseRepository(),
      head: { type: "detached" as const, commitId: SEED_COMMIT_ID },
    };

    const amended = amendCommit(detached, { ...AMEND_OPTIONS, message: "Detached amend" });

    expect(amended.head).toEqual({ type: "detached", commitId: "amend01" });
  });

  it("rejects an empty repository and an in-progress merge", () => {
    const seeded = seedPulseRepository();
    const empty = { ...seeded, commits: new Map(), branches: new Map() };
    expect(() => amendCommit(empty, AMEND_OPTIONS)).toThrow(/no commit to amend/);

    const merging = {
      ...seeded,
      merge: {
        source: "feature",
        sourceCommitId: SEED_COMMIT_ID,
        baseCommitId: SEED_COMMIT_ID,
        conflicts: [],
      },
    };
    expect(() => amendCommit(merging, AMEND_OPTIONS)).toThrow(/during a merge/);
  });

  it("rejects a duplicate commit id and an empty message", () => {
    const seeded = seedPulseRepository();
    expect(() => amendCommit(seeded, { ...AMEND_OPTIONS, id: SEED_COMMIT_ID })).toThrow(
      /already exists/,
    );
    expect(() => amendCommit(seeded, { ...AMEND_OPTIONS, message: "   " })).toThrow(
      /message is required/,
    );
  });
});

function stagedThenEdited() {
  let state = writeFile(seedPulseRepository(), "README.md", "# Staged\n");
  state = stageFile(state, "README.md");
  return writeFile(state, "README.md", "# Staged plus unstaged\n");
}

function merging(state: ReturnType<typeof seedPulseRepository>) {
  return {
    ...state,
    merge: {
      source: "feature",
      sourceCommitId: SEED_COMMIT_ID,
      baseCommitId: SEED_COMMIT_ID,
      conflicts: [],
    },
  };
}

describe("restorePath", () => {
  it("restores the working tree from the index by default", () => {
    const restored = restorePath(stagedThenEdited(), "README.md");

    expect(restored.workingTree.get("README.md")).toBe("# Staged\n");
    expect(restored.index.get("README.md")).toBe("# Staged\n");
  });

  it("restores the index from HEAD with --staged and keeps the working tree", () => {
    const restored = restorePath(stagedThenEdited(), "README.md", { staged: true });

    expect(restored.index.get("README.md")).toBe(
      seedPulseRepository().workingTree.get("README.md"),
    );
    expect(restored.workingTree.get("README.md")).toBe("# Staged plus unstaged\n");
  });

  it("restores the working tree from HEAD with --source=HEAD", () => {
    const restored = restorePath(stagedThenEdited(), "README.md", { source: "HEAD" });

    expect(restored.workingTree.get("README.md")).toBe(
      seedPulseRepository().workingTree.get("README.md"),
    );
    expect(restored.index.get("README.md")).toBe("# Staged\n");
  });

  it("applies '.' to every tracked path", () => {
    let state = stagedThenEdited();
    state = writeFile(state, "style.css", "body { color: red; }\n");

    const restored = restorePath(state, ".");

    expect(restored.workingTree.get("README.md")).toBe("# Staged\n");
    expect(restored.workingTree.get("style.css")).toBe(state.index.get("style.css"));
  });

  it("rejects an unknown path honestly", () => {
    expect(() => restorePath(seedPulseRepository(), "nope.txt")).toThrow(/did not match/);
  });

  it("refuses to run during a merge", () => {
    expect(() => restorePath(merging(seedPulseRepository()), "README.md")).toThrow(
      /during a merge/,
    );
  });
});

describe("resetRepository / resetPaths", () => {
  it("mixed (default) unstages everything but keeps working-tree edits", () => {
    const state = stagedThenEdited();

    const reset = resetRepository(state);

    expect(reset.index).toEqual(getHeadSnapshot(state));
    expect(reset.workingTree.get("README.md")).toBe("# Staged plus unstaged\n");
  });

  it("--hard discards tracked changes but keeps untracked files", () => {
    const state = writeFile(stagedThenEdited(), "notes.txt", "keep me\n");

    const reset = resetRepository(state, { mode: "hard" });

    expect(reset.index).toEqual(getHeadSnapshot(state));
    expect(reset.workingTree.get("README.md")).toBe(getHeadSnapshot(state).get("README.md"));
    expect(reset.workingTree.get("notes.txt")).toBe("keep me\n");
  });

  it("rejects --soft without a commit target", () => {
    expect(() => resetRepository(seedPulseRepository(), { mode: "soft" })).toThrow(
      /reset --soft: needs a commit target/,
    );
  });

  it("unsets only the given path with resetPaths", () => {
    let state = stagedThenEdited();
    state = stageFile(writeFile(state, "style.css", "body { color: red; }\n"), "style.css");

    const reset = resetPaths(state, ["README.md"]);

    expect(reset.index.get("README.md")).toBe(seedPulseRepository().index.get("README.md"));
    expect(reset.index.get("style.css")).toBe("body { color: red; }\n");
    expect(reset.workingTree.get("README.md")).toBe("# Staged plus unstaged\n");
  });

  it("refuses to run during a merge", () => {
    expect(() => resetRepository(merging(seedPulseRepository()))).toThrow(/during a merge/);
    expect(() => resetPaths(merging(seedPulseRepository()), ["README.md"])).toThrow(
      /during a merge/,
    );
  });
});

describe("revertCommit", () => {
  it("records a new commit that undoes the target and keeps the target reachable", () => {
    const { state, originalApp } = withBadCommit();

    const reverted = revertCommit(state, "bad0001", REVERT_OPTIONS);

    expect(getHeadCommit(reverted)?.snapshot.get("app.js")).toBe(originalApp);
    expect(getHeadCommit(reverted)?.message).toBe('Revert "Introduce bug"');
    expect(getHeadCommit(reverted)?.parents).toEqual(["bad0001"]);
    expect(reverted.commits.has("bad0001")).toBe(true);
    expect(isAncestor(reverted, "bad0001", "rev0001")).toBe(true);
  });

  it("keeps later changes to other files", () => {
    let { state } = withBadCommit();
    state = stageFile(writeFile(state, "README.md", "# Later notes\n"), "README.md");
    state = createCommit(state, "Later notes", {
      id: "later01",
      author: "Maya",
      timestamp: "2026-01-02T10:30:00.000Z",
    });

    const reverted = revertCommit(state, "bad0001", REVERT_OPTIONS);

    expect(getHeadCommit(reverted)?.snapshot.get("README.md")).toBe("# Later notes\n");
  });

  it("fails honestly when a later edit conflicts with the revert", () => {
    const { state: badState } = withBadCommit();
    const later = stageFile(writeFile(badState, "app.js", 'throw new Error("later");\n'), "app.js");
    const state = createCommit(later, "Tune the bug", {
      id: "later01",
      author: "Maya",
      timestamp: "2026-01-02T10:30:00.000Z",
    });

    expect(() => revertCommit(state, "bad0001", REVERT_OPTIONS)).toThrow(/could not revert/);
  });

  it("rejects merge commits, unknown commits and commits outside the history", () => {
    const seeded = seedPulseRepository();
    expect(() => revertCommit(seeded, "deadbee", REVERT_OPTIONS)).toThrow(/not found/);

    const other = stageFile(writeFile(seeded, "app.js", "// elsewhere\n"), "app.js");
    const unrelated = createCommit(other, "Elsewhere", {
      id: "other01",
      author: "Maya",
      timestamp: "2026-01-02T10:00:00.000Z",
      parents: [],
    });
    expect(() => revertCommit(unrelated, SEED_COMMIT_ID, REVERT_OPTIONS)).toThrow(
      /not in the current history/,
    );
  });

  it("rejects a dirty working tree and an in-progress merge", () => {
    const { state } = withBadCommit();
    const dirty = writeFile(state, "README.md", "# Dirty\n");
    expect(() => revertCommit(dirty, "bad0001", REVERT_OPTIONS)).toThrow(/uncommitted changes/);

    expect(() => revertCommit(merging(state), "bad0001", REVERT_OPTIONS)).toThrow(/during a merge/);
  });

  it("rejects reverting a merge commit", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = stageFile(writeFile(state, "feature.txt", "feature\n"), "feature.txt");
    state = createCommit(state, "Feature file", {
      id: "feat001",
      author: "Maya",
      timestamp: "2026-01-02T10:00:00.000Z",
    });
    state = switchBranch(state, "main");
    state = stageFile(writeFile(state, "README.md", "# Main notes\n"), "README.md");
    state = createCommit(state, "Main notes", {
      id: "main001",
      author: "Maya",
      timestamp: "2026-01-02T10:15:00.000Z",
    });
    const merged = mergeBranch(state, "feature", {
      commitId: "merge01",
      author: "Maya",
      timestamp: "2026-01-02T10:30:00.000Z",
    }).state;

    expect(() => revertCommit(merged, "merge01", REVERT_OPTIONS)).toThrow(
      /merge commit is not supported/,
    );
  });
});
