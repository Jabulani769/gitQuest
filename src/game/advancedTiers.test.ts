import { describe, expect, it } from "vitest";
import { blameFile } from "../git/blame.ts";
import { executeGitCommand } from "../git/commands.ts";
import { stageFile, writeFile } from "../git/repository.ts";
import { getStatus } from "../git/status.ts";
import {
  evaluateTierEhChallenge,
  seedTierEhRepository,
  TIER_EH_CHALLENGES,
  TIER_EH_SKILL_RULES,
} from "./advancedTiers.ts";
import { createSandboxSession } from "./sandbox.ts";

function challenge(id: string) {
  const found = TIER_EH_CHALLENGES.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`challenge ${id} missing`);
  }
  return found;
}

function run(state: ReturnType<typeof seedTierEhRepository>, command: string) {
  const result = executeGitCommand(state, command);
  if (!result.ok) {
    throw new Error(`${command} failed: ${result.output}`);
  }
  return result.state;
}

function passed(checks: ReturnType<typeof evaluateTierEhChallenge>) {
  return (checks ?? []).filter((check) => check.passed).map((check) => check.id);
}

describe("tier E-H challenge metadata", () => {
  it("every advanced challenge has three layered hints and a one-sentence goal", () => {
    for (const item of TIER_EH_CHALLENGES) {
      expect(item.hints).toHaveLength(3);
      expect(item.goal.trim().split(/(?<=\.)\s+/)).toHaveLength(1);
    }
  });

  it("every tier E-H challenge is wired into the sandbox with evidence rules", () => {
    for (const item of TIER_EH_CHALLENGES) {
      const session = createSandboxSession({ challengeId: item.id });
      expect(session.challengeId).toBe(item.id);
      expect(session.repository.commits.size).toBeGreaterThan(0);
      expect(TIER_EH_SKILL_RULES[item.id]?.length ?? 0).toBeGreaterThan(0);
    }
  });
});

describe("G16 rebase-linear", () => {
  it("starts incomplete with the feature branch diverged", () => {
    const state = seedTierEhRepository("rebase-linear");
    const checks = evaluateTierEhChallenge("rebase-linear", state);

    expect(passed(checks)).not.toContain("linear");
    expect(challenge("rebase-linear").seedId).toBe("rebase-linear");
  });

  it("completes after rebasing feature onto main", () => {
    const rebased = run(seedTierEhRepository("rebase-linear"), "git rebase main");
    const checks = evaluateTierEhChallenge("rebase-linear", rebased);

    expect(passed(checks)).toEqual(["linear", "preserved", "clean"]);
    expect(getStatus(rebased).clean).toBe(true);
  });

  it("does not count a merge as a linear history", () => {
    let state = seedTierEhRepository("rebase-linear");
    state = run(state, "git merge main");
    const checks = evaluateTierEhChallenge("rebase-linear", state);
    expect(passed(checks)).not.toContain("linear");
  });

  it("returns null for an unknown challenge", () => {
    expect(evaluateTierEhChallenge("nope", seedTierEhRepository("rebase-linear"))).toBeNull();
  });
});

describe("G17 rebase-conflict", () => {
  it("starts incomplete", () => {
    const checks = evaluateTierEhChallenge(
      "rebase-conflict",
      seedTierEhRepository("rebase-conflict"),
    );
    expect(passed(checks)).not.toContain("linear");
  });

  it("completes after resolving the conflict and continuing the rebase", () => {
    const stopped = executeGitCommand(seedTierEhRepository("rebase-conflict"), "git rebase main");
    expect(stopped.ok).toBe(true);
    expect(stopped.state.rebase?.conflicts).toEqual(["README.md"]);

    let state = writeFile(stopped.state, "README.md", "# Pulse\n\nBoth notes.\n");
    state = stageFile(state, "README.md");
    const result = executeGitCommand(state, "git rebase --continue");
    expect(result.ok).toBe(true);
    expect(result.state.rebase ?? null).toBeNull();

    expect(passed(evaluateTierEhChallenge("rebase-conflict", result.state))).toEqual([
      "finished",
      "linear",
      "resolved",
      "preserved",
      "clean",
    ]);
  });

  it("stays incomplete after aborting (history restored, nothing resolved)", () => {
    const stopped = executeGitCommand(seedTierEhRepository("rebase-conflict"), "git rebase main");
    const aborted = executeGitCommand(stopped.state, "git rebase --abort");

    expect(aborted.ok).toBe(true);
    const checks = evaluateTierEhChallenge("rebase-conflict", aborted.state);
    expect(passed(checks)).toContain("finished");
    expect(passed(checks)).not.toContain("linear");
  });
});

describe("G18 strategy", () => {
  it("completes when local work is rebased and shared work is merged", () => {
    let state = seedTierEhRepository("strategy");
    state = run(state, "git rebase main"); // on feature
    state = run(state, "git switch main");
    state = run(state, "git merge shared");

    expect(passed(evaluateTierEhChallenge("strategy", state))).toEqual([
      "feature-linear",
      "shared-untouched",
      "main-merged",
      "clean",
      "strategy",
    ]);
  });

  it("does not count rebasing the already-shared branch", () => {
    let state = seedTierEhRepository("strategy");
    state = run(state, "git switch shared");
    state = run(state, "git rebase main");

    const checks = evaluateTierEhChallenge("strategy", state);
    expect(passed(checks)).not.toContain("shared-untouched");
    expect(passed(checks)).not.toContain("strategy");
  });
});

describe("G19 stash-resume", () => {
  it("completes after stashing, fixing main, then resuming and committing", () => {
    let state = seedTierEhRepository("stash");
    state = run(state, "git stash");
    state = writeFile(state, "app.js", 'console.log("Pulse loaded");\n');
    state = run(state, "git add app.js");
    state = run(state, 'git commit -m "Fix loading log"');
    state = run(state, "git stash pop");
    state = run(state, "git add README.md");
    state = run(state, 'git commit -m "Resume README notes"');

    expect(passed(evaluateTierEhChallenge("stash-resume", state))).toEqual([
      "fix",
      "resumed",
      "stash-empty",
      "clean",
    ]);
  });

  it("stays incomplete while the README work is still stashed", () => {
    const state = run(seedTierEhRepository("stash"), "git stash");
    expect(passed(evaluateTierEhChallenge("stash-resume", state))).not.toContain("resumed");
  });
});

describe("G20 cherry-pick", () => {
  it("completes after picking only the fix commit onto main", () => {
    let state = seedTierEhRepository("cherry-pick");
    state = run(state, "git cherry-pick f000001");

    expect(passed(evaluateTierEhChallenge("cherry-pick", state))).toEqual([
      "fix",
      "no-extra",
      "feature-untouched",
      "clean",
    ]);
  });

  it("does not count picking the experimental commit", () => {
    const state = run(seedTierEhRepository("cherry-pick"), "git cherry-pick f000002");
    const checks = passed(evaluateTierEhChallenge("cherry-pick", state));

    expect(checks).not.toContain("fix");
    expect(checks).not.toContain("no-extra");
  });
});

const REMOTE_URL = "https://example.com/pulse.git";

describe("G21 remote-fetch", () => {
  it("completes after adding the remote and fetching", () => {
    let state = seedTierEhRepository("remotes");
    state = run(state, `git remote add origin ${REMOTE_URL}`);
    state = run(state, "git fetch origin");

    expect(passed(evaluateTierEhChallenge("remote-fetch", state))).toEqual([
      "remote-added",
      "fetched",
      "local-untouched",
    ]);
  });

  it("is incomplete after only adding the remote", () => {
    const state = run(seedTierEhRepository("remotes"), `git remote add origin ${REMOTE_URL}`);
    expect(passed(evaluateTierEhChallenge("remote-fetch", state))).not.toContain("fetched");
  });
});

describe("G22 push-upstream", () => {
  it("completes after committing and pushing with upstream tracking", () => {
    let state = seedTierEhRepository("push");
    state = writeFile(state, "index.html", "shipped heading\n");
    state = run(state, "git add index.html");
    state = run(state, 'git commit -m "Ship heading"');
    state = run(state, "git push -u origin main");

    expect(passed(evaluateTierEhChallenge("push-upstream", state))).toEqual([
      "committed",
      "pushed",
      "tracking",
      "clean",
    ]);
  });

  it("is incomplete before the push", () => {
    let state = seedTierEhRepository("push");
    state = writeFile(state, "index.html", "shipped heading\n");
    state = run(state, "git add index.html");
    state = run(state, 'git commit -m "Ship heading"');

    const checks = passed(evaluateTierEhChallenge("push-upstream", state));
    expect(checks).toContain("committed");
    expect(checks).not.toContain("pushed");
    expect(checks).not.toContain("tracking");
  });
});

describe("G23 pull-rebase", () => {
  it("completes after pull --rebase, conflict resolution and continue", () => {
    let state = seedTierEhRepository("diverged");
    const pulled = executeGitCommand(state, "git pull --rebase origin main");
    expect(pulled.ok).toBe(true);
    expect(pulled.state.rebase?.conflicts).toEqual(["README.md"]);

    state = writeFile(pulled.state, "README.md", "# Pulse\n\nLocal and team notes\n");
    state = stageFile(state, "README.md");
    const result = executeGitCommand(state, "git rebase --continue");
    expect(result.ok).toBe(true);
    expect(passed(evaluateTierEhChallenge("pull-rebase", result.state))).toEqual([
      "integrated",
      "linear",
      "resolved",
      "remote-untouched",
      "clean",
    ]);
  });

  it("does not count a merge pull as linear", () => {
    let state = seedTierEhRepository("diverged");
    state = run(state, "git pull origin main");
    state = writeFile(state, "README.md", "# Pulse\n\nMerged notes\n");
    state = stageFile(state, "README.md");
    state = run(state, 'git commit -m "Merge team notes"');

    const checks = passed(evaluateTierEhChallenge("pull-rebase", state));
    expect(checks).toContain("integrated");
    expect(checks).not.toContain("linear");
  });
});

describe("G24 detached-head", () => {
  it("starts detached and completes after rescuing the commit onto a branch", () => {
    let state = seedTierEhRepository("detached");
    expect(state.head.type).toBe("detached");
    expect(passed(evaluateTierEhChallenge("detached-head", state))).not.toContain("rescued");

    state = run(state, "git switch -c rescue");
    expect(passed(evaluateTierEhChallenge("detached-head", state))).toEqual([
      "attached",
      "rescued",
      "clean",
    ]);
  });

  it("does not count switching to main without a branch", () => {
    const state = run(seedTierEhRepository("detached"), "git switch main");
    const checks = passed(evaluateTierEhChallenge("detached-head", state));

    expect(checks).toContain("attached");
    expect(checks).not.toContain("rescued");
  });
});

describe("G25 regression", () => {
  it("blames the broken line to the bad commit and completes after the fix", () => {
    let state = seedTierEhRepository("regression");
    const broken = blameFile(state, "app.js").find((line) => line.text.includes("- tax"));
    expect(broken?.commitId).toBe("m000002");

    const shown = executeGitCommand(state, "git show m000002");
    expect(shown.output).toContain("-const total = price * quantity + tax;");
    expect(shown.output).toContain("+const total = price * quantity - tax;");

    state = writeFile(state, "app.js", "const total = price * quantity + tax;\n");
    state = run(state, "git add app.js");
    state = run(state, 'git commit -m "Fix total"');
    expect(passed(evaluateTierEhChallenge("regression", state))).toEqual([
      "fixed",
      "history-kept",
      "new-commit",
      "clean",
    ]);
  });

  it("stays incomplete before the fix", () => {
    const checks = passed(
      evaluateTierEhChallenge("regression", seedTierEhRepository("regression")),
    );
    expect(checks).not.toContain("fixed");
    expect(checks).not.toContain("new-commit");
  });
});
