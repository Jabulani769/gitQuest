import { describe, expect, it } from "vitest";
import { executeGitCommand } from "./commands.ts";
import { createCommit } from "./commit.ts";
import { getHeadCommit, stageFile, writeFile } from "./repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";

const COMMIT_OPTIONS = {
  commitId: "amend01",
  author: "Ada",
  timestamp: "2026-01-02T10:00:00.000Z",
};

describe("executeGitCommand: git branch <name> <start-point>", () => {
  it("creates a branch at a commit id without moving HEAD", () => {
    const result = executeGitCommand(seedPulseRepository(), `git branch audit ${SEED_COMMIT_ID}`);

    expect(result.ok).toBe(true);
    expect(result.state.branches.get("audit")).toBe(SEED_COMMIT_ID);
    expect(result.state.head).toEqual({ type: "branch", name: "main" });
  });

  it("creates a branch at another branch's tip", () => {
    const started = executeGitCommand(seedPulseRepository(), "git switch -c feature");
    const result = executeGitCommand(started.state, "git branch snapshot main");

    expect(result.ok).toBe(true);
    expect(result.state.branches.get("snapshot")).toBe(SEED_COMMIT_ID);
  });

  it("fails honestly for an unknown start point", () => {
    const state = seedPulseRepository();
    const result = executeGitCommand(state, "git branch audit deadbee");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unknown revision 'deadbee'");
    expect(result.state).toBe(state);
  });

  it("rejects an invalid branch name", () => {
    const result = executeGitCommand(
      seedPulseRepository(),
      `git branch "bad name" ${SEED_COMMIT_ID}`,
    );

    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/not a valid branch name/);
  });
});

describe("executeGitCommand: git commit --amend", () => {
  it("rewrites the last commit message", () => {
    const result = executeGitCommand(
      seedPulseRepository(),
      'git commit --amend -m "Better message"',
      COMMIT_OPTIONS,
    );

    expect(result.ok).toBe(true);
    expect(getHeadCommit(result.state)?.message).toBe("Better message");
    expect(result.state.branches.get("main")).toBe("amend01");
    expect(result.output).toBe("[main amend01] Better message");
  });

  it("keeps the message when -m is omitted", () => {
    const result = executeGitCommand(seedPulseRepository(), "git commit --amend", COMMIT_OPTIONS);

    expect(result.ok).toBe(true);
    expect(getHeadCommit(result.state)?.message).toBe("Initial project");
  });

  it("fails honestly when there is no commit to amend", () => {
    const empty = { ...seedPulseRepository(), commits: new Map(), branches: new Map() };
    const result = executeGitCommand(empty, 'git commit --amend -m "Nope"', COMMIT_OPTIONS);

    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/no commit to amend/);
  });

  it("rejects unsupported amend flags honestly", () => {
    const result = executeGitCommand(
      seedPulseRepository(),
      "git commit --amend --no-edit",
      COMMIT_OPTIONS,
    );

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported option '--no-edit'");
  });

  it("rejects a -m without a value", () => {
    const result = executeGitCommand(
      seedPulseRepository(),
      "git commit --amend -m",
      COMMIT_OPTIONS,
    );

    expect(result.ok).toBe(false);
    expect(result.output).toContain('Usage: git commit -m "<message>"');
  });
});

describe("executeGitCommand: git restore", () => {
  it("discards an unstaged edit", () => {
    const edited = writeFile(seedPulseRepository(), "README.md", "# Edited\n");

    const result = executeGitCommand(edited, "git restore README.md");

    expect(result.ok).toBe(true);
    expect(result.state.workingTree.get("README.md")).toBe(
      seedPulseRepository().workingTree.get("README.md"),
    );
  });

  it("unstages with --staged and keeps the working tree", () => {
    const staged = stageFile(
      writeFile(seedPulseRepository(), "README.md", "# Staged\n"),
      "README.md",
    );

    const result = executeGitCommand(staged, "git restore --staged README.md");

    expect(result.ok).toBe(true);
    expect(result.state.index.get("README.md")).toBe(seedPulseRepository().index.get("README.md"));
    expect(result.state.workingTree.get("README.md")).toBe("# Staged\n");
  });

  it("supports --source=HEAD and '.'", () => {
    const edited = writeFile(seedPulseRepository(), "README.md", "# Edited\n");

    const result = executeGitCommand(edited, "git restore --source=HEAD .");

    expect(result.ok).toBe(true);
    expect(result.state.workingTree.get("README.md")).toBe(
      seedPulseRepository().workingTree.get("README.md"),
    );
  });

  it("requires a path", () => {
    const result = executeGitCommand(seedPulseRepository(), "git restore");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("Usage: git restore");
  });

  it("rejects unsupported sources honestly", () => {
    const result = executeGitCommand(seedPulseRepository(), "git restore --source=main README.md");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported option '--source=main'");
  });
});

describe("executeGitCommand: git reset", () => {
  it("unstage everything with no arguments and keep the working tree", () => {
    const staged = stageFile(
      writeFile(seedPulseRepository(), "README.md", "# Staged\n"),
      "README.md",
    );

    const result = executeGitCommand(staged, "git reset");

    expect(result.ok).toBe(true);
    expect(result.state.index).toEqual(seedPulseRepository().index);
    expect(result.state.workingTree.get("README.md")).toBe("# Staged\n");
  });

  it("--hard discards changes and reports HEAD", () => {
    const staged = stageFile(
      writeFile(seedPulseRepository(), "README.md", "# Staged\n"),
      "README.md",
    );

    const result = executeGitCommand(staged, "git reset --hard");

    expect(result.ok).toBe(true);
    expect(result.output).toMatch(/^HEAD is now at a1b2c3d Initial project/);
    expect(result.state.workingTree).toEqual(seedPulseRepository().workingTree);
  });

  it("unstages one path with HEAD -- <path>", () => {
    let state = writeFile(seedPulseRepository(), "README.md", "# Staged\n");
    state = stageFile(state, "README.md");
    state = stageFile(writeFile(state, "style.css", "body { color: red; }\n"), "style.css");

    const result = executeGitCommand(state, "git reset HEAD -- README.md");

    expect(result.ok).toBe(true);
    expect(result.state.index.get("README.md")).toBe(seedPulseRepository().index.get("README.md"));
    expect(result.state.index.get("style.css")).toBe("body { color: red; }\n");
  });

  it("accepts HEAD as the only commit target", () => {
    const staged = stageFile(
      writeFile(seedPulseRepository(), "README.md", "# Staged\n"),
      "README.md",
    );

    const result = executeGitCommand(staged, "git reset HEAD");

    expect(result.ok).toBe(true);
    expect(result.state.index).toEqual(seedPulseRepository().index);
  });

  it("rejects --soft honestly", () => {
    const result = executeGitCommand(seedPulseRepository(), "git reset --soft");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("needs a commit target");
  });

  it("rejects a commit target other than HEAD", () => {
    const result = executeGitCommand(seedPulseRepository(), `git reset ${SEED_COMMIT_ID}`);

    expect(result.ok).toBe(false);
    expect(result.output).toContain("only HEAD");
  });

  it("rejects --hard with a path", () => {
    const result = executeGitCommand(seedPulseRepository(), "git reset --hard README.md");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("cannot be combined with paths");
  });
});

function withBadCommit() {
  const seeded = seedPulseRepository();
  const edited = stageFile(writeFile(seeded, "app.js", 'throw new Error("bug");\n'), "app.js");
  return createCommit(edited, "Introduce bug", {
    id: "bad0001",
    author: "Maya",
    timestamp: "2026-01-02T10:00:00.000Z",
  });
}

describe("executeGitCommand: git revert", () => {
  it("reverts a commit with a new commit", () => {
    const result = executeGitCommand(withBadCommit(), "git revert bad0001", COMMIT_OPTIONS);

    expect(result.ok).toBe(true);
    expect(getHeadCommit(result.state)?.message).toBe('Revert "Introduce bug"');
    expect(result.output).toContain('Revert "Introduce bug"');
    expect(result.state.commits.has("bad0001")).toBe(true);
  });

  it("requires a commit id", () => {
    const result = executeGitCommand(seedPulseRepository(), "git revert");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("Usage: git revert <commit>");
  });

  it("rejects unsupported flags honestly", () => {
    const result = executeGitCommand(seedPulseRepository(), "git revert --abort");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported option '--abort'");
  });

  it("fails honestly for an unknown commit", () => {
    const result = executeGitCommand(seedPulseRepository(), "git revert deadbee", COMMIT_OPTIONS);

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unknown revision 'deadbee'");
  });
});

describe("executeGitCommand: git reflog", () => {
  it("lists retained commits", () => {
    const result = executeGitCommand(seedPulseRepository(), "git reflog");

    expect(result.ok).toBe(true);
    expect(result.output).toBe("a1b2c3d HEAD@{0}: commit (initial): Initial project");
  });

  it("rejects unsupported arguments honestly", () => {
    const result = executeGitCommand(seedPulseRepository(), "git reflog --all");

    expect(result.ok).toBe(false);
    expect(result.output).toContain("unsupported option '--all'");
  });
});
