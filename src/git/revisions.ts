import { getHeadCommit } from "./repository.ts";
import type { RepositoryState } from "./types.ts";

/**
 * Resolve a revision reference to a commit id.
 *
 * Supported: `HEAD`, a branch name, an exact commit id, or an unambiguous
 * commit-id prefix. Richer revision syntax (`HEAD~1`, `main@{1}`, ranges) is
 * intentionally not supported and fails honestly.
 */
export function resolveCommitish(state: RepositoryState, ref: string): string {
  if (ref.length === 0) {
    throw new Error("fatal: revision name cannot be empty.");
  }
  if (ref === "HEAD") {
    const head = getHeadCommit(state);
    if (head === undefined) {
      throw new Error("fatal: HEAD does not point to a commit yet.");
    }
    return head.id;
  }
  const branch = state.branches.get(ref);
  if (branch !== undefined) {
    return branch;
  }
  if (state.commits.has(ref)) {
    return ref;
  }
  const matches = [...state.commits.keys()].filter((id) => id.startsWith(ref)).sort();
  if (matches.length === 1) {
    return matches[0] ?? ref;
  }
  if (matches.length > 1) {
    throw new Error(
      `fatal: ambiguous argument '${ref}': matches ${matches.join(", ")}. Use a longer commit id.`,
    );
  }
  throw new Error(
    `fatal: unknown revision '${ref}'. Use a commit id from git log, HEAD, or a branch name.`,
  );
}
