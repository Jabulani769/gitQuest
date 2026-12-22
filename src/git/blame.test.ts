import { describe, expect, it } from "vitest";
import { blameFile, formatBlame } from "./blame.ts";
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
    author: id === "c000001" ? "Ada" : "Maya",
    timestamp: "2026-01-02T10:00:00.000Z",
  });
}

/** README changed at c1, then an unrelated app.js commit at c2. */
function history() {
  let state = seedPulseRepository();
  state = commitFile(state, "README.md", "# Pulse\n\nChanged notes.\n", "c000001", "Update readme");
  return commitFile(state, "app.js", 'console.log("other");\n', "c000002", "Touch app");
}

describe("blameFile", () => {
  it("attributes each line to the commit that last changed it", () => {
    const lines = blameFile(history(), "README.md");
    const byText = new Map(lines.map((line) => [line.text, line.commitId]));

    expect(byText.get("Changed notes.")).toBe("c000001");
    expect(byText.get("# Pulse")).toBe("a1b2c3d");
  });

  it("does not attribute unrelated commits", () => {
    const lines = blameFile(history(), "app.js");
    expect(lines[0]?.commitId).toBe("c000002");
    expect(lines.every((line) => line.commitId === "c000002" || line.commitId === "a1b2c3d")).toBe(
      true,
    );
  });

  it("formats short id, author, date and text", () => {
    expect(formatBlame(history(), "README.md")).toContain(
      "c000001 (Ada 2026-01-02) Changed notes.",
    );
  });

  it("rejects a path that does not exist", () => {
    expect(() => blameFile(history(), "missing.txt")).toThrow(/no such path/);
  });
});
