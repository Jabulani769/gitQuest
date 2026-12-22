import { describe, expect, it } from "vitest";
import { executeGitCommand } from "../git/commands.ts";
import { findMergeBase } from "../git/merge.ts";
import { getHeadCommit, writeFile } from "../git/repository.ts";
import { SEED_COMMIT_ID } from "../git/seed.ts";
import { getStatus } from "../git/status.ts";
import { ADVANCED_CHALLENGE_IDS, ADVANCED_SANDBOX_SKILL_RULES } from "./advancedChallenges.ts";
import {
  createSandboxSession,
  evaluateSandboxChallenge,
  getSandboxChallenge,
  type SandboxSession,
  sandboxSkillEvidence,
  seedSandboxRepository,
} from "./sandbox.ts";

const COMMIT_OPTIONS = {
  commitId: "player1",
  author: "Ada",
  timestamp: "2026-01-02T10:00:00.000Z",
};

/** Session plus the last command's terminal output, for command-level assertions. */
type Session = SandboxSession & { readonly output: string; readonly ok: boolean };

function start(challengeId: string): Session {
  return { ...createSandboxSession({ challengeId }), output: "", ok: true };
}

function run(session: Session, command: string, options = COMMIT_OPTIONS): Session {
  const result = executeGitCommand(session.repository, command, options);
  return { ...session, repository: result.state, output: result.output, ok: result.ok };
}

function edit(session: Session, path: string, contents: string): Session {
  return { ...session, repository: writeFile(session.repository, path, contents) };
}

function checkResults(session: SandboxSession): Array<[string, boolean]> {
  return (evaluateSandboxChallenge(session)?.checks ?? []).map((check) => [check.id, check.passed]);
}

describe("advanced sandbox wiring", () => {
  it("registers every advanced challenge with three hint layers", () => {
    for (const id of ADVANCED_CHALLENGE_IDS) {
      const challenge = getSandboxChallenge(id);
      expect(challenge, id).toBeDefined();
      expect(challenge?.hints, id).toHaveLength(3);
    }
    expect(getSandboxChallenge("g01-what-changed")?.title).toBe("What changed?");
  });

  it("seeds a challenge from its own deterministic scenario", () => {
    const first = seedSandboxRepository("g01-what-changed");
    const second = seedSandboxRepository("g01-what-changed");
    expect(first).toEqual(second);
  });

  it("maps every challenge's evidence rules to real checks", () => {
    for (const id of ADVANCED_CHALLENGE_IDS) {
      const rules = ADVANCED_SANDBOX_SKILL_RULES[id] ?? [];
      expect(rules.length, id).toBeGreaterThan(0);
      const checkIds = new Set(
        (evaluateSandboxChallenge(start(id))?.checks ?? []).map((check) => check.id),
      );
      for (const rule of rules) {
        expect(checkIds.has(rule.checkId), `${id}:${rule.checkId}`).toBe(true);
      }
    }
  });
});

describe("G01 What changed?", () => {
  it("is incomplete on the seeded staged/unstaged mix", () => {
    const session = start("g01-what-changed");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);
    expect(checkResults(session)).toEqual([
      ["commit", false],
      ["staged-only", false],
      ["unstaged-kept", false],
    ]);
  });

  it("shows staged changes in --staged and unstaged edits in plain diff", () => {
    const session = start("g01-what-changed");

    const staged = run(session, "git diff --staged");
    expect(staged.output).toContain("a/index.html");
    expect(staged.output).not.toContain("a/style.css");

    const unstaged = run(session, "git diff");
    expect(unstaged.output).toContain("a/style.css");
    expect(unstaged.output).not.toContain("a/index.html");
  });

  it("completes when the player commits only the staged change", () => {
    let session = start("g01-what-changed");
    const unstagedStyle = session.repository.workingTree.get("style.css");

    session = run(session, 'git commit -m "Update homepage heading"');

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(checkResults(session)).toEqual([
      ["commit", true],
      ["staged-only", true],
      ["unstaged-kept", true],
    ]);
    expect(getHeadCommit(session.repository)?.snapshot.get("style.css")).not.toBe(unstagedStyle);
    expect(session.repository.workingTree.get("style.css")).toBe(unstagedStyle);
    expect(getStatus(session.repository).clean).toBe(false);
  });

  it("does not complete when the unstaged edit is folded into the commit", () => {
    let session = start("g01-what-changed");
    session = run(session, "git add style.css");
    session = run(session, 'git commit -m "Update homepage heading"');

    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);
    expect(checkResults(session)).toContainEqual(["unstaged-kept", false]);
  });

  it("reports skill evidence for the demonstrated checks", () => {
    let session = start("g01-what-changed");
    session = run(session, 'git commit -m "Update homepage heading"');

    expect(
      sandboxSkillEvidence(session)
        .map((entry) => entry.id)
        .sort(),
    ).toEqual([
      "sandbox:g01-what-changed:committing:application",
      "sandbox:g01-what-changed:diff-reading:understanding",
      "sandbox:g01-what-changed:staging:understanding",
    ]);
  });
});

describe("G02 The project timeline", () => {
  it("is incomplete until audit points at the pricing commit", () => {
    const session = start("g02-project-timeline");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);
    expect(checkResults(session)).toEqual([
      ["branch", false],
      ["at-commit", false],
      ["main-unmoved", true],
    ]);
  });

  it("finds the commit by its message in git log", () => {
    const session = start("g02-project-timeline");

    const log = run(session, "git log --oneline");
    expect(log.output).toContain("Add pricing page");
    expect(log.output).toContain("Write release notes");
  });

  it("completes after branching at the commit found in the log", () => {
    let session = start("g02-project-timeline");
    const pricing = [...session.repository.commits.values()].find(
      (commit) => commit.message === "Add pricing page",
    );

    session = run(session, `git branch audit ${pricing?.id}`);

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("does not complete when audit points at the wrong commit", () => {
    let session = start("g02-project-timeline");
    session = run(session, `git branch audit ${SEED_COMMIT_ID}`);

    expect(checkResults(session)).toContainEqual(["at-commit", false]);
  });
});

describe("G03 A better snapshot", () => {
  it("is incomplete while both edits are unstaged", () => {
    const session = start("g03-better-snapshot");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);
    expect(checkResults(session)).toEqual([
      ["readme-committed", false],
      ["css-not-committed", false],
      ["css-kept", true],
      ["message", false],
    ]);
  });

  it("completes when only README.md is committed with a meaningful message", () => {
    let session = start("g03-better-snapshot");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Document keyboard shortcuts"');

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("fails when both modified files are staged", () => {
    let session = start("g03-better-snapshot");
    session = run(session, "git add .");
    session = run(session, 'git commit -m "Document keyboard shortcuts"');

    expect(checkResults(session)).toContainEqual(["css-not-committed", false]);
  });

  it("fails when the message is generic", () => {
    let session = start("g03-better-snapshot");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "update"');

    expect(checkResults(session)).toContainEqual(["message", false]);
  });
});

describe("G04 Don't touch production", () => {
  it("is incomplete on the clean seed", () => {
    expect(checkResults(start("g04-dont-touch-production"))).toEqual([
      ["experiment", false],
      ["branch-commit", false],
      ["main-unmoved", true],
      ["back", false],
    ]);
  });

  it("completes after committing on experiment and switching back", () => {
    let session = start("g04-dont-touch-production");
    const originalMain = session.repository.branches.get("main");

    session = run(session, "git switch -c experiment");
    session = edit(session, "README.md", "# Experiment\n");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Try a change"');
    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);

    session = run(session, "git switch main");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(session.repository.branches.get("main")).toBe(originalMain);
  });

  it("fails when production is committed to directly", () => {
    let session = start("g04-dont-touch-production");
    session = edit(session, "README.md", "# Production edit\n");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Ship directly"');

    expect(checkResults(session)).toContainEqual(["main-unmoved", false]);
  });
});

describe("G05 Two versions, one product", () => {
  it("starts incomplete with both branches present", () => {
    const session = start("g05-two-versions");

    expect(checkResults(session)).toEqual([
      ["base-branch", false],
      ["at-split", false],
      ["main-unmoved", true],
    ]);
  });

  it("shows a different history on each branch", () => {
    let session = start("g05-two-versions");

    session = run(session, "git log --oneline");
    expect(session.output).toContain("Add dashboard");
    expect(session.output).not.toContain("Add search filters");

    session = run(session, "git switch feature");
    session = run(session, "git log --oneline");
    expect(session.output).toContain("Add search filters");
    expect(session.output).not.toContain("Add dashboard");
  });

  it("completes when base points at the merge base", () => {
    let session = start("g05-two-versions");
    const mainTip = session.repository.branches.get("main") ?? "";
    const featureTip = session.repository.branches.get("feature") ?? "";
    const split = findMergeBase(session.repository, mainTip, featureTip);

    session = run(session, `git branch base ${split}`);

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("does not complete when base points elsewhere", () => {
    let session = start("g05-two-versions");
    const mainTip = session.repository.branches.get("main") ?? "";
    session = run(session, `git branch base ${mainTip}`);

    expect(checkResults(session)).toContainEqual(["at-split", false]);
  });
});

describe("G06 Bring it together", () => {
  it("starts incomplete", () => {
    expect(checkResults(start("g06-bring-it-together"))).toEqual([
      ["main-moved", false],
      ["fast-forward", false],
      ["clean", true],
    ]);
  });

  it("fast-forwards main to feature's tip", () => {
    let session = start("g06-bring-it-together");
    const featureTip = session.repository.branches.get("feature");

    session = run(session, "git merge feature");

    expect(session.output).toBe("Fast-forward");
    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(session.repository.branches.get("main")).toBe(featureTip);
    expect(getHeadCommit(session.repository)?.parents).toHaveLength(1);
  });

  it("fails the fast-forward check when main has its own commit", () => {
    let session = start("g06-bring-it-together");
    session = edit(session, "style.css", "body { margin: 0; }\n");
    session = run(session, "git add style.css");
    session = run(session, 'git commit -m "Main tweak"');

    session = run(session, "git merge feature", { ...COMMIT_OPTIONS, commitId: "merge1" });

    expect(checkResults(session)).toContainEqual(["fast-forward", false]);
    expect(getHeadCommit(session.repository)?.parents).toHaveLength(2);
  });
});

describe("G07 A real merge", () => {
  it("starts incomplete", () => {
    expect(checkResults(start("g07-real-merge"))).toEqual([
      ["two-parents", false],
      ["both-changes", false],
      ["merge-message", false],
      ["clean", true],
    ]);
  });

  it("completes after a three-way merge", () => {
    let session = start("g07-real-merge");

    session = run(session, "git merge feature", { ...COMMIT_OPTIONS, commitId: "merge7" });

    expect(session.output).toContain("Merge made by");
    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(getHeadCommit(session.repository)?.parents).toHaveLength(2);
  });

  it("shows both branch histories in the log", () => {
    let session = start("g07-real-merge");
    session = run(session, "git merge feature", { ...COMMIT_OPTIONS, commitId: "merge7" });

    session = run(session, "git log --oneline");

    expect(session.output).toContain("Merge branch 'feature'");
    expect(session.output).toContain("Add navigation");
    expect(session.output).toContain("Update hero copy");
  });
});

describe("G08 Same line, different ideas", () => {
  it("starts clean and incomplete", () => {
    expect(checkResults(start("g08-same-line"))).toEqual([
      ["merged", false],
      ["no-markers", true],
      ["both-ideas", false],
      ["clean", true],
    ]);
  });

  it("stops the merge and writes markers into the file", () => {
    let session = start("g08-same-line");

    session = run(session, "git merge feature");

    expect(session.repository.merge?.conflicts).toEqual(["README.md"]);
    const readme = session.repository.workingTree.get("README.md") ?? "";
    expect(readme).toContain("<<<<<<< HEAD");
    expect(readme).toContain(">>>>>>> feature");
  });

  it("refuses to commit while the conflict is unresolved", () => {
    let session = start("g08-same-line");
    session = run(session, "git merge feature");
    session = run(session, 'git commit -m "Merge"');

    expect(session.ok).toBe(false);
    expect(session.output).toMatch(/unresolved conflicts/);
  });

  it("completes when both ideas are kept and the merge committed", () => {
    let session = start("g08-same-line");
    session = run(session, "git merge feature");
    session = edit(
      session,
      "README.md",
      "# Pulse\n\nMain: light mode default.\nFeature: dark mode.\n",
    );
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Keep both ideas"', {
      ...COMMIT_OPTIONS,
      commitId: "merge8",
    });

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("fails when only one side is kept", () => {
    let session = start("g08-same-line");
    session = run(session, "git merge feature");
    session = edit(session, "README.md", "# Pulse\n\nFeature: dark mode.\n");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Pick feature"', {
      ...COMMIT_OPTIONS,
      commitId: "merge8",
    });

    expect(checkResults(session)).toContainEqual(["both-ideas", false]);
  });
});

describe("G09 Abort and retry", () => {
  it("starts mid-merge with conflicts", () => {
    const session = start("g09-abort-and-retry");

    expect(session.repository.merge?.conflicts).toEqual(["README.md"]);
    expect(checkResults(session)).toEqual([
      ["no-merge", false],
      ["main-restored", false],
      ["clean", false],
    ]);
  });

  it("completes after git merge --abort restores main", () => {
    let session = start("g09-abort-and-retry");
    const mainTip = session.repository.branches.get("main") ?? "";
    const mainReadme = session.repository.commits.get(mainTip)?.snapshot.get("README.md");

    session = run(session, "git merge --abort");

    expect(session.output).toBe("Merge aborted.");
    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(session.repository.merge).toBeNull();
    expect(session.repository.workingTree.get("README.md")).toBe(mainReadme);
  });

  it("does not complete when the conflicted merge is committed instead", () => {
    let session = start("g09-abort-and-retry");
    session = edit(session, "README.md", "# Pulse\n\nMerged wording.\n");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Keep the merge"', {
      ...COMMIT_OPTIONS,
      commitId: "merge9",
    });

    expect(checkResults(session)).toContainEqual(["no-merge", true]);
    expect(checkResults(session)).toContainEqual(["main-restored", false]);
  });
});

describe("G10 Parallel edits", () => {
  it("starts incomplete", () => {
    expect(checkResults(start("g10-parallel-edits"))).toEqual([
      ["merged", false],
      ["main-edit", true],
      ["feature-edit", false],
      ["no-conflict", true],
      ["clean", true],
    ]);
  });

  it("merges non-overlapping edits without a conflict", () => {
    let session = start("g10-parallel-edits");

    session = run(session, "git merge feature", { ...COMMIT_OPTIONS, commitId: "merge10" });

    expect(session.ok).toBe(true);
    expect(session.repository.merge).toBeNull();
    expect(session.output).toContain("Merge made by");
    const readme = session.repository.workingTree.get("README.md") ?? "";
    expect(readme).toContain("main overview");
    expect(readme).toContain("feature tips");
    expect(readme).not.toContain("<<<<<<<");
    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("conflicts when both sides edit the same hunk", () => {
    let session = start("g10-parallel-edits");
    session = edit(
      session,
      "README.md",
      "# Pulse\n\nIntro paragraph: main overview.\n\nMiddle section.\n\nFooter notes: main tweak.\n",
    );
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Tweak footer"');

    session = run(session, "git merge feature");

    expect(session.repository.merge?.conflicts).toEqual(["README.md"]);
  });
});

describe("G11 The wrong message", () => {
  it("starts incomplete with the bad message", () => {
    expect(checkResults(start("g11-wrong-message"))).toEqual([
      ["message-changed", false],
      ["change-kept", true],
      ["no-new-commit", true],
    ]);
  });

  it("completes after amending the message", () => {
    let session = start("g11-wrong-message");

    session = run(session, 'git commit --amend -m "Validate profile names"', {
      ...COMMIT_OPTIONS,
      commitId: "amend11",
    });

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(getHeadCommit(session.repository)?.message).toBe("Validate profile names");
  });

  it("fails when a new commit is stacked instead", () => {
    let session = start("g11-wrong-message");
    session = edit(session, "README.md", "# More\n");
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Add README section"');

    expect(checkResults(session)).toContainEqual(["no-new-commit", false]);
  });

  it("fails when the replacement message is still generic", () => {
    let session = start("g11-wrong-message");
    session = run(session, 'git commit --amend -m "update"', {
      ...COMMIT_OPTIONS,
      commitId: "amend11",
    });

    expect(checkResults(session)).toContainEqual(["message-changed", false]);
  });
});

describe("G12 Unstage without losing work", () => {
  it("starts with README staged and a further edit", () => {
    expect(checkResults(start("g12-unstage-safely"))).toEqual([
      ["readme-unstaged", false],
      ["readme-kept", true],
      ["style-still-staged", true],
    ]);
  });

  it("completes with git restore --staged", () => {
    let session = start("g12-unstage-safely");

    session = run(session, "git restore --staged README.md");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("completes with the equivalent git reset -- <path>", () => {
    let session = start("g12-unstage-safely");

    session = run(session, "git reset -- README.md");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("fails if the working-tree edit is discarded", () => {
    let session = start("g12-unstage-safely");

    session = run(session, "git restore README.md");

    expect(checkResults(session)).toContainEqual(["readme-kept", false]);
  });

  it("fails if everything is unstaged", () => {
    let session = start("g12-unstage-safely");

    session = run(session, "git reset");

    expect(checkResults(session)).toContainEqual(["style-still-staged", false]);
  });
});

describe("G13 Discard a bad edit", () => {
  it("starts with both edits unstaged", () => {
    expect(checkResults(start("g13-discard-bad-edit"))).toEqual([
      ["index-restored", false],
      ["style-kept", true],
      ["nothing-staged", true],
      ["head-unmoved", true],
    ]);
  });

  it("completes by restoring just index.html", () => {
    let session = start("g13-discard-bad-edit");

    session = run(session, "git restore index.html");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("also completes with --source=HEAD", () => {
    let session = start("g13-discard-bad-edit");

    session = run(session, "git restore --source=HEAD index.html");

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("fails when everything is discarded", () => {
    let session = start("g13-discard-bad-edit");

    session = run(session, "git restore .");

    expect(checkResults(session)).toContainEqual(["style-kept", false]);
  });

  it("does not discard the working tree via --staged", () => {
    let session = start("g13-discard-bad-edit");

    session = run(session, "git restore --staged index.html");

    expect(checkResults(session)).toContainEqual(["index-restored", false]);
  });
});

describe("G14 Undo a shared commit safely", () => {
  it("starts incomplete", () => {
    expect(checkResults(start("g14-revert-shared"))).toEqual([
      ["content-restored", false],
      ["history-kept", true],
      ["revert-commit", false],
      ["later-kept", true],
      ["clean", true],
    ]);
  });

  it("completes after reverting the bad commit", () => {
    let session = start("g14-revert-shared");
    const bad = [...session.repository.commits.values()].find(
      (commit) => commit.message === "Speed up dashboard",
    );

    session = run(session, `git revert ${bad?.id}`, { ...COMMIT_OPTIONS, commitId: "rev14" });

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
    expect(getHeadCommit(session.repository)?.message).toBe('Revert "Speed up dashboard"');
    expect(session.repository.commits.has(bad?.id ?? "")).toBe(true);
  });

  it("fails when a different commit is reverted", () => {
    let session = start("g14-revert-shared");
    const docs = [...session.repository.commits.values()].find(
      (commit) => commit.message === "Document dashboard",
    );

    session = run(session, `git revert ${docs?.id}`, { ...COMMIT_OPTIONS, commitId: "rev14" });

    expect(checkResults(session)).toContainEqual(["content-restored", false]);
  });
});

describe("G15 Where did it go?", () => {
  it("starts incomplete with the branch gone", () => {
    const session = start("g15-where-did-it-go");

    expect(session.repository.branches.has("feature")).toBe(false);
    expect(checkResults(session)).toEqual([
      ["recovered", false],
      ["at-lost", false],
      ["commit-intact", false],
      ["main-unmoved", true],
    ]);
  });

  it("finds the lost commit in the reflog", () => {
    const session = start("g15-where-did-it-go");
    const lost = [...session.repository.commits.values()].find(
      (commit) => commit.message === "Add search filters",
    );

    const reflog = run(session, "git reflog");

    expect(reflog.output).toContain(lost?.id);
    expect(reflog.output).toContain("Add search filters");
  });

  it("completes after recreating the branch at the lost commit", () => {
    let session = start("g15-where-did-it-go");
    const lost = [...session.repository.commits.values()].find(
      (commit) => commit.message === "Add search filters",
    );

    session = run(session, `git branch recovered ${lost?.id}`);

    expect(evaluateSandboxChallenge(session)?.complete).toBe(true);
  });

  it("fails when recovered points at the wrong commit", () => {
    let session = start("g15-where-did-it-go");

    session = run(session, `git branch recovered ${SEED_COMMIT_ID}`);

    expect(checkResults(session)).toContainEqual(["at-lost", false]);
  });
});
