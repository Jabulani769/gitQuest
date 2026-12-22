import { formatUnifiedDiff } from "./diff.ts";
import { getCommitAt } from "./refs.ts";
import type { RepositoryState } from "./types.ts";

/**
 * `git show [<ref>]`: commit metadata plus the unified diff against its first
 * parent (a root commit shows every file as new). The model has no object
 * hashing, so the diff headers follow the simplified format from diff.ts.
 */
export function showCommit(state: RepositoryState, ref = "HEAD"): string {
  const commit = getCommitAt(state, ref);
  const parentSnapshot =
    commit.parents[0] === undefined
      ? new Map<string, string>()
      : (state.commits.get(commit.parents[0])?.snapshot ?? new Map<string, string>());
  const paths = new Set([...parentSnapshot.keys(), ...commit.snapshot.keys()]);
  const patches = [...paths]
    .sort()
    .map((path) => formatUnifiedDiff(path, parentSnapshot.get(path), commit.snapshot.get(path)))
    .filter((patch) => patch.length > 0);

  const message = commit.message
    .split("\n")
    .map((line) => (line.length === 0 ? "" : `    ${line}`))
    .join("\n");
  return [
    `commit ${commit.id}`,
    `Author: ${commit.author}`,
    `Date:   ${commit.timestamp}`,
    "",
    message,
    ...(patches.length > 0 ? ["", patches.join("").trimEnd()] : []),
  ].join("\n");
}
