import { applyCommitDiff, conflictIndex, isConflictResolved } from "./apply.ts";
import { createCommit, nextCommitId } from "./commit.ts";
import { getCommitAt } from "./refs.ts";
import { getHeadCommit, getHeadSnapshot } from "./repository.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";

/**
 * Cherry-pick (docs/08 §4): copy one commit's change onto the current branch.
 * A conflict stops the pick with markers; `continueCherryPick` finishes it
 * after the player resolves and stages the files, `abortCherryPick` restores
 * the starting tree.
 */

export type CherryPickKind = "picked" | "conflict";

export interface CherryPickOutcome {
  readonly kind: CherryPickKind;
  readonly state: RepositoryState;
}

function operationInProgress(state: RepositoryState): boolean {
  return (
    state.merge !== null || (state.rebase ?? null) !== null || (state.cherryPick ?? null) !== null
  );
}

/** Start `git cherry-pick <commit>`. */
export function cherryPickCommit(state: RepositoryState, commitish: string): CherryPickOutcome {
  if (operationInProgress(state)) {
    throw new Error("git cherry-pick: another operation is in progress. Finish or abort it first.");
  }
  if (!getStatus(state).clean) {
    throw new Error(
      "git cherry-pick: cannot cherry-pick with uncommitted changes. Commit or stash them first.",
    );
  }
  const head = getHeadCommit(state);
  if (head === undefined) {
    throw new Error("git cherry-pick: the current branch has no commits yet.");
  }
  const commit = getCommitAt(state, commitish);
  if (commit.parents.length > 1) {
    throw new Error(
      "git cherry-pick: picking merge commits is not supported. Pick a regular commit.",
    );
  }
  const baseSnapshot =
    commit.parents[0] === undefined
      ? new Map<string, string>()
      : (state.commits.get(commit.parents[0])?.snapshot ?? new Map<string, string>());
  const applied = applyCommitDiff(
    baseSnapshot,
    commit.snapshot,
    head.snapshot,
    commit.id.slice(0, 7),
  );
  if (applied.conflicts.length > 0) {
    const conflicts = [...applied.conflicts].sort();
    return {
      kind: "conflict",
      state: {
        ...state,
        workingTree: applied.files,
        index: conflictIndex(head.snapshot, applied.files, conflicts),
        cherryPick: { commitId: commit.id, originalHead: head.id, conflicts },
      },
    };
  }
  const prepared: RepositoryState = {
    ...state,
    workingTree: applied.files,
    index: applied.files,
  };
  const committed = createCommit(prepared, commit.message, {
    id: nextCommitId(prepared),
    author: commit.author,
    timestamp: commit.timestamp,
  });
  return { kind: "picked", state: committed };
}

/** `git cherry-pick --continue` after resolving the conflict. */
export function continueCherryPick(state: RepositoryState): RepositoryState {
  const pick = state.cherryPick;
  if (pick === undefined || pick === null) {
    throw new Error("git cherry-pick: there is no cherry-pick in progress.");
  }
  for (const path of pick.conflicts) {
    if (!isConflictResolved(state, path)) {
      throw new Error(
        `git cherry-pick: unresolved conflict in '${path}'. Edit the file, then stage it with 'git add ${path}'.`,
      );
    }
  }
  const original = state.commits.get(pick.commitId);
  if (original === undefined) {
    throw new Error(`git cherry-pick: commit '${pick.commitId}' is missing.`);
  }
  const headSnapshot = getHeadSnapshot(state);
  const hasChanges = [...state.index.entries()].some(
    ([path, contents]) => headSnapshot.get(path) !== contents,
  );
  const next = hasChanges
    ? createCommit(state, original.message, {
        id: nextCommitId(state),
        author: original.author,
        timestamp: original.timestamp,
      })
    : state;
  return { ...next, cherryPick: null };
}

/** `git cherry-pick --abort`: restore the tree from before the pick. */
export function abortCherryPick(state: RepositoryState): RepositoryState {
  const pick = state.cherryPick;
  if (pick === undefined || pick === null) {
    throw new Error("git cherry-pick: there is no cherry-pick to abort.");
  }
  const original = state.commits.get(pick.originalHead);
  if (original === undefined) {
    throw new Error(`git cherry-pick: original commit '${pick.originalHead}' is missing.`);
  }
  return {
    ...state,
    workingTree: new Map(original.snapshot),
    index: new Map(original.snapshot),
    cherryPick: null,
  };
}
