import { createAndSwitchBranch, switchBranch } from "../git/branches.ts";
import { createCommit } from "../git/commit.ts";
import { findMergeBase, isAncestor, mergeBranch } from "../git/merge.ts";
import { getHeadCommit, stageFile, writeFile } from "../git/repository.ts";
import { SEED_COMMIT_ID, seedPulseRepository } from "../git/seed.ts";
import { getStatus } from "../git/status.ts";
import type { RepositoryState } from "../git/types.ts";
import type { EvidenceRule } from "./evidence.ts";

/**
 * Advanced sandbox challenges G01-G15 (Tiers A-D: foundations, branching and
 * merging, conflicts, undo and recovery). Each challenge owns a deterministic
 * seed scenario named after the challenge and an evaluator derived purely from
 * repository state, so reaching the goal another way still counts.
 */

export const ADVANCED_CHALLENGE_IDS = [
  "g01-what-changed",
  "g02-project-timeline",
  "g03-better-snapshot",
  "g04-dont-touch-production",
  "g05-two-versions",
  "g06-bring-it-together",
  "g07-real-merge",
  "g08-same-line",
  "g09-abort-and-retry",
  "g10-parallel-edits",
  "g11-wrong-message",
  "g12-unstage-safely",
  "g13-discard-bad-edit",
  "g14-revert-shared",
  "g15-where-did-it-go",
] as const;
export type AdvancedSandboxSeedId = (typeof ADVANCED_CHALLENGE_IDS)[number];

export interface AdvancedSandboxChallenge {
  readonly id: string;
  readonly title: string;
  /** One short player-facing sentence. */
  readonly goal: string;
  /** Situation briefing, only when the starting state needs explaining. */
  readonly briefing?: string;
  readonly seedId: AdvancedSandboxSeedId;
  /** Layered hints (docs/03 §6): nudge, concept, command. */
  readonly hints: readonly string[];
}

export interface AdvancedChallengeCheck {
  readonly id: string;
  readonly label: string;
  readonly passed: boolean;
}

export interface AdvancedChallengeEvaluation {
  readonly complete: boolean;
  readonly checks: readonly AdvancedChallengeCheck[];
}

/** Stage a set of files and commit them with injected, deterministic metadata. */
function commitFiles(
  state: RepositoryState,
  files: Readonly<Record<string, string>>,
  id: string,
  message: string,
  timestamp: string,
): RepositoryState {
  let next = state;
  for (const [path, contents] of Object.entries(files)) {
    next = stageFile(writeFile(next, path, contents), path);
  }
  return createCommit(next, message, { id, author: "Maya", timestamp });
}

const SEEDS: Record<AdvancedSandboxSeedId, () => RepositoryState> = {
  // G01: one staged edit (index.html) and one unstaged edit (style.css).
  "g01-what-changed": () => {
    const base = seedPulseRepository();
    const html = (base.workingTree.get("index.html") ?? "").replace(
      "Welcome to Pulse",
      "Pulse - Your Work, Connected.",
    );
    const css = `${base.workingTree.get("style.css") ?? ""}h1 { letter-spacing: 0.02em; }\n`;
    return writeFile(
      stageFile(writeFile(base, "index.html", html), "index.html"),
      "style.css",
      css,
    );
  },
  // G02: a small project timeline with one commit per feature.
  "g02-project-timeline": () => {
    let state = seedPulseRepository();
    state = commitFiles(
      state,
      { "pricing.html": "<h1>Pricing</h1>\n" },
      "m02a001",
      "Add pricing page",
      "2026-01-02T09:10:00.000Z",
    );
    state = commitFiles(
      state,
      { "style.css": `${state.workingTree.get("style.css") ?? ""}button { cursor: pointer; }\n` },
      "m02a002",
      "Tune button styles",
      "2026-01-02T09:20:00.000Z",
    );
    return commitFiles(
      state,
      { "README.md": "# Pulse\n\nRelease notes.\n" },
      "m02a003",
      "Write release notes",
      "2026-01-02T09:30:00.000Z",
    );
  },
  // G03: two modified files, neither staged.
  "g03-better-snapshot": () => {
    const base = seedPulseRepository();
    const readme = writeFile(
      base,
      "README.md",
      "# Pulse\n\nKeyboard shortcuts are documented below.\n",
    );
    return writeFile(
      readme,
      "style.css",
      `${readme.workingTree.get("style.css") ?? ""}kbd { font-family: monospace; }\n`,
    );
  },
  // G04: production (main) must stay put while work happens on a branch.
  "g04-dont-touch-production": () => seedPulseRepository(),
  // G05: two branches with several commits each since they split.
  "g05-two-versions": () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      { "feature.txt": "Search filters\n" },
      "m05f001",
      "Add search filters",
      "2026-01-02T09:10:00.000Z",
    );
    state = commitFiles(
      state,
      { "feature.txt": "Search filters\nSorting\n" },
      "m05f002",
      "Sort search results",
      "2026-01-02T09:20:00.000Z",
    );
    state = switchBranch(state, "main");
    return commitFiles(
      state,
      { "main.txt": "Dashboard\n" },
      "m05m001",
      "Add dashboard",
      "2026-01-02T09:30:00.000Z",
    );
  },
  // G06: feature is strictly ahead of main, so merging fast-forwards.
  "g06-bring-it-together": () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      { "feature.txt": "Invite teammates\n" },
      "m06f001",
      "Add invite flow",
      "2026-01-02T09:10:00.000Z",
    );
    state = commitFiles(
      state,
      { "README.md": "# Pulse\n\nInvites shipped.\n" },
      "m06f002",
      "Document invites",
      "2026-01-02T09:20:00.000Z",
    );
    return switchBranch(state, "main");
  },
  // G07: divergent branches, so the merge needs a real merge commit.
  "g07-real-merge": () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      { "feature.txt": "New nav\n" },
      "m07f001",
      "Add navigation",
      "2026-01-02T09:10:00.000Z",
    );
    state = switchBranch(state, "main");
    return commitFiles(
      state,
      { "main.txt": "Hero copy\n" },
      "m07m001",
      "Update hero copy",
      "2026-01-02T09:20:00.000Z",
    );
  },
  // G08: both branches rewrite the same README line.
  "g08-same-line": () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      { "README.md": "# Pulse\n\nFeature: dark mode.\n" },
      "m08f001",
      "Feature dark mode",
      "2026-01-02T09:10:00.000Z",
    );
    state = switchBranch(state, "main");
    return commitFiles(
      state,
      { "README.md": "# Pulse\n\nMain: light mode default.\n" },
      "m08m001",
      "Main light mode",
      "2026-01-02T09:20:00.000Z",
    );
  },
  // G09: the player inherits a conflicted merge that they want to abandon.
  "g09-abort-and-retry": () => {
    let state = seedPulseRepository();
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      { "README.md": "# Pulse\n\nFeature wording.\n" },
      "m09f001",
      "Feature wording",
      "2026-01-02T09:10:00.000Z",
    );
    state = switchBranch(state, "main");
    state = commitFiles(
      state,
      { "README.md": "# Pulse\n\nMain wording.\n" },
      "m09m001",
      "Main wording",
      "2026-01-02T09:20:00.000Z",
    );
    return mergeBranch(state, "feature", {
      commitId: "m09merge1",
      author: "Maya",
      timestamp: "2026-01-02T09:30:00.000Z",
    }).state;
  },
  // G10: edits in different paragraphs merge automatically.
  "g10-parallel-edits": () => {
    let state = seedPulseRepository();
    state = commitFiles(
      state,
      {
        "README.md": "# Pulse\n\nIntro paragraph.\n\nMiddle section.\n\nFooter notes.\n",
      },
      "m10base1",
      "Expand README",
      "2026-01-02T09:05:00.000Z",
    );
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      {
        "README.md":
          "# Pulse\n\nIntro paragraph.\n\nMiddle section.\n\nFooter notes: feature tips.\n",
      },
      "m10f001",
      "Add feature tips",
      "2026-01-02T09:10:00.000Z",
    );
    state = switchBranch(state, "main");
    return commitFiles(
      state,
      {
        "README.md":
          "# Pulse\n\nIntro paragraph: main overview.\n\nMiddle section.\n\nFooter notes.\n",
      },
      "m10m001",
      "Clarify overview",
      "2026-01-02T09:20:00.000Z",
    );
  },
  // G11: a good change landed with a useless commit message.
  "g11-wrong-message": () => {
    const state = seedPulseRepository();
    return commitFiles(
      state,
      { "app.js": 'console.log("Pulse loaded");\nvalidateProfile();\n' },
      "m11a001",
      "wip stuff",
      "2026-01-02T09:10:00.000Z",
    );
  },
  // G12: README staged, plus a further unstaged edit that must survive.
  "g12-unstage-safely": () => {
    let state = seedPulseRepository();
    state = writeFile(state, "README.md", "# Pulse\n\nStaged README notes.\n");
    state = stageFile(state, "README.md");
    state = writeFile(
      state,
      "style.css",
      `${state.workingTree.get("style.css") ?? ""}/* staged style */\n`,
    );
    state = stageFile(state, "style.css");
    return writeFile(
      state,
      "README.md",
      "# Pulse\n\nStaged README notes.\n\nOne more uncommitted thought.\n",
    );
  },
  // G13: one bad unstaged edit next to one worth keeping.
  "g13-discard-bad-edit": () => {
    let state = seedPulseRepository();
    state = writeFile(state, "index.html", "<!doctype html>\n<!-- broken experiment -->\n");
    return writeFile(
      state,
      "style.css",
      `${state.workingTree.get("style.css") ?? ""}/* keep this */\n`,
    );
  },
  // G14: a bad commit is already shared, with a later unrelated commit on top.
  "g14-revert-shared": () => {
    let state = seedPulseRepository();
    state = commitFiles(
      state,
      { "app.js": 'console.log("Pulse loaded");\nloadDashboard();\n' },
      "m14a001",
      "Add dashboard loader",
      "2026-01-02T09:10:00.000Z",
    );
    state = commitFiles(
      state,
      {
        "app.js":
          'console.log("Pulse loaded");\nloadDashboard();\nthrow new Error("dashboard crashed");\n',
      },
      "m14a002",
      "Speed up dashboard",
      "2026-01-02T09:20:00.000Z",
    );
    return commitFiles(
      state,
      { "README.md": "# Pulse\n\nDashboard notes.\n" },
      "m14a003",
      "Document dashboard",
      "2026-01-02T09:30:00.000Z",
    );
  },
  // G15: a feature branch was deleted, leaving its commit unreachable.
  "g15-where-did-it-go": () => {
    let state = seedPulseRepository();
    state = commitFiles(
      state,
      { "README.md": "# Pulse\n\nSearch shipped.\n" },
      "m15a001",
      "Document search",
      "2026-01-02T09:10:00.000Z",
    );
    state = createAndSwitchBranch(state, "feature");
    state = commitFiles(
      state,
      { "search.ts": "export const filter = () => {};\n" },
      "m15f001",
      "Add search filters",
      "2026-01-02T09:20:00.000Z",
    );
    state = switchBranch(state, "main");
    const branches = new Map(state.branches);
    branches.delete("feature");
    return { ...state, branches };
  },
};

/** Build a challenge's deterministic starting repository. */
export function seedAdvancedSandboxRepository(seedId: AdvancedSandboxSeedId): RepositoryState {
  const seed = SEEDS[seedId];
  if (seed === undefined) {
    throw new Error(`Unknown sandbox seed '${String(seedId)}'.`);
  }
  return seed();
}

function evaluateG01(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g01-what-changed"]();
  const head = getHeadCommit(state);
  const baseStyle = seeded.commits.get(SEED_COMMIT_ID)?.snapshot.get("style.css");
  return [
    {
      id: "commit",
      label: "Created a commit",
      passed: head !== undefined && head.id !== SEED_COMMIT_ID,
    },
    {
      id: "staged-only",
      label: "Committed the staged index.html change",
      passed: head?.snapshot.get("index.html") === seeded.index.get("index.html"),
    },
    {
      id: "unstaged-kept",
      label: "Kept the style.css edit out of the commit and in the working tree",
      passed:
        head !== undefined &&
        head.id !== SEED_COMMIT_ID &&
        head.snapshot.get("style.css") === baseStyle &&
        state.workingTree.get("style.css") === seeded.workingTree.get("style.css"),
    },
  ];
}

function evaluateG02(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g02-project-timeline"]();
  const priced = [...seeded.commits.values()].find(
    (commit) => commit.message === "Add pricing page",
  );
  const seededMain = seeded.branches.get("main");
  const audit = state.branches.get("audit");
  return [
    {
      id: "branch",
      label: "Created the audit branch",
      passed: audit !== undefined,
    },
    {
      id: "at-commit",
      label: "audit points at the pricing commit",
      passed: priced !== undefined && audit === priced.id,
    },
    {
      id: "main-unmoved",
      label: "Left main at the latest commit",
      passed: state.branches.get("main") === seededMain,
    },
  ];
}

const GENERIC_MESSAGES = new Set(["update", "updates", "change", "changes", "wip", "fix", "stuff"]);

/** A message counts as meaningful when it is specific enough to describe a change. */
function meaningfulMessage(message: string | undefined): boolean {
  const trimmed = (message ?? "").trim();
  return trimmed.length >= 10 && !GENERIC_MESSAGES.has(trimmed.toLowerCase());
}

function evaluateG03(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g03-better-snapshot"]();
  const head = getHeadCommit(state);
  const committed = head !== undefined && head.id !== SEED_COMMIT_ID;
  const baseStyle = seeded.commits.get(SEED_COMMIT_ID)?.snapshot.get("style.css");
  return [
    {
      id: "readme-committed",
      label: "Committed the README edit",
      passed: committed && head.snapshot.get("README.md") === seeded.workingTree.get("README.md"),
    },
    {
      id: "css-not-committed",
      label: "Left style.css out of the commit",
      passed: committed && head.snapshot.get("style.css") === baseStyle,
    },
    {
      id: "css-kept",
      label: "Kept the style.css edit in the working tree",
      passed: state.workingTree.get("style.css") === seeded.workingTree.get("style.css"),
    },
    {
      id: "message",
      label: "Wrote a meaningful commit message",
      passed: committed && meaningfulMessage(head.message),
    },
  ];
}

function evaluateG04(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g04-dont-touch-production"]();
  const main = state.branches.get("main");
  const experiment = state.branches.get("experiment");
  const workElsewhere = experiment !== undefined && experiment !== main;
  return [
    {
      id: "experiment",
      label: "Created the experiment branch",
      passed: experiment !== undefined,
    },
    {
      id: "branch-commit",
      label: "Committed on experiment",
      passed: workElsewhere,
    },
    {
      id: "main-unmoved",
      label: "main still points at the original commit",
      passed: main === seeded.branches.get("main"),
    },
    {
      id: "back",
      label: "Returned to main with a clean tree",
      passed:
        workElsewhere &&
        state.head.type === "branch" &&
        state.head.name === "main" &&
        getStatus(state).clean,
    },
  ];
}

function evaluateG05(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g05-two-versions"]();
  const mainTip = seeded.branches.get("main");
  const featureTip = seeded.branches.get("feature");
  const split =
    mainTip !== undefined && featureTip !== undefined
      ? findMergeBase(seeded, mainTip, featureTip)
      : null;
  return [
    {
      id: "base-branch",
      label: "Created the base branch",
      passed: state.branches.get("base") !== undefined,
    },
    {
      id: "at-split",
      label: "base points at the shared ancestor",
      passed: split !== null && state.branches.get("base") === split,
    },
    {
      id: "main-unmoved",
      label: "Left main where it was",
      passed: state.branches.get("main") === mainTip,
    },
  ];
}

function evaluateG06(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g06-bring-it-together"]();
  const featureTip = seeded.branches.get("feature");
  const head = getHeadCommit(state);
  return [
    {
      id: "main-moved",
      label: "main moved to feature's tip",
      passed: featureTip !== undefined && state.branches.get("main") === featureTip,
    },
    {
      id: "fast-forward",
      label: "No merge commit was created",
      passed: head !== undefined && head.id === featureTip && head.parents.length === 1,
    },
    { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
  ];
}

function evaluateG07(state: RepositoryState): AdvancedChallengeCheck[] {
  const head = getHeadCommit(state);
  return [
    {
      id: "two-parents",
      label: "Created a merge commit with two parents",
      passed: (head?.parents.length ?? 0) === 2,
    },
    {
      id: "both-changes",
      label: "Kept both branches' changes",
      passed: head?.snapshot.has("feature.txt") === true && head.snapshot.has("main.txt") === true,
    },
    {
      id: "merge-message",
      label: "The commit records the merged branch",
      passed: head?.message.startsWith("Merge branch 'feature'") === true,
    },
    { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
  ];
}

function evaluateG08(state: RepositoryState): AdvancedChallengeCheck[] {
  const head = getHeadCommit(state);
  const readme = state.workingTree.get("README.md") ?? "";
  const hasMarkers = ["<<<<<<<", "=======", ">>>>>>>"].some((marker) => readme.includes(marker));
  return [
    {
      id: "merged",
      label: "Committed the merge",
      passed: (head?.parents.length ?? 0) === 2,
    },
    {
      id: "no-markers",
      label: "Removed the conflict markers",
      passed: !hasMarkers,
    },
    {
      id: "both-ideas",
      label: "Kept both ideas in README.md",
      passed: readme.includes("dark mode") && readme.includes("light mode"),
    },
    { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
  ];
}

function sameFiles(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [path, contents] of a) {
    if (b.get(path) !== contents) {
      return false;
    }
  }
  return true;
}

function evaluateG09(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g09-abort-and-retry"]();
  const mainTip = seeded.branches.get("main");
  const mainSnapshot = mainTip === undefined ? undefined : seeded.commits.get(mainTip)?.snapshot;
  const head = getHeadCommit(state);
  return [
    {
      id: "no-merge",
      label: "No merge in progress",
      passed: state.merge === null,
    },
    {
      id: "main-restored",
      label: "main is back to its pre-merge files",
      passed:
        mainSnapshot !== undefined &&
        head?.id === mainTip &&
        sameFiles(state.workingTree, mainSnapshot) &&
        sameFiles(state.index, mainSnapshot),
    },
    { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
  ];
}

function evaluateG10(state: RepositoryState): AdvancedChallengeCheck[] {
  const head = getHeadCommit(state);
  const readme = state.workingTree.get("README.md") ?? "";
  return [
    {
      id: "merged",
      label: "Created a merge commit",
      passed: (head?.parents.length ?? 0) === 2,
    },
    {
      id: "main-edit",
      label: "Kept main's overview edit",
      passed: readme.includes("main overview"),
    },
    {
      id: "feature-edit",
      label: "Kept feature's tips edit",
      passed: readme.includes("feature tips"),
    },
    {
      id: "no-conflict",
      label: "Merged without conflict markers",
      passed: !["<<<<<<<", "=======", ">>>>>>>"].some((marker) => readme.includes(marker)),
    },
    { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
  ];
}

function evaluateG11(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g11-wrong-message"]();
  const seededHead = getHeadCommit(seeded);
  const head = getHeadCommit(state);
  return [
    {
      id: "message-changed",
      label: "Rewrote the commit message",
      passed:
        head !== undefined &&
        seededHead !== undefined &&
        head.id !== seededHead.id &&
        head.message !== seededHead.message &&
        meaningfulMessage(head.message),
    },
    {
      id: "change-kept",
      label: "Kept the same snapshot",
      passed:
        head !== undefined &&
        seededHead !== undefined &&
        head.snapshot.get("app.js") === seededHead.snapshot.get("app.js"),
    },
    {
      id: "no-new-commit",
      label: "Replaced the commit instead of adding one",
      passed:
        head !== undefined &&
        seededHead !== undefined &&
        head.parents.length === 1 &&
        head.parents[0] === seededHead.parents[0],
    },
  ];
}

function evaluateG12(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g12-unstage-safely"]();
  const headSnapshot = seeded.commits.get(SEED_COMMIT_ID)?.snapshot ?? new Map();
  return [
    {
      id: "readme-unstaged",
      label: "README.md is out of the index",
      passed: state.index.get("README.md") === headSnapshot.get("README.md"),
    },
    {
      id: "readme-kept",
      label: "The README working-tree edit was not lost",
      passed: state.workingTree.get("README.md") === seeded.workingTree.get("README.md"),
    },
    {
      id: "style-still-staged",
      label: "style.css stayed staged",
      passed: state.index.get("style.css") === seeded.index.get("style.css"),
    },
  ];
}

function evaluateG13(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g13-discard-bad-edit"]();
  const headSnapshot = seeded.commits.get(SEED_COMMIT_ID)?.snapshot ?? new Map();
  const head = getHeadCommit(state);
  return [
    {
      id: "index-restored",
      label: "index.html is back to its committed version",
      passed: state.workingTree.get("index.html") === headSnapshot.get("index.html"),
    },
    {
      id: "style-kept",
      label: "Kept the style.css edit",
      passed: state.workingTree.get("style.css") === seeded.workingTree.get("style.css"),
    },
    {
      id: "nothing-staged",
      label: "Nothing was staged by the discard",
      passed: sameFiles(state.index, headSnapshot),
    },
    {
      id: "head-unmoved",
      label: "No commit was created",
      passed: head?.id === SEED_COMMIT_ID,
    },
  ];
}

function evaluateG14(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g14-revert-shared"]();
  const bad = [...seeded.commits.values()].find(
    (commit) => commit.message === "Speed up dashboard",
  );
  const beforeBad = bad?.parents[0] === undefined ? undefined : seeded.commits.get(bad.parents[0]);
  const head = getHeadCommit(state);
  return [
    {
      id: "content-restored",
      label: "app.js is back to its pre-bug content",
      passed:
        beforeBad !== undefined &&
        head?.snapshot.get("app.js") === beforeBad.snapshot.get("app.js"),
    },
    {
      id: "history-kept",
      label: "The bad commit is still in the history",
      passed:
        bad !== undefined &&
        state.commits.has(bad.id) &&
        head !== undefined &&
        isAncestor(state, bad.id, head.id),
    },
    {
      id: "revert-commit",
      label: "Recorded a revert commit",
      passed: head?.message.startsWith('Revert "Speed up dashboard"') === true,
    },
    {
      id: "later-kept",
      label: "Kept the later README commit",
      passed: head?.snapshot.get("README.md") === "# Pulse\n\nDashboard notes.\n",
    },
    { id: "clean", label: "Working tree is clean", passed: getStatus(state).clean },
  ];
}

function evaluateG15(state: RepositoryState): AdvancedChallengeCheck[] {
  const seeded = SEEDS["g15-where-did-it-go"]();
  const lost = [...seeded.commits.values()].find(
    (commit) => commit.message === "Add search filters",
  );
  const recovered = state.branches.get("recovered");
  const recoveredCommit = recovered === undefined ? undefined : state.commits.get(recovered);
  return [
    {
      id: "recovered",
      label: "Recreated the branch",
      passed: recovered !== undefined,
    },
    {
      id: "at-lost",
      label: "recovered points at the lost commit",
      passed: lost !== undefined && recovered === lost.id,
    },
    {
      id: "commit-intact",
      label: "The recovered commit still has its files",
      passed: recoveredCommit?.snapshot.get("search.ts") === "export const filter = () => {};\n",
    },
    {
      id: "main-unmoved",
      label: "Left main where it was",
      passed: state.branches.get("main") === seeded.branches.get("main"),
    },
  ];
}

const EVALUATORS: Record<string, (state: RepositoryState) => AdvancedChallengeCheck[]> = {
  "g01-what-changed": evaluateG01,
  "g02-project-timeline": evaluateG02,
  "g03-better-snapshot": evaluateG03,
  "g04-dont-touch-production": evaluateG04,
  "g05-two-versions": evaluateG05,
  "g06-bring-it-together": evaluateG06,
  "g07-real-merge": evaluateG07,
  "g08-same-line": evaluateG08,
  "g09-abort-and-retry": evaluateG09,
  "g10-parallel-edits": evaluateG10,
  "g11-wrong-message": evaluateG11,
  "g12-unstage-safely": evaluateG12,
  "g13-discard-bad-edit": evaluateG13,
  "g14-revert-shared": evaluateG14,
  "g15-where-did-it-go": evaluateG15,
};

/** Evaluate an advanced challenge from repository state, or null when unknown. */
export function evaluateAdvancedChallenge(
  challengeId: string,
  state: RepositoryState,
): AdvancedChallengeEvaluation | null {
  const evaluate = EVALUATORS[challengeId];
  if (evaluate === undefined) {
    return null;
  }
  const checks = evaluate(state);
  return { complete: checks.every((check) => check.passed), checks };
}

/** How each advanced challenge maps to demonstrated skill (docs/03 §3). */
export const ADVANCED_SANDBOX_SKILL_RULES: Readonly<Record<string, readonly EvidenceRule[]>> = {
  "g01-what-changed": [
    {
      checkId: "commit",
      skill: "committing",
      dimension: "application",
      detail: "Committed staged work in the sandbox",
    },
    {
      checkId: "staged-only",
      skill: "staging",
      dimension: "understanding",
      detail: "Committed exactly what was staged",
    },
    {
      checkId: "unstaged-kept",
      skill: "diff-reading",
      dimension: "understanding",
      detail: "Told staged and unstaged changes apart",
    },
  ],
  "g02-project-timeline": [
    {
      checkId: "branch",
      skill: "branching",
      dimension: "application",
      detail: "Created a branch from a commit",
    },
    {
      checkId: "at-commit",
      skill: "history",
      dimension: "understanding",
      detail: "Found a commit by its message",
    },
    {
      checkId: "main-unmoved",
      skill: "branching",
      dimension: "understanding",
      detail: "Kept main in place while branching elsewhere",
    },
  ],
  "g03-better-snapshot": [
    {
      checkId: "readme-committed",
      skill: "staging",
      dimension: "application",
      detail: "Staged and committed one intended file",
    },
    {
      checkId: "css-not-committed",
      skill: "staging",
      dimension: "understanding",
      detail: "Kept an unrelated edit out of the commit",
    },
    {
      checkId: "message",
      skill: "commit-messages",
      dimension: "understanding",
      detail: "Described the change in the commit message",
    },
  ],
  "g04-dont-touch-production": [
    {
      checkId: "experiment",
      skill: "branching",
      dimension: "application",
      detail: "Created a branch to work on",
    },
    {
      checkId: "branch-commit",
      skill: "committing",
      dimension: "application",
      detail: "Committed on the branch",
    },
    {
      checkId: "main-unmoved",
      skill: "branching",
      dimension: "understanding",
      detail: "Kept production untouched",
    },
    {
      checkId: "back",
      skill: "branch-switching",
      dimension: "understanding",
      detail: "Returned to main cleanly",
    },
  ],
  "g05-two-versions": [
    {
      checkId: "base-branch",
      skill: "branching",
      dimension: "application",
      detail: "Created a branch for the shared ancestor",
    },
    {
      checkId: "at-split",
      skill: "merge-base",
      dimension: "understanding",
      detail: "Found where two branches split",
    },
  ],
  "g06-bring-it-together": [
    {
      checkId: "main-moved",
      skill: "merging",
      dimension: "application",
      detail: "Merged a branch into main",
    },
    {
      checkId: "fast-forward",
      skill: "fast-forward",
      dimension: "understanding",
      detail: "Recognised a fast-forward instead of a merge commit",
    },
  ],
  "g07-real-merge": [
    {
      checkId: "two-parents",
      skill: "merging",
      dimension: "application",
      detail: "Created a real merge commit",
    },
    {
      checkId: "both-changes",
      skill: "merging",
      dimension: "understanding",
      detail: "Combined both branch snapshots",
    },
    {
      checkId: "merge-message",
      skill: "merge-commits",
      dimension: "understanding",
      detail: "Read the merge commit's recorded source",
    },
  ],
  "g08-same-line": [
    {
      checkId: "merged",
      skill: "merging",
      dimension: "application",
      detail: "Finished a conflicted merge",
    },
    {
      checkId: "no-markers",
      skill: "conflict-resolution",
      dimension: "application",
      detail: "Cleared the conflict markers",
    },
    {
      checkId: "both-ideas",
      skill: "conflict-resolution",
      dimension: "understanding",
      detail: "Combined both sides instead of picking one",
    },
  ],
  "g09-abort-and-retry": [
    {
      checkId: "no-merge",
      skill: "merge-abort",
      dimension: "application",
      detail: "Aborted an in-progress merge",
    },
    {
      checkId: "main-restored",
      skill: "merge-abort",
      dimension: "understanding",
      detail: "Restored the branch's pre-merge state",
    },
  ],
  "g10-parallel-edits": [
    {
      checkId: "merged",
      skill: "merging",
      dimension: "application",
      detail: "Merged parallel edits",
    },
    {
      checkId: "feature-edit",
      skill: "three-way-merge",
      dimension: "understanding",
      detail: "Kept both sides of a non-overlapping merge",
    },
  ],
  "g11-wrong-message": [
    {
      checkId: "message-changed",
      skill: "amend",
      dimension: "application",
      detail: "Rewrote the last commit message",
    },
    {
      checkId: "no-new-commit",
      skill: "history-rewriting",
      dimension: "understanding",
      detail: "Replaced the commit instead of stacking another one",
    },
  ],
  "g12-unstage-safely": [
    {
      checkId: "readme-unstaged",
      skill: "unstaging",
      dimension: "application",
      detail: "Removed one file from the index",
    },
    {
      checkId: "readme-kept",
      skill: "unstaging",
      dimension: "understanding",
      detail: "Kept working-tree content while unstaging",
    },
    {
      checkId: "style-still-staged",
      skill: "selective-staging",
      dimension: "understanding",
      detail: "Left the other staged file alone",
    },
  ],
  "g13-discard-bad-edit": [
    {
      checkId: "index-restored",
      skill: "restore",
      dimension: "application",
      detail: "Discarded one working-tree edit",
    },
    {
      checkId: "style-kept",
      skill: "restore",
      dimension: "understanding",
      detail: "Scoped the discard to a single file",
    },
    {
      checkId: "nothing-staged",
      skill: "index-awareness",
      dimension: "understanding",
      detail: "Discarded without staging anything",
    },
  ],
  "g14-revert-shared": [
    {
      checkId: "content-restored",
      skill: "revert",
      dimension: "application",
      detail: "Undid a bad commit with a new commit",
    },
    {
      checkId: "history-kept",
      skill: "revert",
      dimension: "transfer",
      detail: "Preserved shared history instead of rewriting it",
    },
  ],
  "g15-where-did-it-go": [
    {
      checkId: "recovered",
      skill: "reflog-recovery",
      dimension: "application",
      detail: "Recreated a branch from a lost commit",
    },
    {
      checkId: "at-lost",
      skill: "reflog-recovery",
      dimension: "understanding",
      detail: "Found the commit id in the reflog",
    },
  ],
};

export const ADVANCED_SANDBOX_CHALLENGES: readonly AdvancedSandboxChallenge[] = [
  {
    id: "g01-what-changed",
    title: "What changed?",
    goal: "Commit exactly the staged change and leave the unstaged edit alone.",
    briefing:
      "index.html is already staged, while style.css only has an unstaged edit. A commit takes what is staged - read both diffs before you commit.",
    seedId: "g01-what-changed",
    hints: [
      "Run git status, then compare git diff with git diff --staged.",
      "git diff shows edits that are not staged; git diff --staged shows exactly what the next commit would contain.",
      'Try: git diff --staged, then git commit -m "Update homepage heading"',
    ],
  },
  {
    id: "g02-project-timeline",
    title: "The project timeline",
    goal: "Find the commit that added the pricing page and create a branch named audit at it.",
    seedId: "g02-project-timeline",
    hints: [
      "Run git log --oneline and read the commit messages.",
      "Each log line starts with a commit id - that id is what a branch points at.",
      "Try: git log --oneline, then git branch audit <commit-id>",
    ],
  },
  {
    id: "g03-better-snapshot",
    title: "A better snapshot",
    goal: "Stage only README.md and commit it with a message that says what changed.",
    seedId: "g03-better-snapshot",
    hints: [
      "git status lists both files - only one belongs in this commit.",
      "git add takes a path, so you choose exactly what the snapshot contains.",
      'Try: git add README.md, then git commit -m "Document keyboard shortcuts"',
    ],
  },
  {
    id: "g04-dont-touch-production",
    title: "Don't touch production",
    goal: "Create a branch named experiment, commit there, and return to main. main must not move.",
    briefing:
      "main is production here. A branch is a movable pointer, not a copy of the folder: a commit advances only the branch you are on.",
    seedId: "g04-dont-touch-production",
    hints: [
      "Create and switch to the branch in one step.",
      "A commit advances the branch you are on - main only moves when you commit on main.",
      'Try: git switch -c experiment, edit a file, git add <file>, git commit -m "Try a change", git switch main',
    ],
  },
  {
    id: "g05-two-versions",
    title: "Two versions, one product",
    goal: "Find where main and feature split and create a branch named base at that commit.",
    briefing:
      "Both branches moved on from a shared commit. That shared ancestor is the merge base - where the two versions started.",
    seedId: "g05-two-versions",
    hints: [
      "Switch between the branches and read each git log; look for the last commit they share.",
      "Branches are pointers into one history, not copies. Their shared ancestor is the merge base.",
      "Try: git switch feature, git log --oneline, git switch main, then git branch base <shared-commit-id>",
    ],
  },
  {
    id: "g06-bring-it-together",
    title: "Bring it together",
    goal: "Merge feature into main; it should fast-forward with no merge commit.",
    briefing:
      "feature is ahead of main and main has no commits that feature lacks. Git can simply move main's pointer forward - a fast-forward.",
    seedId: "g06-bring-it-together",
    hints: [
      "Check the graph: main has no commits that feature lacks.",
      "When the target is strictly ahead, a merge moves the pointer instead of creating a commit.",
      "Try: git merge feature, then git log --oneline",
    ],
  },
  {
    id: "g07-real-merge",
    title: "A real merge",
    goal: "Merge feature into main and inspect the two-parent commit.",
    briefing:
      "main and feature diverged: each has a commit the other lacks. Git combines both histories into a merge commit with two parents.",
    seedId: "g07-real-merge",
    hints: [
      "Both branches moved, so a fast-forward is impossible: check the commit graph.",
      "A three-way merge creates one commit with two parents, one from each branch.",
      "Try: git merge feature, then git log --oneline",
    ],
  },
  {
    id: "g08-same-line",
    title: "Same line, different ideas",
    goal: "Merge feature, resolve the conflict by keeping both ideas, and commit.",
    briefing:
      "main and feature edited the same README line. Git stops instead of guessing and writes conflict markers into the file; you choose the final text.",
    seedId: "g08-same-line",
    hints: [
      "git merge feature stops: git status shows the unmerged path.",
      "Edit the file to keep both ideas, delete the marker lines, then stage it to mark it resolved.",
      'Try: git merge feature, edit README.md, git add README.md, git commit -m "Resolve README conflict"',
    ],
  },
  {
    id: "g09-abort-and-retry",
    title: "Abort and retry",
    goal: "Abort the merge and return main to its clean pre-merge state.",
    briefing:
      "A conflicted merge is already in progress and you have decided not to keep it. Aborting restores main exactly as it was; you can merge again afterwards.",
    seedId: "g09-abort-and-retry",
    hints: [
      "git status shows unmerged paths and offers a way out.",
      "git merge --abort clears the merge state and restores HEAD's snapshot.",
      "Try: git status, then git merge --abort",
    ],
  },
  {
    id: "g10-parallel-edits",
    title: "Parallel edits",
    goal: "Merge feature; both README edits must survive without a conflict.",
    briefing:
      "main edited the intro while feature edited the footer. The edits touch different hunks, so Git can combine them automatically.",
    seedId: "g10-parallel-edits",
    hints: [
      "The edits touch different paragraphs - merge and watch both appear.",
      "Git merges non-overlapping hunks automatically; only overlapping lines need you.",
      "Try: git merge feature, then read README.md",
    ],
  },
  {
    id: "g11-wrong-message",
    title: "The wrong message",
    goal: "Rewrite the last commit's message to describe the change; keep the change itself.",
    seedId: "g11-wrong-message",
    hints: [
      "The change is fine; only the message is wrong. Don't create another commit.",
      "git commit --amend replaces the last commit instead of adding a new one.",
      'Try: git commit --amend -m "Validate profile names"',
    ],
  },
  {
    id: "g12-unstage-safely",
    title: "Unstage without losing work",
    goal: "Unstage README.md but keep its edit in the working tree.",
    briefing:
      "README.md and style.css are staged, and README.md has a further unstaged edit. Only README.md should leave the index - nothing on disk may be lost.",
    seedId: "g12-unstage-safely",
    hints: [
      "git status shows README.md staged. Unstaging must not touch the file on disk.",
      "restore --staged copies HEAD back into the index only; the working tree keeps your edit.",
      "Try: git restore --staged README.md (same as git reset -- README.md)",
    ],
  },
  {
    id: "g13-discard-bad-edit",
    title: "Discard a bad edit",
    goal: "Discard the index.html edit and keep the style.css edit.",
    briefing:
      "Both files have unstaged edits, but only index.html is a bad experiment. restore copies content from a source into the working tree - by default from the index.",
    seedId: "g13-discard-bad-edit",
    hints: [
      "git status lists both files; only one is a bad edit.",
      "git restore copies from a source into the working tree - by default from the index.",
      "Try: git restore index.html",
    ],
  },
  {
    id: "g14-revert-shared",
    title: "Undo a shared commit safely",
    goal: "Undo the bad commit's change without rewriting history.",
    briefing:
      "Teammates already have this commit. Undo its effect with a new commit instead of moving or deleting history they depend on.",
    seedId: "g14-revert-shared",
    hints: [
      "The bad commit is already shared: deleting or rewriting it would break everyone else.",
      "git revert records a new commit that applies the opposite change.",
      "Try: git log --oneline, then git revert <bad-commit-id>",
    ],
  },
  {
    id: "g15-where-did-it-go",
    title: "Where did it go?",
    goal: "Recover the lost commit by creating a branch named recovered at it.",
    briefing:
      "A branch was deleted and its commit looks gone, but the object is still in the repository. The reflog is the map back to it.",
    seedId: "g15-where-did-it-go",
    hints: [
      "git reflog lists commits even when no branch points at them.",
      "A branch is just a pointer: recreate one at the lost commit id.",
      "Try: git reflog, then git branch recovered <commit-id>",
    ],
  },
];
