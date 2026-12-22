import { describe, expect, it } from "vitest";
import { createCommit } from "../git/commit.ts";
import { stageFile, writeFile } from "../git/repository.ts";
import { seedPulseRepository } from "../git/seed.ts";
import { getCareerBadges, getCareerStats, getRecentActivity } from "./career.ts";
import {
  createEmptyEvidence,
  recordGitStatus,
  recordOpenedIndexHtml,
  recordStagedIndexHtml,
  TARGET_HEADING,
} from "./mission01.ts";

function editedRepo() {
  const seeded = seedPulseRepository();
  return writeFile(
    seeded,
    "index.html",
    (seeded.workingTree.get("index.html") ?? "").replace("Welcome to Pulse", TARGET_HEADING),
  );
}

function completedRepo() {
  const staged = stageFile(editedRepo(), "index.html");
  return createCommit(staged, "Update homepage heading", {
    id: "abc1234def",
    author: "Ada",
    timestamp: "2026-01-02T10:00:00.000Z",
  });
}

describe("career stats", () => {
  it("starts at level 1 with no XP and one earned badge", () => {
    const stats = getCareerStats(seedPulseRepository(), createEmptyEvidence());

    expect(stats).toMatchObject({
      level: 1,
      xp: 0,
      xpIntoLevel: 0,
      xpForNextLevel: 100,
      dayStreak: 1,
      commits: 0,
      missionsCompleted: 0,
      missionsTotal: 29,
      badgesEarned: 1,
      badgesTotal: 10,
      commitSkill: 0,
      branchSkill: 0,
      mergeSkill: 0,
    });
  });

  it("awards 25 XP per passed Mission 01 progress check", () => {
    const stats = getCareerStats(editedRepo(), createEmptyEvidence());

    // Only the heading check passes after the edit (a clean tree earns no XP).
    expect(stats.xp).toBe(25);
    expect(stats.level).toBe(1);
  });

  it("reaches level 2 and full commit skill once Mission 01 is complete", () => {
    const evidence = recordGitStatus(recordStagedIndexHtml(createEmptyEvidence()), false);
    const stats = getCareerStats(completedRepo(), evidence);

    expect(stats.xp).toBe(100);
    expect(stats.level).toBe(2);
    expect(stats.xpIntoLevel).toBe(0);
    expect(stats.commits).toBe(1);
    expect(stats.badgesEarned).toBe(2);
    expect(stats.commitSkill).toBe(100);
  });

  it("marks the first-commit badge earned only after completion", () => {
    const before = getCareerBadges(seedPulseRepository(), createEmptyEvidence());
    expect(before.find((badge) => badge.id === "first-commit")?.status).toBe("in-progress");
    expect(before.filter((badge) => badge.status === "locked")).toHaveLength(8);

    const evidence = recordGitStatus(recordStagedIndexHtml(createEmptyEvidence()), false);
    const after = getCareerBadges(completedRepo(), evidence);
    expect(after.find((badge) => badge.id === "first-commit")?.status).toBe("earned");
  });

  it("allocates badges, XP and skills from completed sandbox missions", () => {
    const completed = ["first-commit", "branch-and-commit", "merge-branch"];
    const evidence = recordGitStatus(recordStagedIndexHtml(createEmptyEvidence()), false);
    const stats = getCareerStats(completedRepo(), evidence, completed);
    const badges = getCareerBadges(completedRepo(), evidence, completed);

    // Mission 01 XP is unchanged; the two practice missions add 10 each.
    expect(stats.xp).toBe(120);
    expect(stats.level).toBe(2);
    expect(stats.missionsCompleted).toBe(3);
    expect(stats.badgesEarned).toBe(4);
    expect(badges.find((badge) => badge.id === "branch-out")?.status).toBe("earned");
    expect(badges.find((badge) => badge.id === "merge-master")?.status).toBe("earned");
    expect(stats.branchSkill).toBe(20);
    expect(stats.mergeSkill).toBe(17);
  });

  it("keeps challenge badges locked until Mission 01 is complete", () => {
    const badges = getCareerBadges(seedPulseRepository(), createEmptyEvidence(), []);
    expect(badges.find((badge) => badge.id === "branch-out")?.status).toBe("locked");

    const evidence = recordGitStatus(recordStagedIndexHtml(createEmptyEvidence()), false);
    const after = getCareerBadges(completedRepo(), evidence, []);
    expect(after.find((badge) => badge.id === "branch-out")?.status).toBe("in-progress");
  });

  it("builds the activity timeline from real events", () => {
    const empty = getRecentActivity(seedPulseRepository(), createEmptyEvidence());
    expect(empty.map((item) => item.title)).toEqual([
      "Mission 01 available",
      "Joined Northstar Labs",
    ]);

    const opened = recordOpenedIndexHtml(createEmptyEvidence());
    const titles = getRecentActivity(seedPulseRepository(), opened).map((item) => item.title);
    expect(titles).toContain("Opened Pulse");
    expect(titles).toContain("Started Mission 01");
  });

  it("lists player commits after the seeded one", () => {
    const activity = getRecentActivity(
      completedRepo(),
      recordStagedIndexHtml(createEmptyEvidence()),
    );

    expect(activity[0]?.title).toBe("Started Mission 01");
    expect(activity[1]?.title).toBe("Committed: Update homepage heading");
    expect(activity[1]?.detail).toBe("abc1234 · on main");
  });

  it("adds completed sandbox missions to the activity timeline", () => {
    const activity = getRecentActivity(seedPulseRepository(), createEmptyEvidence(), [
      "branch-and-commit",
      "resolve-conflict",
    ]);

    expect(activity.map((item) => item.title)).toContain("Completed: Resolve a conflict");
    expect(activity.map((item) => item.title)).toContain("Completed: Work on a branch");
  });
});
