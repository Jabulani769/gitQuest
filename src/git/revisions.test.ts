import { describe, expect, it } from "vitest";
import { createCommit } from "./commit.ts";
import { stageFile, writeFile } from "./repository.ts";
import { resolveCommitish } from "./revisions.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "./seed.ts";

function history() {
  let state = seedPulseRepository();
  state = stageFile(writeFile(state, "app.js", 'console.log("two");\n'), "app.js");
  return createCommit(state, "Second commit", {
    id: "b2c3d4e",
    author: "Maya",
    timestamp: "2026-01-02T09:00:00.000Z",
  });
}

describe("resolveCommitish", () => {
  it("resolves HEAD to the current branch tip", () => {
    expect(resolveCommitish(history(), "HEAD")).toBe("b2c3d4e");
  });

  it("resolves HEAD when it is detached", () => {
    const state = {
      ...history(),
      head: { type: "detached" as const, commitId: SEED_COMMIT_ID },
    };
    expect(resolveCommitish(state, "HEAD")).toBe(SEED_COMMIT_ID);
  });

  it("resolves a branch name to its tip", () => {
    expect(resolveCommitish(history(), "main")).toBe("b2c3d4e");
  });

  it("resolves an exact commit id", () => {
    expect(resolveCommitish(history(), SEED_COMMIT_ID)).toBe(SEED_COMMIT_ID);
  });

  it("resolves a unique commit id prefix", () => {
    expect(resolveCommitish(history(), "b2c3")).toBe("b2c3d4e");
  });

  it("rejects an ambiguous prefix and lists the matches", () => {
    let state = history();
    state = stageFile(writeFile(state, "README.md", "# Two\n"), "README.md");
    state = createCommit(state, "Third commit", {
      id: "b2c3d4f",
      author: "Maya",
      timestamp: "2026-01-02T10:00:00.000Z",
    });

    expect(() => resolveCommitish(state, "b2c3")).toThrow(/ambiguous argument 'b2c3'/);
  });

  it("rejects an unknown revision honestly", () => {
    expect(() => resolveCommitish(history(), "deadbee")).toThrow(/unknown revision 'deadbee'/);
  });

  it("rejects HEAD on an unborn branch", () => {
    const empty = { ...seedPulseRepository(), commits: new Map(), branches: new Map() };
    expect(() => resolveCommitish(empty, "HEAD")).toThrow(/does not point to a commit/);
  });
});
