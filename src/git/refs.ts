import type { Commit, RepositoryState } from "./types.ts";

/**
 * Ref resolution shared by the advanced commands (rebase, cherry-pick, show,
 * blame, remotes). Supports the refs the simulation actually has: HEAD,
 * local branches, remote-tracking branches, full commit ids, unique
 * abbreviated ids, and the `~n` / `^n` first-parent suffixes.
 */
export function resolveCommitish(state: RepositoryState, ref: string): string {
  const input = ref.trim();
  if (input.length === 0) {
    throw new Error("fatal: empty revision.");
  }
  const match = /^([^^~]+)((?:[~^]\d*)*)$/.exec(input);
  if (match === null) {
    throw unknownRevision(ref);
  }
  const baseRef = match[1] ?? "";
  const suffix = match[2] ?? "";
  let id = resolveBaseRef(state, baseRef, ref);
  for (const token of suffix.match(/[~^]\d*/g) ?? []) {
    const operator = token.charAt(0);
    const count = token.length === 1 ? 1 : Number(token.slice(1));
    if (operator === "~") {
      for (let i = 0; i < count; i++) {
        id = firstParent(state, id, ref);
      }
    } else if (count > 0) {
      const parent = state.commits.get(id)?.parents[count - 1];
      if (parent === undefined) {
        throw unknownRevision(ref);
      }
      id = parent;
    }
  }
  return id;
}

function unknownRevision(ref: string): Error {
  return new Error(
    `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.`,
  );
}

function resolveBaseRef(state: RepositoryState, baseRef: string, original: string): string {
  if (baseRef === "HEAD") {
    if (state.head.type === "branch") {
      const id = state.branches.get(state.head.name);
      if (id === undefined) {
        throw unknownRevision(original);
      }
      return id;
    }
    return state.head.commitId;
  }
  const branch = state.branches.get(baseRef);
  if (branch !== undefined) {
    return branch;
  }
  const remote = state.remoteBranches?.get(baseRef);
  if (remote !== undefined) {
    return remote;
  }
  if (state.commits.has(baseRef)) {
    return baseRef;
  }
  if (baseRef.length >= 4) {
    const matches = [...state.commits.keys()].filter((id) => id.startsWith(baseRef));
    if (matches.length === 1 && matches[0] !== undefined) {
      return matches[0];
    }
    if (matches.length > 1) {
      throw new Error(
        `fatal: ambiguous argument '${baseRef}': short object ID is ambiguous (${matches.join(", ")}).`,
      );
    }
  }
  throw unknownRevision(original);
}

function firstParent(state: RepositoryState, id: string, original: string): string {
  const parent = state.commits.get(id)?.parents[0];
  if (parent === undefined) {
    throw unknownRevision(original);
  }
  return parent;
}

/** The commit a ref names, with a clear error when it does not exist. */
export function getCommitAt(state: RepositoryState, ref: string): Commit {
  const id = resolveCommitish(state, ref);
  const commit = state.commits.get(id);
  if (commit === undefined) {
    throw unknownRevision(ref);
  }
  return commit;
}

/**
 * Commits from `fromId` back to (but excluding) `baseId` along first parents,
 * oldest first. This is the set a rebase replays.
 */
export function firstParentRange(
  state: RepositoryState,
  fromId: string,
  baseId: string,
): readonly string[] {
  const range: string[] = [];
  let current = fromId;
  while (current !== baseId) {
    const commit = state.commits.get(current);
    const parent = commit?.parents[0];
    if (commit === undefined || parent === undefined) {
      throw new Error(`fatal: '${baseId}' is not an ancestor of '${fromId}'.`);
    }
    range.push(current);
    current = parent;
  }
  return range.reverse();
}

/** First seven characters, matching the short ids the UI shows. */
export function shortId(id: string): string {
  return id.slice(0, 7);
}
