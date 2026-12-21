import { describe, expect, it } from "vitest";
import { stageFile, writeFile } from "../git/repository.ts";
import { seedPulseRepository } from "../git/seed.ts";
import { createEmptyEvidence, recordGitStatus, recordStagedIndexHtml } from "./mission01.ts";
import { deserializeAppState, serializeAppState } from "./persistence.ts";

describe("persistence round-trip", () => {
  it("restores profile, repository, and evidence exactly", () => {
    const seeded = seedPulseRepository();
    const edited = stageFile(writeFile(seeded, "index.html", "edited"), "index.html");
    const evidence = recordGitStatus(recordStagedIndexHtml(createEmptyEvidence()), true);

    const loaded = deserializeAppState(
      serializeAppState({ name: "Ada", color: "teal" }, edited, evidence),
    );

    expect(loaded.profile).toEqual({ name: "Ada", color: "teal" });
    expect(loaded.repository.head).toEqual(edited.head);
    expect([...loaded.repository.workingTree.entries()]).toEqual([...edited.workingTree.entries()]);
    expect([...loaded.repository.index.entries()]).toEqual([...edited.index.entries()]);
    expect([...loaded.repository.commits.keys()]).toEqual([...edited.commits.keys()]);
    expect(loaded.repository.commits.get("a1b2c3d")?.author).toBe("Maya");
    expect(loaded.evidence).toEqual(evidence);
  });

  it("restores a null profile", () => {
    const loaded = deserializeAppState(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence()),
    );
    expect(loaded.profile).toBeNull();
  });
});

describe("deserializeAppState validation", () => {
  it("rejects invalid JSON", () => {
    expect(() => deserializeAppState("{nope")).toThrow(/corrupted/);
  });

  it("rejects an unsupported version", () => {
    const json = JSON.stringify({ version: 99, profile: null, repository: {}, evidence: {} });
    expect(() => deserializeAppState(json)).toThrow(/Unsupported saved data version/);
  });

  it("rejects corrupt repository data", () => {
    const valid = JSON.parse(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence()),
    ) as { repository: { workingTree: unknown } };
    valid.repository.workingTree = [["index.html", 42]];
    expect(() => deserializeAppState(JSON.stringify(valid))).toThrow(/corrupted/);
  });
});
