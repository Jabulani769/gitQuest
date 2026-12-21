import type { Commit, FileMap, RepoPath, RepositoryState } from "./types.ts";

/** Create an empty repository with HEAD attached to `main`. */
export function createRepository(): RepositoryState {
  return {
    commits: new Map(),
    branches: new Map(),
    head: { type: "branch", name: "main" },
    workingTree: new Map(),
    index: new Map(),
    merge: null,
  };
}

/** Write file contents into the working tree, replacing any previous contents. */
export function writeFile(
  state: RepositoryState,
  path: RepoPath,
  contents: string,
): RepositoryState {
  const workingTree = new Map(state.workingTree);
  workingTree.set(path, contents);
  return { ...state, workingTree };
}

/**
 * Stage the current working tree contents of a path. The index keeps a
 * snapshot. Like `git add`, staging a conflicted path marks it resolved.
 */
export function stageFile(state: RepositoryState, path: RepoPath): RepositoryState {
  const contents = state.workingTree.get(path);
  if (contents === undefined) {
    throw new Error(`Cannot stage '${path}': file does not exist in the working tree.`);
  }
  const index = new Map(state.index);
  index.set(path, contents);
  const merge =
    state.merge === null
      ? null
      : { ...state.merge, conflicts: state.merge.conflicts.filter((entry) => entry !== path) };
  return { ...state, index, merge };
}

/** The commit HEAD currently points at, if any. */
export function getHeadCommit(state: RepositoryState): Commit | undefined {
  const commitId =
    state.head.type === "branch" ? state.branches.get(state.head.name) : state.head.commitId;
  return commitId === undefined ? undefined : state.commits.get(commitId);
}

/** Snapshot of the HEAD commit, or an empty map when the repository has no commits. */
export function getHeadSnapshot(state: RepositoryState): FileMap {
  return getHeadCommit(state)?.snapshot ?? new Map();
}

/**
 * Unstage a path, leaving the working tree untouched.
 *
 * The index is a full staged tree (seeded from the initial snapshot), so
 * unstaging a tracked file restores its HEAD version in the index; unstaging
 * a newly added file removes it from the index entirely.
 */
export function unstageFile(state: RepositoryState, path: RepoPath): RepositoryState {
  const headContents = getHeadSnapshot(state).get(path);
  if (state.index.get(path) === headContents) {
    throw new Error(`Cannot unstage '${path}': file is not staged.`);
  }
  const index = new Map(state.index);
  if (headContents === undefined) {
    index.delete(path);
  } else {
    index.set(path, headContents);
  }
  return { ...state, index };
}
