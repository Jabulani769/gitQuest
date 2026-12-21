import { getHeadSnapshot } from "./repository.ts";
import type { RepoPath, RepositoryState } from "./types.ts";

/** Per-path status derived by comparing HEAD snapshot, index, and working tree. */
export interface StatusEntry {
  readonly path: RepoPath;
  /** Index differs from HEAD (this change would be in the next commit). */
  readonly staged: boolean;
  /** Working tree differs from the index (unstaged edits remain). */
  readonly modified: boolean;
  /** Tracked by neither HEAD nor the index. */
  readonly untracked: boolean;
}

export interface RepositoryStatus {
  /** Current branch name, or null when HEAD is detached. */
  readonly branch: string | null;
  readonly detachedCommitId: string | null;
  /** True when every path is clean: no staged, unstaged, or untracked changes. */
  readonly clean: boolean;
  /** Non-clean paths only, sorted by path. */
  readonly entries: readonly StatusEntry[];
}

/** Derive repository status from state. Pure: status is never stored. */
export function getStatus(state: RepositoryState): RepositoryStatus {
  const headSnapshot = getHeadSnapshot(state);
  const paths = new Set<RepoPath>([
    ...headSnapshot.keys(),
    ...state.index.keys(),
    ...state.workingTree.keys(),
  ]);

  const entries: StatusEntry[] = [];
  for (const path of [...paths].sort()) {
    const headContents = headSnapshot.get(path);
    const indexContents = state.index.get(path);
    const workingContents = state.workingTree.get(path);
    const staged = indexContents !== headContents;
    const modified = workingContents !== indexContents;
    const untracked =
      headContents === undefined && indexContents === undefined && workingContents !== undefined;
    if (staged || modified || untracked) {
      entries.push({ path, staged, modified, untracked });
    }
  }

  return {
    branch: state.head.type === "branch" ? state.head.name : null,
    detachedCommitId: state.head.type === "detached" ? state.head.commitId : null,
    clean: entries.length === 0,
    entries,
  };
}
