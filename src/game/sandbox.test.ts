import { describe, expect, it } from "vitest";
import { executeGitCommand } from "../git/commands.ts";
import { getHeadCommit, writeFile } from "../git/repository.ts";
import { SEED_COMMIT_ID } from "../git/seed.ts";
import { getStatus } from "../git/status.ts";
import {
  createSandboxSession,
  evaluateSandboxChallenge,
  getSandboxChallenge,
  recordChallengeCompletion,
  resetSandbox,
  revealSandboxHint,
  SANDBOX_CHALLENGES,
  seedSandboxRepository,
  startSandboxChallenge,
} from "./sandbox.ts";

const COMMIT_OPTIONS = {
  commitId: "player1",
  author: "Ada",
  timestamp: "2026-01-02T10:00:00.000Z",
};

function run(
  session: ReturnType<typeof createSandboxSession>,
  command: string,
  options: typeof COMMIT_OPTIONS = COMMIT_OPTIONS,
) {
  const result = executeGitCommand(session.repository, command, options);
  return { ...session, repository: result.state, output: result.output, ok: result.ok };
}

function edit(session: ReturnType<typeof createSandboxSession>, path: string, contents: string) {
  return { ...session, repository: writeFile(session.repository, path, contents) };
}

describe("seedSandboxRepository", () => {
  it("is deterministic: the same seed always produces the same repository", () => {
    expect(seedSandboxRepository("conflict")).toEqual(seedSandboxRepository("conflict"));
  });

  it("seeds a clean basics repository on main", () => {
    const repository = seedSandboxRepository("basics");

    expect(repository.head).toEqual({ type: "branch", name: "main" });
    expect(getStatus(repository).clean).toBe(true);
    expect(getHeadCommit(repository)?.id).toBe(SEED_COMMIT_ID);
  });

  it("seeds diverged main and feature branches ready for a real merge", () => {
    const repository = seedSandboxRepository("branches");
    expect(repository.branches.has("feature")).toBe(true);
    expect(getStatus(repository).clean).toBe(true);

    const merged = executeGitCommand(repository, "git merge feature");
    expect(merged.ok).toBe(true);
    expect(merged.output).toContain("Merge made by");
    expect(getHeadCommit(merged.state)?.parents).toHaveLength(2);
  });

  it("seeds conflicting edits so the merge needs resolution", () => {
    const repository = seedSandboxRepository("conflict");

    const merged = executeGitCommand(repository, "git merge feature");
    expect(merged.state.merge?.conflicts).toEqual(["README.md"]);
    expect(merged.state.workingTree.get("README.md")).toContain("<<<<<<< HEAD");
  });

  it("rejects an unknown seed", () => {
    // Runtime input (e.g. from storage) may not match the union.
    expect(() => seedSandboxRepository("nope" as "basics")).toThrow(/Unknown sandbox seed/);
  });
});

describe("sandbox sessions", () => {
  it("starts free play on the basics seed without a challenge", () => {
    const session = createSandboxSession();

    expect(session.seedId).toBe("basics");
    expect(session.challengeId).toBeNull();
    expect(session.completed).toEqual([]);
    expect(session.hintsRevealed).toBe(0);
  });

  it("starts a challenge on its own seed", () => {
    const session = createSandboxSession({ challengeId: "resolve-conflict" });

    expect(session.seedId).toBe("conflict");
    expect(session.challengeId).toBe("resolve-conflict");
  });

  it("restores previously completed challenges into the session", () => {
    const session = createSandboxSession({ completed: ["first-commit", "merge-branch"] });

    expect(session.completed).toEqual(["first-commit", "merge-branch"]);
  });

  it("keeps sessions independent from each other and from career state", () => {
    const first = createSandboxSession();
    const second = createSandboxSession();
    const committed = run(
      run(edit(first, "index.html", "sandbox edit"), "git add index.html"),
      'git commit -m "Sandbox commit"',
    ).repository;

    expect(second.repository).toEqual(first.repository);
    expect(committed).not.toEqual(first.repository);
    expect(getStatus(second.repository).clean).toBe(true);
  });

  it("resets the repository to the seed and clears hints", () => {
    let session = createSandboxSession({ challengeId: "first-commit" });
    session = revealSandboxHint(revealSandboxHint(session));
    session = run(
      run(edit(session, "index.html", "sandbox edit"), "git add index.html"),
      'git commit -m "Sandbox commit"',
    );

    const reset = resetSandbox(session);
    expect(reset.repository).toEqual(seedSandboxRepository("basics"));
    expect(reset.hintsRevealed).toBe(0);
    expect(reset.challengeId).toBe("first-commit");
  });

  it("switches challenges by reseeding and keeps completed ones", () => {
    let session = createSandboxSession({ challengeId: "first-commit" });
    session = { ...session, completed: ["first-commit"] };

    const next = startSandboxChallenge(session, "resolve-conflict");
    expect(next.challengeId).toBe("resolve-conflict");
    expect(next.seedId).toBe("conflict");
    expect(next.completed).toEqual(["first-commit"]);
    expect(next.hintsRevealed).toBe(0);
  });

  it("rejects an unknown challenge", () => {
    expect(() => startSandboxChallenge(createSandboxSession(), "nope")).toThrow(
      /Unknown sandbox challenge/,
    );
  });
});

describe("layered hints", () => {
  it("reveals one layer at a time and stops at the last", () => {
    const challenge = getSandboxChallenge("first-commit");
    expect(challenge).toBeDefined();
    const layers = challenge?.hints.length ?? 0;

    let session = createSandboxSession({ challengeId: "first-commit" });
    for (let i = 0; i < layers + 2; i++) {
      session = revealSandboxHint(session);
    }
    expect(session.hintsRevealed).toBe(layers);
  });

  it("does nothing without an active challenge", () => {
    const session = createSandboxSession();
    expect(revealSandboxHint(session)).toBe(session);
  });

  it("every challenge has three hint layers: nudge, concept, command", () => {
    for (const challenge of SANDBOX_CHALLENGES) {
      expect(challenge.hints).toHaveLength(3);
    }
  });
});

describe("evaluateSandboxChallenge", () => {
  it("returns null without an active challenge", () => {
    expect(evaluateSandboxChallenge(createSandboxSession())).toBeNull();
  });

  it("first-commit: incomplete until a commit exists and the tree is clean", () => {
    let session = createSandboxSession({ challengeId: "first-commit" });
    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);

    session = edit(session, "index.html", "sandbox edit");
    session = run(session, "git add index.html");
    session = run(session, 'git commit -m "Sandbox commit"');
    const evaluation = evaluateSandboxChallenge(session);
    expect(evaluation?.complete).toBe(true);
    expect(evaluation?.checks.map((check) => [check.id, check.passed])).toEqual([
      ["commit", true],
      ["clean", true],
    ]);
  });

  it("branch-and-commit: requires a branch commit and a return to main", () => {
    let session = createSandboxSession({ challengeId: "branch-and-commit" });
    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);

    session = run(session, "git switch -c feature");
    session = run(edit(session, "README.md", "# Branch edit\n"), "git add README.md");
    session = run(session, 'git commit -m "Feature work"');
    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);

    session = run(session, "git switch main");
    const evaluation = evaluateSandboxChallenge(session);
    expect(evaluation?.complete).toBe(true);
    expect(evaluation?.checks.map((check) => [check.id, check.passed])).toEqual([
      ["branch", true],
      ["commit", true],
      ["back", true],
    ]);
  });

  it("merge-branch: requires a real merge commit containing both changes", () => {
    let session = createSandboxSession({ challengeId: "merge-branch" });
    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);

    session = run(session, "git merge feature", {
      ...COMMIT_OPTIONS,
      commitId: "merge-sandbox",
    });
    const evaluation = evaluateSandboxChallenge(session);
    expect(evaluation?.complete).toBe(true);
    expect(evaluation?.checks.map((check) => [check.id, check.passed])).toEqual([
      ["merged", true],
      ["both-changes", true],
      ["clean", true],
    ]);
  });

  it("resolve-conflict: requires a resolved, committed merge without markers", () => {
    let session = createSandboxSession({ challengeId: "resolve-conflict" });
    session = run(session, "git merge feature");
    expect(evaluateSandboxChallenge(session)?.complete).toBe(false);

    session = {
      ...session,
      repository: {
        ...session.repository,
        workingTree: new Map([
          ...session.repository.workingTree,
          ["README.md", "# Pulse\n\nResolved notes.\n"],
        ]),
      },
    };
    session = run(session, "git add README.md");
    session = run(session, 'git commit -m "Resolve conflict"', {
      ...COMMIT_OPTIONS,
      commitId: "merge-resolved",
    });
    const evaluation = evaluateSandboxChallenge(session);
    expect(evaluation?.complete).toBe(true);
    expect(evaluation?.checks.map((check) => [check.id, check.passed])).toEqual([
      ["merged", true],
      ["no-markers", true],
      ["clean", true],
    ]);
  });
});

describe("recordChallengeCompletion", () => {
  it("records a completed challenge once", () => {
    let session = createSandboxSession({ challengeId: "first-commit" });
    session = edit(session, "index.html", "sandbox edit");
    session = run(session, "git add index.html");
    session = run(session, 'git commit -m "Sandbox commit"');

    const recorded = recordChallengeCompletion(session);
    expect(recorded.completed).toEqual(["first-commit"]);
    expect(recordChallengeCompletion(recorded).completed).toEqual(["first-commit"]);
  });

  it("leaves an incomplete challenge unrecorded", () => {
    const session = createSandboxSession({ challengeId: "first-commit" });
    expect(recordChallengeCompletion(session).completed).toEqual([]);
  });
});
