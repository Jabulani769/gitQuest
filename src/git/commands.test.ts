import { describe, expect, it } from "vitest";
import { executeGitCommand, formatGitStatus } from "./commands.ts";
import { writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";

const COMMIT_OPTIONS = {
  commitId: "player1",
  author: "Ada",
  timestamp: "2026-01-02T10:00:00.000Z",
};

function editedSeed() {
  const seeded = seedPulseRepository();
  return writeFile(
    seeded,
    "index.html",
    (seeded.workingTree.get("index.html") ?? "").replace(
      "Welcome to Pulse",
      "Pulse — Your Work, Connected.",
    ),
  );
}

describe("executeGitCommand: git status", () => {
  it("prints the exact clean output from docs/05 after a commit", () => {
    const seeded = seedPulseRepository();
    expect(formatGitStatus(seeded)).toBe("On branch main\nnothing to commit, working tree clean");
  });

  it("derives modified output from state before staging", () => {
    const result = executeGitCommand(editedSeed(), "git status");

    expect(result.ok).toBe(true);
    expect(result.output).toContain("On branch main");
    expect(result.output).toContain("Changes not staged for commit:");
    expect(result.output).toContain("modified: index.html");
  });

  it("rejects unsupported status arguments honestly", () => {
    const result = executeGitCommand(seedPulseRepository(), "git status --short");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported");
  });
});

describe("executeGitCommand: add + commit parity", () => {
  it("git add then git commit reaches the same clean state as visual actions", () => {
    const added = executeGitCommand(editedSeed(), "git add index.html");
    expect(added.ok).toBe(true);
    expect(getStatus(added.state).entries).toEqual([
      { path: "index.html", staged: true, modified: false, untracked: false },
    ]);

    const committed = executeGitCommand(
      added.state,
      'git commit -m "Update homepage heading"',
      COMMIT_OPTIONS,
    );
    expect(committed.ok).toBe(true);
    expect(getStatus(committed.state).clean).toBe(true);
    expect(committed.state.commits.get("player1")?.snapshot.get("index.html")).toContain(
      "Pulse — Your Work, Connected.",
    );
    expect(executeGitCommand(committed.state, "git status").output).toBe(
      "On branch main\nnothing to commit, working tree clean",
    );
  });

  it("git add . stages every working-tree file", () => {
    const seeded = seedPulseRepository();
    const written = writeFile(seeded, "notes.txt", "hi");
    const result = executeGitCommand(written, "git add .");

    expect(result.ok).toBe(true);
    expect(result.state.index.get("notes.txt")).toBe("hi");
  });

  it("fails honestly when committing with nothing staged, state unchanged", () => {
    const seeded = seedPulseRepository();
    const result = executeGitCommand(seeded, 'git commit -m "Nope"', COMMIT_OPTIONS);

    expect(result.ok).toBe(false);
    expect(result.output).toContain("nothing staged");
    expect(result.state).toBe(seeded);
  });

  it("requires -m for git commit", () => {
    const result = executeGitCommand(editedSeed(), "git commit", COMMIT_OPTIONS);

    expect(result.ok).toBe(false);
    expect(result.output).toContain("Usage: git commit -m");
  });

  it("fails honestly when adding a missing file", () => {
    const seeded = seedPulseRepository();
    const result = executeGitCommand(seeded, "git add missing.txt");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("missing.txt");
    expect(result.state).toBe(seeded);
  });
});

describe("executeGitCommand: git diff", () => {
  it("shows unstaged edits, then the same edit as staged with --staged", () => {
    const edited = editedSeed();
    const unstaged = executeGitCommand(edited, "git diff");

    expect(unstaged.ok).toBe(true);
    expect(unstaged.output).toContain("-      <h1>Welcome to Pulse</h1>");
    expect(unstaged.output).toContain("+      <h1>Pulse — Your Work, Connected.</h1>");

    const added = executeGitCommand(edited, "git add index.html");
    const staged = executeGitCommand(added.state, "git diff --staged");
    expect(staged.ok).toBe(true);
    expect(staged.output).toContain("+      <h1>Pulse — Your Work, Connected.</h1>");
    expect(executeGitCommand(added.state, "git diff").output).toBe("");
  });

  it("filters by path and rejects unsupported flags", () => {
    expect(executeGitCommand(editedSeed(), "git diff index.html").output).toContain(
      "diff --git a/index.html b/index.html",
    );

    const unsupported = executeGitCommand(editedSeed(), "git diff --stat");
    expect(unsupported.ok).toBe(false);
    expect(unsupported.output).toContain("unsupported");
  });
});

describe("executeGitCommand: git log", () => {
  it("prints history newest first and supports --oneline", () => {
    const added = executeGitCommand(editedSeed(), "git add index.html");
    const committed = executeGitCommand(
      added.state,
      'git commit -m "Update heading"',
      COMMIT_OPTIONS,
    ).state;

    const log = executeGitCommand(committed, "git log");
    expect(log.ok).toBe(true);
    expect(log.output.indexOf("player1")).toBeLessThan(log.output.indexOf("a1b2c3d"));
    expect(log.output).toContain("Author: Ada");
    expect(log.output).toContain("Date:   2026-01-02T10:00:00.000Z");

    const oneline = executeGitCommand(committed, "git log --oneline");
    expect(oneline.output.split("\n")).toEqual([
      "player1 Update heading",
      "a1b2c3d Initial project",
    ]);
  });

  it("rejects unsupported log options", () => {
    const result = executeGitCommand(seedPulseRepository(), "git log --graph");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("Usage: git log");
  });
});

describe("executeGitCommand: git branch and switch", () => {
  it("creates a branch, lists it, and switches onto it", () => {
    const created = executeGitCommand(seedPulseRepository(), "git branch feature");
    expect(created.ok).toBe(true);
    expect(created.output).toBe("");

    const listed = executeGitCommand(created.state, "git branch");
    expect(listed.output).toBe("* main\n  feature");

    const switched = executeGitCommand(created.state, "git switch feature");
    expect(switched.ok).toBe(true);
    expect(switched.output).toBe("Switched to branch 'feature'");
    expect(switched.state.head).toEqual({ type: "branch", name: "feature" });
    expect(getStatus(switched.state).clean).toBe(true);
  });

  it("supports switch -c and the compatible checkout forms", () => {
    const created = executeGitCommand(seedPulseRepository(), "git switch -c feature");
    expect(created.ok).toBe(true);
    expect(created.state.branches.get("feature")).toBe("a1b2c3d");

    const back = executeGitCommand(created.state, "git checkout main");
    expect(back.ok).toBe(true);
    expect(back.state.head).toEqual({ type: "branch", name: "main" });

    const legacy = executeGitCommand(back.state, "git checkout -b hotfix");
    expect(legacy.ok).toBe(true);
    expect(legacy.state.head).toEqual({ type: "branch", name: "hotfix" });
  });

  it("fails honestly for a missing branch and for checkout paths", () => {
    const missing = executeGitCommand(seedPulseRepository(), "git switch nope");
    expect(missing.ok).toBe(false);
    expect(missing.output).toContain("nope");

    const path = executeGitCommand(editedSeed(), "git checkout -- index.html");
    expect(path.ok).toBe(false);
    expect(path.output).toContain("git switch");
  });
});

describe("executeGitCommand: git merge", () => {
  function diverged(): ReturnType<typeof executeGitCommand>["state"] {
    let state = executeGitCommand(seedPulseRepository(), "git branch feature").state;
    state = executeGitCommand(state, "git switch feature").state;
    state = writeFile(state, "README.md", "# Pulse\n\nFeature work.\n");
    state = executeGitCommand(state, "git add README.md").state;
    state = executeGitCommand(state, 'git commit -m "Feature work"', {
      ...COMMIT_OPTIONS,
      commitId: "f000001",
    }).state;
    state = executeGitCommand(state, "git switch main").state;
    return state;
  }

  it("fast-forwards when main has not moved", () => {
    const merged = executeGitCommand(diverged(), "git merge feature");

    expect(merged.ok).toBe(true);
    expect(merged.output).toContain("Fast-forward");
    expect(merged.state.branches.get("main")).toBe("f000001");
    expect(getStatus(merged.state).clean).toBe(true);
  });

  it("creates a merge commit for a clean three-way merge", () => {
    let state = diverged();
    state = writeFile(state, "app.js", 'console.log("main");\n');
    state = executeGitCommand(state, "git add app.js").state;
    state = executeGitCommand(state, 'git commit -m "Main work"', {
      ...COMMIT_OPTIONS,
      commitId: "m000001",
    }).state;

    const merged = executeGitCommand(state, "git merge feature", {
      ...COMMIT_OPTIONS,
      commitId: "merge01",
    });
    expect(merged.ok).toBe(true);
    expect(merged.output).toContain("Merge made by");
    expect(merged.state.commits.get("merge01")?.parents).toEqual(["m000001", "f000001"]);
    expect(getStatus(merged.state).clean).toBe(true);
  });

  function conflictingBranches(): ReturnType<typeof executeGitCommand>["state"] {
    let state = executeGitCommand(seedPulseRepository(), "git branch feature").state;
    state = executeGitCommand(state, "git switch feature").state;
    state = writeFile(state, "README.md", "# Feature\n");
    state = executeGitCommand(state, "git add README.md").state;
    state = executeGitCommand(state, 'git commit -m "Feature"', {
      ...COMMIT_OPTIONS,
      commitId: "f000001",
    }).state;
    state = executeGitCommand(state, "git switch main").state;
    state = writeFile(state, "README.md", "# Main\n");
    state = executeGitCommand(state, "git add README.md").state;
    return executeGitCommand(state, 'git commit -m "Main"', {
      ...COMMIT_OPTIONS,
      commitId: "m000001",
    }).state;
  }

  it("enters a conflict state, then resolves it through add + commit", () => {
    const merged = executeGitCommand(conflictingBranches(), "git merge feature");
    expect(merged.ok).toBe(true);
    expect(merged.output).toContain("CONFLICT (content): Merge conflict in README.md");
    expect(merged.state.merge?.conflicts).toEqual(["README.md"]);

    const status = executeGitCommand(merged.state, "git status");
    expect(status.output).toContain("You have unmerged paths.");
    expect(status.output).toContain("both modified:   README.md");

    const edited = writeFile(merged.state, "README.md", "# Resolved\n");
    const added = executeGitCommand(edited, "git add README.md");
    expect(added.ok).toBe(true);
    expect(added.state.merge?.conflicts).toEqual([]);
    expect(executeGitCommand(added.state, "git status").output).toContain("All conflicts fixed");

    const committed = executeGitCommand(added.state, 'git commit -m "Merge feature"', {
      ...COMMIT_OPTIONS,
      commitId: "merge01",
    });
    expect(committed.ok).toBe(true);
    expect(committed.state.merge).toBeNull();
    expect(committed.state.commits.get("merge01")?.parents).toEqual(["m000001", "f000001"]);
    expect(getStatus(committed.state).clean).toBe(true);
  });

  it("aborts a conflicted merge back to a clean tree", () => {
    const merged = executeGitCommand(conflictingBranches(), "git merge feature");
    const aborted = executeGitCommand(merged.state, "git merge --abort");

    expect(aborted.ok).toBe(true);
    expect(aborted.state.merge).toBeNull();
    expect(getStatus(aborted.state).clean).toBe(true);
    expect(executeGitCommand(aborted.state, "git status").output).toContain(
      "nothing to commit, working tree clean",
    );
  });

  it("rejects an unknown branch and missing arguments", () => {
    expect(executeGitCommand(seedPulseRepository(), "git merge nope").ok).toBe(false);
    const usage = executeGitCommand(seedPulseRepository(), "git merge");
    expect(usage.ok).toBe(false);
    expect(usage.output).toContain("Usage: git merge");
  });
});

describe("executeGitCommand: unsupported input", () => {
  it("suggests the intended command for a typo", () => {
    const seeded = seedPulseRepository();
    const result = executeGitCommand(seeded, "git comit");

    expect(result.ok).toBe(false);
    expect(result.output).toBe(
      "git: 'comit' is not a git command. Did you mean 'commit'? Supported commands: status, add, commit, diff, log, branch, switch, checkout, merge, rebase, stash, restore, reset, cherry-pick, revert, remote, fetch, push, pull, reflog, show, blame.",
    );
    expect(result.state).toBe(seeded);
  });

  it("names the supported commands for an unknown subcommand and leaves state untouched", () => {
    const seeded = seedPulseRepository();
    const result = executeGitCommand(seeded, "git frobnicate");

    expect(result.ok).toBe(false);
    expect(result.output).toBe(
      "git: 'frobnicate' is not a git command. Supported commands: status, add, commit, diff, log, branch, switch, checkout, merge, rebase, stash, restore, reset, cherry-pick, revert, remote, fetch, push, pull, reflog, show, blame.",
    );
    expect(result.state).toBe(seeded);
  });

  it("rejects non-git commands without touching a shell", () => {
    const seeded = seedPulseRepository();
    const result = executeGitCommand(seeded, "rm -rf /");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("command not found");
    expect(result.state).toBe(seeded);
  });

  it("rejects empty input", () => {
    const result = executeGitCommand(seedPulseRepository(), "  ");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("git status");
  });
});
