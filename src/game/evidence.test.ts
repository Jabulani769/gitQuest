import { describe, expect, it } from "vitest";
import { executeGitCommand } from "../git/commands.ts";
import { createCommit } from "../git/commit.ts";
import { stageFile, writeFile } from "../git/repository.ts";
import { seedPulseRepository } from "../git/seed.ts";
import {
  addEvidence,
  collectSkillEvidence,
  createEvidenceLog,
  type EvidenceRule,
  hasEvidence,
  makeSkillEvidence,
  summarizeSkills,
} from "./evidence.ts";
import {
  createEmptyEvidence,
  mission01SkillEvidence,
  recordGitStatus,
  recordStagedIndexHtml,
  TARGET_HEADING,
} from "./mission01.ts";
import { createSandboxSession, sandboxSkillEvidence } from "./sandbox.ts";

describe("EvidenceLog", () => {
  const committing = makeSkillEvidence({
    skill: "committing",
    dimension: "application",
    source: "mission-01",
    detail: "Created a commit",
  });
  const merging = makeSkillEvidence({
    skill: "merging",
    dimension: "application",
    source: "sandbox:merge-branch",
    detail: "Merged a branch",
  });

  it("starts empty", () => {
    expect(createEvidenceLog().entries).toEqual([]);
  });

  it("deduplicates by id and keeps a deterministic sorted order", () => {
    const oneWay = addEvidence(addEvidence(createEvidenceLog(), [committing]), [
      merging,
      committing,
    ]);
    const otherWay = addEvidence(addEvidence(createEvidenceLog(), [merging]), [committing]);

    expect(oneWay.entries).toEqual(otherWay.entries);
    expect(oneWay.entries.map((entry) => entry.id)).toEqual([
      "mission-01:committing:application",
      "sandbox:merge-branch:merging:application",
    ]);
  });

  it("answers whether a skill was shown in a dimension", () => {
    const log = addEvidence(createEvidenceLog(), [committing]);

    expect(hasEvidence(log, "committing", "application")).toBe(true);
    expect(hasEvidence(log, "committing", "transfer")).toBe(false);
    expect(hasEvidence(log, "merging", "application")).toBe(false);
  });

  it("summarizes the dimensions demonstrated per skill", () => {
    const transfer = makeSkillEvidence({
      skill: "merging",
      dimension: "transfer",
      source: "sandbox:resolve-conflict",
      detail: "Resolved a conflict",
    });
    const summary = summarizeSkills(addEvidence(createEvidenceLog(), [merging, transfer]));

    expect(summary).toEqual([
      { skill: "merging", understanding: false, application: true, transfer: true },
    ]);
  });
});

describe("collectSkillEvidence", () => {
  const rules: readonly EvidenceRule[] = [
    { checkId: "commit", skill: "committing", dimension: "application", detail: "Commit made" },
    { checkId: "status", skill: "status", dimension: "understanding", detail: "Status read" },
  ];

  it("collects evidence only for checks that passed", () => {
    const entries = collectSkillEvidence(
      "demo",
      {
        complete: false,
        checks: [
          { id: "commit", passed: true },
          { id: "status", passed: false },
        ],
      },
      rules,
    );

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: "demo:committing:application",
      source: "demo",
      skill: "committing",
      dimension: "application",
    });
  });

  it("ignores rules whose check is absent from the evaluation", () => {
    const entries = collectSkillEvidence(
      "demo",
      { complete: true, checks: [{ id: "other", passed: true }] },
      rules,
    );

    expect(entries).toEqual([]);
  });
});

describe("mission01SkillEvidence", () => {
  function completed() {
    const seeded = seedPulseRepository();
    const staged = stageFile(
      writeFile(
        seeded,
        "index.html",
        (seeded.workingTree.get("index.html") ?? "").replace("Welcome to Pulse", TARGET_HEADING),
      ),
      "index.html",
    );
    const evidence = recordStagedIndexHtml(createEmptyEvidence());
    const committed = createCommit(staged, "Update homepage heading", {
      id: "player1",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });
    return { committed, evidence };
  }

  it("maps a completed mission to understanding and application evidence", () => {
    const { committed, evidence } = completed();
    const entries = mission01SkillEvidence(committed, recordGitStatus(evidence, true));

    expect(entries.map((entry) => `${entry.skill}:${entry.dimension}`)).toEqual([
      "working-tree:application",
      "staging:application",
      "committing:application",
      "status:understanding",
    ]);
  });

  it("adds transfer evidence when status was typed instead of using the guided chip", () => {
    const { committed, evidence } = completed();
    const entries = mission01SkillEvidence(committed, recordGitStatus(evidence, false));

    expect(entries.map((entry) => `${entry.skill}:${entry.dimension}`)).toContain(
      "terminal:transfer",
    );
  });
});

describe("sandboxSkillEvidence", () => {
  it("records merging application after a successful sandbox merge", () => {
    const session = createSandboxSession({ challengeId: "merge-branch" });
    const merged = executeGitCommand(session.repository, "git merge feature", {
      commitId: "merge-sandbox",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });

    const entries = sandboxSkillEvidence({ ...session, repository: merged.state });
    expect(entries.map((entry) => `${entry.skill}:${entry.dimension}`)).toContain(
      "merging:application",
    );
  });

  it("returns nothing without an active challenge", () => {
    expect(sandboxSkillEvidence(createSandboxSession())).toEqual([]);
  });
});
