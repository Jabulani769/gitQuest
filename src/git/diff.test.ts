import { describe, expect, it } from "vitest";
import {
  diffLines,
  formatUnifiedDiff,
  getDiffOutput,
  getStagedDiff,
  getWorkingTreeDiff,
} from "./diff.ts";
import { stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";

describe("diffLines", () => {
  it("shows one removed and one added line for a heading change", () => {
    const lines = diffLines("a\nold\nc", "a\nnew\nc");

    expect(lines).toEqual([
      { kind: "context", text: "a" },
      { kind: "removed", text: "old" },
      { kind: "added", text: "new" },
      { kind: "context", text: "c" },
    ]);
  });

  it("treats undefined contents as an empty file", () => {
    expect(diffLines(undefined, "x")).toEqual([{ kind: "added", text: "x" }]);
    expect(diffLines("x", undefined)).toEqual([{ kind: "removed", text: "x" }]);
  });
});

describe("repository diffs", () => {
  it("working-tree diff shows the edit before staging; staged diff is empty", () => {
    const seeded = seedPulseRepository();
    const edited = writeFile(
      seeded,
      "index.html",
      (seeded.workingTree.get("index.html") ?? "").replace(
        "Welcome to Pulse",
        "Pulse — Your Work, Connected.",
      ),
    );

    expect(getWorkingTreeDiff(edited, "index.html").filter((l) => l.kind !== "context")).toEqual([
      { kind: "removed", text: "      <h1>Welcome to Pulse</h1>" },
      { kind: "added", text: "      <h1>Pulse — Your Work, Connected.</h1>" },
    ]);
    expect(getStagedDiff(edited, "index.html")).toEqual(getWorkingTreeDiff(seeded, "index.html"));
  });

  it("staged diff shows exactly what will be committed after staging", () => {
    const seeded = seedPulseRepository();
    const staged = stageFile(
      writeFile(
        seeded,
        "index.html",
        (seeded.workingTree.get("index.html") ?? "").replace(
          "Welcome to Pulse",
          "Pulse — Your Work, Connected.",
        ),
      ),
      "index.html",
    );

    const stagedChanges = getStagedDiff(staged, "index.html").filter((l) => l.kind !== "context");
    expect(stagedChanges).toEqual([
      { kind: "removed", text: "      <h1>Welcome to Pulse</h1>" },
      { kind: "added", text: "      <h1>Pulse — Your Work, Connected.</h1>" },
    ]);
  });
});

describe("formatUnifiedDiff", () => {
  it("formats a modified file with git-style headers, hunk range and context", () => {
    expect(formatUnifiedDiff("f.txt", "a\nb\nc", "a\nB\nc")).toBe(
      [
        "diff --git a/f.txt b/f.txt",
        "--- a/f.txt",
        "+++ b/f.txt",
        "@@ -1,3 +1,3 @@",
        " a",
        "-b",
        "+B",
        " c",
        "",
      ].join("\n"),
    );
  });

  it("shows three lines of context around an edit in a longer file", () => {
    const before = ["1", "2", "3", "4", "5", "6", "7", "8", "9"].join("\n");
    const after = ["1", "2", "3", "4", "five", "6", "7", "8", "9"].join("\n");
    const patch = formatUnifiedDiff("n.txt", before, after);

    expect(patch).toContain("@@ -2,7 +2,7 @@");
    expect(patch).toContain("-5\n+five");
    expect(patch).not.toContain(" 1");
    expect(patch).not.toContain(" 9");
  });

  it("marks a new file with /dev/null and a zero-length old range", () => {
    expect(formatUnifiedDiff("notes.txt", undefined, "hi")).toBe(
      [
        "diff --git a/notes.txt b/notes.txt",
        "--- /dev/null",
        "+++ b/notes.txt",
        "@@ -0,0 +1 @@",
        "+hi",
        "",
      ].join("\n"),
    );
  });

  it("marks a deleted file with /dev/null as the new side", () => {
    expect(formatUnifiedDiff("notes.txt", "hi", undefined)).toBe(
      [
        "diff --git a/notes.txt b/notes.txt",
        "--- a/notes.txt",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
        "-hi",
        "",
      ].join("\n"),
    );
  });

  it("returns an empty string when contents are identical", () => {
    expect(formatUnifiedDiff("f.txt", "same", "same")).toBe("");
  });
});

describe("getDiffOutput", () => {
  const edited = () => {
    const seeded = seedPulseRepository();
    return writeFile(
      seeded,
      "index.html",
      (seeded.workingTree.get("index.html") ?? "").replace(
        "Welcome to Pulse",
        "Pulse — Your Work, Connected.",
      ),
    );
  };

  it("shows unstaged working-tree edits by default", () => {
    const output = getDiffOutput(edited());

    expect(output).toContain("diff --git a/index.html b/index.html");
    expect(output).toContain("-      <h1>Welcome to Pulse</h1>");
    expect(output).toContain("+      <h1>Pulse — Your Work, Connected.</h1>");
  });

  it("shows staged changes only with --staged and nothing unstaged", () => {
    const staged = stageFile(edited(), "index.html");

    expect(getDiffOutput(staged)).toBe("");
    expect(getDiffOutput(staged, { staged: true })).toContain(
      "+      <h1>Pulse — Your Work, Connected.</h1>",
    );
  });

  it("limits output to one path when given", () => {
    const seeded = seedPulseRepository();
    const twoEdits = writeFile(writeFile(seeded, "README.md", "changed readme"), "app.js", "x");

    const output = getDiffOutput(twoEdits, { path: "app.js" });
    expect(output).toContain("a/app.js");
    expect(output).not.toContain("README.md");
  });

  it("does not show untracked files in the unstaged diff", () => {
    const seeded = seedPulseRepository();
    expect(getDiffOutput(writeFile(seeded, "notes.txt", "hi"))).toBe("");
  });

  it("returns an empty string when there is nothing to show", () => {
    expect(getDiffOutput(seedPulseRepository())).toBe("");
  });
});
