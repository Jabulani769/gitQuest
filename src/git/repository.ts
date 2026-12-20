import type { RepoPath, RepositoryState } from "./types.ts";

/** Create an empty repository with HEAD attached to `main`. */
export function createRepository(): RepositoryState {
  return {
    commits: new Map(),
    branches: new Map(),
    head: { type: "branch", name: "main" },
    workingTree: new Map(),
    index: new Map(),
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

/** Stage the current working tree contents of a path. The index keeps a snapshot. */
export function stageFile(state: RepositoryState, path: RepoPath): RepositoryState {
  const contents = state.workingTree.get(path);
  if (contents === undefined) {
    throw new Error(`Cannot stage '${path}': file does not exist in the working tree.`);
  }
  const index = new Map(state.index);
  index.set(path, contents);
  return { ...state, index };
}

/** Remove a path from the index, leaving the working tree untouched. */
export function unstageFile(state: RepositoryState, path: RepoPath): RepositoryState {
  if (!state.index.has(path)) {
    throw new Error(`Cannot unstage '${path}': file is not staged.`);
  }
  const index = new Map(state.index);
  index.delete(path);
  return { ...state, index };
}
