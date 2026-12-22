import { applyCommitDiff, conflictIndex, isConflictResolved } from "./apply.ts";
import { createCommit, nextCommitId } from "./commit.ts";
import { findMergeBase, isAncestor } from "./merge.ts";
import { firstParentRange, resolveCommitish } from "./refs.ts";
import { getHeadCommit, getHeadSnapshot } from "./repository.ts";
import { getStatus } from "./status.ts";
import type { RepositoryState } from "./types.ts";

/**
 * Rebase (docs/08 §4): replay the current branch's commits onto another ref.
 *
 * Simplifications, documented rather than hidden: first-parent history only,
 * merge commits are rejected, and replayed commits keep the original message,
 * author and timestamp while getting a fresh deterministic id. A conflict
 * stops the rebase with markers in the working tree; `--continue` finishes
 * after the player resolves and stages the files; `--abort` restores the
 * starting branch and snapshot.
 */

export type RebaseKind = "up-to-date" | "fast-forward" | "rebased" | "conflict";

export interface RebaseOutcome {
  readonly kind: RebaseKind;
  readonly state: RepositoryState;
}

function operationInProgress(state: RepositoryState): boolean {
  return (
    state.merge !== null || (state.rebase ?? null) !== null || (state.cherryPick ?? null) !== null
  );
}

function requireCleanTree(state: RepositoryState): void {
  if (!getStatus(state).clean) {
    throw new Error(
      "git rebase: cannot rebase with uncommitted changes. Commit or stash them first.",
    );
  }
}

/** True when a rebase is currently in progress. */
export function isRebaseInProgress(state: RepositoryState): boolean {
  return (state.rebase ?? null) !== null;
}

/**
 * Replay the commits after the merge base onto the upstream tip, oldest
 * first, stopping at the first conflict.
 */
function applyRemaining(state: RepositoryState): RebaseOutcome {
  let next = state;
  for (;;) {
    const rebase = next.rebase;
    if (rebase === undefined || rebase === null) {
      return { kind: "rebased", state: next };
    }
    const commitId = rebase.remaining[0];
    if (commitId === undefined) {
      return finishRebase(next);
    }
    const commit = next.commits.get(commitId);
    if (commit === undefined) {
      throw new Error(`git rebase: commit '${commitId}' is missing from the object store.`);
    }
    const baseSnapshot =
      commit.parents[0] === undefined
        ? new Map<string, string>()
        : (next.commits.get(commit.parents[0])?.snapshot ?? new Map<string, string>());
    const applied = applyCommitDiff(baseSnapshot, commit.snapshot, getHeadSnapshot(next), commitId);
    if (applied.conflicts.length > 0) {
      return {
        kind: "conflict",
        state: {
          ...next,
          workingTree: applied.files,
          index: conflictIndex(getHeadSnapshot(next), applied.files, applied.conflicts),
          rebase: {
            ...rebase,
            current: commitId,
            conflicts: [...applied.conflicts].sort(),
          },
        },
      };
    }
    const prepared: RepositoryState = {
      ...next,
      workingTree: applied.files,
      index: applied.files,
    };
    const committed = createCommit(prepared, commit.message, {
      id: nextCommitId(prepared),
      author: commit.author,
      timestamp: commit.timestamp,
    });
    next = {
      ...committed,
      rebase: {
        ...rebase,
        remaining: rebase.remaining.slice(1),
        current: null,
        conflicts: [],
      },
    };
  }
}

function finishRebase(state: RepositoryState): RebaseOutcome {
  const rebase = state.rebase;
  if (rebase === undefined || rebase === null) {
    return { kind: "rebased", state };
  }
  const headCommitId =
    state.head.type === "detached" ? state.head.commitId : getHeadCommit(state)?.id;
  if (headCommitId === undefined) {
    throw new Error("git rebase: HEAD has no commit.");
  }
  if (rebase.branch === null) {
    return {
      kind: "rebased",
      state: { ...state, head: { type: "detached", commitId: headCommitId }, rebase: null },
    };
  }
  const branches = new Map(state.branches);
  branches.set(rebase.branch, headCommitId);
  return {
    kind: "rebased",
    state: {
      ...state,
      branches,
      head: { type: "branch", name: rebase.branch },
      rebase: null,
    },
  };
}

/** Start `git rebase <upstream>`. */
export function startRebase(state: RepositoryState, upstreamRef: string): RebaseOutcome {
  if (operationInProgress(state)) {
    throw new Error(
      "git rebase: another operation is in progress. Finish it (or abort it) before rebasing.",
    );
  }
  requireCleanTree(state);
  const headCommit = getHeadCommit(state);
  if (headCommit === undefined) {
    throw new Error("git rebase: the current branch has no commits yet.");
  }
  const upstreamId = resolveCommitish(state, upstreamRef);

  if (upstreamId === headCommit.id || isAncestor(state, upstreamId, headCommit.id)) {
    return { kind: "up-to-date", state };
  }
  if (isAncestor(state, headCommit.id, upstreamId)) {
    const target = state.commits.get(upstreamId);
    if (target === undefined) {
      throw new Error(`git rebase: '${upstreamRef}' points at a missing commit.`);
    }
    const branches = new Map(state.branches);
    const head =
      state.head.type === "branch"
        ? { type: "branch" as const, name: state.head.name }
        : { type: "detached" as const, commitId: upstreamId };
    if (state.head.type === "branch") {
      branches.set(state.head.name, upstreamId);
    }
    return {
      kind: "fast-forward",
      state: {
        ...state,
        branches,
        head,
        workingTree: new Map(target.snapshot),
        index: new Map(target.snapshot),
      },
    };
  }

  const baseId = findMergeBase(state, headCommit.id, upstreamId);
  if (baseId === null) {
    throw new Error("fatal: refusing to rebase onto an unrelated history");
  }
  const toReplay = firstParentRange(state, headCommit.id, baseId);
  for (const id of toReplay) {
    if ((state.commits.get(id)?.parents.length ?? 0) > 1) {
      throw new Error(
        "git rebase: replaying merge commits is not supported. Rebase a linear branch.",
      );
    }
  }
  const upstreamCommit = state.commits.get(upstreamId);
  if (upstreamCommit === undefined) {
    throw new Error(`git rebase: '${upstreamRef}' points at a missing commit.`);
  }
  const started: RepositoryState = {
    ...state,
    head: { type: "detached", commitId: upstreamId },
    workingTree: new Map(upstreamCommit.snapshot),
    index: new Map(upstreamCommit.snapshot),
    rebase: {
      branch: state.head.type === "branch" ? state.head.name : null,
      onto: upstreamId,
      originalHead: headCommit.id,
      remaining: toReplay,
      current: null,
      conflicts: [],
    },
  };
  return applyRemaining(started);
}

/** `git rebase --continue` after resolving conflicts (or between commits). */
export function continueRebase(state: RepositoryState): RebaseOutcome {
  const rebase = state.rebase;
  if (rebase === undefined || rebase === null) {
    throw new Error("git rebase: there is no rebase in progress.");
  }
  let next = state;
  if (rebase.current !== null) {
    for (const path of rebase.conflicts) {
      if (!isConflictResolved(next, path)) {
        throw new Error(
          `git rebase: unresolved conflict in '${path}'. Edit the file, then stage it with 'git add ${path}'.`,
        );
      }
    }
    const original = next.commits.get(rebase.current);
    if (original === undefined) {
      throw new Error(`git rebase: commit '${rebase.current}' is missing.`);
    }
    const headSnapshot = getHeadSnapshot(next);
    const hasChanges = [...next.index.entries()].some(
      ([path, contents]) => headSnapshot.get(path) !== contents,
    );
    if (hasChanges) {
      next = createCommit(next, original.message, {
        id: nextCommitId(next),
        author: original.author,
        timestamp: original.timestamp,
      });
    }
    next = {
      ...next,
      rebase: {
        ...rebase,
        remaining: rebase.remaining.slice(1),
        current: null,
        conflicts: [],
      },
    };
  }
  return applyRemaining(next);
}

/** `git rebase --abort`: restore the branch, commit and snapshot from before the rebase. */
export function abortRebase(state: RepositoryState): RepositoryState {
  const rebase = state.rebase;
  if (rebase === undefined || rebase === null) {
    throw new Error("git rebase: there is no rebase to abort.");
  }
  const original = state.commits.get(rebase.originalHead);
  if (original === undefined) {
    throw new Error(`git rebase: original commit '${rebase.originalHead}' is missing.`);
  }
  return {
    ...state,
    head:
      rebase.branch === null
        ? { type: "detached", commitId: rebase.originalHead }
        : { type: "branch", name: rebase.branch },
    workingTree: new Map(original.snapshot),
    index: new Map(original.snapshot),
    rebase: null,
  };
}

/** `git rebase --skip`: unsupported by design, with an honest explanation. */
export function skipRebase(): never {
  throw new Error(
    "git rebase --skip is not supported. Resolve the conflict and run 'git rebase --continue', or 'git rebase --abort'.",
  );
}
