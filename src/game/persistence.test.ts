import { describe, expect, it } from "vitest";
import { stageFile, writeFile } from "../git/repository.ts";
import { seedPulseRepository } from "../git/seed.ts";
import { addEvidence, createEvidenceLog, makeSkillEvidence } from "./evidence.ts";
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

  it("restores an in-progress merge state", () => {
    const withMerge = {
      ...seedPulseRepository(),
      merge: {
        source: "feature",
        sourceCommitId: "f000001",
        baseCommitId: "a1b2c3d",
        conflicts: ["README.md"],
      },
    };

    const loaded = deserializeAppState(serializeAppState(null, withMerge, createEmptyEvidence()));
    expect(loaded.repository.merge).toEqual(withMerge.merge);
  });

  it("defaults merge to null for saves written before merge support", () => {
    const json = JSON.parse(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence()),
    ) as { repository: { merge?: unknown } };
    delete json.repository.merge;

    expect(deserializeAppState(JSON.stringify(json)).repository.merge).toBeNull();
  });

  it("restores skill evidence", () => {
    const log = addEvidence(createEvidenceLog(), [
      makeSkillEvidence({
        skill: "merging",
        dimension: "application",
        source: "sandbox:merge-branch",
        detail: "Merged a branch in the sandbox",
      }),
    ]);

    const loaded = deserializeAppState(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence(), log),
    );
    expect(loaded.skillEvidence).toEqual(log);
  });

  it("restores sandbox challenge completions", () => {
    const loaded = deserializeAppState(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence(), createEvidenceLog(), [
        "first-commit",
        "merge-branch",
      ]),
    );
    expect(loaded.sandboxCompleted).toEqual(["first-commit", "merge-branch"]);
  });

  it("defaults sandbox completions to empty for saves written before they existed", () => {
    const json = JSON.parse(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence()),
    ) as { sandboxCompleted?: unknown };
    delete json.sandboxCompleted;

    expect(deserializeAppState(JSON.stringify(json)).sandboxCompleted).toEqual([]);
  });

  it("rejects a corrupt sandbox completion list", () => {
    const json = JSON.parse(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence()),
    ) as { sandboxCompleted: unknown };
    json.sandboxCompleted = ["first-commit", 42];

    expect(() => deserializeAppState(JSON.stringify(json))).toThrow(/corrupted/);
  });

  it("defaults skill evidence to empty for saves written before it existed", () => {
    const json = JSON.parse(
      serializeAppState(null, seedPulseRepository(), createEmptyEvidence()),
    ) as { skillEvidence?: unknown };
    delete json.skillEvidence;

    expect(deserializeAppState(JSON.stringify(json)).skillEvidence).toEqual(createEvidenceLog());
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
