import { executeAdvancedCommand } from "./advancedCommands.ts";
import {
  createAndSwitchBranch,
  createBranch,
  createBranchAt,
  formatBranchList,
  switchBranch,
} from "./branches.ts";
import { createCommit, nextCommitId } from "./commit.ts";
import { getDiffOutput } from "./diff.ts";
import { formatGitLog } from "./log.ts";
import { abortMerge, mergeBranch } from "./merge.ts";
import { formatGitReflog } from "./reflog.ts";
import { getHeadCommit, getHeadSnapshot, stageFile } from "./repository.ts";
import { resolveCommitish } from "./revisions.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";
import {
  amendCommit,
  type ResetMode,
  resetPaths,
  resetRepository,
  restorePath,
  revertCommit,
} from "./undo.ts";

export interface CommandResult {
  readonly ok: boolean;
  /** Human-readable output lines joined by \n. Empty on silent success (like real `git add`). */
  readonly output: string;
  /**
   * New state on success, and after a merge conflict (a normal recoverable
   * state, reported in `output`); the unchanged input state on failure.
   */
  readonly state: RepositoryState;
}

export interface ExecuteGitCommandOptions {
  /** Injected commit metadata for `git commit`; deterministic fallbacks apply when omitted. */
  readonly commitId?: string;
  readonly author?: string;
  readonly timestamp?: string;
}

const KNOWN_SUBCOMMANDS = [
  "status",
  "add",
  "commit",
  "diff",
  "log",
  "branch",
  "switch",
  "checkout",
  "merge",
  "rebase",
  "stash",
  "restore",
  "reset",
  "cherry-pick",
  "revert",
  "remote",
  "fetch",
  "push",
  "pull",
  "reflog",
  "show",
  "blame",
] as const;

/** Split a command line on whitespace, honouring single and double quotes. */
function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: string | null = null;
  let escaped = false;
  let hasCurrent = false;
  for (const ch of input) {
    if (escaped) {
      current += ch;
      escaped = false;
      hasCurrent = true;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote !== null) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      hasCurrent = true;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      hasCurrent = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (hasCurrent) {
        tokens.push(current);
        current = "";
        hasCurrent = false;
      }
      continue;
    }
    current += ch;
    hasCurrent = true;
  }
  if (escaped) {
    current += "\\";
  }
  if (hasCurrent) {
    tokens.push(current);
  }
  return tokens;
}

function editDistance(a: string, b: string): number {
  const lengths: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    const row = lengths[i];
    if (!row) {
      continue;
    }
    for (let j = 1; j <= b.length; j++) {
      row[j] =
        a.charAt(i - 1) === b.charAt(j - 1)
          ? (lengths[i - 1]?.[j - 1] ?? 0)
          : 1 + Math.min(lengths[i - 1]?.[j - 1] ?? 0, lengths[i - 1]?.[j] ?? 0, row[j - 1] ?? 0);
    }
  }
  return lengths[a.length]?.[b.length] ?? 0;
}

function fail(state: RepositoryState, output: string): CommandResult {
  return { ok: false, output, state };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Format `git status` output derived from the actual simulated state. */
export function formatGitStatus(state: RepositoryState): string {
  const status = getStatus(state);
  const headLine =
    status.branch !== null
      ? state.commits.size === 0
        ? `No commits yet on ${status.branch}`
        : `On branch ${status.branch}`
      : `HEAD detached at ${status.detachedCommitId ?? ""}`;

  const mergeLines: string[] = [];
  if (state.merge !== null) {
    if (status.unmerged.length > 0) {
      mergeLines.push(
        "You have unmerged paths.",
        '  (fix conflicts and run "git commit")',
        '  (use "git merge --abort" to abort the merge)',
        "",
        "Unmerged paths:",
        '  (use "git add <file>..." to mark resolution)',
        ...status.unmerged.map((path) => `  both modified:   ${path}`),
      );
    } else {
      mergeLines.push(
        "All conflicts fixed but you are still merging.",
        '  (use "git commit" to conclude the merge)',
      );
    }
  }

  if (status.clean) {
    const cleanLine =
      state.commits.size === 0 ? "nothing to commit yet" : "nothing to commit, working tree clean";
    return `${headLine}\n${cleanLine}`;
  }

  const headSnapshot = getHeadSnapshot(state);
  const describe = (path: string, contents: string | undefined): string => {
    if (headSnapshot.get(path) === undefined && contents !== undefined) {
      return `new file: ${path}`;
    }
    if (contents === undefined) {
      return `deleted: ${path}`;
    }
    return `modified: ${path}`;
  };

  const sections: string[] = [];
  const staged = status.entries.filter((entry) => entry.staged);
  if (staged.length > 0) {
    const lines = staged.map((entry) => `  ${describe(entry.path, state.index.get(entry.path))}`);
    sections.push(`Changes to be committed:\n${lines.join("\n")}`);
  }
  const unstaged = status.entries.filter((entry) => entry.modified && !entry.untracked);
  if (unstaged.length > 0) {
    const lines = unstaged.map(
      (entry) => `  ${describe(entry.path, state.workingTree.get(entry.path))}`,
    );
    sections.push(`Changes not staged for commit:\n${lines.join("\n")}`);
  }
  const untracked = status.entries.filter((entry) => entry.untracked);
  if (untracked.length > 0) {
    const lines = untracked.map((entry) => `  ${entry.path}`);
    sections.push(`Untracked files:\n${lines.join("\n")}`);
  }
  return [headLine, ...mergeLines, ...sections].join("\n");
}

/**
 * Execute one allowlisted simulated Git command against the repository state.
 * Supported: `git status`, `git add <path>` (or `git add .`),
 * `git commit -m "<message>"`. Anything else fails honestly and leaves the
 * state untouched. No input is ever passed to a host shell.
 */
export function executeGitCommand(
  state: RepositoryState,
  rawInput: string,
  options: ExecuteGitCommandOptions = {},
): CommandResult {
  const tokens = tokenize(rawInput.trim());
  if (tokens.length === 0) {
    return fail(state, "Enter a command, or try 'git status'.");
  }
  if (tokens[0] !== "git") {
    return fail(state, `${tokens[0]}: command not found. Try 'git status'.`);
  }
  const subcommand = tokens[1];
  if (subcommand === undefined) {
    return fail(state, "git: no command given. Try 'git status'.");
  }
  const args = tokens.slice(2);

  if (subcommand === "status") {
    if (args.length > 0) {
      return fail(state, `git status: unsupported arguments '${args.join(" ")}'.`);
    }
    return { ok: true, output: formatGitStatus(state), state };
  }

  if (subcommand === "add") {
    if (args.length !== 1) {
      return fail(state, "Usage: git add <path>");
    }
    const target = args[0] ?? "";
    try {
      if (target === ".") {
        let next = state;
        for (const path of state.workingTree.keys()) {
          next = stageFile(next, path);
        }
        return { ok: true, output: "", state: next };
      }
      return { ok: true, output: "", state: stageFile(state, target) };
    } catch (error) {
      return fail(state, error instanceof Error ? error.message : "git add failed.");
    }
  }

  if (subcommand === "commit") {
    let amend = false;
    let message: string | undefined;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--amend") {
        if (amend) {
          return fail(state, "git commit: '--amend' given twice.");
        }
        amend = true;
        continue;
      }
      if (arg === "-m") {
        const value = args[i + 1];
        if (value === undefined || message !== undefined) {
          return fail(state, 'Usage: git commit -m "<message>" [--amend]');
        }
        message = value;
        i++;
        continue;
      }
      return fail(
        state,
        `git commit: unsupported option '${arg}'. Supported: git commit -m "<message>" [--amend]`,
      );
    }
    const commitId = options.commitId ?? nextCommitId(state);
    if (amend) {
      try {
        const next = amendCommit(state, {
          id: commitId,
          author: options.author ?? "Developer",
          timestamp: options.timestamp ?? "2026-01-01T00:00:00.000Z",
          ...(message === undefined ? {} : { message }),
        });
        const amended = getHeadCommit(next);
        return {
          ok: true,
          output: `[${next.head.type === "branch" ? next.head.name : "detached HEAD"} ${commitId.slice(0, 7)}] ${amended?.message ?? ""}`,
          state: next,
        };
      } catch (error) {
        return fail(state, error instanceof Error ? error.message : "git commit --amend failed.");
      }
    }
    if (message === undefined) {
      return fail(state, 'Usage: git commit -m "<message>"');
    }
    try {
      const next = createCommit(state, message, {
        id: commitId,
        author: options.author ?? "Developer",
        timestamp: options.timestamp ?? "2026-01-01T00:00:00.000Z",
      });
      return {
        ok: true,
        output: `[${next.head.type === "branch" ? next.head.name : "detached HEAD"} ${commitId.slice(0, 7)}] ${message.trim()}`,
        state: next,
      };
    } catch (error) {
      return fail(state, error instanceof Error ? error.message : "git commit failed.");
    }
  }

  if (subcommand === "diff") {
    let staged = false;
    let path: string | undefined;
    let afterSeparator = false;
    for (const arg of args) {
      if (afterSeparator || !arg.startsWith("-")) {
        if (path !== undefined) {
          return fail(state, "git diff: only one path is supported.");
        }
        path = arg;
      } else if (arg === "--") {
        afterSeparator = true;
      } else if (arg === "--staged" || arg === "--cached") {
        staged = true;
      } else {
        return fail(
          state,
          `git diff: unsupported option '${arg}'. Supported: git diff [--staged] [<path>]`,
        );
      }
    }
    const diffOptions = path === undefined ? { staged } : { staged, path };
    return { ok: true, output: getDiffOutput(state, diffOptions), state };
  }

  if (subcommand === "log") {
    const oneline = args[0] === "--oneline";
    if (args.length > 1 || (args.length === 1 && !oneline)) {
      return fail(state, "Usage: git log [--oneline]");
    }
    try {
      return { ok: true, output: formatGitLog(state, { oneline }), state };
    } catch (error) {
      return fail(state, errorMessage(error, "git log failed."));
    }
  }

  if (subcommand === "branch") {
    if (args.length === 0) {
      return { ok: true, output: formatBranchList(state), state };
    }
    const name = args[0];
    if (args.length === 1 && name !== undefined && !name.startsWith("-")) {
      try {
        return { ok: true, output: "", state: createBranch(state, name) };
      } catch (error) {
        return fail(state, errorMessage(error, "git branch failed."));
      }
    }
    const startPoint = args[1];
    if (
      args.length === 2 &&
      name !== undefined &&
      !name.startsWith("-") &&
      startPoint !== undefined &&
      !startPoint.startsWith("-")
    ) {
      try {
        return { ok: true, output: "", state: createBranchAt(state, name, startPoint) };
      } catch (error) {
        return fail(state, errorMessage(error, "git branch failed."));
      }
    }
    return fail(state, "Usage: git branch [<name> [<start-point>]]");
  }

  if (subcommand === "switch") {
    const target = args[0];
    try {
      if (args.length === 1 && target !== undefined && !target.startsWith("-")) {
        const next = switchBranch(state, target);
        return {
          ok: true,
          output: next === state ? `Already on '${target}'` : `Switched to branch '${target}'`,
          state: next,
        };
      }
      if (args.length === 2 && target === "-c" && args[1] !== undefined) {
        const name = args[1];
        return {
          ok: true,
          output: `Switched to a new branch '${name}'`,
          state: createAndSwitchBranch(state, name),
        };
      }
    } catch (error) {
      return fail(state, errorMessage(error, "git switch failed."));
    }
    return fail(state, "Usage: git switch <branch> | git switch -c <new-branch>");
  }

  if (subcommand === "checkout") {
    if (args.includes("--")) {
      return fail(
        state,
        "git checkout: restoring files is not supported. Supported: git checkout <branch> | git checkout -b <new-branch> (or use git switch).",
      );
    }
    const target = args[0];
    try {
      if (args.length === 1 && target !== undefined && !target.startsWith("-")) {
        return {
          ok: true,
          output: `Switched to branch '${target}'`,
          state: switchBranch(state, target),
        };
      }
      if (args.length === 2 && target === "-b" && args[1] !== undefined) {
        const name = args[1];
        return {
          ok: true,
          output: `Switched to a new branch '${name}'`,
          state: createAndSwitchBranch(state, name),
        };
      }
    } catch (error) {
      return fail(state, errorMessage(error, "git checkout failed."));
    }
    return fail(
      state,
      "Usage: git checkout <branch> | git checkout -b <new-branch> (or use git switch)",
    );
  }

  if (subcommand === "merge") {
    const branch = args[0];
    if (args.length !== 1 || branch === undefined) {
      return fail(state, "Usage: git merge <branch> | git merge --abort");
    }
    if (branch === "--abort") {
      try {
        return { ok: true, output: "Merge aborted.", state: abortMerge(state) };
      } catch (error) {
        return fail(state, errorMessage(error, "git merge --abort failed."));
      }
    }
    try {
      const outcome = mergeBranch(state, branch, {
        commitId: options.commitId ?? nextCommitId(state),
        author: options.author ?? "Developer",
        timestamp: options.timestamp ?? "2026-01-01T00:00:00.000Z",
      });
      if (outcome.kind === "conflict") {
        const conflicts = outcome.state.merge?.conflicts ?? [];
        return {
          ok: true,
          output: [
            ...conflicts.map((path) => `CONFLICT (content): Merge conflict in ${path}`),
            "Automatic merge failed; fix conflicts and then commit the result.",
          ].join("\n"),
          state: outcome.state,
        };
      }
      const output =
        outcome.kind === "up-to-date"
          ? "Already up to date."
          : outcome.kind === "fast-forward"
            ? "Fast-forward"
            : "Merge made by the 'three-way' strategy.";
      return { ok: true, output, state: outcome.state };
    } catch (error) {
      return fail(state, errorMessage(error, "git merge failed."));
    }
  }

  if (subcommand === "restore") {
    let staged = false;
    let source: "HEAD" | undefined;
    const paths: string[] = [];
    let afterSeparator = false;
    for (const arg of args) {
      if (afterSeparator || !arg.startsWith("-")) {
        paths.push(arg);
        continue;
      }
      if (arg === "--") {
        afterSeparator = true;
      } else if (arg === "--staged") {
        staged = true;
      } else if (arg === "--source=HEAD") {
        source = "HEAD";
      } else {
        return fail(
          state,
          `git restore: unsupported option '${arg}'. Supported: git restore [--staged] [--source=HEAD] [--] <path>...`,
        );
      }
    }
    if (paths.length === 0) {
      return fail(state, "Usage: git restore [--staged] [--source=HEAD] <path>...");
    }
    try {
      let next = state;
      for (const path of paths) {
        next = restorePath(next, path, {
          ...(staged ? { staged: true } : {}),
          ...(source === undefined ? {} : { source }),
        });
      }
      return { ok: true, output: "", state: next };
    } catch (error) {
      return fail(state, errorMessage(error, "git restore failed."));
    }
  }

  if (subcommand === "reset") {
    let mode: ResetMode = "mixed";
    let modeGiven = false;
    const targets: string[] = [];
    let afterSeparator = false;
    for (const arg of args) {
      if (afterSeparator) {
        targets.push(arg);
        continue;
      }
      if (arg === "--") {
        afterSeparator = true;
      } else if (arg === "--mixed" || arg === "--soft" || arg === "--hard") {
        if (modeGiven) {
          return fail(state, "git reset: only one mode may be given.");
        }
        mode = arg.slice(2) as ResetMode;
        modeGiven = true;
      } else if (arg.startsWith("-")) {
        return fail(
          state,
          `git reset: unsupported option '${arg}'. Supported: git reset [--mixed|--hard] [HEAD] [--] [<path>...]`,
        );
      } else {
        targets.push(arg);
      }
    }

    let paths = targets;
    const first = targets[0];
    if (first === "HEAD") {
      paths = targets.slice(1);
    } else if (first !== undefined && (state.branches.has(first) || state.commits.has(first))) {
      return fail(state, `git reset: only HEAD is supported as a commit target, not '${first}'.`);
    }

    try {
      if (paths.length > 0) {
        if (mode !== "mixed") {
          return fail(state, `git reset: '--${mode}' cannot be combined with paths.`);
        }
        return { ok: true, output: "", state: resetPaths(state, paths) };
      }
      const next = resetRepository(state, { mode });
      if (mode !== "hard") {
        return { ok: true, output: "", state: next };
      }
      const head = getHeadCommit(next);
      return {
        ok: true,
        output:
          head === undefined
            ? "HEAD is now at (no commit)"
            : `HEAD is now at ${head.id.slice(0, 7)} ${head.message.split("\n")[0] ?? ""}`,
        state: next,
      };
    } catch (error) {
      return fail(state, errorMessage(error, "git reset failed."));
    }
  }

  if (subcommand === "revert") {
    const target = args[0];
    if (target?.startsWith("-")) {
      return fail(
        state,
        `git revert: unsupported option '${target}'. Supported: git revert <commit>`,
      );
    }
    if (args.length !== 1 || target === undefined) {
      return fail(state, "Usage: git revert <commit>");
    }
    try {
      const targetId = resolveCommitish(state, target);
      const commitId = options.commitId ?? nextCommitId(state);
      const next = revertCommit(state, targetId, {
        id: commitId,
        author: options.author ?? "Developer",
        timestamp: options.timestamp ?? "2026-01-01T00:00:00.000Z",
      });
      const head = getHeadCommit(next);
      return {
        ok: true,
        output: `[${next.head.type === "branch" ? next.head.name : "detached HEAD"} ${commitId.slice(0, 7)}] ${head?.message ?? ""}`,
        state: next,
      };
    } catch (error) {
      return fail(state, errorMessage(error, "git revert failed."));
    }
  }

  if (subcommand === "reflog") {
    const arg = args[0];
    if (arg?.startsWith("-")) {
      return fail(state, `git reflog: unsupported option '${arg}'. Supported: git reflog`);
    }
    if (args.length > 0) {
      return fail(state, "Usage: git reflog");
    }
    return { ok: true, output: formatGitReflog(state), state };
  }

  const advanced = executeAdvancedCommand(state, subcommand, args, options);
  if (advanced !== null) {
    return advanced;
  }

  const suggestion = KNOWN_SUBCOMMANDS.map((known) => ({
    known,
    distance: editDistance(subcommand, known),
  }))
    .filter((candidate) => candidate.distance <= 2)
    .sort((x, y) => x.distance - y.distance)[0]?.known;
  const supported = KNOWN_SUBCOMMANDS.join(", ");
  return fail(
    state,
    suggestion !== undefined
      ? `git: '${subcommand}' is not a git command. Did you mean '${suggestion}'? Supported commands: ${supported}.`
      : `git: '${subcommand}' is not a git command. Supported commands: ${supported}.`,
  );
}
