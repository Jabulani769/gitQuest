import { mergeFileContents } from "./merge.ts";
import type { FileMap, RepoPath } from "./types.ts";

/** Result of replaying one commit's change onto another tree. */
export interface ApplyResult {
  readonly files: FileMap;
  /** Paths where both sides changed the same region. `files` holds marker content. */
  readonly conflicts: readonly RepoPath[];
}

/**
 * Apply the change `base -> commit` onto `onto` using the same line-level
 * three-way merge as `git merge`. Used by rebase and cherry-pick so both keep
 * Git's semantics: non-overlapping edits combine, overlapping edits conflict.
 */
export function applyCommitDiff(
  base: FileMap,
  commit: FileMap,
  onto: FileMap,
  label: string,
): ApplyResult {
  const paths = new Set<RepoPath>([...base.keys(), ...commit.keys(), ...onto.keys()]);
  const files = new Map<RepoPath, string>();
  const conflicts: RepoPath[] = [];
  for (const path of [...paths].sort()) {
    const b = base.get(path);
    const t = commit.get(path);
    const o = onto.get(path);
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
      const merged = mergeFileContents(b ?? "", o, t, label);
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
 * Index after a stopped replay. Like the merge simplification in merge.ts:
 * conflicted paths keep HEAD's version until staged, every other path takes
 * the merged content.
 */
export function conflictIndex(
  ours: FileMap,
  files: FileMap,
  conflicts: readonly RepoPath[],
): FileMap {
  const conflictSet = new Set(conflicts);
  const index = new Map<RepoPath, string>(ours);
  for (const path of new Set<RepoPath>([...index.keys(), ...files.keys()])) {
    if (conflictSet.has(path)) {
      continue;
    }
    const contents = files.get(path);
    if (contents === undefined) {
      index.delete(path);
    } else {
      index.set(path, contents);
    }
  }
  return index;
}

/** True when a conflicted path has been resolved: staged, marker-free content. */
export function isConflictResolved(
  state: {
    readonly index: FileMap;
    readonly workingTree: FileMap;
  },
  path: RepoPath,
): boolean {
  const contents = state.workingTree.get(path) ?? "";
  const hasMarkers = contents
    .split("\n")
    .some((line) => line.startsWith("<<<<<<<") || line === "=======" || line.startsWith(">>>>>>>"));
  if (hasMarkers) {
    return false;
  }
  return state.index.get(path) === state.workingTree.get(path);
}
