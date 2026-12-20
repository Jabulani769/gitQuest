import { describe, expect, it } from "vitest";
import { createRepository, stageFile, unstageFile, writeFile } from "./repository.ts";

describe("createRepository", () => {
  it("starts empty with HEAD on main", () => {
    const repo = createRepository();

    expect(repo.head).toEqual({ type: "branch", name: "main" });
    expect(repo.commits.size).toBe(0);
    expect(repo.branches.size).toBe(0);
    expect(repo.workingTree.size).toBe(0);
    expect(repo.index.size).toBe(0);
  });
});

describe("stageFile", () => {
  it("stages the current working tree contents", () => {
    const repo = stageFile(writeFile(createRepository(), "README.md", "hello"), "README.md");

    expect(repo.index.get("README.md")).toBe("hello");
  });

  it("keeps the index as a snapshot when the working tree changes later", () => {
    const staged = stageFile(writeFile(createRepository(), "a.txt", "first"), "a.txt");
    const modified = writeFile(staged, "a.txt", "second");

    expect(modified.index.get("a.txt")).toBe("first");
    expect(modified.workingTree.get("a.txt")).toBe("second");
  });

  it("does not mutate the previous state", () => {
    const before = writeFile(createRepository(), "README.md", "hello");
    const after = stageFile(before, "README.md");

    expect(before.index.size).toBe(0);
    expect(after).not.toBe(before);
  });

  it("rejects a path that is not in the working tree", () => {
    expect(() => stageFile(createRepository(), "missing.txt")).toThrow(/does not exist/);
  });
});

describe("unstageFile", () => {
  it("removes a staged path from the index", () => {
    const staged = stageFile(writeFile(createRepository(), "a.txt", "a"), "a.txt");
    const unstaged = unstageFile(staged, "a.txt");

    expect(unstaged.index.has("a.txt")).toBe(false);
    expect(unstaged.workingTree.get("a.txt")).toBe("a");
  });

  it("rejects a path that is not staged", () => {
    expect(() => unstageFile(createRepository(), "a.txt")).toThrow(/not staged/);
  });
});
