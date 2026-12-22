import { describe, expect, it } from "vitest";
import { createAndSwitchBranch, switchBranch } from "./branches.ts";
import { createCommit } from "./commit.ts";
import { isAncestor } from "./merge.ts";
import { abortRebase, continueRebase, startRebase } from "./rebase.ts";
import { getHeadCommit, stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";

function commitFile(
  state: RepositoryState,
  path: string,
  contents: string,
  id: string,
  message: string,
): RepositoryState {
  return createCommit(stageFile(writeFile(state, path, contents), path), message, {
    id,
    author: "Maya",
    timestamp: "2026-01-01T10:00:00.000Z",
  });
}

/** feature: two commits on feature.txt; main: one commit on main.txt. */
function diverged(): RepositoryState {
  let state = seedPulseRepository();
  state = createAndSwitchBranch(state, "feature");
  state = commitFile(state, "feature.txt", "feature one\n", "f000001", "Feature one");
  state = commitFile(state, "feature.txt", "feature one\nfeature two\n", "f000002", "Feature two");
  state = switchBranch(state, "main");
  state = commitFile(state, "main.txt", "main work\n", "m000001", "Main work");
  return switchBranch(state, "feature");
}

/** feature and main both edit README from the same base commit. */
function conflicting(): RepositoryState {
  let state = seedPulseRepository();
  state = createAndSwitchBranch(state, "feature");
  state = commitFile(state, "README.md", "# Pulse\n\nFeature notes.\n", "f000001", "Feature notes");
  state = switchBranch(state, "main");
  state = commitFile(state, "README.md", "# Pulse\n\nMain notes.\n", "m000001", "Main notes");
  return switchBranch(state, "feature");
}

describe("startRebase", () => {
  it("replays feature commits onto main and leaves a linear history", () => {
    const state = diverged();
    const outcome = startRebase(state, "main");

    expect(outcome.kind).toBe("rebased");
    const rebased = outcome.state;
    expect(rebased.head).toEqual({ type: "branch", name: "feature" });
    expect(rebased.rebase ?? null).toBeNull();
    expect(getStatus(rebased).clean).toBe(true);
    const head = getHeadCommit(rebased);
    expect(head?.parents).toHaveLength(1);
    expect(isAncestor(rebased, "m000001", head?.id ?? "")).toBe(true);
    expect(head?.snapshot.get("feature.txt")).toBe("feature one\nfeature two\n");
    expect(head?.snapshot.get("main.txt")).toBe("main work\n");
  });

  it("preserves the replayed commit messages and authors", () => {
    const rebased = startRebase(diverged(), "main").state;
    const messages = [
      rebased.commits.get("m010004")?.message,
      rebased.commits.get("m010005")?.message,
    ];
    expect(messages).toEqual(["Feature one", "Feature two"]);
    expect(rebased.commits.get("m010004")?.author).toBe("Maya");
  });

  it("reports up to date when the upstream is already an ancestor", () => {
    const state = diverged();
    const outcome = startRebase(state, "main"); // main is an ancestor of feature? no: diverged
    expect(outcome.kind).toBe("rebased");

    const again = startRebase(outcome.state, "main");
    expect(again.kind).toBe("up-to-date");
    expect(again.state).toBe(outcome.state);
  });

  it("fast-forwards when the current branch is behind the upstream", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "behind");
    state = switchBranch(state, "main");
    state = commitFile(state, "main.txt", "main work\n", "m000001", "Main work");
    state = switchBranch(state, "behind");

    const outcome = startRebase(state, "main");
    expect(outcome.kind).toBe("fast-forward");
    expect(outcome.state.head).toEqual({ type: "branch", name: "behind" });
    expect(outcome.state.branches.get("behind")).toBe("m000001");
    expect(getStatus(outcome.state).clean).toBe(true);
  });

  it("stops on a conflict, records the rebase, and leaves markers", () => {
    const outcome = startRebase(conflicting(), "main");

    expect(outcome.kind).toBe("conflict");
    const stopped = outcome.state;
    expect(stopped.rebase).not.toBeNull();
    expect(stopped.rebase?.current).toBe("f000001");
    expect(stopped.rebase?.conflicts).toEqual(["README.md"]);
    expect(stopped.head.type).toBe("detached");
    expect(stopped.workingTree.get("README.md")).toContain("<<<<<<< HEAD");
    expect(() => startRebase(stopped, "main")).toThrow(/in progress/);
  });

  it("rejects a dirty working tree and an in-progress merge", () => {
    const dirty = writeFile(diverged(), "index.html", "dirty");
    expect(() => startRebase(dirty, "main")).toThrow(/uncommitted changes/);

    const merging = {
      ...diverged(),
      merge: {
        source: "feature",
        sourceCommitId: "f000002",
        baseCommitId: "a1b2c3d",
        conflicts: ["README.md"],
      },
    };
    expect(() => startRebase(merging, "main")).toThrow(/in progress/);
  });
});

describe("continueRebase", () => {
  it("finishes after the conflict is resolved and staged", () => {
    let state = startRebase(conflicting(), "main").state;
    expect(() => continueRebase(state)).toThrow(/conflict/);

    state = stageFile(writeFile(state, "README.md", "# Pulse\n\nMerged notes.\n"), "README.md");
    const outcome = continueRebase(state);
    expect(outcome.kind).toBe("rebased");
    expect(outcome.state.rebase ?? null).toBeNull();
    expect(outcome.state.head).toEqual({ type: "branch", name: "feature" });
    expect(getStatus(outcome.state).clean).toBe(true);
    expect(getHeadCommit(outcome.state)?.snapshot.get("README.md")).toBe(
      "# Pulse\n\nMerged notes.\n",
    );
    expect(getHeadCommit(outcome.state)?.parents).toHaveLength(1);
  });

  it("refuses to continue while markers remain", () => {
    const state = startRebase(conflicting(), "main").state;
    expect(() => continueRebase(state)).toThrow(/conflict/);
  });

  it("requires an active rebase", () => {
    expect(() => continueRebase(seedPulseRepository())).toThrow(/no rebase/);
  });
});

describe("abortRebase", () => {
  it("restores the original branch, snapshot and clean tree", () => {
    const original = conflicting();
    const stopped = startRebase(original, "main").state;
    const aborted = abortRebase(stopped);

    expect(aborted.rebase ?? null).toBeNull();
    expect(aborted.head).toEqual({ type: "branch", name: "feature" });
    expect(getStatus(aborted).clean).toBe(true);
    expect(getHeadCommit(aborted)?.snapshot).toEqual(original.commits.get("f000001")?.snapshot);
  });

  it("requires an active rebase", () => {
    expect(() => abortRebase(seedPulseRepository())).toThrow(/no rebase/);
  });
});
