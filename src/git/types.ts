/** A path inside the repository working tree, relative and POSIX-style. */
export type RepoPath = string;

/** File contents keyed by path. */
export type FileMap = ReadonlyMap<RepoPath, string>;

export interface Commit {
  readonly id: string;
  readonly parents: readonly string[];
  readonly message: string;
  /** Commit author identity, injected by the caller (never generated in the domain). */
  readonly author: string;
  /** ISO-8601 timestamp, injected by the caller (never read from a clock in the domain). */
  readonly timestamp: string;
  /** Snapshot of the repository files at the time of the commit. */
  readonly snapshot: FileMap;
}

/** HEAD is either attached to a branch or detached at a commit. */
export type Head =
  | { readonly type: "branch"; readonly name: string }
  | { readonly type: "detached"; readonly commitId: string };

export interface RepositoryState {
  /** Every commit by id, including unreachable ones (needed for reflog-style recovery). */
  readonly commits: ReadonlyMap<string, Commit>;
  /** Local branch name -> commit id. */
  readonly branches: ReadonlyMap<string, string>;
  readonly head: Head;
  /** Working tree contents. */
  readonly workingTree: FileMap;
  /** Staged contents (the index). */
  readonly index: FileMap;
}
