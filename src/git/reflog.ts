import type { RepositoryState } from "./types.ts";

/**
 * A documented simplification of Git's ref log: the sandbox has no separate
 * ref-movement journal, so every retained commit is listed newest first -
 * including commits that no branch points at any more (that is exactly what
 * makes reflog-based recovery work). Entries are ordered by ancestry
 * generation, then timestamp, then id, so the same state always renders the
 * same log.
 */
export interface ReflogEntry {
  readonly commitId: string;
  readonly index: number;
  readonly action: string;
  /** First line of the commit message. */
  readonly message: string;
}

function generationOf(
  state: RepositoryState,
  id: string,
  memo: Map<string, number>,
  visiting: Set<string>,
): number {
  const cached = memo.get(id);
  if (cached !== undefined) {
    return cached;
  }
  if (visiting.has(id)) {
    // Defensive cycle guard: the sandbox never builds cyclic history.
    return 0;
  }
  visiting.add(id);
  let generation = 0;
  for (const parent of state.commits.get(id)?.parents ?? []) {
    generation = Math.max(generation, generationOf(state, parent, memo, visiting) + 1);
  }
  visiting.delete(id);
  memo.set(id, generation);
  return generation;
}

function actionFor(parentCount: number): string {
  if (parentCount === 0) {
    return "commit (initial)";
  }
  if (parentCount > 1) {
    return "merge";
  }
  return "commit";
}

/** Every retained commit as a reflog entry, newest first. */
export function getReflog(state: RepositoryState): readonly ReflogEntry[] {
  const memo = new Map<string, number>();
  const ordered = [...state.commits.keys()]
    .map((id) => ({
      id,
      generation: generationOf(state, id, memo, new Set()),
      timestamp: state.commits.get(id)?.timestamp ?? "",
    }))
    .sort((a, b) => {
      if (a.generation !== b.generation) {
        return b.generation - a.generation;
      }
      if (a.timestamp !== b.timestamp) {
        return a.timestamp < b.timestamp ? 1 : -1;
      }
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    });
  return ordered.map((entry, index) => {
    const commit = state.commits.get(entry.id);
    return {
      commitId: entry.id,
      index,
      action: actionFor(commit?.parents.length ?? 0),
      message: commit?.message.split("\n")[0] ?? "",
    };
  });
}

/** Render `git reflog`. */
export function formatGitReflog(state: RepositoryState): string {
  return getReflog(state)
    .map((entry) => `${entry.commitId} HEAD@{${entry.index}}: ${entry.action}: ${entry.message}`)
    .join("\n");
}
