import { formatBlame } from "./blame.ts";
import { abortCherryPick, cherryPickCommit, continueCherryPick } from "./cherry-pick.ts";
import type { CommandResult, ExecuteGitCommandOptions } from "./commands.ts";
import { abortRebase, continueRebase, skipRebase, startRebase } from "./rebase.ts";
import {
  addRemote,
  fetchRemote,
  formatRemoteList,
  formatRemoteShow,
  formatRemoteVerbose,
  pullBranch,
  pushBranch,
} from "./remotes.ts";
import { getHeadCommit } from "./repository.ts";
import { showCommit } from "./show.ts";
import { applyStash, dropStash, formatStashList, popStash, stashChanges } from "./stash.ts";
import type { RepositoryState } from "./types.ts";

/**
 * Dispatch for the advanced commands (docs/08 §4). Kept in its own module so
 * commands.ts only appends one delegation point; every command here follows
 * the same contract: honest errors, unchanged state on failure, and a
 * recoverable state (not a crash) when Git itself would stop for the player.
 */
export function executeAdvancedCommand(
  state: RepositoryState,
  subcommand: string,
  args: readonly string[],
  _options: ExecuteGitCommandOptions = {},
): CommandResult | null {
  switch (subcommand) {
    case "rebase":
      return rebaseCommand(state, args);
    case "stash":
      return stashCommand(state, args);
    case "cherry-pick":
      return cherryPickCommand(state, args);
    case "remote":
      return remoteCommand(state, args);
    case "fetch":
      return fetchCommand(state, args);
    case "push":
      return pushCommand(state, args);
    case "pull":
      return pullCommand(state, args);
    case "show":
      return showCommand(state, args);
    case "blame":
      return blameCommand(state, args);
    default:
      return null;
  }
}

function fail(state: RepositoryState, output: string): CommandResult {
  return { ok: false, output, state };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

const REBASE_USAGE = "Usage: git rebase <upstream> | git rebase --continue | git rebase --abort";

function rebaseCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const first = args[0];
  if (first === undefined) {
    return fail(state, REBASE_USAGE);
  }
  if (first === "--continue") {
    if (args.length !== 1) {
      return fail(state, REBASE_USAGE);
    }
    try {
      const outcome = continueRebase(state);
      if (outcome.kind === "conflict") {
        const conflicts = outcome.state.rebase?.conflicts ?? [];
        return {
          ok: true,
          output: [
            ...conflicts.map((path) => `CONFLICT (content): Rebase conflict in ${path}`),
            'Resolve the conflicts, stage them with "git add <file>", then run "git rebase --continue".',
          ].join("\n"),
          state: outcome.state,
        };
      }
      const branch = outcome.state.head.type === "branch" ? outcome.state.head.name : "HEAD";
      return {
        ok: true,
        output: `Successfully rebased and updated refs/heads/${branch}.`,
        state: outcome.state,
      };
    } catch (error) {
      return fail(state, errorMessage(error, "git rebase --continue failed."));
    }
  }
  if (first === "--abort") {
    if (args.length !== 1) {
      return fail(state, REBASE_USAGE);
    }
    try {
      return { ok: true, output: "Rebase aborted.", state: abortRebase(state) };
    } catch (error) {
      return fail(state, errorMessage(error, "git rebase --abort failed."));
    }
  }
  if (first === "--skip") {
    try {
      skipRebase();
    } catch (error) {
      return fail(state, errorMessage(error, "git rebase --skip failed."));
    }
  }
  if (first.startsWith("-")) {
    return fail(
      state,
      `git rebase: unsupported option '${first}'. Supported: git rebase <upstream> | --continue | --abort`,
    );
  }
  if (args.length !== 1) {
    return fail(state, REBASE_USAGE);
  }
  try {
    const outcome = startRebase(state, first);
    if (outcome.kind === "conflict") {
      const conflicts = outcome.state.rebase?.conflicts ?? [];
      return {
        ok: true,
        output: [
          ...conflicts.map((path) => `CONFLICT (content): Rebase conflict in ${path}`),
          'Resolve the conflicts, stage them with "git add <file>", then run "git rebase --continue".',
          'To give up, run "git rebase --abort".',
        ].join("\n"),
        state: outcome.state,
      };
    }
    if (outcome.kind === "up-to-date") {
      const branch =
        state.head.type === "branch" ? state.head.name : (getHeadCommit(state)?.id ?? "HEAD");
      return { ok: true, output: `Current branch ${branch} is up to date.`, state };
    }
    if (outcome.kind === "fast-forward") {
      const branch = outcome.state.head.type === "branch" ? outcome.state.head.name : "HEAD";
      return { ok: true, output: `Fast-forwarded ${branch} to ${first}.`, state: outcome.state };
    }
    const branch = outcome.state.head.type === "branch" ? outcome.state.head.name : "HEAD";
    return {
      ok: true,
      output: `Successfully rebased and updated refs/heads/${branch}.`,
      state: outcome.state,
    };
  } catch (error) {
    return fail(state, errorMessage(error, "git rebase failed."));
  }
}

const STASH_USAGE =
  'Usage: git stash | git stash push [-m "<message>"] | git stash list | git stash pop | git stash apply | git stash drop';

function stashCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const action = args[0];
  if (action === undefined) {
    try {
      const next = stashChanges(state);
      return {
        ok: true,
        output: `Saved working directory and index state ${next.stash?.[0]?.message ?? ""}`,
        state: next,
      };
    } catch (error) {
      return fail(state, errorMessage(error, "git stash failed."));
    }
  }
  if (action === "push") {
    let message: string | undefined;
    for (let i = 1; i < args.length; i++) {
      const arg = args[i];
      if (arg === "-m" || arg === "--message") {
        message = args[i + 1];
        if (message === undefined) {
          return fail(state, STASH_USAGE);
        }
        i++;
      } else {
        return fail(
          state,
          `git stash: unsupported option '${arg ?? ""}'. Supported: git stash push [-m "<message>"]`,
        );
      }
    }
    try {
      const next = stashChanges(state, message === undefined ? {} : { message });
      return {
        ok: true,
        output: `Saved working directory and index state ${next.stash?.[0]?.message ?? ""}`,
        state: next,
      };
    } catch (error) {
      return fail(state, errorMessage(error, "git stash failed."));
    }
  }
  if (action === "list") {
    if (args.length !== 1) {
      return fail(state, STASH_USAGE);
    }
    return { ok: true, output: formatStashList(state), state };
  }
  if (action === "pop" || action === "apply" || action === "drop") {
    if (args.length !== 1) {
      return fail(state, STASH_USAGE);
    }
    try {
      const next =
        action === "pop"
          ? popStash(state)
          : action === "apply"
            ? applyStash(state)
            : dropStash(state);
      const output = action === "apply" ? "Applied stash@{0}" : "Dropped refs/stash@{0}";
      return { ok: true, output, state: next };
    } catch (error) {
      return fail(state, errorMessage(error, "git stash failed."));
    }
  }
  if (action.startsWith("-")) {
    return fail(
      state,
      `git stash: unsupported option '${action}'. Supported: git stash | git stash push [-m "<message>"] | git stash list | git stash pop`,
    );
  }
  return fail(state, STASH_USAGE);
}

const CHERRY_PICK_USAGE =
  "Usage: git cherry-pick <commit> | git cherry-pick --continue | git cherry-pick --abort";

function cherryPickCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const first = args[0];
  if (first === undefined) {
    return fail(state, CHERRY_PICK_USAGE);
  }
  if (first === "--continue") {
    if (args.length !== 1) {
      return fail(state, CHERRY_PICK_USAGE);
    }
    try {
      const next = continueCherryPick(state);
      const head = getHeadCommit(next);
      return {
        ok: true,
        output: `[${next.head.type === "branch" ? next.head.name : "detached HEAD"} ${head?.id.slice(0, 7) ?? ""}] ${head?.message ?? ""}`,
        state: next,
      };
    } catch (error) {
      return fail(state, errorMessage(error, "git cherry-pick --continue failed."));
    }
  }
  if (first === "--abort") {
    if (args.length !== 1) {
      return fail(state, CHERRY_PICK_USAGE);
    }
    try {
      return { ok: true, output: "Cherry-pick aborted.", state: abortCherryPick(state) };
    } catch (error) {
      return fail(state, errorMessage(error, "git cherry-pick --abort failed."));
    }
  }
  if (first.startsWith("-")) {
    return fail(
      state,
      `git cherry-pick: unsupported option '${first}'. Supported: git cherry-pick <commit> | --continue | --abort`,
    );
  }
  if (args.length !== 1) {
    return fail(state, CHERRY_PICK_USAGE);
  }
  try {
    const outcome = cherryPickCommit(state, first);
    if (outcome.kind === "conflict") {
      const conflicts = outcome.state.cherryPick?.conflicts ?? [];
      return {
        ok: true,
        output: [
          ...conflicts.map((path) => `CONFLICT (content): Cherry-pick conflict in ${path}`),
          'Resolve the conflicts, stage them with "git add <file>", then run "git cherry-pick --continue".',
          'To give up, run "git cherry-pick --abort".',
        ].join("\n"),
        state: outcome.state,
      };
    }
    const head = getHeadCommit(outcome.state);
    return {
      ok: true,
      output: `[${outcome.state.head.type === "branch" ? outcome.state.head.name : "detached HEAD"} ${head?.id.slice(0, 7) ?? ""}] ${head?.message ?? ""}`,
      state: outcome.state,
    };
  } catch (error) {
    return fail(state, errorMessage(error, "git cherry-pick failed."));
  }
}

const REMOTE_USAGE =
  "Usage: git remote [-v] | git remote add <name> <url> | git remote show <name>";

function remoteCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const first = args[0];
  if (first === undefined) {
    return { ok: true, output: formatRemoteList(state), state };
  }
  if (first === "-v" || first === "--verbose") {
    if (args.length !== 1) {
      return fail(state, REMOTE_USAGE);
    }
    return { ok: true, output: formatRemoteVerbose(state), state };
  }
  if (first === "add") {
    const name = args[1];
    const url = args[2];
    if (args.length !== 3 || name === undefined || url === undefined) {
      return fail(state, "Usage: git remote add <name> <url>");
    }
    try {
      return { ok: true, output: "", state: addRemote(state, name, url) };
    } catch (error) {
      return fail(state, errorMessage(error, "git remote add failed."));
    }
  }
  if (first === "show") {
    const name = args[1];
    if (args.length !== 2 || name === undefined) {
      return fail(state, "Usage: git remote show <name>");
    }
    try {
      return { ok: true, output: formatRemoteShow(state, name), state };
    } catch (error) {
      return fail(state, errorMessage(error, "git remote show failed."));
    }
  }
  return fail(
    state,
    `git remote: unsupported option '${args.join(" ")}'. Supported: git remote [-v] | add <name> <url> | show <name>`,
  );
}

function fetchCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const flag = args.find((arg) => arg.startsWith("-"));
  if (flag !== undefined) {
    return fail(state, `git fetch: unsupported option '${flag}'. Supported: git fetch [<remote>]`);
  }
  if (args.length > 1) {
    return fail(state, "Usage: git fetch [<remote>]");
  }
  try {
    const outcome = fetchRemote(state, args[0] ?? "origin");
    return { ok: true, output: outcome.output, state: outcome.state };
  } catch (error) {
    return fail(state, errorMessage(error, "git fetch failed."));
  }
}

function pushCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  let setUpstream = false;
  const rest: string[] = [];
  for (const arg of args) {
    if (arg === "-u" || arg === "--set-upstream") {
      setUpstream = true;
    } else if (arg.startsWith("-")) {
      return fail(
        state,
        `git push: unsupported option '${arg}'. Supported: git push [-u] <remote> <branch>`,
      );
    } else {
      rest.push(arg);
    }
  }
  const remote = rest[0];
  const branch = rest[1] ?? (state.head.type === "branch" ? state.head.name : undefined);
  if (rest.length > 2 || remote === undefined || branch === undefined) {
    return fail(state, "Usage: git push [-u] <remote> <branch>");
  }
  try {
    const outcome = pushBranch(state, remote, branch, { setUpstream });
    return { ok: true, output: outcome.output, state: outcome.state };
  } catch (error) {
    return fail(state, errorMessage(error, "git push failed."));
  }
}

function pullCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  let rebase = false;
  const rest: string[] = [];
  for (const arg of args) {
    if (arg === "--rebase") {
      rebase = true;
    } else if (arg.startsWith("-")) {
      return fail(
        state,
        `git pull: unsupported option '${arg}'. Supported: git pull [--rebase] [<remote> [<branch>]]`,
      );
    } else {
      rest.push(arg);
    }
  }
  if (rest.length > 2) {
    return fail(state, "Usage: git pull [--rebase] [<remote> [<branch>]]");
  }
  const remote = rest[0];
  const branch = rest[1];
  const options =
    remote === undefined
      ? { rebase }
      : branch === undefined
        ? { remote, rebase }
        : { remote, branch, rebase };
  try {
    const outcome = pullBranch(state, options);
    return { ok: true, output: outcome.output, state: outcome.state };
  } catch (error) {
    return fail(state, errorMessage(error, "git pull failed."));
  }
}

function showCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const flag = args.find((arg) => arg.startsWith("-"));
  if (flag !== undefined) {
    return fail(state, `git show: unsupported option '${flag}'. Supported: git show [<ref>]`);
  }
  if (args.length > 1) {
    return fail(state, "Usage: git show [<ref>]");
  }
  try {
    return { ok: true, output: showCommit(state, args[0]), state };
  } catch (error) {
    return fail(state, errorMessage(error, "git show failed."));
  }
}

function blameCommand(state: RepositoryState, args: readonly string[]): CommandResult {
  const flag = args.find((arg) => arg.startsWith("-"));
  if (flag !== undefined) {
    return fail(state, `git blame: unsupported option '${flag}'. Supported: git blame <path>`);
  }
  const path = args[0];
  if (args.length !== 1 || path === undefined) {
    return fail(state, "Usage: git blame <path>");
  }
  try {
    return { ok: true, output: formatBlame(state, path), state };
  } catch (error) {
    return fail(state, errorMessage(error, "git blame failed."));
  }
}
