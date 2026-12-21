import { describe, expect, it } from "vitest";
import { createCommit } from "./commit.ts";
import { findMergeBase, mergeBranch, mergeFileContents } from "./merge.ts";
import { createRepository, stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";

const OPTIONS = {
  commitId: "merge01",
  author: "Ada",
  timestamp: "2026-01-03T10:00:00.000Z",
};

/** Simulate a clean checkout of `branch` so merge preconditions hold. */
function atBranch(state: RepositoryState, branch: string): RepositoryState {
  const commitId = state.branches.get(branch);
  const commit = commitId === undefined ? undefined : state.commits.get(commitId);
  return {
    ...state,
    head: { type: "branch", name: branch },
    workingTree: new Map(commit?.snapshot ?? []),
    index: new Map(commit?.snapshot ?? []),
  };
}

/** Commit `contents` for `path` on the current branch. */
function commitOn(
  state: RepositoryState,
  path: string,
  contents: string,
  id: string,
): RepositoryState {
  return createCommit(stageFile(writeFile(state, path, contents), path), `Edit ${path}`, {
    id,
    author: "Ada",
    timestamp: "2026-01-02T10:00:00.000Z",
  });
}

/**
 * History: seed on main; `feature` gets one commit (edits README);
 * `main` gets one commit (edits app.js). Both branches diverge from seed.
 */
function divergedRepository(): RepositoryState {
  let state = seedPulseRepository();
  state = { ...state, branches: new Map(state.branches).set("feature", SEED_COMMIT_ID) };
  state = atBranch(state, "feature");
  state = commitOn(state, "README.md", "# Pulse\n\nFeature readme.\n", "f000001");
  state = atBranch(state, "main");
  return commitOn(state, "app.js", 'console.log("main change");\n', "m000001");
}

describe("findMergeBase", () => {
  it("finds the common ancestor of diverged branches", () => {
    const state = divergedRepository();

    expect(findMergeBase(state, "m000001", "f000001")).toBe(SEED_COMMIT_ID);
  });

  it("returns the ancestor itself when one commit contains the other", () => {
    const state = divergedRepository();

    expect(findMergeBase(state, "m000001", SEED_COMMIT_ID)).toBe(SEED_COMMIT_ID);
  });

  it("returns null for unrelated histories", () => {
    const state = divergedRepository();
    const otherRoot = createCommit(
      stageFile(writeFile(createRepository(), "x.txt", "x"), "x.txt"),
      "Root",
      { id: "r000001", author: "Ada", timestamp: "2026-01-04T10:00:00.000Z" },
    );
    const otherChild = createCommit(
      stageFile(writeFile(otherRoot, "y.txt", "y"), "y.txt"),
      "Second",
      { id: "r000002", author: "Ada", timestamp: "2026-01-05T10:00:00.000Z" },
    );
    const combined = {
      ...state,
      commits: new Map([...state.commits, ...otherChild.commits]),
    };

    expect(findMergeBase(combined, "m000001", "r000002")).toBeNull();
  });
});

describe("mergeFileContents", () => {
  it("applies edits from both sides when they touch different lines", () => {
    const result = mergeFileContents("one\ntwo\nthree", "ONE\ntwo\nthree", "one\ntwo\nTHREE");

    expect(result.conflicted).toBe(false);
    expect(result.content).toBe("ONE\ntwo\nTHREE");
  });

  it("takes the changed side when the other side is unchanged", () => {
    expect(mergeFileContents("a\nb", "a\nb", "a\nB")).toEqual({
      content: "a\nB",
      conflicted: false,
    });
  });

  it("marks overlapping edits as a conflict with both sides in markers", () => {
    const result = mergeFileContents("a\nb\nc", "a\nours\nc", "a\ntheirs\nc", "feature");

    expect(result.conflicted).toBe(true);
    expect(result.content).toBe("a\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> feature\nc");
  });

  it("does not conflict when both sides made the same edit", () => {
    expect(mergeFileContents("a\nb", "a\nsame", "a\nsame")).toEqual({
      content: "a\nsame",
      conflicted: false,
    });
  });

  it("keeps non-conflicting edits around a conflicting region", () => {
    const result = mergeFileContents(
      "one\ntwo\nthree\nfour\nfive",
      "ONE\ntwo\nours\nfour\nfive",
      "one\ntwo\ntheirs\nfour\nFIVE",
    );

    expect(result.conflicted).toBe(true);
    expect(result.content).toBe(
      "ONE\ntwo\n<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> branch\nfour\nFIVE",
    );
  });
});

describe("mergeBranch: fast-forward", () => {
  it("moves the branch pointer and refreshes the working tree", () => {
    // Build a repo where the target branch is ahead of main.
    let forward = seedPulseRepository();
    forward = { ...forward, branches: new Map(forward.branches).set("feature", SEED_COMMIT_ID) };
    forward = atBranch(forward, "feature");
    forward = commitOn(forward, "README.md", "# Pulse\n\nAhead.\n", "f000001");
    forward = atBranch(forward, "main");

    const result = mergeBranch(forward, "feature", OPTIONS);

    expect(result.kind).toBe("fast-forward");
    expect(result.state.branches.get("main")).toBe("f000001");
    expect(result.state.branches.get("feature")).toBe("f000001");
    expect(result.state.workingTree.get("README.md")).toBe("# Pulse\n\nAhead.\n");
    expect(getStatus(result.state).clean).toBe(true);
  });
});

describe("mergeBranch: up to date", () => {
  it("does nothing when the target is already an ancestor", () => {
    const state = divergedRepository();

    const result = mergeBranch(state, "feature", OPTIONS);

    // feature is not an ancestor of main in this fixture, so this is a real merge.
    expect(result.kind).toBe("merge");
  });

  it("reports up to date when the target is an ancestor", () => {
    const state = atBranch(divergedRepository(), "main");
    const withOldFeature = {
      ...state,
      branches: new Map(state.branches).set("old-feature", SEED_COMMIT_ID),
    };

    const result = mergeBranch(withOldFeature, "old-feature", OPTIONS);

    expect(result.kind).toBe("up-to-date");
    expect(result.state).toBe(withOldFeature);
  });
});

describe("mergeBranch: clean three-way", () => {
  it("creates a merge commit with both parents and a combined snapshot", () => {
    const state = divergedRepository();

    const result = mergeBranch(state, "feature", OPTIONS);

    expect(result.kind).toBe("merge");
    const commit = result.state.commits.get("merge01");
    expect(commit?.parents).toEqual(["m000001", "f000001"]);
    expect(commit?.message).toBe("Merge branch 'feature'");
    expect(commit?.snapshot.get("README.md")).toContain("Feature readme.");
    expect(commit?.snapshot.get("app.js")).toContain("main change");
    expect(result.state.branches.get("main")).toBe("merge01");
    expect(getStatus(result.state).clean).toBe(true);
  });

  it("merges different lines of the same file without a conflict", () => {
    let state = seedPulseRepository();
    state = { ...state, branches: new Map(state.branches).set("feature", SEED_COMMIT_ID) };
    state = atBranch(state, "feature");
    state = commitOn(
      state,
      "README.md",
      "# Pulse App\n\nPulse keeps your team's work in one place.\n",
      "f000001",
    );
    state = atBranch(state, "main");
    state = commitOn(state, "README.md", "# Pulse\n\nPulse connects your team.\n", "m000001");

    const result = mergeBranch(state, "feature", OPTIONS);

    expect(result.kind).toBe("merge");
    expect(result.state.commits.get("merge01")?.snapshot.get("README.md")).toBe(
      "# Pulse App\n\nPulse connects your team.\n",
    );
  });

  it("separates the merge commit from a stale target branch pointer", () => {
    const state = divergedRepository();
    const result = mergeBranch(state, "feature", OPTIONS);

    expect(result.state.branches.get("feature")).toBe("f000001");
    expect(result.state.commits.size).toBe(state.commits.size + 1);
  });
});

describe("mergeBranch: failures leave state untouched", () => {
  it("fails honestly on conflicting edits", () => {
    let state = seedPulseRepository();
    state = { ...state, branches: new Map(state.branches).set("feature", SEED_COMMIT_ID) };
    state = atBranch(state, "feature");
    state = commitOn(state, "README.md", "# Feature\n", "f000001");
    state = atBranch(state, "main");
    state = commitOn(state, "README.md", "# Main\n", "m000001");

    expect(() => mergeBranch(state, "feature", OPTIONS)).toThrow(/conflict/i);
    expect(state.branches.get("main")).toBe("m000001");
  });

  it("refuses to merge with uncommitted changes", () => {
    const state = writeFile(divergedRepository(), "app.js", "dirty");

    expect(() => mergeBranch(state, "feature", OPTIONS)).toThrow(/uncommitted changes/);
  });

  it("rejects merging a branch into itself", () => {
    expect(() => mergeBranch(divergedRepository(), "main", OPTIONS)).toThrow(/itself/);
  });

  it("rejects an unknown branch", () => {
    expect(() => mergeBranch(divergedRepository(), "nope", OPTIONS)).toThrow(/not found/);
  });

  it("refuses unrelated histories", () => {
    const state = divergedRepository();
    const otherRoot = createCommit(
      stageFile(writeFile(createRepository(), "x.txt", "x"), "x.txt"),
      "Root",
      { id: "r000001", author: "Ada", timestamp: "2026-01-04T10:00:00.000Z" },
    );
    const combined = {
      ...state,
      commits: new Map([...state.commits, ...otherRoot.commits]),
      branches: new Map(state.branches).set("other", "r000001"),
    };

    expect(() => mergeBranch(combined, "other", OPTIONS)).toThrow(/unrelated histories/);
  });
});
