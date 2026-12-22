import { mergeFileContents } from "./merge.ts";
import { getHeadCommit, getHeadSnapshot } from "./repository.ts";
import type { RepositoryState, StashEntry } from "./types.ts";

/**
 * Stash (docs/08 §4): set tracked work aside, then resume it later.
 *
 * Simplifications, documented: untracked files are never stashed (they stay in
 * the working tree, like real Git without `-u`), `pop` restores the combined
 * working-tree change without restoring the old index (`--index` is not
 * supported), and a conflicting pop fails without touching the tree, keeping
 * the stash entry.
 */

export interface StashOptions {
  /** Custom stash message; defaults to Git's "WIP on <branch>: <id> <subject>". */
  readonly message?: string;
}

function operationInProgress(state: RepositoryState): boolean {
  return (
    state.merge !== null || (state.rebase ?? null) !== null || (state.cherryPick ?? null) !== null
  );
}

/** Paths Git tracks: present in HEAD or in the index. */
function trackedPaths(state: RepositoryState): ReadonlySet<string> {
  const headSnapshot = getHeadSnapshot(state);
  return new Set([...headSnapshot.keys(), ...state.index.keys()]);
}

function stashEntries(state: RepositoryState): readonly StashEntry[] {
  return state.stash ?? [];
}

/** Save tracked changes and clean the working tree/index back to HEAD. */
export function stashChanges(state: RepositoryState, options: StashOptions = {}): RepositoryState {
  if (operationInProgress(state)) {
    throw new Error("git stash: cannot stash while another operation is in progress.");
  }
  const headSnapshot = getHeadSnapshot(state);
  const tracked = trackedPaths(state);
  const changed = [...tracked].some(
    (path) =>
      state.workingTree.get(path) !== headSnapshot.get(path) ||
      state.index.get(path) !== headSnapshot.get(path),
  );
  if (!changed) {
    throw new Error("No local changes to save");
  }

  const head = getHeadCommit(state);
  const branch = state.head.type === "branch" ? state.head.name : "HEAD";
  const subject = head?.message.split("\n")[0] ?? "No commits yet";
  const entry: StashEntry = {
    message: options.message ?? `WIP on ${branch}: ${head?.id.slice(0, 7) ?? "0000000"} ${subject}`,
    headCommitId: head?.id ?? null,
    index: new Map([...state.index].filter(([path]) => tracked.has(path))),
    workingTree: new Map([...state.workingTree].filter(([path]) => tracked.has(path))),
  };

  const workingTree = new Map<string, string>();
  for (const [path, contents] of state.workingTree) {
    if (!tracked.has(path)) {
      workingTree.set(path, contents);
    }
  }
  for (const [path, contents] of headSnapshot) {
    workingTree.set(path, contents);
  }
  return {
    ...state,
    workingTree,
    index: new Map(headSnapshot),
    stash: [entry, ...stashEntries(state)],
  };
}

function restoreStash(state: RepositoryState, drop: boolean): RepositoryState {
  if (operationInProgress(state)) {
    throw new Error("git stash: cannot restore a stash while another operation is in progress.");
  }
  const entries = stashEntries(state);
  const entry = entries[0];
  if (entry === undefined) {
    throw new Error("No stash entries found.");
  }
  const base =
    entry.headCommitId === null
      ? new Map<string, string>()
      : (state.commits.get(entry.headCommitId)?.snapshot ?? new Map<string, string>());

  const workingTree = new Map(state.workingTree);
  const conflicts: string[] = [];
  const paths = new Set([...base.keys(), ...entry.workingTree.keys()]);
  for (const path of [...paths].sort()) {
    const b = base.get(path);
    const t = entry.workingTree.get(path);
    if (t === b) {
      continue;
    }
    const o = workingTree.get(path);
    if (o === t) {
      continue;
    }
    if (o === b) {
      if (t === undefined) {
        workingTree.delete(path);
      } else {
        workingTree.set(path, t);
      }
      continue;
    }
    if (o !== undefined && t !== undefined) {
      const merged = mergeFileContents(b ?? "", o, t, "stashed changes");
      if (merged.conflicted) {
        conflicts.push(path);
      } else {
        workingTree.set(path, merged.content);
      }
      continue;
    }
    conflicts.push(path);
  }
  if (conflicts.length > 0) {
    throw new Error(
      `git stash pop: conflict in ${conflicts.join(", ")}. The stash entry was kept.`,
    );
  }
  return { ...state, workingTree, stash: drop ? entries.slice(1) : entries };
}

/** Apply the newest stash, keeping it in the list. */
export function applyStash(state: RepositoryState): RepositoryState {
  return restoreStash(state, false);
}

/** Apply the newest stash and drop it. */
export function popStash(state: RepositoryState): RepositoryState {
  return restoreStash(state, true);
}

/** Drop the newest stash without applying it. */
export function dropStash(state: RepositoryState): RepositoryState {
  const entries = stashEntries(state);
  if (entries.length === 0) {
    throw new Error("No stash entries found.");
  }
  return { ...state, stash: entries.slice(1) };
}

/** Render `git stash list` (newest first). */
export function formatStashList(state: RepositoryState): string {
  return stashEntries(state)
    .map((entry, i) => `stash@{${i}}: ${entry.message}`)
    .join("\n");
}
