import { describe, expect, it } from "vitest";
import { createCommit } from "./commit.ts";
import {
  addRemote,
  fetchRemote,
  formatRemoteList,
  formatRemoteShow,
  formatRemoteVerbose,
  pullBranch,
  pushBranch,
} from "./remotes.ts";
import { stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";

const URL = "https://example.com/pulse.git";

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

/** Local seed repo plus a server-side commit r000001 on origin/main. */
function withServer(): RepositoryState {
  let server = seedPulseRepository();
  server = commitFile(server, "team.txt", "Team work\n", "r000001", "Team change");
  const local = seedPulseRepository();
  return {
    ...local,
    commits: new Map([...local.commits, ...server.commits]),
    remotes: new Map([["origin", URL]]),
    remoteRepositories: new Map([["origin", { branches: new Map([["main", "r000001"]]) }]]),
  };
}

/** Local commit m000001 on main, remote origin/main still at the seed. */
function pushReady(): RepositoryState {
  const local = commitFile(
    seedPulseRepository(),
    "index.html",
    "local change\n",
    "m000001",
    "Local change",
  );
  return {
    ...local,
    remotes: new Map([["origin", URL]]),
    remoteRepositories: new Map([["origin", { branches: new Map([["main", SEED_COMMIT_ID]]) }]]),
    remoteBranches: new Map([["origin/main", SEED_COMMIT_ID]]),
  };
}

describe("git remote", () => {
  it("adds, lists and describes remotes", () => {
    const state = addRemote(seedPulseRepository(), "origin", URL);

    expect(formatRemoteList(state)).toBe("origin");
    expect(formatRemoteVerbose(state)).toBe(`origin\t${URL} (fetch)\norigin\t${URL} (push)`);
    expect(formatRemoteShow(state, "origin")).toContain(`Fetch URL: ${URL}`);
  });

  it("rejects duplicates, bad names and unknown remotes", () => {
    const state = addRemote(seedPulseRepository(), "origin", URL);
    expect(() => addRemote(state, "origin", URL)).toThrow(/already exists/);
    expect(() => addRemote(state, "bad name", URL)).toThrow(/not a valid remote name/);
    expect(() => formatRemoteShow(state, "upstream")).toThrow(/No such remote/);
  });
});

describe("git fetch", () => {
  it("copies the remote branch into a remote-tracking ref without moving local branches", () => {
    const state = withServer();
    const fetched = fetchRemote(state, "origin");

    expect(fetched.state.remoteBranches?.get("origin/main")).toBe("r000001");
    expect(fetched.state.branches.get("main")).toBe(SEED_COMMIT_ID);
    expect(fetched.output).toContain(`From ${URL}`);
    expect(fetched.output).toContain("* [new branch]");
    expect(fetched.output).toContain("main -> origin/main");
  });

  it("fails honestly for an unknown remote", () => {
    expect(() => fetchRemote(seedPulseRepository(), "origin")).toThrow(/does not appear/);
  });
});

describe("git push", () => {
  it("publishes the branch and sets upstream tracking", () => {
    const pushed = pushBranch(pushReady(), "origin", "main", { setUpstream: true });

    expect(pushed.state.remoteRepositories?.get("origin")?.branches.get("main")).toBe("m000001");
    expect(pushed.state.remoteBranches?.get("origin/main")).toBe("m000001");
    expect(pushed.state.upstreams?.get("main")).toBe("origin/main");
    expect(pushed.output).toContain("branch 'main' set up to track 'origin/main'.");
  });

  it("rejects a non-fast-forward push", () => {
    const local = pushReady();
    const diverged: RepositoryState = {
      ...local,
      remoteRepositories: new Map([["origin", { branches: new Map([["main", "r000001"]]) }]]),
      commits: new Map([
        ...local.commits,
        [
          "r000001",
          {
            id: "r000001",
            parents: [SEED_COMMIT_ID],
            message: "Team change",
            author: "Maya",
            timestamp: "2026-01-01T10:00:00.000Z",
            snapshot: new Map([["team.txt", "Team work\n"]]),
          },
        ],
      ]),
    };

    expect(() => pushBranch(diverged, "origin", "main")).toThrow(/non-fast-forward/);
  });

  it("rejects an unknown remote or branch", () => {
    expect(() => pushBranch(pushReady(), "upstream", "main")).toThrow(/does not appear/);
    expect(() => pushBranch(pushReady(), "origin", "nope")).toThrow(/not found/);
  });
});

describe("git pull", () => {
  function diverged(): RepositoryState {
    let server = seedPulseRepository();
    server = commitFile(server, "team.txt", "Team work\n", "r000001", "Team change");
    let local = seedPulseRepository();
    local = commitFile(local, "local.txt", "Local work\n", "m000001", "Local change");
    return {
      ...local,
      commits: new Map([...local.commits, ...server.commits]),
      remotes: new Map([["origin", URL]]),
      remoteRepositories: new Map([["origin", { branches: new Map([["main", "r000001"]]) }]]),
      remoteBranches: new Map([["origin/main", "r000001"]]),
    };
  }

  it("merges by default, keeping both histories", () => {
    const pulled = pullBranch(diverged(), { remote: "origin", branch: "main" });

    expect(pulled.kind).toBe("merged");
    const tip = pulled.state.branches.get("main");
    expect(pulled.state.commits.get(tip ?? "")?.parents).toEqual(["m000001", "r000001"]);
    expect(getStatus(pulled.state).clean).toBe(true);
  });

  it("rebases with --rebase, keeping a linear history", () => {
    const pulled = pullBranch(diverged(), { remote: "origin", branch: "main", rebase: true });

    expect(pulled.kind).toBe("rebased");
    const tip = pulled.state.branches.get("main");
    expect(pulled.state.commits.get(tip ?? "")?.parents).toHaveLength(1);
    expect(pulled.state.commits.get(tip ?? "")?.snapshot.get("team.txt")).toBe("Team work\n");
  });

  it("fast-forwards when the local branch has no commits", () => {
    const state = withServer();
    const pulled = pullBranch(state, { remote: "origin", branch: "main" });

    expect(pulled.kind).toBe("fast-forward");
    expect(pulled.state.branches.get("main")).toBe("r000001");
  });

  it("stops on a conflicting merge and on a conflicting rebase", () => {
    let server = seedPulseRepository();
    server = commitFile(server, "README.md", "# Pulse\n\nTeam notes\n", "r000001", "Team notes");
    let local = seedPulseRepository();
    local = commitFile(local, "README.md", "# Pulse\n\nLocal notes\n", "m000001", "Local notes");
    const state: RepositoryState = {
      ...local,
      commits: new Map([...local.commits, ...server.commits]),
      remotes: new Map([["origin", URL]]),
      remoteRepositories: new Map([["origin", { branches: new Map([["main", "r000001"]]) }]]),
      remoteBranches: new Map([["origin/main", "r000001"]]),
    };

    const merged = pullBranch(state, { remote: "origin", branch: "main" });
    expect(merged.kind).toBe("conflict");
    expect(merged.state.merge?.conflicts).toEqual(["README.md"]);

    const rebased = pullBranch(state, { remote: "origin", branch: "main", rebase: true });
    expect(rebased.kind).toBe("conflict");
    expect(rebased.state.rebase?.conflicts).toEqual(["README.md"]);
  });
});
