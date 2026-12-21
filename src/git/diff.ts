import { getHeadSnapshot } from "./repository.ts";
import type { RepoPath, RepositoryState } from "./types.ts";

export type DiffLineKind = "context" | "added" | "removed";

export interface DiffLine {
  readonly kind: DiffLineKind;
  readonly text: string;
}

function splitLines(contents: string | undefined): string[] {
  if (contents === undefined || contents === "") {
    return [];
  }
  return contents.split("\n");
}

/**
 * Line diff via longest-common-subsequence. Deterministic and more than
 * enough for the small mission files; the edit script is derived, never stored.
 */
export function diffLines(before: string | undefined, after: string | undefined): DiffLine[] {
  const a = splitLines(before);
  const b = splitLines(after);
  const lengths: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    const row = lengths[i];
    if (!row) {
      continue;
    }
    for (let j = b.length - 1; j >= 0; j--) {
      row[j] =
        a[i] === b[j]
          ? (lengths[i + 1]?.[j + 1] ?? 0) + 1
          : Math.max(lengths[i + 1]?.[j] ?? 0, lengths[i]?.[j + 1] ?? 0);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ kind: "context", text: a[i] ?? "" });
      i++;
      j++;
    } else if ((lengths[i + 1]?.[j] ?? 0) >= (lengths[i]?.[j + 1] ?? 0)) {
      lines.push({ kind: "removed", text: a[i] ?? "" });
      i++;
    } else {
      lines.push({ kind: "added", text: b[j] ?? "" });
      j++;
    }
  }
  while (i < a.length) {
    lines.push({ kind: "removed", text: a[i] ?? "" });
    i++;
  }
  while (j < b.length) {
    lines.push({ kind: "added", text: b[j] ?? "" });
    j++;
  }
  return lines;
}

/** Diff of what the next commit would contain: HEAD snapshot vs index. */
export function getStagedDiff(state: RepositoryState, path: RepoPath): DiffLine[] {
  return diffLines(getHeadSnapshot(state).get(path), state.index.get(path));
}

/** Diff of unstaged edits: index vs working tree. */
export function getUnstagedDiff(state: RepositoryState, path: RepoPath): DiffLine[] {
  return diffLines(state.index.get(path), state.workingTree.get(path));
}

/** Diff of all edits relative to HEAD: HEAD snapshot vs working tree. */
export function getWorkingTreeDiff(state: RepositoryState, path: RepoPath): DiffLine[] {
  return diffLines(getHeadSnapshot(state).get(path), state.workingTree.get(path));
}
