import { describe, expect, it } from "vitest";
import { createCommit } from "../git/commit.ts";
import { stageFile, writeFile } from "../git/repository.ts";
import { seedPulseRepository } from "../git/seed.ts";
import {
  createEmptyEvidence,
  evaluateMission01,
  getMission01Step,
  recordGitStatus,
  recordHintUsed,
  recordStagedIndexHtml,
  TARGET_HEADING,
} from "./mission01.ts";

function editedSeed() {
  const seeded = seedPulseRepository();
  return writeFile(
    seeded,
    "index.html",
    (seeded.workingTree.get("index.html") ?? "").replace("Welcome to Pulse", TARGET_HEADING),
  );
}

describe("evaluateMission01", () => {
  it("reports the seeded repository incomplete, with only the clean check passing", () => {
    const evaluation = evaluateMission01(seedPulseRepository(), createEmptyEvidence());

    expect(evaluation.complete).toBe(false);
    expect(evaluation.playerCommit).toBeUndefined();
    expect(evaluation.checks.map((c) => [c.id, c.passed])).toEqual([
      ["heading", false],
      ["staged", false],
      ["commit", false],
      ["clean", true],
      ["status", false],
    ]);
  });

  it("completes only after edit, staged checkpoint, commit, clean tree, and git status", () => {
    let evidence = createEmptyEvidence();
    const stagedState = stageFile(editedSeed(), "index.html");
    evidence = recordStagedIndexHtml(evidence);
    const committed = createCommit(stagedState, "Update homepage heading", {
      id: "player1",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });

    const beforeStatus = evaluateMission01(committed, evidence);
    expect(beforeStatus.complete).toBe(false);
    expect(beforeStatus.checks.find((c) => c.id === "status")?.passed).toBe(false);

    evidence = recordGitStatus(evidence, true);
    const complete = evaluateMission01(committed, evidence);
    expect(complete.complete).toBe(true);
    expect(complete.playerCommit?.id).toBe("player1");
    expect(complete.assistanceUsed).toBe(true);
  });

  it("does not complete when the committed heading is wrong", () => {
    let evidence = recordStagedIndexHtml(createEmptyEvidence());
    const seeded = seedPulseRepository();
    const wrong = stageFile(
      writeFile(seeded, "index.html", "<h1>Something else</h1>"),
      "index.html",
    );
    const committed = createCommit(wrong, "Update homepage heading", {
      id: "player1",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });
    evidence = recordGitStatus(evidence, false);

    const evaluation = evaluateMission01(committed, evidence);
    expect(evaluation.complete).toBe(false);
    expect(evaluation.headingCommitted).toBe(false);
    expect(evaluation.playerCommit?.id).toBe("player1");
  });

  it("does not count a commit made without the staged checkpoint as staged", () => {
    const stagedState = stageFile(editedSeed(), "index.html");
    const committed = createCommit(stagedState, "Update homepage heading", {
      id: "player1",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });
    const evidence = recordGitStatus(createEmptyEvidence(), false);

    const evaluation = evaluateMission01(committed, evidence);
    expect(evaluation.checks.find((c) => c.id === "staged")?.passed).toBe(false);
    expect(evaluation.complete).toBe(false);
  });
});

describe("getMission01Step", () => {
  it("walks edit → stage → commit → verify → done", () => {
    const empty = createEmptyEvidence();
    expect(getMission01Step(seedPulseRepository(), empty)).toBe("edit");

    const edited = editedSeed();
    expect(getMission01Step(edited, empty)).toBe("stage");

    const staged = stageFile(edited, "index.html");
    expect(getMission01Step(staged, recordStagedIndexHtml(empty))).toBe("commit");

    const committed = createCommit(staged, "Update homepage heading", {
      id: "player1",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });
    const stagedEvidence = recordStagedIndexHtml(empty);
    expect(getMission01Step(committed, stagedEvidence)).toBe("verify");
    expect(getMission01Step(committed, recordGitStatus(stagedEvidence, false))).toBe("done");
  });
});

describe("assistance tracking", () => {
  it("flags hint use and guided-chip status as assistance, typing as independent", () => {
    const viaChip = recordGitStatus(createEmptyEvidence(), true);
    expect(evaluateMission01(seedPulseRepository(), viaChip).assistanceUsed).toBe(true);

    const typed = recordGitStatus(createEmptyEvidence(), false);
    expect(evaluateMission01(seedPulseRepository(), typed).assistanceUsed).toBe(false);

    const hinted = recordHintUsed(typed);
    expect(evaluateMission01(seedPulseRepository(), hinted).assistanceUsed).toBe(true);
  });
});
