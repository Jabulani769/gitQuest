import { describe, expect, it } from "vitest";
import { diffLines, getStagedDiff, getWorkingTreeDiff } from "./diff.ts";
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
