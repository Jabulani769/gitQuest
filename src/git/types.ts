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

/**
 * An in-progress merge. Present until the player commits the merge or aborts.
 * Conflicted paths are listed until they are resolved by staging them.
 */
export interface MergeState {
  /** What was merged in: a branch name, or a commit id for a detached source. */
  readonly source: string;
  readonly sourceCommitId: string;
  /** Common ancestor used for the three-way merge. */
  readonly baseCommitId: string;
  /** Paths with unresolved conflicts, sorted. */
  readonly conflicts: readonly RepoPath[];
}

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
  /** In-progress merge, or null when no merge is active. */
  readonly merge: MergeState | null;
  /**
   * Advanced-workflow state (rebase, stash, remotes, cherry-pick). Every field
   * is optional so existing repositories and persisted saves keep working;
   * absent means "none configured / no operation in progress".
   */
  /** Remote name -> URL. */
  readonly remotes?: ReadonlyMap<string, string>;
  /** Simulated remote repositories by remote name. */
  readonly remoteRepositories?: ReadonlyMap<string, RemoteRepository>;
  /** Remote-tracking refs, e.g. "origin/main" -> commit id. */
  readonly remoteBranches?: ReadonlyMap<string, string>;
  /** Local branch -> upstream remote-tracking ref, e.g. "main" -> "origin/main". */
  readonly upstreams?: ReadonlyMap<string, string>;
  /** Saved stashes, newest first. */
  readonly stash?: readonly StashEntry[];
  /** In-progress rebase, or null/absent when none. */
  readonly rebase?: RebaseState | null;
  /** In-progress cherry-pick, or null/absent when none. */
  readonly cherryPick?: CherryPickState | null;
}

/** A saved working-tree change set (one `git stash` entry). */
export interface StashEntry {
  readonly message: string;
  /** HEAD when the stash was taken, or null in an unborn branch. */
  readonly headCommitId: string | null;
  readonly index: FileMap;
  readonly workingTree: FileMap;
}

/**
 * A simulated remote repository. Commit objects are shared with the local
 * repository (one object store), but branch refs are separate - that is what
 * fetch, push and pull move.
 */
export interface RemoteRepository {
  readonly branches: ReadonlyMap<string, string>;
}

/** An in-progress rebase: the commits still to replay onto `onto`. */
export interface RebaseState {
  /** Branch being rebased, or null for a detached HEAD. */
  readonly branch: string | null;
  /** Commit id the branch is being replayed onto. */
  readonly onto: string;
  /** Commit id HEAD pointed at before the rebase (for --abort). */
  readonly originalHead: string;
  /** Commit ids still to apply, oldest first; the first one may be conflicted. */
  readonly remaining: readonly string[];
  /** Commit id currently applied, or null between commits. */
  readonly current: string | null;
  /** Paths with unresolved conflicts in the current commit, sorted. */
  readonly conflicts: readonly RepoPath[];
}

/** An in-progress cherry-pick. */
export interface CherryPickState {
  /** Commit being picked. */
  readonly commitId: string;
  /** HEAD before the pick (for --abort). */
  readonly originalHead: string;
  /** Paths with unresolved conflicts, sorted. */
  readonly conflicts: readonly RepoPath[];
}
