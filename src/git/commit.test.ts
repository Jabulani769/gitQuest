import { describe, expect, it } from "vitest";
import { createCommit, nextCommitId } from "./commit.ts";
import { createRepository, stageFile, unstageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";

const OPTIONS = { id: "c2", author: "Ada", timestamp: "2026-01-02T10:00:00.000Z" };

function stagedRepo() {
  return stageFile(writeFile(createRepository(), "a.txt", "hello"), "a.txt");
}

describe("createCommit", () => {
  it("records a snapshot of the index, with parent and branch advanced", () => {
    const committed = createCommit(stagedRepo(), "Add a", OPTIONS);

    const commit = committed.commits.get("c2");
    expect(commit?.message).toBe("Add a");
    expect(commit?.author).toBe("Ada");
    expect(commit?.timestamp).toBe("2026-01-02T10:00:00.000Z");
    expect(commit?.parents).toEqual([]);
    expect(commit?.snapshot.get("a.txt")).toBe("hello");
    expect(committed.branches.get("main")).toBe("c2");
  });

  it("snapshots the index, not later working-tree edits", () => {
    const committed = createCommit(stagedRepo(), "Add a", OPTIONS);
    const editedLater = writeFile(committed, "a.txt", "changed later");

    expect(editedLater.commits.get("c2")?.snapshot.get("a.txt")).toBe("hello");
    expect(editedLater.workingTree.get("a.txt")).toBe("changed later");
  });

  it("sets the previous HEAD as parent on the second commit", () => {
    const first = createCommit(stagedRepo(), "Add a", OPTIONS);
    const secondState = stageFile(writeFile(first, "b.txt", "bee"), "b.txt");
    const second = createCommit(secondState, "Add b", { ...OPTIONS, id: "c3" });

    expect(second.commits.get("c3")?.parents).toEqual(["c2"]);
    expect(second.commits.get("c3")?.snapshot.get("a.txt")).toBe("hello");
    expect(second.commits.get("c3")?.snapshot.get("b.txt")).toBe("bee");
  });

  it("moves a detached HEAD to the new commit", () => {
    const first = createCommit(stagedRepo(), "Add a", OPTIONS);
    const detached = { ...first, head: { type: "detached", commitId: "c2" } as const };
    const second = createCommit(stageFile(writeFile(detached, "b.txt", "bee"), "b.txt"), "Add b", {
      ...OPTIONS,
      id: "c3",
    });

    expect(second.head).toEqual({ type: "detached", commitId: "c3" });
    expect(second.branches.get("main")).toBe("c2");
  });

  it("requires a non-empty message", () => {
    expect(() => createCommit(stagedRepo(), "  ", OPTIONS)).toThrow(/message is required/);
  });

  it("rejects committing with nothing staged", () => {
    expect(() => createCommit(createRepository(), "Empty", OPTIONS)).toThrow(/nothing staged/);
  });

  it("rejects a commit when the index already matches HEAD", () => {
    const seeded = seedPulseRepository();
    expect(() => createCommit(seeded, "No change", OPTIONS)).toThrow(/nothing staged/);
  });

  it("rejects a duplicate commit id and does not mutate the previous state", () => {
    const first = createCommit(stagedRepo(), "Add a", OPTIONS);
    const again = stageFile(writeFile(first, "b.txt", "bee"), "b.txt");

    expect(() => createCommit(again, "Add b", OPTIONS)).toThrow(/already exists/);
    expect(first.commits.size).toBe(1);
    expect(first.branches.get("main")).toBe("c2");
  });
});

describe("nextCommitId", () => {
  it("derives deterministic 7-character ids from state alone", () => {
    expect(nextCommitId(seedPulseRepository())).toBe("m010001");
    expect(nextCommitId(createRepository())).toBe("m010000");
  });
});

describe("unstageFile with full-tree index semantics", () => {
  it("restores the HEAD version for a tracked file, leaving edits in the working tree", () => {
    const seeded = seedPulseRepository();
    const edited = writeFile(seeded, "index.html", "edited heading");
    const staged = stageFile(edited, "index.html");
    const unstaged = unstageFile(staged, "index.html");

    expect(unstaged.index.get("index.html")).toContain("Welcome to Pulse");
    expect(unstaged.workingTree.get("index.html")).toBe("edited heading");
  });

  it("removes a newly added file from the index when unstaged", () => {
    const seeded = seedPulseRepository();
    const staged = stageFile(writeFile(seeded, "notes.txt", "hi"), "notes.txt");
    const unstaged = unstageFile(staged, "notes.txt");

    expect(unstaged.index.has("notes.txt")).toBe(false);
    expect(unstaged.workingTree.get("notes.txt")).toBe("hi");
  });

  it("rejects unstaging a file whose index already matches HEAD", () => {
    const seeded = seedPulseRepository();
    expect(() => unstageFile(seeded, "index.html")).toThrow(/not staged/);
  });
});
