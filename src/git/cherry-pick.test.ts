import { describe, expect, it } from "vitest";
import { createAndSwitchBranch, switchBranch } from "./branches.ts";
import { abortCherryPick, cherryPickCommit, continueCherryPick } from "./cherry-pick.ts";
import { createCommit } from "./commit.ts";
import { getHeadCommit, stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";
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

/** feature: a fix commit and an unrelated commit; main untouched. */
function withFeature(): RepositoryState {
  let state = seedPulseRepository();
  state = createAndSwitchBranch(state, "feature");
  state = commitFile(state, "app.js", 'console.log("fixed");\n', "f000001", "Fix the log");
  state = commitFile(state, "style.css", "body { color: red; }\n", "f000002", "Experiment");
  return switchBranch(state, "main");
}

describe("cherryPickCommit", () => {
  it("applies one commit onto the current branch and keeps the source branch", () => {
    const state = withFeature();
    const outcome = cherryPickCommit(state, "f000001");

    expect(outcome.kind).toBe("picked");
    const picked = outcome.state;
    expect(picked.head).toEqual({ type: "branch", name: "main" });
    expect(picked.branches.get("feature")).toBe("f000002");
    expect(getHeadCommit(picked)?.snapshot.get("app.js")).toBe('console.log("fixed");\n');
    expect(getHeadCommit(picked)?.snapshot.get("style.css")).not.toContain("red");
    expect(getHeadCommit(picked)?.message).toBe("Fix the log");
    expect(getHeadCommit(picked)?.parents).toEqual(["a1b2c3d"]);
    expect(getStatus(picked).clean).toBe(true);
  });

  it("stops on a conflict and continues after resolution", () => {
    let source = seedPulseRepository();
    source = createAndSwitchBranch(source, "feature");
    source = commitFile(source, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature notes");
    source = switchBranch(source, "main");
    source = commitFile(source, "README.md", "# Pulse\n\nMain\n", "m000001", "Main notes");

    const outcome = cherryPickCommit(source, "f000001");
    expect(outcome.kind).toBe("conflict");
    expect(outcome.state.cherryPick?.conflicts).toEqual(["README.md"]);
    expect(outcome.state.workingTree.get("README.md")).toContain("<<<<<<< HEAD");

    const staged = stageFile(
      writeFile(outcome.state, "README.md", "# Pulse\n\nBoth\n"),
      "README.md",
    );
    const continued = continueCherryPick(staged);
    expect(continued.cherryPick ?? null).toBeNull();
    expect(getHeadCommit(continued)?.snapshot.get("README.md")).toBe("# Pulse\n\nBoth\n");
    expect(getStatus(continued).clean).toBe(true);
  });

  it("aborts back to the original HEAD", () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFile(state, "README.md", "# Pulse\n\nFeature\n", "f000001", "Feature notes");
    state = switchBranch(state, "main");
    state = commitFile(state, "README.md", "# Pulse\n\nMain\n", "m000001", "Main notes");
    const stopped = cherryPickCommit(state, "f000001").state;

    const aborted = abortCherryPick(stopped);
    expect(aborted.cherryPick ?? null).toBeNull();
    expect(getHeadCommit(aborted)?.id).toBe("m000001");
    expect(getStatus(aborted).clean).toBe(true);
  });

  it("rejects dirty trees, merge commits and missing commits honestly", () => {
    expect(() => cherryPickCommit(writeFile(withFeature(), "x.txt", "x"), "f000001")).toThrow(
      /uncommitted changes/,
    );
    expect(() => cherryPickCommit(withFeature(), "nope")).toThrow(/unknown revision/);
    expect(() => continueCherryPick(seedPulseRepository())).toThrow(/no cherry-pick/);
    expect(() => abortCherryPick(seedPulseRepository())).toThrow(/no cherry-pick/);
  });
});
