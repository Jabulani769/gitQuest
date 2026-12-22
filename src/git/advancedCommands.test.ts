import { describe, expect, it } from "vitest";
import { createAndSwitchBranch, switchBranch } from "./branches.ts";
import { executeGitCommand } from "./commands.ts";
import { createCommit } from "./commit.ts";
import { stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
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

function diverged(): RepositoryState {
  let state = seedPulseRepository();
  state = createAndSwitchBranch(state, "feature");
  state = commitFile(state, "feature.txt", "feature\n", "f000001", "Feature work");
  state = switchBranch(state, "main");
  state = commitFile(state, "main.txt", "main\n", "m000001", "Main work");
  return switchBranch(state, "feature");
}

describe("executeGitCommand: git rebase", () => {
  it("rebases the current branch onto the upstream", () => {
    const result = executeGitCommand(diverged(), "git rebase main");

    expect(result.ok).toBe(true);
    expect(result.output).toBe("Successfully rebased and updated refs/heads/feature.");
    expect(result.state.head).toEqual({ type: "branch", name: "feature" });
  });

  it("reports an up-to-date branch", () => {
    const rebased = executeGitCommand(diverged(), "git rebase main").state;
    const again = executeGitCommand(rebased, "git rebase main");

    expect(again.ok).toBe(true);
    expect(again.output).toBe("Current branch feature is up to date.");
  });

  it("stops on a conflict and explains the next step", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature");
    state = switchBranch(state, "main");
    state = commitFile(state, "README.md", "# Pulse\n\nMain\n", "m000001", "Main");
    state = switchBranch(state, "feature");

    const result = executeGitCommand(state, "git rebase main");
    expect(result.ok).toBe(true);
    expect(result.output).toContain("CONFLICT (content): Rebase conflict in README.md");
    expect(result.output).toContain("git rebase --continue");
    expect(result.state.rebase?.conflicts).toEqual(["README.md"]);
  });

  it("continues after the conflict is resolved", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature");
    state = switchBranch(state, "main");
    state = commitFile(state, "README.md", "# Pulse\n\nMain\n", "m000001", "Main");
    state = switchBranch(state, "feature");
    state = executeGitCommand(state, "git rebase main").state;
    state = stageFile(writeFile(state, "README.md", "# Pulse\n\nBoth\n"), "README.md");

    const result = executeGitCommand(state, "git rebase --continue");
    expect(result.ok).toBe(true);
    expect(result.state.rebase ?? null).toBeNull();
    expect(result.state.head).toEqual({ type: "branch", name: "feature" });
  });

  it("aborts back to the starting state", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature");
    state = switchBranch(state, "main");
    state = commitFile(state, "README.md", "# Pulse\n\nMain\n", "m000001", "Main");
    state = switchBranch(state, "feature");
    state = executeGitCommand(state, "git rebase main").state;

    const result = executeGitCommand(state, "git rebase --abort");
    expect(result.ok).toBe(true);
    expect(result.output).toBe("Rebase aborted.");
    expect(result.state.head).toEqual({ type: "branch", name: "feature" });
    expect(result.state.rebase ?? null).toBeNull();
  });

  it("fails honestly for unsupported flags", () => {
    const interactive = executeGitCommand(diverged(), "git rebase -i main");
    expect(interactive.ok).toBe(false);
    expect(interactive.output).toContain("unsupported");

    const skip = executeGitCommand(diverged(), "git rebase --skip");
    expect(skip.ok).toBe(false);
    expect(skip.output).toContain("--skip");
  });

  it("requires an upstream", () => {
    const result = executeGitCommand(diverged(), "git rebase");
    expect(result.ok).toBe(false);
    expect(result.output).toContain("Usage: git rebase");
  });
});

describe("executeGitCommand: git cherry-pick", () => {
  function withFeature(): RepositoryState {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "app.js", 'console.log("fixed");\n', "f000001", "Fix the log");
    state = switchBranch(state, "main");
    return state;
  }

  it("copies one commit onto the current branch", () => {
    const result = executeGitCommand(withFeature(), "git cherry-pick f000001");

    expect(result.ok).toBe(true);
    expect(result.output).toContain("Fix the log");
    expect(result.state.branches.get("feature")).toBe("f000001");
    expect(result.state.branches.get("main")).not.toBe("f000001");
  });

  it("stops on a conflict with the next step", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature");
    state = switchBranch(state, "main");
    state = commitFile(state, "README.md", "# Pulse\n\nMain\n", "m000001", "Main");

    const result = executeGitCommand(state, "git cherry-pick f000001");
    expect(result.ok).toBe(true);
    expect(result.output).toContain("git cherry-pick --continue");
    expect(result.state.cherryPick?.conflicts).toEqual(["README.md"]);
  });

  it("aborts back to the starting tree", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature");
    state = switchBranch(state, "main");
    state = commitFile(state, "README.md", "# Pulse\n\nMain\n", "m000001", "Main");
    state = executeGitCommand(state, "git cherry-pick f000001").state;

    const result = executeGitCommand(state, "git cherry-pick --abort");
    expect(result.ok).toBe(true);
    expect(result.state.cherryPick ?? null).toBeNull();
  });

  it("rejects unsupported flags honestly", () => {
    const result = executeGitCommand(withFeature(), "git cherry-pick -n f000001");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported");
  });
});

describe("executeGitCommand: show and blame", () => {
  it("shows a commit and blames a file", () => {
    const state = seedPulseRepository();
    const shown = executeGitCommand(state, "git show");
    expect(shown.ok).toBe(true);
    expect(shown.output).toContain("Initial project");
    expect(shown.output).toContain("diff --git a/index.html b/index.html");

    const blamed = executeGitCommand(state, "git blame index.html");
    expect(blamed.ok).toBe(true);
    expect(blamed.output).toContain("a1b2c3d (Maya 2026-01-01)");
  });

  it("rejects missing paths and unsupported flags honestly", () => {
    const state = seedPulseRepository();
    expect(executeGitCommand(state, "git blame missing.txt").ok).toBe(false);
    expect(executeGitCommand(state, "git show --stat").ok).toBe(false);
    expect(executeGitCommand(state, "git blame").output).toContain("Usage: git blame");
  });
});

describe("executeGitCommand: remotes", () => {
  const URL = "https://example.com/pulse.git";

  function withOrigin(): RepositoryState {
    let server = seedPulseRepository();
    server = commitFile(server, "team.txt", "Team work\n", "r000001", "Team change");
    const local = seedPulseRepository();
    return {
      ...local,
      commits: new Map([...local.commits, ...server.commits]),
      remotes: new Map([["origin", URL]]),
      remoteRepositories: new Map([["origin", { branches: new Map([["main", "r000001"]]) }]]),
      remoteBranches: new Map([["origin/main", "r000001"]]),
    };
  }

  it("adds, lists and shows a remote", () => {
    const added = executeGitCommand(seedPulseRepository(), `git remote add origin ${URL}`);
    expect(added.ok).toBe(true);
    expect(executeGitCommand(added.state, "git remote").output).toBe("origin");
    expect(executeGitCommand(added.state, "git remote -v").output).toContain("(fetch)");
    expect(executeGitCommand(added.state, "git remote show origin").output).toContain(
      `Fetch URL: ${URL}`,
    );
  });

  it("fetches without moving the local branch", () => {
    const state = { ...withOrigin(), remoteBranches: new Map([["origin/main", "a1b2c3d"]]) };
    const result = executeGitCommand(state, "git fetch origin");

    expect(result.ok).toBe(true);
    expect(result.output).toContain("main -> origin/main");
    expect(result.state.remoteBranches?.get("origin/main")).toBe("r000001");
    expect(result.state.branches.get("main")).toBe("a1b2c3d");
  });

  it("pulls with a fast-forward", () => {
    const result = executeGitCommand(withOrigin(), "git pull origin main");

    expect(result.ok).toBe(true);
    expect(result.output).toContain("Fast-forward");
    expect(result.state.branches.get("main")).toBe("r000001");
  });

  it("pulls --rebase onto a diverged branch", () => {
    let state = withOrigin();
    state = commitFile(state, "local.txt", "Local\n", "m000001", "Local change");
    const result = executeGitCommand(state, "git pull --rebase origin main");

    expect(result.ok).toBe(true);
    const tip = result.state.branches.get("main");
    expect(result.state.commits.get(tip ?? "")?.parents).toHaveLength(1);
    expect(result.state.commits.get(tip ?? "")?.snapshot.get("team.txt")).toBe("Team work\n");
  });

  it("pushes with upstream tracking", () => {
    let state = commitFile(seedPulseRepository(), "index.html", "local\n", "m000001", "Local");
    state = {
      ...state,
      remotes: new Map([["origin", URL]]),
      remoteRepositories: new Map([["origin", { branches: new Map([["main", "a1b2c3d"]]) }]]),
      remoteBranches: new Map([["origin/main", "a1b2c3d"]]),
    };

    const result = executeGitCommand(state, "git push -u origin main");
    expect(result.ok).toBe(true);
    expect(result.output).toContain("set up to track 'origin/main'");
    expect(result.state.upstreams?.get("main")).toBe("origin/main");
    expect(result.state.remoteRepositories?.get("origin")?.branches.get("main")).toBe("m000001");
  });

  it("rejects unsupported flags and unknown remotes honestly", () => {
    expect(executeGitCommand(seedPulseRepository(), "git remote rename origin upstream").ok).toBe(
      false,
    );
    expect(executeGitCommand(seedPulseRepository(), "git fetch --all").output).toContain(
      "unsupported",
    );
    expect(executeGitCommand(withOrigin(), "git push --force origin main").output).toContain(
      "unsupported",
    );
    expect(executeGitCommand(withOrigin(), "git pull --no-rebase origin main").output).toContain(
      "unsupported",
    );
    expect(executeGitCommand(seedPulseRepository(), "git fetch origin").output).toContain(
      "does not appear",
    );
  });
});

describe("executeGitCommand: git stash", () => {
  it("stashes, lists and pops", () => {
    const dirty = writeFile(seedPulseRepository(), "README.md", "dirty notes\n");
    const stashed = executeGitCommand(dirty, "git stash");
    expect(stashed.ok).toBe(true);
    expect(stashed.output).toContain("Saved working directory");
    expect(stashed.state.stash).toHaveLength(1);

    const listed = executeGitCommand(stashed.state, "git stash list");
    expect(listed.output).toBe("stash@{0}: WIP on main: a1b2c3d Initial project");

    const popped = executeGitCommand(stashed.state, "git stash pop");
    expect(popped.ok).toBe(true);
    expect(popped.state.stash ?? []).toHaveLength(0);
    expect(popped.state.workingTree.get("README.md")).toBe("dirty notes\n");
  });

  it("supports a custom message with push -m", () => {
    const dirty = writeFile(seedPulseRepository(), "README.md", "dirty\n");
    const result = executeGitCommand(dirty, 'git stash push -m "Pause the feature"');

    expect(result.ok).toBe(true);
    expect(result.state.stash?.[0]?.message).toBe("Pause the feature");
  });

  it("fails honestly when there is nothing to stash or pop", () => {
    expect(executeGitCommand(seedPulseRepository(), "git stash").output).toContain(
      "No local changes",
    );
    expect(executeGitCommand(seedPulseRepository(), "git stash pop").output).toContain(
      "No stash entries",
    );
  });

  it("rejects unsupported flags with an honest error", () => {
    const dirty = writeFile(seedPulseRepository(), "README.md", "dirty\n");
    const result = executeGitCommand(dirty, "git stash -u");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported");
    expect(result.state).toBe(dirty);
  });
});
