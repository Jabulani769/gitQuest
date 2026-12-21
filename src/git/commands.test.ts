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

describe("executeGitCommand: unsupported input", () => {
  it("suggests the intended command for a typo", () => {
    const seeded = seedPulseRepository();
    const result = executeGitCommand(seeded, "git comit");

    expect(result.ok).toBe(false);
    expect(result.output).toBe("git: 'comit' is not a git command. Did you mean 'commit'?");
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
