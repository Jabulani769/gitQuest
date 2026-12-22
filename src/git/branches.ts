import { getHeadCommit } from "./repository.ts";
import { resolveCommitish } from "./revisions.ts";
import { getStatus } from "./status.ts";
import type { Commit, RepositoryState } from "./types.ts";

/** Local branch names, sorted. */
export function listBranches(state: RepositoryState): readonly string[] {
  return [...state.branches.keys()].sort();
}

/**
 * Render `git branch`: the current branch (or detached HEAD) is marked with
 * `*` and listed first, every other branch follows with a two-space indent.
 */
export function formatBranchList(state: RepositoryState): string {
  const branches = listBranches(state);
  if (state.head.type === "detached") {
    return [
      `* (HEAD detached at ${state.head.commitId})`,
      ...branches.map((name) => `  ${name}`),
    ].join("\n");
  }

  const current = state.head.name;
  const lines: string[] = [];
  if (branches.includes(current)) {
    lines.push(`* ${current}`);
  }
  for (const name of branches) {
    if (name !== current) {
      lines.push(`  ${name}`);
    }
  }
  return lines.join("\n");
}

function invalidBranchName(name: string, reason: string): Error {
  return new Error(`fatal: '${name}' is not a valid branch name. ${reason}`);
}

/** Throw unless `name` follows Git's branch-name rules (a subset of check-ref-format). */
export function validateBranchName(name: string): void {
  if (name.length === 0) {
    throw invalidBranchName(name, "Branch name cannot be empty.");
  }
  if (/\s/.test(name)) {
    throw invalidBranchName(name, "Branch names cannot contain whitespace.");
  }
  if (name.startsWith("-")) {
    throw invalidBranchName(name, "Branch names cannot start with '-'.");
  }
  if (name === "HEAD") {
    throw invalidBranchName(name, "Branch name 'HEAD' is reserved.");
  }
  if (name.includes("..")) {
    throw invalidBranchName(name, "Branch names cannot contain '..'.");
  }
  for (const forbidden of ["~", "^", ":", "?", "*", "[", "\\"] as const) {
    if (name.includes(forbidden)) {
      throw invalidBranchName(name, `Branch names cannot contain '${forbidden}'.`);
    }
  }
  if (name.includes("@{")) {
    throw invalidBranchName(name, "Branch names cannot contain '@{'.");
  }
  if (name.endsWith(".lock")) {
    throw invalidBranchName(name, "Branch names cannot end with '.lock'.");
  }
  if (name.endsWith("/")) {
    throw invalidBranchName(name, "Branch names cannot end with '/'.");
  }
  if (name.includes("//")) {
    throw invalidBranchName(name, "Branch names cannot contain '//'.");
  }
}

/** The HEAD commit, or Git's "not a valid object name" error for an unborn branch. */
function requireHeadCommit(state: RepositoryState): Commit {
  const headCommit = getHeadCommit(state);
  if (headCommit === undefined) {
    const target = state.head.type === "branch" ? state.head.name : "HEAD";
    throw new Error(`fatal: not a valid object name: '${target}'`);
  }
  return headCommit;
}

/** Create a branch at HEAD without moving HEAD. */
export function createBranch(state: RepositoryState, name: string): RepositoryState {
  const headCommit = requireHeadCommit(state);
  validateBranchName(name);
  if (state.branches.has(name)) {
    throw new Error(`fatal: a branch named '${name}' already exists`);
  }
  const branches = new Map(state.branches);
  branches.set(name, headCommit.id);
  return { ...state, branches };
}

/** Create a branch at any resolvable revision without moving HEAD. */
export function createBranchAt(
  state: RepositoryState,
  name: string,
  startPoint: string,
): RepositoryState {
  validateBranchName(name);
  if (state.branches.has(name)) {
    throw new Error(`fatal: a branch named '${name}' already exists`);
  }
  const commitId = resolveCommitish(state, startPoint);
  const branches = new Map(state.branches);
  branches.set(name, commitId);
  return { ...state, branches };
}

/**
 * Move HEAD to an existing branch. Requires a clean working tree, then
 * restores the target branch's snapshot into the working tree and index so
 * the tree stays clean after the switch (like a real checkout).
 */
export function switchBranch(state: RepositoryState, name: string): RepositoryState {
  if (!state.branches.has(name)) {
    throw new Error(`fatal: invalid reference: ${name}`);
  }
  if (!getStatus(state).clean) {
    throw new Error(
      "git switch: cannot switch branches with uncommitted changes. Commit them first.",
    );
  }
  if (state.head.type === "branch" && state.head.name === name) {
    return state;
  }
  const targetId = state.branches.get(name);
  const snapshot = targetId === undefined ? undefined : state.commits.get(targetId)?.snapshot;
  return {
    ...state,
    head: { type: "branch", name },
    workingTree: snapshot === undefined ? state.workingTree : new Map(snapshot),
    index: snapshot === undefined ? state.index : new Map(snapshot),
  };
}

/** Create a branch at HEAD and attach HEAD to it in one step. */
export function createAndSwitchBranch(state: RepositoryState, name: string): RepositoryState {
  validateBranchName(name);
  if (state.branches.has(name)) {
    throw new Error(`fatal: a branch named '${name}' already exists`);
  }
  const headCommit = requireHeadCommit(state);
  const branches = new Map(state.branches);
  branches.set(name, headCommit.id);
  return { ...state, branches, head: { type: "branch", name } };
}
