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

const HUNK_CONTEXT = 3;

/** Cluster changed lines into hunks with up to three context lines around them. */
function hunkRanges(lines: readonly DiffLine[]): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  for (const [i, line] of lines.entries()) {
    if (line.kind === "context") {
      continue;
    }
    const start = Math.max(0, i - HUNK_CONTEXT);
    const end = Math.min(lines.length, i + HUNK_CONTEXT + 1);
    const last = ranges[ranges.length - 1];
    if (last !== undefined && start <= last.end) {
      last.end = Math.max(last.end, end);
    } else {
      ranges.push({ start, end });
    }
  }
  return ranges;
}

function formatRange(start: number, count: number): string {
  return count === 1 ? `${start}` : `${start},${count}`;
}

/**
 * Format one path as a git-style unified diff. Simplified versus real Git:
 * the `index <hash>..<hash>` line is omitted because the model has no object
 * hashing. Hunks, headers and /dev/null markers follow git conventions.
 */
export function formatUnifiedDiff(
  path: RepoPath,
  before: string | undefined,
  after: string | undefined,
): string {
  const lines = diffLines(before, after);
  const ranges = hunkRanges(lines);
  if (ranges.length === 0) {
    return "";
  }

  // Line numbers before each diff line is consumed (1-based, next line to use).
  const positions: Array<{ old: number; next: number }> = [];
  let old = 1;
  let next = 1;
  for (const line of lines) {
    positions.push({ old, next });
    if (line.kind !== "added") {
      old++;
    }
    if (line.kind !== "removed") {
      next++;
    }
  }

  const output: string[] = [
    `diff --git a/${path} b/${path}`,
    before === undefined ? "--- /dev/null" : `--- a/${path}`,
    after === undefined ? "+++ /dev/null" : `+++ b/${path}`,
  ];

  for (const range of ranges) {
    const hunk = lines.slice(range.start, range.end);
    const oldCount = hunk.filter((line) => line.kind !== "added").length;
    const newCount = hunk.filter((line) => line.kind !== "removed").length;
    const position = positions[range.start] ?? { old: 1, next: 1 };
    const oldStart = oldCount === 0 ? position.old - 1 : position.old;
    const newStart = newCount === 0 ? position.next - 1 : position.next;
    output.push(`@@ -${formatRange(oldStart, oldCount)} +${formatRange(newStart, newCount)} @@`);
    for (const line of hunk) {
      const prefix = line.kind === "added" ? "+" : line.kind === "removed" ? "-" : " ";
      output.push(`${prefix}${line.text}`);
    }
  }

  return `${output.join("\n")}\n`;
}

export interface DiffOutputOptions {
  /** Compare HEAD vs index (like `git diff --staged`) instead of index vs working tree. */
  readonly staged?: boolean;
  /** Limit the output to one path. */
  readonly path?: RepoPath;
}

/**
 * Terminal-style diff over the whole repository. Unstaged output only covers
 * tracked paths (untracked files never appear in `git diff`, matching Git).
 */
export function getDiffOutput(state: RepositoryState, options: DiffOutputOptions = {}): string {
  const before = options.staged ? getHeadSnapshot(state) : state.index;
  const after = options.staged ? state.index : state.workingTree;
  const paths = options.staged
    ? new Set<RepoPath>([...before.keys(), ...after.keys()])
    : new Set<RepoPath>(before.keys());
  const patches: string[] = [];
  for (const path of [...paths].sort()) {
    if (options.path !== undefined && path !== options.path) {
      continue;
    }
    patches.push(formatUnifiedDiff(path, before.get(path), after.get(path)));
  }
  return patches.join("");
}
