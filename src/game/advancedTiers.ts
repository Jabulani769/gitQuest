import { createAndSwitchBranch, createBranchAt, switchBranch } from "../git/branches.ts";
import { createCommit } from "../git/commit.ts";
import { isAncestor } from "../git/merge.ts";
import { getHeadCommit, stageFile, writeFile } from "../git/repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "../git/seed.ts";
import { getStatus } from "../git/status.ts";
import type { RepositoryState } from "../git/types.ts";
import type { EvidenceRule } from "./evidence.ts";
import type { SandboxChallenge } from "./sandbox.ts";

/**
 * Advanced sandbox challenges G16-G25 (Tiers E-H). Sandbox owns the session
 * shell; this module owns the challenge definitions, deterministic seeds,
 * state-derived evaluation and skill rules for the advanced tiers.
 */

export const TIER_EH_SEED_IDS = [
  "rebase-linear",
  "rebase-conflict",
  "strategy",
  "stash",
  "cherry-pick",
  "remotes",
  "push",
  "diverged",
  "detached",
  "regression",
] as const;
export type TierEhSeedId = (typeof TIER_EH_SEED_IDS)[number];

export interface TierEhCheck {
  readonly id: string;
  readonly label: string;
  readonly passed: boolean;
}

const COMMIT_TIME = "2026-01-01T10:00:00.000Z";
/** Seeded tips the strategy challenge evaluates against. */
const STRATEGY_MAIN_TIP = "m000001";
const STRATEGY_SHARED_TIP = "s000001";
/** Cherry-pick scenario contents. */
const CHERRY_PICK_FIX = "export function total(a, b) {\n  return a + b;\n}\n";
const CHERRY_PICK_EXPERIMENT = "body { color: red; }\n";
const CHERRY_PICK_FEATURE_TIP = "f000002";
/** Remote scenarios. */
const REMOTE_URL = "https://example.com/pulse.git";
const REMOTE_TEAM_TIP = "r000001";
/** Detached-HEAD scenario. */
const DETACHED_TIP = "d000001";
/** Regression scenario. */
const REGRESSION_GOOD = "const total = price * quantity + tax;\n";
const REGRESSION_BAD_COMMIT = "m000002";
const REGRESSION_SEED_TIP = "m000003";

function commitFile(
  state: RepositoryState,
  path: string,
  contents: string,
  id: string,
  message: string,
): RepositoryState {
  return createCommit(stageFile(writeFile(state, path, contents), path), message, {
    id,
    author: "Maya",
    timestamp: COMMIT_TIME,
  });
}

/** Deterministic starting repositories for the tier E-H challenges. */
export function seedTierEhRepository(seedId: TierEhSeedId): RepositoryState {
  switch (seedId) {
    case "rebase-linear": {
      let state = seedPulseRepository();
      state = createAndSwitchBranch(state, "feature");
      state = commitFile(state, "feature.txt", "Feature work\n", "f000001", "Start the feature");
      state = commitFile(
        state,
        "index.html",
        (state.workingTree.get("index.html") ?? "").replace(
          "Welcome to Pulse",
          "Pulse feature heading",
        ),
        "f000002",
        "Feature heading",
      );
      state = switchBranch(state, "main");
      state = commitFile(
        state,
        "README.md",
        "# Pulse\n\nMain moved on.\n",
        "m000001",
        "Update readme",
      );
      return switchBranch(state, "feature");
    }
    case "rebase-conflict": {
      let state = seedPulseRepository();
      state = createAndSwitchBranch(state, "feature");
      state = commitFile(
        state,
        "README.md",
        "# Pulse\n\nFeature notes.\n",
        "f000001",
        "Feature notes",
      );
      state = commitFile(state, "feature.txt", "Feature file\n", "f000002", "Add feature file");
      state = switchBranch(state, "main");
      state = commitFile(state, "README.md", "# Pulse\n\nMain notes.\n", "m000001", "Main notes");
      return switchBranch(state, "feature");
    }
    case "strategy": {
      // main and shared both moved from the same base; feature is local-only.
      let state = seedPulseRepository();
      state = createAndSwitchBranch(state, "shared");
      state = commitFile(state, "shared.txt", "Shared work\n", "s000001", "Shared work");
      state = switchBranch(state, "main");
      state = commitFile(state, "main.txt", "Main work\n", "m000001", "Main work");
      state = createBranchAt(state, "feature", SEED_COMMIT_ID);
      state = switchBranch(state, "feature");
      state = commitFile(state, "feature.txt", "Feature one\n", "f000001", "Feature one");
      state = commitFile(
        state,
        "feature.txt",
        "Feature one\nFeature two\n",
        "f000002",
        "Feature two",
      );
      return state;
    }
    case "stash": {
      let state = seedPulseRepository();
      // A loading tweak broke the log line on main.
      state = commitFile(
        state,
        "app.js",
        'console.log("Pulse loading...");\n',
        "m000001",
        "Tweak loading log",
      );
      // The player's README work is already in progress (unstaged).
      return writeFile(state, "README.md", "# Pulse\n\nFeature notes in progress.\n");
    }
    case "cherry-pick": {
      let state = seedPulseRepository();
      state = createAndSwitchBranch(state, "feature");
      state = commitFile(state, "app.js", CHERRY_PICK_FIX, "f000001", "Fix the total");
      state = commitFile(
        state,
        "style.css",
        CHERRY_PICK_EXPERIMENT,
        "f000002",
        "Experimental layout",
      );
      return switchBranch(state, "main");
    }
    case "remotes": {
      // The server already has a teammate commit; the local repo knows no remote.
      const local = seedPulseRepository();
      let server = seedPulseRepository();
      server = commitFile(server, "team.txt", "Team work\n", REMOTE_TEAM_TIP, "Team change");
      return {
        ...local,
        commits: new Map([...local.commits, ...server.commits]),
        remoteRepositories: new Map([
          ["origin", { branches: new Map([["main", REMOTE_TEAM_TIP]]) }],
        ]),
      };
    }
    case "push": {
      const local = seedPulseRepository();
      return {
        ...local,
        remotes: new Map([["origin", REMOTE_URL]]),
        remoteRepositories: new Map([
          ["origin", { branches: new Map([["main", SEED_COMMIT_ID]]) }],
        ]),
        remoteBranches: new Map([["origin/main", SEED_COMMIT_ID]]),
      };
    }
    case "diverged": {
      let local = seedPulseRepository();
      local = commitFile(local, "README.md", "# Pulse\n\nLocal notes\n", "m000001", "Local notes");
      let server = seedPulseRepository();
      server = commitFile(
        server,
        "README.md",
        "# Pulse\n\nTeam notes\n",
        REMOTE_TEAM_TIP,
        "Team notes",
      );
      return {
        ...local,
        commits: new Map([...local.commits, ...server.commits]),
        remotes: new Map([["origin", REMOTE_URL]]),
        remoteRepositories: new Map([
          ["origin", { branches: new Map([["main", REMOTE_TEAM_TIP]]) }],
        ]),
        remoteBranches: new Map([["origin/main", REMOTE_TEAM_TIP]]),
      };
    }
    case "detached": {
      // The player checked out a commit directly and committed an experiment.
      let state = seedPulseRepository();
      state = { ...state, head: { type: "detached", commitId: SEED_COMMIT_ID } };
      return commitFile(
        state,
        "experiment.txt",
        "Detached experiment\n",
        "d000001",
        "Experiment while detached",
      );
    }
    case "regression": {
      let state = seedPulseRepository();
      state = commitFile(
        state,
        "app.js",
        "const total = price * quantity + tax;\n",
        "m000001",
        "Add quantity",
      );
      state = commitFile(
        state,
        "app.js",
        "const total = price * quantity - tax;\n",
        "m000002",
        "Speed up total",
      );
      state = commitFile(
        state,
        "README.md",
        "# Pulse\n\nDocs update.\n",
        "m000003",
        "Update readme",
      );
      return state;
    }
    default:
      throw new Error(`Unknown advanced sandbox seed '${String(seedId)}'.`);
  }
}

// Shared state predicates ---------------------------------------------------

function branchTip(state: RepositoryState, name: string): string | undefined {
  return state.branches.get(name);
}

/** Every commit reachable from `fromId`, including itself. */
function reachable(state: RepositoryState, fromId: string): ReadonlySet<string> {
  const seen = new Set<string>();
  const queue = [fromId];
  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || seen.has(id)) {
      continue;
    }
    seen.add(id);
    queue.push(...(state.commits.get(id)?.parents ?? []));
  }
  return seen;
}

/** Commits on the first-parent path from `fromId` to `stopId`, or null. */
function firstParentChain(
  state: RepositoryState,
  fromId: string,
  stopId: string,
): readonly string[] | null {
  const chain: string[] = [];
  let current = fromId;
  while (current !== stopId) {
    const commit = state.commits.get(current);
    if (commit === undefined || commit.parents[0] === undefined) {
      return null;
    }
    chain.push(current);
    current = commit.parents[0];
  }
  return chain;
}

/** No merge commits on the branch's own first-parent line down to `stopId`. */
function isLinearBetween(state: RepositoryState, fromId: string, stopId: string): boolean {
  const chain = firstParentChain(state, fromId, stopId);
  return chain?.every((id) => (state.commits.get(id)?.parents.length ?? 0) <= 1) ?? false;
}

/** No merge commits among the commits unique to `fromId` relative to `baseId`. */
function isLinearUnique(state: RepositoryState, fromId: string, baseId: string): boolean {
  const base = reachable(state, baseId);
  for (const id of reachable(state, fromId)) {
    if (!base.has(id) && (state.commits.get(id)?.parents.length ?? 0) > 1) {
      return false;
    }
  }
  return true;
}

function branchHasMerged(state: RepositoryState, branch: string, other: string): boolean {
  const branchTipId = branchTip(state, branch);
  const otherTipId = branchTip(state, other);
  return (
    branchTipId !== undefined &&
    otherTipId !== undefined &&
    isAncestor(state, otherTipId, branchTipId)
  );
}

function snapshotAt(state: RepositoryState, commitId: string | undefined) {
  return commitId === undefined ? undefined : state.commits.get(commitId)?.snapshot;
}

// Challenge definitions -----------------------------------------------------

export const TIER_EH_CHALLENGES: readonly SandboxChallenge[] = [
  {
    id: "rebase-linear",
    title: "Linear history",
    goal: "Rebase your feature branch onto main so the history is one straight line.",
    briefing:
      "main and feature both moved since they split. A merge would keep both lines and add a merge commit; a rebase replays your feature commits on top of main instead.",
    seedId: "rebase-linear",
    hints: [
      "Your feature branch and main both moved - check the commit graph.",
      "Rebase replays your commits on top of another branch instead of combining two lines.",
      "Try: git rebase main (while on feature)",
    ],
  },
  {
    id: "rebase-conflict",
    title: "Rebase under conflict",
    goal: "Rebase feature onto main, resolve the conflict, and finish the rebase.",
    briefing:
      "Both branches edited the same lines of README.md. The rebase stops mid-way with conflict markers and a detached HEAD; after you resolve and stage the file, git rebase --continue finishes the remaining commits.",
    seedId: "rebase-conflict",
    hints: [
      "The rebase stopped: check status and the conflict markers in README.md.",
      "Resolve the file, stage it, then continue the rebase - or abort to go back.",
      "Try: git rebase main, edit README.md, git add README.md, git rebase --continue",
    ],
  },
  {
    id: "strategy",
    title: "Merge or rebase?",
    goal: "Rebase your local feature but merge the shared branch, so history others already have is never rewritten.",
    briefing:
      "Rebase creates new commits (new ids): safe for your unpublished feature, unsafe for a branch teammates already share. Merge keeps both histories intact. This scenario has one of each.",
    seedId: "strategy",
    hints: [
      "Ask who else has these commits: only local history may be rewritten.",
      "Rebase replays commits onto a new base; merge preserves both histories.",
      "Try: git rebase main (on feature), then git switch main, git merge shared",
    ],
  },
  {
    id: "stash-resume",
    title: "Pause the feature",
    goal: "Set your README work aside, fix the loading log on main, then resume and commit the README work.",
    briefing:
      "Your README edit is in the way of a quick fix. Stashing saves tracked changes and cleans the tree; popping brings them back afterwards. Nothing is discarded.",
    seedId: "stash",
    hints: [
      "Set the README edit aside instead of discarding it - check the working tree.",
      "git stash saves and cleans; git stash pop restores the newest entry.",
      'Try: git stash, fix app.js, git add app.js, git commit -m "Fix loading log", git stash pop, git add README.md, git commit -m "Resume README notes"',
    ],
  },
  {
    id: "cherry-pick",
    title: "One commit, different branch",
    goal: "Bring only the fix commit from feature onto main, without the experimental layout.",
    briefing:
      "feature has two commits: one fixes the total, one is an experiment you do not want on main. Cherry-pick copies a single commit's change onto your current branch.",
    seedId: "cherry-pick",
    hints: [
      "main needs the fix, not the experiment: inspect feature's history first.",
      "Cherry-pick applies one commit's diff onto your current branch and leaves the source branch alone.",
      "Find the fix id with: git switch feature, git log --oneline (or git show feature~1), then: git switch main, git cherry-pick <fix id>",
    ],
  },
  {
    id: "remote-fetch",
    title: "The shared repository",
    goal: "Add the origin remote, fetch it, and inspect where origin/main points.",
    briefing:
      "A remote is a named URL for another copy of the repository. Fetch downloads its branches into remote-tracking refs like origin/main without touching your own branches.",
    seedId: "remotes",
    hints: [
      "Your repository does not know the server yet - nothing is configured.",
      "git remote add registers a name and URL; git fetch copies its branches into remote-tracking refs.",
      `Try: git remote add origin ${REMOTE_URL}, git fetch origin, then git remote show origin (or git show origin/main)`,
    ],
  },
  {
    id: "push-upstream",
    title: "Ship your work",
    goal: "Commit a change and publish main to origin with upstream tracking.",
    briefing:
      "Pushing sends your commits to the remote. -u also records which remote branch your branch follows, so later pull and push know where to go.",
    seedId: "push",
    hints: [
      "origin exists, but main does not track it yet - make a change and commit first.",
      "push uploads commits; -u records the upstream for this branch.",
      'Try: edit a file, git add <file>, git commit -m "Ship it", git push -u origin main',
    ],
  },
  {
    id: "pull-rebase",
    title: "Behind the team",
    goal: "Pull the team's change with --rebase, resolve the conflict, and keep main linear.",
    briefing:
      "pull is fetch plus integrate. With --rebase your local commit is replayed on top of origin/main; plain pull would create a merge commit. Both keep the remote intact, but only rebase keeps a straight line.",
    seedId: "diverged",
    hints: [
      "You and the team both committed: main and origin/main diverged.",
      "pull --rebase fetches first, then replays your commits; a conflict pauses it like any rebase.",
      "Try: git pull --rebase origin main, edit README.md, git add README.md, git rebase --continue",
    ],
  },
  {
    id: "detached-head",
    title: "Detached HEAD",
    goal: "You are in detached HEAD: put the experiment on a branch so it is not lost.",
    briefing:
      "HEAD normally points at a branch. Checking out a commit directly detaches it: commits still work, but no branch moves, so switching away can leave them unreachable.",
    seedId: "detached",
    hints: [
      "git status says HEAD detached - you are not on a branch.",
      "A branch is just a pointer: create one at the current commit before leaving.",
      "Try: git status, git switch -c rescue (or git branch rescue), then git log --oneline",
    ],
  },
  {
    id: "regression",
    title: "The regression",
    goal: "Find the commit that broke app.js and restore the line without rewriting history.",
    briefing:
      "The total calculation is wrong at HEAD. Investigate with log, show, blame and diff, then fix the file and commit - do not rewrite the old commits.",
    seedId: "regression",
    hints: [
      "app.js changed over time - compare commits instead of guessing.",
      "git blame points at the commit that last touched each line; git show reveals its diff.",
      'Try: git blame app.js, git show <commit>, edit app.js, git add app.js, git commit -m "Fix total"',
    ],
  },
];

// Evaluation ----------------------------------------------------------------

export function evaluateTierEhChallenge(
  challengeId: string,
  state: RepositoryState,
): TierEhCheck[] | null {
  switch (challengeId) {
    case "rebase-linear": {
      const featureTip = branchTip(state, "feature");
      const mainTip = branchTip(state, "main");
      const featureSnapshot = snapshotAt(state, featureTip);
      return [
        {
          id: "linear",
          label: "Feature history is a straight line on main",
          passed:
            branchHasMerged(state, "feature", "main") &&
            featureTip !== undefined &&
            mainTip !== undefined &&
            isLinearBetween(state, featureTip, mainTip),
        },
        {
          id: "preserved",
          label: "Both main's and feature's changes survive",
          passed:
            featureSnapshot !== undefined &&
            featureSnapshot.get("feature.txt") === "Feature work\n" &&
            featureSnapshot.get("README.md")?.includes("Main moved on") === true &&
            featureSnapshot.get("index.html")?.includes("Pulse feature heading") === true,
        },
        {
          id: "clean",
          label: "Working tree is clean",
          passed: getStatus(state).clean,
        },
      ];
    }
    case "rebase-conflict": {
      const featureTip = branchTip(state, "feature");
      const mainTip = branchTip(state, "main");
      const featureSnapshot = snapshotAt(state, featureTip);
      const readme = featureSnapshot?.get("README.md") ?? "";
      return [
        {
          id: "finished",
          label: "Rebase finished",
          passed: (state.rebase ?? null) === null,
        },
        {
          id: "linear",
          label: "Feature sits on main with no merge commit",
          passed:
            branchHasMerged(state, "feature", "main") &&
            featureTip !== undefined &&
            mainTip !== undefined &&
            isLinearBetween(state, featureTip, mainTip),
        },
        {
          id: "resolved",
          label: "Conflict resolved without markers",
          passed: readme.length > 0 && !readme.includes("<<<<<<<") && !readme.includes(">>>>>>>"),
        },
        {
          id: "preserved",
          label: "The branch's other commit survived",
          passed: featureSnapshot?.has("feature.txt") === true,
        },
        {
          id: "clean",
          label: "Working tree is clean",
          passed: getStatus(state).clean,
        },
      ];
    }
    case "strategy": {
      const featureTip = branchTip(state, "feature");
      const mainTip = branchTip(state, "main");
      const sharedTip = branchTip(state, "shared");
      const featureSnapshot = snapshotAt(state, featureTip);
      const featureLinear =
        featureTip !== undefined &&
        mainTip !== undefined &&
        isAncestor(state, STRATEGY_MAIN_TIP, featureTip) &&
        isLinearUnique(state, featureTip, mainTip) &&
        featureSnapshot?.get("feature.txt") === "Feature one\nFeature two\n";
      const sharedUntouched = sharedTip === STRATEGY_SHARED_TIP;
      const mainMerged =
        mainTip !== undefined &&
        (state.commits.get(mainTip)?.parents.length ?? 0) >= 2 &&
        isAncestor(state, STRATEGY_MAIN_TIP, mainTip) &&
        isAncestor(state, STRATEGY_SHARED_TIP, mainTip);
      return [
        {
          id: "feature-linear",
          label: "Local feature rebased, not merged",
          passed: featureLinear,
        },
        {
          id: "shared-untouched",
          label: "Shared branch was not rewritten",
          passed: sharedUntouched,
        },
        {
          id: "main-merged",
          label: "Shared work merged into main",
          passed: mainMerged,
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
        {
          id: "strategy",
          label: "Rebased local work and merged shared work",
          passed: featureLinear && sharedUntouched && mainMerged,
        },
      ];
    }
    case "stash-resume": {
      const headSnapshot = getHeadCommit(state)?.snapshot;
      return [
        {
          id: "fix",
          label: "Loading log fixed and committed",
          passed: headSnapshot?.get("app.js") === 'console.log("Pulse loaded");\n',
        },
        {
          id: "resumed",
          label: "README work resumed and committed",
          passed: headSnapshot?.get("README.md")?.includes("Feature notes in progress") === true,
        },
        {
          id: "stash-empty",
          label: "Stash is empty",
          passed: (state.stash ?? []).length === 0,
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
      ];
    }
    case "cherry-pick": {
      const headSnapshot = getHeadCommit(state)?.snapshot;
      return [
        {
          id: "fix",
          label: "Fix commit applied to main",
          passed: headSnapshot?.get("app.js") === CHERRY_PICK_FIX,
        },
        {
          id: "no-extra",
          label: "Experimental layout stayed off main",
          passed: headSnapshot?.get("style.css")?.includes("color: red") !== true,
        },
        {
          id: "feature-untouched",
          label: "Feature branch unchanged",
          passed: branchTip(state, "feature") === CHERRY_PICK_FEATURE_TIP,
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
      ];
    }
    case "remote-fetch":
      return [
        {
          id: "remote-added",
          label: "origin remote configured",
          passed: (state.remotes ?? new Map()).has("origin"),
        },
        {
          id: "fetched",
          label: "origin/main fetched",
          passed: state.remoteBranches?.get("origin/main") === REMOTE_TEAM_TIP,
        },
        {
          id: "local-untouched",
          label: "Fetch did not move your main",
          passed: state.branches.get("main") === SEED_COMMIT_ID,
        },
      ];
    case "push-upstream": {
      const mainTip = branchTip(state, "main");
      const serverTip = state.remoteRepositories?.get("origin")?.branches.get("main");
      return [
        {
          id: "committed",
          label: "New commit on main",
          passed: mainTip !== undefined && mainTip !== SEED_COMMIT_ID,
        },
        {
          id: "pushed",
          label: "origin/main matches your main",
          passed:
            mainTip !== undefined &&
            serverTip === mainTip &&
            state.remoteBranches?.get("origin/main") === mainTip,
        },
        {
          id: "tracking",
          label: "main tracks origin/main",
          passed: (state.upstreams ?? new Map()).get("main") === "origin/main",
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
      ];
    }
    case "pull-rebase": {
      const mainTip = branchTip(state, "main");
      const readme = snapshotAt(state, mainTip)?.get("README.md") ?? "";
      const serverTip = state.remoteRepositories?.get("origin")?.branches.get("main");
      return [
        {
          id: "integrated",
          label: "Team change integrated into main",
          passed: mainTip !== undefined && isAncestor(state, REMOTE_TEAM_TIP, mainTip),
        },
        {
          id: "linear",
          label: "No merge commit (rebase pull)",
          passed: mainTip !== undefined && isLinearBetween(state, mainTip, REMOTE_TEAM_TIP),
        },
        {
          id: "resolved",
          label: "Conflict resolved without markers",
          passed: readme.length > 0 && !readme.includes("<<<<<<<") && !readme.includes(">>>>>>>"),
        },
        {
          id: "remote-untouched",
          label: "origin/main not rewritten",
          passed:
            state.remoteBranches?.get("origin/main") === REMOTE_TEAM_TIP &&
            serverTip === REMOTE_TEAM_TIP,
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
      ];
    }
    case "detached-head": {
      const rescued = [...state.branches.values()].some((tip) =>
        isAncestor(state, DETACHED_TIP, tip),
      );
      return [
        {
          id: "attached",
          label: "HEAD is on a branch",
          passed: state.head.type === "branch",
        },
        {
          id: "rescued",
          label: "Detached commit reachable from a branch",
          passed: rescued,
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
      ];
    }
    case "regression": {
      const head = getHeadCommit(state);
      return [
        {
          id: "fixed",
          label: "The broken line is restored",
          passed: head?.snapshot.get("app.js") === REGRESSION_GOOD,
        },
        {
          id: "history-kept",
          label: "The bad commit is still in history",
          passed: head !== undefined && isAncestor(state, REGRESSION_BAD_COMMIT, head.id),
        },
        {
          id: "new-commit",
          label: "A fix commit was added",
          passed: head !== undefined && head.id !== REGRESSION_SEED_TIP,
        },
        { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
      ];
    }
    default:
      return null;
  }
}

// Skill evidence ------------------------------------------------------------

export const TIER_EH_SKILL_RULES: Readonly<Record<string, readonly EvidenceRule[]>> = {
  "rebase-linear": [
    {
      checkId: "linear",
      skill: "rebasing",
      dimension: "understanding",
      detail: "Produced a linear history by rebasing instead of merging",
    },
    {
      checkId: "preserved",
      skill: "rebasing",
      dimension: "application",
      detail: "Replayed feature commits onto main without losing changes",
    },
  ],
  "rebase-conflict": [
    {
      checkId: "finished",
      skill: "rebasing",
      dimension: "application",
      detail: "Finished a rebase after a conflict",
    },
    {
      checkId: "resolved",
      skill: "conflict-resolution",
      dimension: "application",
      detail: "Resolved a conflict during a rebase",
    },
    {
      checkId: "preserved",
      skill: "rebasing",
      dimension: "understanding",
      detail: "Kept the branch's other commits intact while rebasing",
    },
  ],
  strategy: [
    {
      checkId: "feature-linear",
      skill: "rebasing",
      dimension: "understanding",
      detail: "Rebased only local, unpublished history",
    },
    {
      checkId: "shared-untouched",
      skill: "history-safety",
      dimension: "understanding",
      detail: "Left a shared branch's history untouched",
    },
    {
      checkId: "main-merged",
      skill: "merging",
      dimension: "application",
      detail: "Merged shared work instead of rewriting it",
    },
    {
      checkId: "strategy",
      skill: "history-safety",
      dimension: "transfer",
      detail: "Chose rebase for local work and merge for shared work in one flow",
    },
  ],
  "stash-resume": [
    {
      checkId: "stash-empty",
      skill: "stashing",
      dimension: "application",
      detail: "Stashed and restored work without losing it",
    },
    {
      checkId: "resumed",
      skill: "stashing",
      dimension: "application",
      detail: "Resumed stashed work and committed it",
    },
    {
      checkId: "fix",
      skill: "context-switching",
      dimension: "understanding",
      detail: "Kept a paused change while fixing something else",
    },
  ],
  "cherry-pick": [
    {
      checkId: "fix",
      skill: "cherry-picking",
      dimension: "application",
      detail: "Copied a single commit onto another branch",
    },
    {
      checkId: "no-extra",
      skill: "cherry-picking",
      dimension: "understanding",
      detail: "Selected one commit instead of a whole branch",
    },
    {
      checkId: "feature-untouched",
      skill: "branching",
      dimension: "understanding",
      detail: "Left the source branch unchanged",
    },
  ],
  "remote-fetch": [
    {
      checkId: "fetched",
      skill: "remotes",
      dimension: "application",
      detail: "Fetched a remote branch into a tracking ref",
    },
    {
      checkId: "local-untouched",
      skill: "remotes",
      dimension: "understanding",
      detail: "Kept local branches separate from fetched remote state",
    },
  ],
  "push-upstream": [
    {
      checkId: "pushed",
      skill: "remotes",
      dimension: "application",
      detail: "Published a branch to a remote",
    },
    {
      checkId: "tracking",
      skill: "remotes",
      dimension: "understanding",
      detail: "Set upstream tracking for later pull and push",
    },
  ],
  "pull-rebase": [
    {
      checkId: "integrated",
      skill: "pulling",
      dimension: "application",
      detail: "Integrated remote work into a local branch",
    },
    {
      checkId: "linear",
      skill: "rebasing",
      dimension: "understanding",
      detail: "Chose rebase over merge for local integration",
    },
    {
      checkId: "remote-untouched",
      skill: "history-safety",
      dimension: "understanding",
      detail: "Left the shared remote branch unchanged",
    },
  ],
  "detached-head": [
    {
      checkId: "attached",
      skill: "detached-head",
      dimension: "understanding",
      detail: "Recognised detached HEAD and reattached it",
    },
    {
      checkId: "rescued",
      skill: "branching",
      dimension: "application",
      detail: "Saved a detached commit on a branch",
    },
  ],
  regression: [
    {
      checkId: "fixed",
      skill: "debugging",
      dimension: "application",
      detail: "Restored a broken line after investigating history",
    },
    {
      checkId: "history-kept",
      skill: "history-safety",
      dimension: "understanding",
      detail: "Fixed forward without rewriting existing commits",
    },
  ],
};
