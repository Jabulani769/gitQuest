import { applyCommitDiff, conflictIndex } from "./apply.ts";
import { createCommit, nextCommitId } from "./commit.ts";
import { findMergeBase, isAncestor } from "./merge.ts";
import { startRebase } from "./rebase.ts";
import { shortId } from "./refs.ts";
import { getHeadCommit } from "./repository.ts";
import type { RemoteRepository, RepositoryState } from "./types.ts";

/**
 * Remotes at the Git level (docs/08 §4), no GitHub. A simulated remote
 * repository keeps its own branch refs while commit objects are shared with
 * the local repository (one object store - a documented simplification).
 * `fetch` copies remote refs into remote-tracking refs, `push` updates the
 * remote, `pull` is fetch + merge or rebase.
 */

export function getRemotes(state: RepositoryState): ReadonlyMap<string, string> {
  return state.remotes ?? new Map();
}

export function getRemoteBranches(state: RepositoryState): ReadonlyMap<string, string> {
  return state.remoteBranches ?? new Map();
}

export function getUpstreams(state: RepositoryState): ReadonlyMap<string, string> {
  return state.upstreams ?? new Map();
}

export function getRemoteRepository(
  state: RepositoryState,
  name: string,
): RemoteRepository | undefined {
  return state.remoteRepositories?.get(name);
}

export function addRemote(state: RepositoryState, name: string, url: string): RepositoryState {
  if (!/^[A-Za-z0-9._-]+$/.test(name)) {
    throw new Error(`fatal: '${name}' is not a valid remote name.`);
  }
  if (url.trim().length === 0) {
    throw new Error("fatal: remote URL cannot be empty.");
  }
  const remotes = new Map(getRemotes(state));
  if (remotes.has(name)) {
    throw new Error(`error: remote ${name} already exists.`);
  }
  remotes.set(name, url);
  return { ...state, remotes };
}

export function formatRemoteList(state: RepositoryState): string {
  return [...getRemotes(state).keys()].sort().join("\n");
}

export function formatRemoteVerbose(state: RepositoryState): string {
  return [...getRemotes(state).entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .flatMap(([name, url]) => [`${name}\t${url} (fetch)`, `${name}\t${url} (push)`])
    .join("\n");
}

export function formatRemoteShow(state: RepositoryState, name: string): string {
  const url = getRemotes(state).get(name);
  if (url === undefined) {
    throw new Error(`fatal: '${name}' is not a remote: No such remote`);
  }
  const tracking = [...getRemoteBranches(state).entries()]
    .filter(([ref]) => ref.startsWith(`${name}/`))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return [
    `* remote ${name}`,
    `  Fetch URL: ${url}`,
    `  Push  URL: ${url}`,
    "  Remote branches:",
    ...(tracking.length === 0
      ? ["    (none fetched yet)"]
      : tracking.map(([ref, id]) => `    ${ref.slice(name.length + 1)} ${shortId(id)} tracked`)),
  ].join("\n");
}

export interface FetchOutcome {
  readonly state: RepositoryState;
  readonly output: string;
}

function requireRemote(
  state: RepositoryState,
  name: string,
): { url: string; server: RemoteRepository } {
  const url = getRemotes(state).get(name);
  const server = getRemoteRepository(state, name);
  if (url === undefined || server === undefined) {
    throw new Error(`fatal: '${name}' does not appear to be a git repository`);
  }
  return { url, server };
}

/** `git fetch <remote>`: update remote-tracking refs only. */
export function fetchRemote(state: RepositoryState, name = "origin"): FetchOutcome {
  const { url, server } = requireRemote(state, name);
  const remoteBranches = new Map(getRemoteBranches(state));
  const lines = [`From ${url}`];
  for (const branch of [...server.branches.keys()].sort()) {
    const id = server.branches.get(branch);
    if (id === undefined) {
      continue;
    }
    const ref = `${name}/${branch}`;
    const previous = remoteBranches.get(ref);
    remoteBranches.set(ref, id);
    if (previous === undefined) {
      lines.push(` * [new branch]      ${branch} -> ${name}/${branch}`);
    } else if (previous !== id) {
      lines.push(`   ${shortId(previous)}..${shortId(id)}  ${branch} -> ${name}/${branch}`);
    }
  }
  return { state: { ...state, remoteBranches }, output: lines.join("\n") };
}

export interface PushOptions {
  readonly setUpstream?: boolean;
}

/** `git push [-u] <remote> <branch>`. */
export function pushBranch(
  state: RepositoryState,
  remote: string,
  branch: string,
  options: PushOptions = {},
): FetchOutcome {
  const { url, server } = requireRemote(state, remote);
  const localTip = state.branches.get(branch);
  if (localTip === undefined) {
    throw new Error(
      `error: src refspec ${branch} does not match any: branch '${branch}' not found.`,
    );
  }
  const remoteTip = server.branches.get(branch);
  if (remoteTip !== undefined && !isAncestor(state, remoteTip, localTip)) {
    throw new Error(
      `! [rejected] ${branch} -> ${branch} (non-fast-forward). Fetch and integrate the remote changes first.`,
    );
  }

  const serverBranches = new Map(server.branches);
  serverBranches.set(branch, localTip);
  const remoteRepositories = new Map(state.remoteRepositories);
  remoteRepositories.set(remote, { branches: serverBranches });
  const remoteBranches = new Map(getRemoteBranches(state));
  remoteBranches.set(`${remote}/${branch}`, localTip);

  const lines = [
    `To ${url}`,
    remoteTip === undefined
      ? ` * [new branch]      ${branch} -> ${branch}`
      : `   ${shortId(remoteTip)}..${shortId(localTip)}  ${branch} -> ${branch}`,
  ];
  const next: RepositoryState = { ...state, remoteRepositories, remoteBranches };
  if (options.setUpstream === true) {
    const upstreams = new Map(getUpstreams(state));
    upstreams.set(branch, `${remote}/${branch}`);
    lines.push(`branch '${branch}' set up to track '${remote}/${branch}'.`);
    return { state: { ...next, upstreams }, output: lines.join("\n") };
  }
  return { state: next, output: lines.join("\n") };
}

export type PullKind = "up-to-date" | "fast-forward" | "merged" | "rebased" | "conflict";

export interface PullOptions {
  readonly remote?: string;
  readonly branch?: string;
  /** Rebase local commits instead of merging (git pull --rebase). */
  readonly rebase?: boolean;
  readonly commitId?: string;
  readonly author?: string;
  readonly timestamp?: string;
}

export interface PullOutcome {
  readonly kind: PullKind;
  readonly state: RepositoryState;
  readonly output: string;
}

/** `git pull [--rebase] [<remote>] [<branch>]`. */
export function pullBranch(state: RepositoryState, options: PullOptions = {}): PullOutcome {
  const currentBranch = state.head.type === "branch" ? state.head.name : undefined;
  const upstream = currentBranch === undefined ? undefined : getUpstreams(state).get(currentBranch);
  const [upstreamRemote, upstreamBranch] = upstream?.split("/") ?? [];
  const remote = options.remote ?? upstreamRemote ?? "origin";
  const branch = options.branch ?? upstreamBranch ?? currentBranch;
  if (branch === undefined) {
    throw new Error("git pull: HEAD is detached and no branch was given.");
  }

  const fetched = fetchRemote(state, remote);
  let next = fetched.state;
  const remoteTip =
    next.remoteBranches?.get(`${remote}/${branch}`) ??
    next.remoteRepositories?.get(remote)?.branches.get(branch);
  if (remoteTip === undefined) {
    throw new Error(`git pull: no remote branch '${remote}/${branch}'.`);
  }
  const head = getHeadCommit(next);
  if (head === undefined) {
    throw new Error("git pull: the current branch has no commits yet.");
  }
  const prefix = fetched.output.length > 0 ? `${fetched.output}\n` : "";

  if (isAncestor(next, remoteTip, head.id)) {
    return { kind: "up-to-date", state: next, output: `${prefix}Already up to date.` };
  }

  if (options.rebase === true) {
    const outcome = startRebase(next, remoteTip);
    if (outcome.kind === "conflict") {
      const conflicts = outcome.state.rebase?.conflicts ?? [];
      return {
        kind: "conflict",
        state: outcome.state,
        output: [
          prefix +
            conflicts.map((path) => `CONFLICT (content): Rebase conflict in ${path}`).join("\n"),
          'Resolve the conflicts, stage them, then run "git rebase --continue".',
        ].join("\n"),
      };
    }
    return {
      kind: outcome.kind === "fast-forward" ? "fast-forward" : "rebased",
      state: outcome.state,
      output: `${prefix}Successfully rebased and updated refs/heads/${currentBranch ?? "HEAD"}.`,
    };
  }

  const target = next.commits.get(remoteTip);
  if (target === undefined) {
    throw new Error(`git pull: remote commit '${remoteTip}' is missing.`);
  }
  if (isAncestor(next, head.id, remoteTip)) {
    const branches = new Map(next.branches);
    if (next.head.type === "branch") {
      branches.set(next.head.name, remoteTip);
    }
    next = {
      ...next,
      branches,
      head: next.head.type === "branch" ? next.head : { type: "detached", commitId: remoteTip },
      workingTree: new Map(target.snapshot),
      index: new Map(target.snapshot),
    };
    return { kind: "fast-forward", state: next, output: `${prefix}Fast-forward` };
  }

  const baseId = findMergeBase(next, head.id, remoteTip);
  if (baseId === null) {
    throw new Error("fatal: refusing to merge unrelated histories");
  }
  const baseSnapshot = next.commits.get(baseId)?.snapshot ?? new Map<string, string>();
  const applied = applyCommitDiff(
    baseSnapshot,
    target.snapshot,
    head.snapshot,
    `${remote}/${branch}`,
  );
  if (applied.conflicts.length > 0) {
    const conflicts = [...applied.conflicts].sort();
    return {
      kind: "conflict",
      state: {
        ...next,
        workingTree: applied.files,
        index: conflictIndex(head.snapshot, applied.files, conflicts),
        merge: {
          source: `${remote}/${branch}`,
          sourceCommitId: remoteTip,
          baseCommitId: baseId,
          conflicts,
        },
      },
      output: [
        prefix +
          conflicts.map((path) => `CONFLICT (content): Merge conflict in ${path}`).join("\n"),
        "Automatic merge failed; fix conflicts and then commit the result.",
      ].join("\n"),
    };
  }
  const prepared: RepositoryState = {
    ...next,
    workingTree: applied.files,
    index: applied.files,
  };
  const merged = createCommit(prepared, `Merge branch '${branch}' of ${remote}`, {
    id: options.commitId ?? nextCommitId(prepared),
    author: options.author ?? "Developer",
    timestamp: options.timestamp ?? "2026-01-01T00:00:00.000Z",
    parents: [head.id, remoteTip],
    allowEmpty: true,
  });
  return {
    kind: "merged",
    state: merged,
    output: `${prefix}Merge made by the 'three-way' strategy.`,
  };
}
