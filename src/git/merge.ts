import { createCommit } from "./commit.ts";
import { diffLines } from "./diff.ts";
import { getHeadCommit } from "./repository.ts";
import { getStatus } from "./status.ts";
import type { FileMap, RepoPath, RepositoryState } from "./types.ts";

/** Injected metadata for a merge commit; the domain never reads a clock. */
export interface MergeOptions {
  readonly commitId: string;
  readonly author: string;
  readonly timestamp: string;
}

export type MergeKind = "up-to-date" | "fast-forward" | "merge" | "conflict";

export interface MergeOutcome {
  readonly kind: MergeKind;
  /**
   * New repository state; the input state itself for "up-to-date". For
   * "conflict" it carries an active `merge` with unmerged paths.
   */
  readonly state: RepositoryState;
}

/** True when `ancestorId` is reachable from `descendantId` (inclusive). */
export function isAncestor(
  state: RepositoryState,
  ancestorId: string,
  descendantId: string,
): boolean {
  const queue = [descendantId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift();
    if (id === undefined || seen.has(id)) {
      continue;
    }
    if (id === ancestorId) {
      return true;
    }
    seen.add(id);
    queue.push(...(state.commits.get(id)?.parents ?? []));
  }
  return false;
}

/**
 * Best common ancestor of two commits. Breadth-first from `commitB` over the
 * ancestor set of `commitA`; with criss-cross histories this picks the first
 * base by distance deterministically (a documented simplification).
 */
export function findMergeBase(
  state: RepositoryState,
  commitA: string,
  commitB: string,
): string | null {
  const ancestorsA = new Set<string>();
  const queueA = [commitA];
  while (queueA.length > 0) {
    const id = queueA.shift();
    if (id === undefined || ancestorsA.has(id)) {
      continue;
    }
    ancestorsA.add(id);
    queueA.push(...(state.commits.get(id)?.parents ?? []));
  }

  const seenB = new Set<string>();
  const queueB = [commitB];
  while (queueB.length > 0) {
    const id = queueB.shift();
    if (id === undefined || seenB.has(id)) {
      continue;
    }
    if (ancestorsA.has(id)) {
      return id;
    }
    seenB.add(id);
    queueB.push(...(state.commits.get(id)?.parents ?? []));
  }
  return null;
}

/** A change region: base lines [start, end) replaced by `lines`. */
interface Hunk {
  readonly start: number;
  readonly end: number;
  readonly lines: readonly string[];
}

function splitContent(contents: string): string[] {
  return contents === "" ? [] : contents.split("\n");
}

/** Derive change hunks relative to base from the existing line diff. */
function computeHunks(base: readonly string[], next: readonly string[]): Hunk[] {
  const lines = diffLines(base.join("\n"), next.join("\n"));
  const hunks: Hunk[] = [];
  let position = 0;
  let start = -1;
  let end = -1;
  let added: string[] = [];
  const flush = () => {
    if (start !== -1) {
      hunks.push({ start, end, lines: added });
      start = -1;
      end = -1;
      added = [];
    }
  };
  for (const line of lines) {
    if (line.kind === "context") {
      flush();
      position++;
      continue;
    }
    if (start === -1) {
      start = position;
      end = position;
    }
    if (line.kind === "removed") {
      position++;
      end = position;
    } else {
      added.push(line.text);
    }
  }
  flush();
  return hunks;
}

/**
 * Do two change regions interfere? Insertions only conflict strictly inside
 * another region (or with another insertion at the same point); adjacent
 * changes merge cleanly.
 */
function overlaps(a: Hunk, b: Hunk): boolean {
  const aInsert = a.start === a.end;
  const bInsert = b.start === b.end;
  if (aInsert && bInsert) {
    return a.start === b.start;
  }
  if (aInsert) {
    return b.start < a.start && a.start < b.end;
  }
  if (bInsert) {
    return a.start < b.start && b.start < a.end;
  }
  return a.start < b.end && b.start < a.end;
}

interface SidedHunk {
  readonly side: "ours" | "theirs";
  readonly hunk: Hunk;
}

function groupHunks(ours: readonly Hunk[], theirs: readonly Hunk[]): SidedHunk[][] {
  const sorted: SidedHunk[] = [
    ...ours.map((hunk) => ({ side: "ours" as const, hunk })),
    ...theirs.map((hunk) => ({ side: "theirs" as const, hunk })),
  ].sort(
    (x, y) =>
      x.hunk.start - y.hunk.start ||
      x.hunk.end - y.hunk.end ||
      (x.side === y.side ? 0 : x.side === "ours" ? -1 : 1),
  );

  const groups: SidedHunk[][] = [];
  for (const item of sorted) {
    const group = groups[groups.length - 1];
    if (group?.some((other) => overlaps(other.hunk, item.hunk))) {
      group.push(item);
    } else {
      groups.push([item]);
    }
  }
  return groups;
}

/** Apply hunks inside base[start, end), preserving untouched base lines. */
function applyHunks(
  base: readonly string[],
  start: number,
  end: number,
  hunks: readonly Hunk[],
): string[] {
  const output: string[] = [];
  let cursor = start;
  for (const hunk of [...hunks].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (hunk.start > cursor) {
      output.push(...base.slice(cursor, hunk.start));
    }
    output.push(...hunk.lines);
    cursor = Math.max(cursor, hunk.end);
  }
  if (cursor < end) {
    output.push(...base.slice(cursor, end));
  }
  return output;
}

export interface FileMergeResult {
  readonly content: string;
  readonly conflicted: boolean;
}

/**
 * Line-level three-way merge. Non-overlapping edits from both sides combine;
 * overlapping edits produce Git-style conflict markers. Exact marker layout is
 * a simplification of real Git's diff3/zdiff3 output but preserves the same
 * semantics: markers delimit the two competing versions.
 */
export function mergeFileContents(
  base: string,
  ours: string,
  theirs: string,
  theirsLabel = "branch",
): FileMergeResult {
  if (ours === theirs) {
    return { content: ours, conflicted: false };
  }
  if (ours === base) {
    return { content: theirs, conflicted: false };
  }
  if (theirs === base) {
    return { content: ours, conflicted: false };
  }

  const baseLines = splitContent(base);
  const groups = groupHunks(
    computeHunks(baseLines, splitContent(ours)),
    computeHunks(baseLines, splitContent(theirs)),
  );

  const output: string[] = [];
  let cursor = 0;
  let conflicted = false;
  for (const group of groups) {
    const start = Math.min(...group.map((item) => item.hunk.start));
    const end = Math.max(...group.map((item) => item.hunk.end));
    output.push(...baseLines.slice(cursor, start));
    const oursSide = group.filter((item) => item.side === "ours").map((item) => item.hunk);
    const theirsSide = group.filter((item) => item.side === "theirs").map((item) => item.hunk);

    if (oursSide.length > 0 && theirsSide.length > 0) {
      const oursLines = applyHunks(baseLines, start, end, oursSide);
      const theirsLines = applyHunks(baseLines, start, end, theirsSide);
      if (oursLines.join("\n") === theirsLines.join("\n")) {
        output.push(...oursLines);
      } else {
        conflicted = true;
        output.push(
          "<<<<<<< HEAD",
          ...oursLines,
          "=======",
          ...theirsLines,
          `>>>>>>> ${theirsLabel}`,
        );
      }
    } else if (oursSide.length > 0) {
      output.push(...applyHunks(baseLines, start, end, oursSide));
    } else {
      output.push(...applyHunks(baseLines, start, end, theirsSide));
    }
    cursor = end;
  }
  output.push(...baseLines.slice(cursor));
  return { content: output.join("\n"), conflicted };
}

interface TreeMergeResult {
  readonly files: FileMap;
  readonly conflicts: readonly RepoPath[];
}

function mergeTrees(
  base: FileMap,
  ours: FileMap,
  theirs: FileMap,
  theirsLabel: string,
): TreeMergeResult {
  const paths = new Set<RepoPath>([...base.keys(), ...ours.keys(), ...theirs.keys()]);
  const files = new Map<RepoPath, string>();
  const conflicts: RepoPath[] = [];
  for (const path of [...paths].sort()) {
    const b = base.get(path);
    const o = ours.get(path);
    const t = theirs.get(path);
    if (o === t) {
      if (o !== undefined) {
        files.set(path, o);
      }
      continue;
    }
    if (o === b) {
      if (t !== undefined) {
        files.set(path, t);
      }
      continue;
    }
    if (t === b) {
      if (o !== undefined) {
        files.set(path, o);
      }
      continue;
    }
    if (o !== undefined && t !== undefined) {
      const merged = mergeFileContents(b ?? "", o, t, theirsLabel);
      files.set(path, merged.content);
      if (merged.conflicted) {
        conflicts.push(path);
      }
    } else {
      // delete/modify conflict: keep the modified side for the conflict view.
      conflicts.push(path);
      files.set(path, o ?? t ?? "");
    }
  }
  return { files, conflicts };
}

/**
 * Merge `branchName` into HEAD.
 *
 * Supported: up-to-date, fast-forward, clean three-way merges, and conflicting
 * merges that leave an active merge state for the player to resolve. The
 * working tree must be clean and the target must be a real branch.
 */
export function mergeBranch(
  state: RepositoryState,
  branchName: string,
  options: MergeOptions,
): MergeOutcome {
  if (state.merge !== null) {
    throw new Error(
      "git merge: a merge is already in progress. Resolve it and commit, or run 'git merge --abort'.",
    );
  }
  const headCommit = getHeadCommit(state);
  if (headCommit === undefined) {
    throw new Error("git merge: the current branch has no commits yet.");
  }
  const targetId = state.branches.get(branchName);
  if (targetId === undefined) {
    throw new Error(`git merge: branch '${branchName}' not found.`);
  }
  if (state.head.type === "branch" && state.head.name === branchName) {
    throw new Error(`git merge: cannot merge '${branchName}' into itself.`);
  }
  if (!getStatus(state).clean) {
    throw new Error("git merge: cannot merge with uncommitted changes. Commit them first.");
  }
  const targetCommit = state.commits.get(targetId);
  if (targetCommit === undefined) {
    throw new Error(`git merge: branch '${branchName}' points at a missing commit.`);
  }

  if (isAncestor(state, targetId, headCommit.id)) {
    return { kind: "up-to-date", state };
  }

  if (isAncestor(state, headCommit.id, targetId)) {
    const branches = new Map(state.branches);
    if (state.head.type === "branch") {
      branches.set(state.head.name, targetId);
    }
    return {
      kind: "fast-forward",
      state: {
        ...state,
        branches,
        head: state.head.type === "branch" ? state.head : { type: "detached", commitId: targetId },
        workingTree: new Map(targetCommit.snapshot),
        index: new Map(targetCommit.snapshot),
      },
    };
  }

  const baseId = findMergeBase(state, headCommit.id, targetId);
  if (baseId === null) {
    throw new Error("fatal: refusing to merge unrelated histories");
  }
  const baseSnapshot = state.commits.get(baseId)?.snapshot ?? new Map();
  const merged = mergeTrees(baseSnapshot, headCommit.snapshot, targetCommit.snapshot, branchName);
  if (merged.conflicts.length > 0) {
    // Real Git's index has multiple stages per conflicted path. Simplification:
    // the index keeps HEAD's version for conflicted paths (so `git diff` shows
    // the marker file) while the path is reported as unmerged until staged.
    const conflicts = [...merged.conflicts].sort();
    const conflictSet = new Set<RepoPath>(conflicts);
    const index = new Map<RepoPath, string>(headCommit.snapshot);
    for (const path of new Set<RepoPath>([...index.keys(), ...merged.files.keys()])) {
      if (conflictSet.has(path)) {
        continue;
      }
      const contents = merged.files.get(path);
      if (contents === undefined) {
        index.delete(path);
      } else {
        index.set(path, contents);
      }
    }
    return {
      kind: "conflict",
      state: {
        ...state,
        workingTree: merged.files,
        index,
        merge: {
          source: branchName,
          sourceCommitId: targetId,
          baseCommitId: baseId,
          conflicts,
        },
      },
    };
  }

  const prepared: RepositoryState = {
    ...state,
    workingTree: merged.files,
    index: merged.files,
  };
  const committed = createCommit(prepared, `Merge branch '${branchName}'`, {
    id: options.commitId,
    author: options.author,
    timestamp: options.timestamp,
    parents: [headCommit.id, targetId],
    allowEmpty: true,
  });
  return { kind: "merge", state: committed };
}

/**
 * Abort an in-progress merge: clear merge state and restore HEAD's snapshot
 * into the index and working tree. Merges require a clean tree, so nothing
 * else can be lost.
 */
export function abortMerge(state: RepositoryState): RepositoryState {
  if (state.merge === null) {
    throw new Error("git merge: there is no merge to abort.");
  }
  const snapshot = getHeadCommit(state)?.snapshot ?? new Map();
  return {
    ...state,
    merge: null,
    workingTree: new Map(snapshot),
    index: new Map(snapshot),
  };
}
