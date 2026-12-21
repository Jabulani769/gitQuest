import { describe, expect, it } from "vitest";
import {
  createAndSwitchBranch,
  createBranch,
  formatBranchList,
  listBranches,
  switchBranch,
  validateBranchName,
} from "./branches.ts";
import { createCommit } from "./commit.ts";
import { createRepository, stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";

describe("listBranches", () => {
  it("returns local branch names sorted", () => {
    const state = createBranch(createBranch(seedPulseRepository(), "zeta"), "feature");

    expect(listBranches(state)).toEqual(["feature", "main", "zeta"]);
  });

  it("is empty for a fresh repository", () => {
    expect(listBranches(createRepository())).toEqual([]);
  });
});

describe("formatBranchList", () => {
  it("marks the current branch and indents the rest", () => {
    const state = createBranch(seedPulseRepository(), "feature");

    expect(formatBranchList(state)).toBe("* main\n  feature");
  });

  it("shows detached HEAD first, then every branch indented", () => {
    const attached = createBranch(seedPulseRepository(), "feature");
    const detached = {
      ...attached,
      head: { type: "detached", commitId: SEED_COMMIT_ID } as const,
    };

    expect(formatBranchList(detached)).toBe(
      `* (HEAD detached at ${SEED_COMMIT_ID})\n  feature\n  main`,
    );
  });

  it("is empty when no branches exist", () => {
    expect(formatBranchList(createRepository())).toBe("");
  });
});

describe("validateBranchName", () => {
  it("accepts conventional branch names", () => {
    for (const name of ["main", "feature/merge-conflict", "release-1.0", "fix/issue-42"]) {
      expect(() => validateBranchName(name)).not.toThrow();
    }
  });

  it.each([
    ["", "empty"],
    ["bad name", "whitespace"],
    ["bad\tname", "tab"],
    ["-branch", "leading dash"],
    ["HEAD", "reserved"],
    ["a..b", "double dot"],
    ["a~b", "tilde"],
    ["a^b", "caret"],
    ["a:b", "colon"],
    ["a?b", "question mark"],
    ["a*b", "asterisk"],
    ["a[b", "open bracket"],
    ["a\\b", "backslash"],
    ["a@{b", "at-brace"],
    ["a.lock", "lock suffix"],
    ["a/", "trailing slash"],
    ["a//b", "double slash"],
  ])("rejects %j (%s)", (name) => {
    expect(() => validateBranchName(name)).toThrow(/not a valid branch name/);
  });
});

describe("createBranch", () => {
  it("points a new branch at HEAD without moving HEAD", () => {
    const seeded = seedPulseRepository();
    const created = createBranch(seeded, "feature");

    expect(created.branches.get("feature")).toBe(SEED_COMMIT_ID);
    expect(created.branches.get("main")).toBe(SEED_COMMIT_ID);
    expect(created.head).toEqual({ type: "branch", name: "main" });
    expect(seeded.branches.has("feature")).toBe(false);
    expect(created).not.toBe(seeded);
  });

  it("requires at least one commit", () => {
    expect(() => createBranch(createRepository(), "feature")).toThrow(
      "fatal: not a valid object name: 'main'",
    );
  });

  it("rejects a duplicate branch name", () => {
    expect(() => createBranch(seedPulseRepository(), "main")).toThrow(
      "fatal: a branch named 'main' already exists",
    );
  });

  it("rejects an invalid branch name", () => {
    expect(() => createBranch(seedPulseRepository(), "bad name")).toThrow(
      /not a valid branch name/,
    );
  });
});

describe("switchBranch", () => {
  it("moves HEAD to an existing branch", () => {
    const state = createBranch(seedPulseRepository(), "feature");
    const switched = switchBranch(state, "feature");

    expect(switched.head).toEqual({ type: "branch", name: "feature" });
    expect(switched.branches).toEqual(state.branches);
    expect(state.head).toEqual({ type: "branch", name: "main" });
  });

  it("returns the same state when already on the branch", () => {
    const seeded = seedPulseRepository();

    expect(switchBranch(seeded, "main")).toBe(seeded);
  });

  it("restores the target snapshot so the tree stays clean", () => {
    let state = createAndSwitchBranch(seedPulseRepository(), "feature");
    state = createCommit(
      stageFile(writeFile(state, "README.md", "feature change"), "README.md"),
      "Feature",
      { id: "f000001", author: "Ada", timestamp: "2026-01-02T10:00:00.000Z" },
    );

    const switched = switchBranch(state, "main");
    expect(switched.workingTree.get("README.md")).toContain("Pulse keeps your team's work");
    expect(switched.index.get("README.md")).toContain("Pulse keeps your team's work");
    expect(getStatus(switched).clean).toBe(true);
  });

  it("rejects a branch that does not exist", () => {
    expect(() => switchBranch(seedPulseRepository(), "missing")).toThrow(
      "fatal: invalid reference: missing",
    );
  });

  it("refuses to switch with uncommitted changes", () => {
    const withFeature = createBranch(seedPulseRepository(), "feature");
    const dirty = writeFile(withFeature, "notes.txt", "draft");

    expect(() => switchBranch(dirty, "feature")).toThrow(
      "git switch: cannot switch branches with uncommitted changes. Commit them first.",
    );
  });
});

describe("createAndSwitchBranch", () => {
  it("creates the branch at HEAD and attaches HEAD to it", () => {
    const seeded = seedPulseRepository();
    const switched = createAndSwitchBranch(seeded, "feature");

    expect(switched.branches.get("feature")).toBe(SEED_COMMIT_ID);
    expect(switched.head).toEqual({ type: "branch", name: "feature" });
    expect(seeded.branches.has("feature")).toBe(false);
    expect(seeded.head).toEqual({ type: "branch", name: "main" });
  });

  it("validates the name first", () => {
    expect(() => createAndSwitchBranch(seedPulseRepository(), "bad name")).toThrow(
      /not a valid branch name/,
    );
  });

  it("rejects a duplicate branch name", () => {
    expect(() => createAndSwitchBranch(seedPulseRepository(), "main")).toThrow(
      "fatal: a branch named 'main' already exists",
    );
  });

  it("requires at least one commit", () => {
    expect(() => createAndSwitchBranch(createRepository(), "feature")).toThrow(
      "fatal: not a valid object name: 'main'",
    );
  });
});
