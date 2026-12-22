import { createCommit } from "./commit.ts";
import { isAncestor, mergeFileContents } from "./merge.ts";
import { getHeadCommit, getHeadSnapshot } from "./repository.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";

/** Injected metadata for `git commit --amend`; the domain never reads a clock. */
export interface AmendCommitOptions {
  readonly id: string;
  readonly author: string;
  readonly timestamp: string;
  /** Replacement message; keeps the current message when omitted. */
  readonly message?: string;
}

/**
 * Replace the last commit with a new commit that has the same parents, the
 * current index as its snapshot, and an optional new message. The replaced
 * commit stays in the object store (unreachable), matching Git's recovery
 * behaviour. Does not touch the working tree.
 */
export function amendCommit(state: RepositoryState, options: AmendCommitOptions): RepositoryState {
  const head = getHeadCommit(state);
  if (head === undefined) {
    throw new Error("git commit --amend: there is no commit to amend.");
  }
  if (state.merge !== null) {
    throw new Error(
      "git commit --amend: not supported during a merge. Finish the merge or run 'git merge --abort' first.",
    );
  }
  const message = (options.message ?? head.message).trim();
  if (message.length === 0) {
    throw new Error("Cannot commit: a commit message is required.");
  }
  if (state.commits.has(options.id)) {
    throw new Error(`Cannot commit: commit id '${options.id}' already exists.`);
  }
  const commits = new Map(state.commits);
  commits.set(options.id, {
    id: options.id,
    parents: head.parents,
    message,
    author: options.author,
    timestamp: options.timestamp,
    snapshot: new Map(state.index),
  });
  if (state.head.type === "branch") {
    const branches = new Map(state.branches);
    branches.set(state.head.name, options.id);
    return { ...state, commits, branches };
  }
  return { ...state, commits, head: { type: "detached", commitId: options.id } };
}

function assertNoMerge(state: RepositoryState, command: string): void {
  if (state.merge !== null) {
    throw new Error(
      `${command}: not supported during a merge. Finish the merge or run 'git merge --abort'.`,
    );
  }
}

function pathspecError(path: string): Error {
  return new Error(`error: pathspec '${path}' did not match any file(s) known to git`);
}

export interface RestoreOptions {
  /** Restore the index from HEAD instead of the working tree from the index. */
  readonly staged?: boolean;
  /** Restore the working tree from HEAD instead of from the index. */
  readonly source?: "HEAD";
}

/**
 * `git restore`: copy content from a source into one location.
 *
 * Supported:
 * - `restorePath(state, path)` - working tree from the index.
 * - `restorePath(state, path, { staged: true })` - index from HEAD.
 * - `restorePath(state, path, { source: "HEAD" })` - working tree from HEAD.
 * - `path` may be `.` to cover every path known to the chosen source.
 *
 * The other location is never touched, so uncommitted work survives.
 */
export function restorePath(
  state: RepositoryState,
  path: string,
  options: RestoreOptions = {},
): RepositoryState {
  assertNoMerge(state, "git restore");
  const headSnapshot = getHeadSnapshot(state);
  if (path === ".") {
    const candidates = options.staged
      ? new Set([...state.index.keys(), ...headSnapshot.keys()])
      : options.source === "HEAD"
        ? new Set(headSnapshot.keys())
        : new Set(state.index.keys());
    let next = state;
    for (const candidate of [...candidates].sort()) {
      next = restorePath(next, candidate, options);
    }
    return next;
  }
  if (options.staged) {
    if (!state.index.has(path) && !headSnapshot.has(path)) {
      throw pathspecError(path);
    }
    const index = new Map(state.index);
    const headContents = headSnapshot.get(path);
    if (headContents === undefined) {
      index.delete(path);
    } else {
      index.set(path, headContents);
    }
    return { ...state, index };
  }
  const sourceMap = options.source === "HEAD" ? headSnapshot : state.index;
  const contents = sourceMap.get(path);
  if (contents === undefined) {
    throw pathspecError(path);
  }
  const workingTree = new Map(state.workingTree);
  workingTree.set(path, contents);
  return { ...state, workingTree };
}

export type ResetMode = "soft" | "mixed" | "hard";

export interface ResetOptions {
  /** Defaults to mixed. */
  readonly mode?: ResetMode;
}

/**
 * `git reset [--mixed|--hard]` against HEAD (the only supported target).
 *
 * - mixed: unstage everything, keep the working tree.
 * - hard: discard tracked changes in the index and working tree; untracked
 *   files survive (like real Git without `git clean`).
 * - soft: rejected honestly - it only makes sense with a commit target, and
 *   moving HEAD to another commit is not supported in the sandbox.
 */
export function resetRepository(
  state: RepositoryState,
  options: ResetOptions = {},
): RepositoryState {
  assertNoMerge(state, "git reset");
  const mode = options.mode ?? "mixed";
  if (mode === "soft") {
    throw new Error(
      "git reset --soft: needs a commit target, which this sandbox does not support. Supported: git reset [--mixed|--hard].",
    );
  }
  const headSnapshot = getHeadSnapshot(state);
  const index = new Map(headSnapshot);
  if (mode === "mixed") {
    return { ...state, index };
  }
  const workingTree = new Map(headSnapshot);
  for (const [path, contents] of state.workingTree) {
    if (!headSnapshot.has(path) && !state.index.has(path)) {
      workingTree.set(path, contents);
    }
  }
  return { ...state, index, workingTree };
}

/** `git reset -- <path>...`: unstage paths, leaving the working tree alone. */
export function resetPaths(state: RepositoryState, paths: readonly string[]): RepositoryState {
  assertNoMerge(state, "git reset");
  let next = state;
  for (const path of paths) {
    next = unstagePath(next, path);
  }
  return next;
}

export interface RevertOptions {
  readonly id: string;
  readonly author: string;
  readonly timestamp: string;
}

/**
 * `git revert <commit>`: record a new commit that applies the inverse of the
 * target commit on top of HEAD. History is never rewritten - the reverted
 * commit stays reachable. Later changes to other files are preserved by a
 * three-way merge (base = target, ours = HEAD, theirs = target's parent).
 *
 * Supported: one non-merge commit that is in the current history, with a
 * clean working tree. Merge commits and conflicting reverts fail honestly.
 */
export function revertCommit(
  state: RepositoryState,
  commitId: string,
  options: RevertOptions,
): RepositoryState {
  assertNoMerge(state, "git revert");
  if (!getStatus(state).clean) {
    throw new Error(
      "git revert: cannot revert with uncommitted changes. Commit or discard them first.",
    );
  }
  const head = getHeadCommit(state);
  if (head === undefined) {
    throw new Error("git revert: the current branch has no commits yet.");
  }
  const target = state.commits.get(commitId);
  if (target === undefined) {
    throw new Error(`git revert: commit '${commitId}' not found.`);
  }
  if (target.parents.length > 1) {
    throw new Error(
      "git revert: reverting a merge commit is not supported. Revert the individual changes instead.",
    );
  }
  if (!isAncestor(state, commitId, head.id)) {
    throw new Error(`git revert: commit '${commitId}' is not in the current history.`);
  }
  const parentSnapshot =
    target.parents[0] === undefined
      ? new Map<string, string>()
      : (state.commits.get(target.parents[0])?.snapshot ?? new Map<string, string>());

  const paths = new Set<string>([
    ...target.snapshot.keys(),
    ...parentSnapshot.keys(),
    ...head.snapshot.keys(),
  ]);
  const files = new Map<string, string>();
  for (const path of [...paths].sort()) {
    const base = target.snapshot.get(path);
    const ours = head.snapshot.get(path);
    const theirs = parentSnapshot.get(path);
    if (ours === theirs) {
      if (ours !== undefined) {
        files.set(path, ours);
      }
      continue;
    }
    if (theirs === base) {
      if (ours !== undefined) {
        files.set(path, ours);
      }
      continue;
    }
    if (ours === base) {
      if (theirs !== undefined) {
        files.set(path, theirs);
      }
      continue;
    }
    if (ours !== undefined && theirs !== undefined) {
      const merged = mergeFileContents(base ?? "", ours, theirs, "revert");
      if (!merged.conflicted) {
        files.set(path, merged.content);
        continue;
      }
    }
    throw new Error(
      `git revert: could not revert '${commitId}' cleanly (conflict in ${path}). Resolve it manually instead.`,
    );
  }

  const prepared: RepositoryState = { ...state, workingTree: files, index: files };
  return createCommit(prepared, `Revert "${target.message.split("\n")[0] ?? ""}"`, {
    id: options.id,
    author: options.author,
    timestamp: options.timestamp,
  });
}

function unstagePath(state: RepositoryState, path: string): RepositoryState {
  const headSnapshot = getHeadSnapshot(state);
  if (path === ".") {
    let next = state;
    for (const candidate of [...new Set([...state.index.keys(), ...headSnapshot.keys()])].sort()) {
      next = unstagePath(next, candidate);
    }
    return next;
  }
  const headContents = headSnapshot.get(path);
  if (!state.index.has(path) && headContents === undefined) {
    throw pathspecError(path);
  }
  if (state.index.get(path) === headContents) {
    return state;
  }
  const index = new Map(state.index);
  if (headContents === undefined) {
    index.delete(path);
  } else {
    index.set(path, headContents);
  }
  return { ...state, index };
}
