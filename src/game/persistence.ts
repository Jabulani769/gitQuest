import type { Commit, FileMap, MergeState, RepositoryState } from "../git/types.ts";
import {
  createEvidenceLog,
  type EvidenceLog,
  SKILL_DIMENSIONS,
  type SkillDimension,
} from "./evidence.ts";
import type { Mission01Evidence } from "./mission01.ts";
import { createEmptyEvidence } from "./mission01.ts";

export const STORAGE_KEY = "gitquest:v1";
export const SAVE_VERSION = 1;

export interface PlayerProfile {
  readonly name: string;
  readonly color: string;
}

type SerializedPairs = ReadonlyArray<readonly [string, string]>;

interface SerializedCommit {
  readonly id: string;
  readonly parents: readonly string[];
  readonly message: string;
  readonly author: string;
  readonly timestamp: string;
  readonly snapshot: SerializedPairs;
}

interface SerializedRepository {
  readonly commits: readonly SerializedCommit[];
  readonly branches: SerializedPairs;
  readonly head: RepositoryState["head"];
  readonly workingTree: SerializedPairs;
  readonly index: SerializedPairs;
  /** Absent in saves written before merge support existed. */
  readonly merge: MergeState | null;
}

export interface LoadedAppState {
  readonly profile: PlayerProfile | null;
  readonly repository: RepositoryState;
  readonly evidence: Mission01Evidence;
  readonly skillEvidence: EvidenceLog;
  /** Sandbox challenge ids the player has completed (mission path progress). */
  readonly sandboxCompleted: readonly string[];
}

function toPairs(map: FileMap): SerializedPairs {
  return [...map.entries()];
}

function toMap(pairs: SerializedPairs): FileMap {
  return new Map(pairs);
}

/**
 * Serialize profile + repository + mission evidence + skill evidence + sandbox
 * completions to a versioned JSON string. `skillEvidence` and `sandboxCompleted`
 * were added after v1 shipped; they are optional so older saves and callers keep
 * working (missing = empty).
 */
export function serializeAppState(
  profile: PlayerProfile | null,
  repository: RepositoryState,
  evidence: Mission01Evidence,
  skillEvidence: EvidenceLog = createEvidenceLog(),
  sandboxCompleted: readonly string[] = [],
): string {
  const serializedRepository: SerializedRepository = {
    commits: [...repository.commits.values()].map((commit) => ({
      id: commit.id,
      parents: [...commit.parents],
      message: commit.message,
      author: commit.author,
      timestamp: commit.timestamp,
      snapshot: toPairs(commit.snapshot),
    })),
    branches: toPairs(repository.branches),
    head: repository.head,
    workingTree: toPairs(repository.workingTree),
    index: toPairs(repository.index),
    merge: repository.merge,
  };
  return JSON.stringify({
    version: SAVE_VERSION,
    profile,
    repository: serializedRepository,
    evidence,
    skillEvidence,
    sandboxCompleted,
  });
}

function corrupted(reason: string): Error {
  return new Error(`Saved game data is corrupted: ${reason}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw corrupted(`'${field}' must be a string`);
  }
  return value;
}

function requirePairs(value: unknown, field: string): SerializedPairs {
  if (!Array.isArray(value)) {
    throw corrupted(`'${field}' must be an array`);
  }
  return value.map((entry, i) => {
    if (!Array.isArray(entry) || entry.length !== 2) {
      throw corrupted(`'${field}[${i}]' must be a [key, value] pair`);
    }
    return [requireString(entry[0], field), requireString(entry[1], field)] as const;
  });
}

function requireBool(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw corrupted(`'${field}' must be a boolean`);
  }
  return value;
}

/** Optional list of strings: absent (older saves) means empty. */
function requireStringList(value: unknown, field: string): readonly string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw corrupted(`'${field}' must be an array`);
  }
  return value.map((entry) => requireString(entry, field));
}

function requireSkillEvidence(value: unknown): EvidenceLog {
  if (value === undefined) {
    return createEvidenceLog();
  }
  if (!isRecord(value) || !Array.isArray(value.entries)) {
    throw corrupted("'skillEvidence.entries' must be an array");
  }
  return {
    entries: value.entries.map((entry, i) => {
      if (!isRecord(entry)) {
        throw corrupted(`'skillEvidence.entries[${i}]' must be an object`);
      }
      const dimension = requireString(entry.dimension, "skillEvidence.dimension");
      if (!SKILL_DIMENSIONS.includes(dimension as SkillDimension)) {
        throw corrupted(`'skillEvidence.entries[${i}].dimension' is not a skill dimension`);
      }
      return {
        id: requireString(entry.id, "skillEvidence.id"),
        skill: requireString(entry.skill, "skillEvidence.skill"),
        dimension: dimension as SkillDimension,
        source: requireString(entry.source, "skillEvidence.source"),
        detail: requireString(entry.detail, "skillEvidence.detail"),
      };
    }),
  };
}

function requireMergeState(value: unknown): MergeState | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!isRecord(value)) {
    throw corrupted("'repository.merge' must be an object or null");
  }
  const rawConflicts = value.conflicts;
  if (!Array.isArray(rawConflicts)) {
    throw corrupted("'repository.merge.conflicts' must be an array");
  }
  return {
    source: requireString(value.source, "merge.source"),
    sourceCommitId: requireString(value.sourceCommitId, "merge.sourceCommitId"),
    baseCommitId: requireString(value.baseCommitId, "merge.baseCommitId"),
    conflicts: rawConflicts.map((path) => requireString(path, "merge.conflicts")),
  };
}

/** Parse and validate a saved game. Throws a descriptive Error on corrupt data. */
export function deserializeAppState(json: string): LoadedAppState {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw corrupted("not valid JSON");
  }
  if (!isRecord(raw)) {
    throw corrupted("top level must be an object");
  }
  if (raw.version !== SAVE_VERSION) {
    throw new Error(
      `Unsupported saved data version '${String(raw.version)}' (expected ${SAVE_VERSION}).`,
    );
  }

  let profile: PlayerProfile | null = null;
  const rawProfile = raw.profile;
  if (rawProfile !== null && rawProfile !== undefined) {
    if (!isRecord(rawProfile)) {
      throw corrupted("'profile' must be an object or null");
    }
    profile = {
      name: requireString(rawProfile.name, "profile.name"),
      color: requireString(rawProfile.color, "profile.color"),
    };
  }

  const rawRepository = raw.repository;
  if (!isRecord(rawRepository)) {
    throw corrupted("'repository' must be an object");
  }
  const rawCommits = rawRepository.commits;
  if (!Array.isArray(rawCommits)) {
    throw corrupted("'repository.commits' must be an array");
  }
  const commits = new Map<string, Commit>();
  for (const [i, rawCommit] of rawCommits.entries()) {
    if (!isRecord(rawCommit)) {
      throw corrupted(`'repository.commits[${i}]' must be an object`);
    }
    const parents = rawCommit.parents;
    if (!Array.isArray(parents)) {
      throw corrupted(`'repository.commits[${i}].parents' must be an array`);
    }
    const commit: Commit = {
      id: requireString(rawCommit.id, "commit.id"),
      parents: parents.map((p) => requireString(p, "commit.parents")),
      message: requireString(rawCommit.message, "commit.message"),
      author: requireString(rawCommit.author, "commit.author"),
      timestamp: requireString(rawCommit.timestamp, "commit.timestamp"),
      snapshot: toMap(requirePairs(rawCommit.snapshot, "commit.snapshot")),
    };
    commits.set(commit.id, commit);
  }

  const rawHead = rawRepository.head;
  let head: RepositoryState["head"];
  if (isRecord(rawHead) && rawHead.type === "branch") {
    head = { type: "branch", name: requireString(rawHead.name, "head.name") };
  } else if (isRecord(rawHead) && rawHead.type === "detached") {
    head = {
      type: "detached",
      commitId: requireString(rawHead.commitId, "head.commitId"),
    };
  } else {
    throw corrupted("'repository.head' must be a branch or detached HEAD");
  }

  const repository: RepositoryState = {
    commits,
    branches: toMap(requirePairs(rawRepository.branches, "repository.branches")),
    head,
    workingTree: toMap(requirePairs(rawRepository.workingTree, "repository.workingTree")),
    index: toMap(requirePairs(rawRepository.index, "repository.index")),
    merge: requireMergeState(rawRepository.merge),
  };

  const empty = createEmptyEvidence();
  let evidence: Mission01Evidence = empty;
  const rawEvidence = raw.evidence;
  if (rawEvidence !== undefined) {
    if (!isRecord(rawEvidence)) {
      throw corrupted("'evidence' must be an object");
    }
    evidence = {
      openedIndexHtml: requireBool(
        rawEvidence.openedIndexHtml ?? false,
        "evidence.openedIndexHtml",
      ),
      editedIndexHtml: requireBool(
        rawEvidence.editedIndexHtml ?? false,
        "evidence.editedIndexHtml",
      ),
      stagedIndexHtml: requireBool(
        rawEvidence.stagedIndexHtml ?? false,
        "evidence.stagedIndexHtml",
      ),
      ranGitStatus: requireBool(rawEvidence.ranGitStatus ?? false, "evidence.ranGitStatus"),
      gitStatusViaGuidedChip: requireBool(
        rawEvidence.gitStatusViaGuidedChip ?? false,
        "evidence.gitStatusViaGuidedChip",
      ),
      usedHint: requireBool(rawEvidence.usedHint ?? false, "evidence.usedHint"),
    };
  }

  return {
    profile,
    repository,
    evidence,
    skillEvidence: requireSkillEvidence(raw.skillEvidence),
    sandboxCompleted: requireStringList(raw.sandboxCompleted, "sandboxCompleted"),
  };
}
