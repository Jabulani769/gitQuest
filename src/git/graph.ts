import type { RepositoryState } from "./types.ts";

/**
 * Lane layout for the commit graph (the data behind a `git log --graph`-style
 * view). Pure and deterministic: commits are ordered topologically with a
 * timestamp/id tie-break, then assigned to lanes by following parents.
 */

/** Commits reachable from HEAD or any branch, children before parents. */
export function orderCommits(state: RepositoryState): readonly string[] {
  const heads = new Set<string>();
  if (state.head.type === "branch") {
    const id = state.branches.get(state.head.name);
    if (id !== undefined) {
      heads.add(id);
    }
  } else {
    heads.add(state.head.commitId);
  }
  for (const id of state.branches.values()) {
    heads.add(id);
  }

  const reachable = new Set<string>();
  const stack = [...heads];
  while (stack.length > 0) {
    const id = stack.pop();
    if (id === undefined || reachable.has(id) || !state.commits.has(id)) {
      continue;
    }
    reachable.add(id);
    for (const parent of state.commits.get(id)?.parents ?? []) {
      stack.push(parent);
    }
  }

  // Count children inside the reachable set so parents wait for every child.
  const pendingChildren = new Map<string, number>();
  for (const id of reachable) {
    for (const parent of state.commits.get(id)?.parents ?? []) {
      if (reachable.has(parent)) {
        pendingChildren.set(parent, (pendingChildren.get(parent) ?? 0) + 1);
      }
    }
  }

  const order: string[] = [];
  const ready = [...reachable].filter((id) => (pendingChildren.get(id) ?? 0) === 0);
  while (ready.length > 0) {
    ready.sort((a, b) => {
      const timeA = state.commits.get(a)?.timestamp ?? "";
      const timeB = state.commits.get(b)?.timestamp ?? "";
      if (timeA !== timeB) {
        return timeA < timeB ? 1 : -1;
      }
      return a < b ? -1 : a > b ? 1 : 0;
    });
    const id = ready.shift();
    if (id === undefined) {
      continue;
    }
    order.push(id);
    for (const parent of state.commits.get(id)?.parents ?? []) {
      if (!reachable.has(parent)) {
        continue;
      }
      const remaining = (pendingChildren.get(parent) ?? 0) - 1;
      pendingChildren.set(parent, remaining);
      if (remaining === 0) {
        ready.push(parent);
      }
    }
  }
  return order;
}

export interface GraphRow {
  readonly commitId: string;
  /** Lane holding the commit dot. */
  readonly lane: number;
  /** Lanes running straight through the row (top edge to bottom edge). */
  readonly through: readonly number[];
  /** Lanes connected from the top edge into the commit dot. */
  readonly incoming: readonly number[];
  /** Lanes connected from the commit dot to the bottom edge. */
  readonly outgoing: readonly number[];
}

export interface GraphLayout {
  readonly rows: readonly GraphRow[];
  /** Widest lane count across all rows; use it to size the lane column. */
  readonly laneCount: number;
}

/** Assign every ordered commit to a lane, following first parents and forking extra parents. */
export function layoutCommitGraph(state: RepositoryState): GraphLayout {
  const lanes: Array<string | null> = [];
  const rows: GraphRow[] = [];
  let laneCount = 1;

  for (const commitId of orderCommits(state)) {
    const commit = state.commits.get(commitId);
    if (commit === undefined) {
      continue;
    }

    const matching = lanes.flatMap((id, i) => (id === commitId ? [i] : []));
    const lane =
      matching.length > 0
        ? Math.min(...matching)
        : lanes.indexOf(null) === -1
          ? lanes.length
          : lanes.indexOf(null);

    const throughBefore = lanes.flatMap((id, i) =>
      id !== null && !matching.includes(i) ? [i] : [],
    );

    const next = [...lanes];
    for (const i of matching) {
      next[i] = null;
    }

    const outgoing: number[] = [];
    const [first, ...rest] = commit.parents;
    if (first !== undefined) {
      next[lane] = first;
      outgoing.push(lane);
    } else {
      next[lane] = null;
    }
    for (const parent of rest) {
      const free = next.indexOf(null);
      if (free === -1) {
        next.push(parent);
        outgoing.push(next.length - 1);
      } else {
        next[free] = parent;
        outgoing.push(free);
      }
    }
    while (next.length > 0 && next[next.length - 1] === null) {
      next.pop();
    }

    const through = throughBefore.filter((i) => next[i] === lanes[i] && next[i] !== null);
    laneCount = Math.max(laneCount, lanes.length, next.length, lane + 1);
    rows.push({ commitId, lane, through, incoming: matching, outgoing });

    lanes.length = 0;
    lanes.push(...next);
  }

  return { rows, laneCount: rows.length === 0 ? 0 : laneCount };
}
