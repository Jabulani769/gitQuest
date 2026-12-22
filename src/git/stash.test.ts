import { describe, expect, it } from "vitest";
import { stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
import { formatStashList, popStash, stashChanges } from "./stash.ts";
import { getStatus } from "./status.ts";

/** Staged index.html edit plus an unstaged README edit. */
function dirty() {
  let state = seedPulseRepository();
  state = writeFile(state, "index.html", "edited index\n");
  state = stageFile(state, "index.html");
  return writeFile(state, "README.md", "# Pulse\n\nUnstaged notes\n");
}

describe("stashChanges", () => {
  it("saves tracked changes and leaves a clean tree", () => {
    const stashed = stashChanges(dirty());

    expect(getStatus(stashed).clean).toBe(true);
    expect(stashed.stash).toHaveLength(1);
    expect(stashed.stash?.[0]?.workingTree.get("index.html")).toBe("edited index\n");
    expect(stashed.stash?.[0]?.index.get("index.html")).toBe("edited index\n");
    expect(stashed.stash?.[0]?.workingTree.get("README.md")).toBe("# Pulse\n\nUnstaged notes\n");
  });

  it("keeps untracked files in the working tree", () => {
    const stashed = stashChanges(writeFile(dirty(), "notes.txt", "keep me\n"));

    expect(stashed.workingTree.get("notes.txt")).toBe("keep me\n");
    expect(stashed.stash?.[0]?.workingTree.has("notes.txt")).toBe(false);
  });

  it("records the default WIP message and a custom one", () => {
    const stashed = stashChanges(dirty());
    expect(stashed.stash?.[0]?.message).toBe("WIP on main: a1b2c3d Initial project");

    const custom = stashChanges(dirty(), { message: "Pause the feature" });
    expect(custom.stash?.[0]?.message).toBe("Pause the feature");
  });

  it("lists stashes newest first", () => {
    let state = stashChanges(dirty(), { message: "first" });
    state = writeFile(state, "README.md", "second edit\n");
    state = stashChanges(state, { message: "second" });

    expect(formatStashList(state)).toBe("stash@{0}: second\nstash@{1}: first");
  });

  it("rejects stashing a clean tree", () => {
    expect(() => stashChanges(seedPulseRepository())).toThrow(/No local changes/);
  });
});

describe("popStash", () => {
  it("restores the saved changes and drops the entry", () => {
    const popped = popStash(stashChanges(dirty()));

    expect(popped.stash ?? []).toHaveLength(0);
    expect(popped.workingTree.get("index.html")).toBe("edited index\n");
    expect(popped.workingTree.get("README.md")).toBe("# Pulse\n\nUnstaged notes\n");
    expect(getStatus(popped).entries.length).toBeGreaterThan(0);
  });

  it("pops the newest stash first", () => {
    let state = stashChanges(dirty(), { message: "first" });
    state = writeFile(state, "README.md", "second edit\n");
    state = stashChanges(state, { message: "second" });

    const popped = popStash(state);
    expect(popped.workingTree.get("README.md")).toBe("second edit\n");
    expect(popped.stash).toHaveLength(1);
    expect(popped.stash?.[0]?.message).toBe("first");
  });

  it("rejects popping an empty stash", () => {
    expect(() => popStash(seedPulseRepository())).toThrow(/No stash entries/);
  });

  it("keeps the stash when restoring would conflict", () => {
    let state = writeFile(seedPulseRepository(), "README.md", "stashed version\n");
    state = stashChanges(state);
    state = writeFile(state, "README.md", "current version\n");

    expect(() => popStash(state)).toThrow(/conflict/i);
    expect(state.stash).toHaveLength(1);
  });
});
