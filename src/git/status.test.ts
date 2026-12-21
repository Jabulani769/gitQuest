import { describe, expect, it } from "vitest";
import { stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
import { getStatus } from "./status.ts";

describe("getStatus", () => {
  it("reports the seeded repository as clean on main", () => {
    const status = getStatus(seedPulseRepository());

    expect(status.branch).toBe("main");
    expect(status.clean).toBe(true);
    expect(status.entries).toEqual([]);
  });

  it("reports an unstaged modification after editing", () => {
    const seeded = seedPulseRepository();
    const edited = writeFile(seeded, "index.html", "edited");

    const status = getStatus(edited);
    expect(status.clean).toBe(false);
    expect(status.entries).toEqual([
      { path: "index.html", staged: false, modified: true, untracked: false },
    ]);
  });

  it("reports a staged modification after staging", () => {
    const seeded = seedPulseRepository();
    const staged = stageFile(writeFile(seeded, "index.html", "edited"), "index.html");

    expect(getStatus(staged).entries).toEqual([
      { path: "index.html", staged: true, modified: false, untracked: false },
    ]);
  });

  it("reports staged plus further modification when edited again after staging", () => {
    const seeded = seedPulseRepository();
    const staged = stageFile(writeFile(seeded, "index.html", "first"), "index.html");
    const editedAgain = writeFile(staged, "index.html", "second");

    expect(getStatus(editedAgain).entries).toEqual([
      { path: "index.html", staged: true, modified: true, untracked: false },
    ]);
  });

  it("reports a new file as untracked, then staged after git add semantics", () => {
    const seeded = seedPulseRepository();
    const written = writeFile(seeded, "notes.txt", "hi");

    expect(getStatus(written).entries).toEqual([
      { path: "notes.txt", staged: false, modified: true, untracked: true },
    ]);

    const staged = stageFile(written, "notes.txt");
    expect(getStatus(staged).entries).toEqual([
      { path: "notes.txt", staged: true, modified: false, untracked: false },
    ]);
  });

  it("reports unmerged paths separately and never as normal entries", () => {
    const seeded = seedPulseRepository();
    const withMerge = {
      ...seeded,
      merge: {
        source: "feature",
        sourceCommitId: "f000001",
        baseCommitId: "a1b2c3d",
        conflicts: ["README.md"],
      },
    };

    const status = getStatus(withMerge);
    expect(status.unmerged).toEqual(["README.md"]);
    expect(status.entries).toEqual([]);
    expect(status.clean).toBe(false);
  });

  it("is not clean while a merge is in progress even without conflicts", () => {
    const seeded = seedPulseRepository();
    const withMerge = {
      ...seeded,
      merge: {
        source: "feature",
        sourceCommitId: "f000001",
        baseCommitId: "a1b2c3d",
        conflicts: [],
      },
    };

    expect(getStatus(withMerge).clean).toBe(false);
    expect(getStatus(seeded).clean).toBe(true);
  });
});
