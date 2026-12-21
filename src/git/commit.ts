import { getHeadCommit } from "./repository.ts";
import type { RepositoryState } from "./types.ts";

/**
 * Deterministic next commit id derived from state alone (no randomness):
 * `m01` + zero-padded commit count, always 7 characters so git-style
 * short ids display in full (e.g. seed `a1b2c3d`, first player commit `m010001`).
 */
export function nextCommitId(state: RepositoryState): string {
  let n = state.commits.size;
  let id = `m01${String(n).padStart(4, "0")}`;
  while (state.commits.has(id)) {
    n += 1;
    id = `m01${String(n).padStart(4, "0")}`;
  }
  return id;
}

/** Caller-injected commit metadata. The domain never generates these itself. */
export interface CreateCommitOptions {
  readonly id: string;
  readonly author: string;
  readonly timestamp: string;
  /** Explicit parents (merge commits). Defaults to the current HEAD commit. */
  readonly parents?: readonly string[];
  /** Permit a commit whose tree matches HEAD (a clean merge can be empty). */
  readonly allowEmpty?: boolean;
}

/**
 * Create a commit whose snapshot is taken from the index (the staged tree),
 * never directly from the working tree. Advances the current branch, or
 * moves a detached HEAD. Throws on an empty message, a duplicate id, or
 * when the index matches HEAD (nothing staged).
 */
export function createCommit(
  state: RepositoryState,
  message: string,
  options: CreateCommitOptions,
): RepositoryState {
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    throw new Error("Cannot commit: a commit message is required.");
  }
  if (options.author.trim().length === 0) {
    throw new Error("Cannot commit: commit author is required.");
  }
  if (options.timestamp.trim().length === 0) {
    throw new Error("Cannot commit: commit timestamp is required.");
  }
  if (state.commits.has(options.id)) {
    throw new Error(`Cannot commit: commit id '${options.id}' already exists.`);
  }
  if (state.merge !== null && state.merge.conflicts.length > 0) {
    throw new Error(
      "Cannot commit: unresolved conflicts remain. Resolve them and stage the files first.",
    );
  }

  const headCommit = getHeadCommit(state);
  const headSnapshot = headCommit?.snapshot ?? new Map();
  const paths = new Set([...headSnapshot.keys(), ...state.index.keys()]);
  const hasStagedChanges = [...paths].some(
    (path) => state.index.get(path) !== headSnapshot.get(path),
  );
  // Concluding a merge is allowed even when the resolved tree matches HEAD.
  const allowEmpty = options.allowEmpty === true || state.merge !== null;
  if (!hasStagedChanges && !allowEmpty) {
    throw new Error("Cannot commit: nothing staged. Stage a change first.");
  }

  const defaultParents =
    state.merge !== null && headCommit !== undefined
      ? [headCommit.id, state.merge.sourceCommitId]
      : headCommit
        ? [headCommit.id]
        : [];
  const commits = new Map(state.commits);
  commits.set(options.id, {
    id: options.id,
    parents: options.parents ?? defaultParents,
    message: trimmed,
    author: options.author,
    timestamp: options.timestamp,
    snapshot: new Map(state.index),
  });

  const base = { ...state, commits, merge: null };
  if (state.head.type === "branch") {
    const branches = new Map(state.branches);
    branches.set(state.head.name, options.id);
    return { ...base, branches };
  }
  return { ...base, head: { type: "detached", commitId: options.id } };
}
