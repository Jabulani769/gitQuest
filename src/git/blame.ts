import { diffLines } from "./diff.ts";
import { getCommitAt } from "./refs.ts";
import type { Commit, RepositoryState } from "./types.ts";

/**
 * `git blame <path>`: which commit last touched each line. Implemented by
 * replaying the first-parent history forward and carrying line attributions
 * through the existing line diff - deterministic and sufficient for the
 * small mission files. Renames are not followed (path is literal).
 */

export interface BlameLine {
  readonly commitId: string;
  readonly author: string;
  readonly date: string;
  readonly text: string;
}

function splitLines(contents: string): string[] {
  return contents === "" ? [] : contents.split("\n");
}

/** First-parent history of `start`, oldest first. */
function firstParentHistory(state: RepositoryState, start: Commit): Commit[] {
  const chain: Commit[] = [];
  let current: Commit | undefined = start;
  while (current !== undefined) {
    chain.push(current);
    current = current.parents[0] === undefined ? undefined : state.commits.get(current.parents[0]);
  }
  return chain.reverse();
}

export function blameFile(
  state: RepositoryState,
  path: string,
  ref = "HEAD",
): readonly BlameLine[] {
  const start = getCommitAt(state, ref);
  if (!start.snapshot.has(path)) {
    throw new Error(`fatal: no such path '${path}' in HEAD`);
  }
  const history = firstParentHistory(state, start);
  const oldest = history[0];
  if (oldest === undefined) {
    return [];
  }

  let version = oldest.snapshot.get(path) ?? "";
  let attributed = splitLines(version).map((text) => ({ text, commitId: oldest.id }));
  for (const commit of history.slice(1)) {
    const nextVersion = commit.snapshot.get(path) ?? "";
    const diff = diffLines(version, nextVersion);
    const next: Array<{ text: string; commitId: string }> = [];
    let cursor = 0;
    for (const line of diff) {
      if (line.kind === "removed") {
        cursor++;
        continue;
      }
      if (line.kind === "context") {
        const previous = attributed[cursor];
        cursor++;
        if (previous !== undefined) {
          next.push(previous);
        }
      } else {
        next.push({ text: line.text, commitId: commit.id });
      }
    }
    attributed = next;
    version = nextVersion;
  }

  return attributed.map((line) => {
    const commit = state.commits.get(line.commitId);
    return {
      commitId: line.commitId,
      author: commit?.author ?? "unknown",
      date: (commit?.timestamp ?? "").slice(0, 10),
      text: line.text,
    };
  });
}

/** Render `git blame` in Git's compact one-line-per-line form. */
export function formatBlame(state: RepositoryState, path: string, ref = "HEAD"): string {
  return blameFile(state, path, ref)
    .map((line) => `${line.commitId.slice(0, 7)} (${line.author} ${line.date}) ${line.text}`)
    .join("\n");
}
