import { describe, expect, it } from "vitest";
import { getHeadSnapshot } from "./repository.ts";
import {
  PLACEHOLDER_HEADING,
  SEED_COMMIT_ID,
  SEED_COMMIT_MESSAGE,
  seedPulseRepository,
} from "./seed.ts";
import { getStatus } from "./status.ts";

describe("seedPulseRepository", () => {
  it("creates the flat Pulse tree from docs/05 with one initial commit on main", () => {
    const repo = seedPulseRepository();

    expect([...repo.workingTree.keys()]).toEqual([
      "index.html",
      "style.css",
      "app.js",
      "README.md",
    ]);
    expect(repo.head).toEqual({ type: "branch", name: "main" });
    expect(repo.branches.get("main")).toBe(SEED_COMMIT_ID);
    expect(repo.commits.get(SEED_COMMIT_ID)?.message).toBe(SEED_COMMIT_MESSAGE);
    expect(repo.workingTree.get("index.html")).toContain(`<h1>${PLACEHOLDER_HEADING}</h1>`);
  });

  it("seeds index and working tree from the initial snapshot, clean", () => {
    const repo = seedPulseRepository();
    const snapshot = getHeadSnapshot(repo);

    expect([...repo.index.entries()]).toEqual([...snapshot.entries()]);
    expect([...repo.workingTree.entries()]).toEqual([...snapshot.entries()]);
    expect(getStatus(repo).clean).toBe(true);
  });

  it("is deterministic and accepts injected commit metadata", () => {
    const a = seedPulseRepository();
    const b = seedPulseRepository();
    expect([...a.commits.values()].map((c) => ({ ...c, snapshot: [...c.snapshot] }))).toEqual(
      [...b.commits.values()].map((c) => ({ ...c, snapshot: [...c.snapshot] })),
    );

    const custom = seedPulseRepository({
      id: "seed9",
      author: "Sam",
      timestamp: "2026-02-01T00:00:00.000Z",
    });
    expect(custom.branches.get("main")).toBe("seed9");
    expect(custom.commits.get("seed9")?.author).toBe("Sam");
  });
});
