import { describe, expect, it } from "vitest";
import { formatGitLog, getLog } from "./log.ts";
import { createRepository } from "./repository.ts";
import type { Commit, Head, RepositoryState } from "./types.ts";

function commit(
  id: string,
  parents: readonly string[],
  timestamp: string,
  message = `Commit ${id}`,
  author = "Ada Lovelace",
): Commit {
  return { id, parents, message, author, timestamp, snapshot: new Map() };
}

function repo(options: {
  readonly commits: readonly Commit[];
  readonly branches?: Readonly<Record<string, string>>;
  readonly head?: Head;
}): RepositoryState {
  return {
    commits: new Map(options.commits.map((entry) => [entry.id, entry])),
    branches: new Map(Object.entries(options.branches ?? {})),
    head: options.head ?? { type: "branch", name: "main" },
    workingTree: new Map(),
    index: new Map(),
    merge: null,
  };
}

describe("getLog", () => {
  it("lists a linear history newest first", () => {
    const first = commit("c1", [], "2026-01-01T09:00:00.000Z");
    const second = commit("c2", ["c1"], "2026-01-02T09:00:00.000Z");
    const third = commit("c3", ["c2"], "2026-01-03T09:00:00.000Z");
    const state = repo({ commits: [first, second, third], branches: { main: "c3" } });

    expect(getLog(state).map((entry) => entry.id)).toEqual(["c3", "c2", "c1"]);
  });

  it("walks a merge history once per commit in deterministic order", () => {
    const root = commit("root", [], "2026-01-01T00:00:00.000Z");
    const left = commit("left", ["root"], "2026-01-03T00:00:00.000Z");
    const right = commit("right", ["root"], "2026-01-04T00:00:00.000Z");
    const merge = commit("merge", ["left", "right"], "2026-01-05T00:00:00.000Z");
    const state = repo({ commits: [root, left, right, merge], branches: { main: "merge" } });

    const ids = getLog(state).map((entry) => entry.id);
    expect(ids).toEqual(["merge", "right", "left", "root"]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("breaks timestamp ties by commit id", () => {
    const root = commit("root", [], "2026-01-01T00:00:00.000Z");
    const beta = commit("beta", ["root"], "2026-01-02T00:00:00.000Z");
    const alpha = commit("alpha", ["root"], "2026-01-02T00:00:00.000Z");
    const merge = commit("merge", ["beta", "alpha"], "2026-01-03T00:00:00.000Z");
    const state = repo({
      commits: [root, beta, alpha, merge],
      branches: { main: "merge" },
    });

    expect(getLog(state).map((entry) => entry.id)).toEqual(["merge", "alpha", "beta", "root"]);
  });

  it("uses the shortest distance from HEAD when a commit is reachable twice", () => {
    const root = commit("root", [], "2026-01-10T00:00:00.000Z");
    const mid = commit("mid", ["root"], "2026-01-05T00:00:00.000Z");
    const merge = commit("merge", ["mid", "root"], "2026-01-01T00:00:00.000Z");
    const state = repo({ commits: [root, mid, merge], branches: { main: "merge" } });

    // root is depth 2 via mid but depth 1 directly from merge; depth wins over recency.
    expect(getLog(state).map((entry) => entry.id)).toEqual(["merge", "root", "mid"]);
  });

  it("walks from a detached HEAD", () => {
    const first = commit("c1", [], "2026-01-01T09:00:00.000Z");
    const second = commit("c2", ["c1"], "2026-01-02T09:00:00.000Z");
    const state = repo({
      commits: [first, second],
      branches: { main: "c2" },
      head: { type: "detached", commitId: "c2" },
    });

    expect(getLog(state).map((entry) => entry.id)).toEqual(["c2", "c1"]);
  });

  it("throws for an unborn branch, naming the branch", () => {
    expect(() => getLog(createRepository())).toThrow(
      "fatal: your current branch 'main' does not have any commits yet",
    );
  });
});

describe("formatGitLog", () => {
  const first = commit("c1", [], "2026-01-01T09:00:00.000Z", "Initial project", "Maya");
  const second = commit("c2", ["c1"], "2026-01-02T10:30:00.000Z", "Add greeting", "Ada");

  it("matches git's full log layout with a blank line between entries", () => {
    const state = repo({ commits: [first, second], branches: { main: "c2" } });

    expect(formatGitLog(state)).toBe(
      [
        "commit c2",
        "Author: Ada",
        "Date:   2026-01-02T10:30:00.000Z",
        "",
        "    Add greeting",
        "",
        "commit c1",
        "Author: Maya",
        "Date:   2026-01-01T09:00:00.000Z",
        "",
        "    Initial project",
      ].join("\n"),
    );
  });

  it("formats one line per commit with --oneline", () => {
    const state = repo({ commits: [first, second], branches: { main: "c2" } });

    expect(formatGitLog(state, { oneline: true })).toBe("c2 Add greeting\nc1 Initial project");
  });

  it("throws for an unborn branch", () => {
    expect(() => formatGitLog(createRepository())).toThrow(/does not have any commits yet/);
  });
});
