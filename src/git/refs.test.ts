import { describe, expect, it } from "vitest";
import { firstParentRange, resolveCommitish } from "./refs.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";

function seeded() {
  return seedPulseRepository();
}

function withRemote() {
  const state = seeded();
  return {
    ...state,
    remoteBranches: new Map([["origin/main", SEED_COMMIT_ID]]),
  };
}

describe("resolveCommitish", () => {
  it("resolves HEAD, branch names, remote-tracking refs and full ids", () => {
    const state = withRemote();
    expect(resolveCommitish(state, "HEAD")).toBe(SEED_COMMIT_ID);
    expect(resolveCommitish(state, "main")).toBe(SEED_COMMIT_ID);
    expect(resolveCommitish(state, "origin/main")).toBe(SEED_COMMIT_ID);
    expect(resolveCommitish(state, SEED_COMMIT_ID)).toBe(SEED_COMMIT_ID);
  });

  it("resolves a unique abbreviated commit id", () => {
    expect(resolveCommitish(seeded(), "a1b2")).toBe(SEED_COMMIT_ID);
  });

  it("rejects an unknown ref with an honest Git-style error", () => {
    expect(() => resolveCommitish(seeded(), "nope")).toThrow(/unknown revision/);
  });

  it("rejects an ambiguous abbreviated id", () => {
    const state = seeded();
    // Two commits sharing the "m01" prefix is not possible in a seed, so add one.
    const commits = new Map(state.commits);
    const seedCommit = commits.get(SEED_COMMIT_ID);
    if (seedCommit === undefined) {
      throw new Error("seed commit missing");
    }
    commits.set("a1b2c3e", { ...seedCommit, id: "a1b2c3e" });
    expect(() => resolveCommitish({ ...state, commits }, "a1b2")).toThrow(/ambiguous/);
  });

  it("follows first-parent suffixes ~n and ^", () => {
    const state = seeded();
    expect(resolveCommitish(state, "HEAD~0")).toBe(SEED_COMMIT_ID);
    expect(() => resolveCommitish(state, "HEAD~1")).toThrow(/unknown revision/);
    expect(resolveCommitish(state, "HEAD^0")).toBe(SEED_COMMIT_ID);
  });
});

describe("firstParentRange", () => {
  it("returns the commits after the base, oldest first", () => {
    let state = seeded();
    // Build a straight chain of three commits.
    const commits = new Map(state.commits);
    const seed = commits.get(SEED_COMMIT_ID);
    if (seed === undefined) {
      throw new Error("seed commit missing");
    }
    commits.set("c000001", { ...seed, id: "c000001", parents: [SEED_COMMIT_ID] });
    commits.set("c000002", { ...seed, id: "c000002", parents: ["c000001"] });
    state = {
      ...state,
      commits,
      branches: new Map([["main", "c000002"]]),
      head: { type: "branch", name: "main" },
    };

    expect(firstParentRange(state, "c000002", SEED_COMMIT_ID)).toEqual(["c000001", "c000002"]);
    expect(firstParentRange(state, "c000002", "c000001")).toEqual(["c000002"]);
    expect(firstParentRange(state, "c000001", "c000001")).toEqual([]);
  });

  it("rejects a base that is not on the first-parent chain", () => {
    expect(() => firstParentRange(seedPulseRepository(), SEED_COMMIT_ID, "missing")).toThrow(
      /not an ancestor/,
    );
  });
});
