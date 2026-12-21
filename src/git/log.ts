import { getHeadCommit } from "./repository.ts";
import type { Commit, RepositoryState } from "./types.ts";

export interface LogOptions {
  readonly oneline?: boolean;
}

/**
 * Shortest distance from HEAD for every reachable commit, walking parents
 * breadth-first so a commit reachable by several paths keeps its minimum depth.
 */
function depthsFromHead(state: RepositoryState, head: Commit): Map<string, number> {
  const depths = new Map<string, number>([[head.id, 0]]);
  const queue: string[] = [head.id];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (id === undefined) {
      continue;
    }
    const commit = state.commits.get(id);
    if (commit === undefined) {
      continue;
    }
    const depth = depths.get(id) ?? 0;
    for (const parentId of commit.parents) {
      if (!depths.has(parentId)) {
        depths.set(parentId, depth + 1);
        queue.push(parentId);
      }
    }
  }
  return depths;
}

/** Commits reachable from HEAD, newest first. */
export function getLog(state: RepositoryState): readonly Commit[] {
  const headCommit = getHeadCommit(state);
  if (headCommit === undefined) {
    if (state.head.type === "branch") {
      throw new Error(
        `fatal: your current branch '${state.head.name}' does not have any commits yet`,
      );
    }
    return [];
  }

  const depths = depthsFromHead(state, headCommit);
  const entries: Array<{ commit: Commit; depth: number }> = [];
  for (const [id, depth] of depths) {
    const commit = state.commits.get(id);
    if (commit !== undefined) {
      entries.push({ commit, depth });
    }
  }
  entries.sort((a, b) => {
    if (a.depth !== b.depth) {
      return a.depth - b.depth;
    }
    if (a.commit.timestamp !== b.commit.timestamp) {
      return a.commit.timestamp < b.commit.timestamp ? 1 : -1;
    }
    if (a.commit.id === b.commit.id) {
      return 0;
    }
    return a.commit.id < b.commit.id ? -1 : 1;
  });
  return entries.map((entry) => entry.commit);
}

function indentMessage(message: string): string {
  return message
    .split("\n")
    .map((line) => (line.length === 0 ? "" : `    ${line}`))
    .join("\n");
}

function formatCommit(commit: Commit): string {
  return [
    `commit ${commit.id}`,
    `Author: ${commit.author}`,
    `Date:   ${commit.timestamp}`,
    "",
    indentMessage(commit.message),
  ].join("\n");
}

function subject(message: string): string {
  return message.split("\n")[0] ?? "";
}

/** Render `git log` (or `git log --oneline`) for HEAD. */
export function formatGitLog(state: RepositoryState, options: LogOptions = {}): string {
  const commits = getLog(state);
  if (options.oneline === true) {
    return commits.map((commit) => `${commit.id} ${subject(commit.message)}`).join("\n");
  }
  return commits.map(formatCommit).join("\n\n");
}
