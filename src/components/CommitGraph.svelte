<script lang="ts">
import { layoutCommitGraph } from "../git/graph.ts";
import type { RepositoryState } from "../git/types.ts";

interface Props {
  repository: RepositoryState;
  /** Commit to emphasise (e.g. the player's latest). */
  highlightCommitId?: string;
}

let { repository, highlightCommitId }: Props = $props();

const LANE_WIDTH = 14;
const ROW_HEIGHT = 44;
const LANE_COLORS = 4;

const layout = $derived(layoutCommitGraph(repository));
const rows = $derived(
  layout.rows.map((row) => ({ ...row, commit: repository.commits.get(row.commitId) })),
);

function x(lane: number): number {
  return lane * LANE_WIDTH + LANE_WIDTH / 2;
}

function branchesAt(commitId: string): string[] {
  return [...repository.branches.entries()]
    .filter(([, id]) => id === commitId)
    .map(([name]) => name)
    .sort();
}

function isHeadBranch(branch: string): boolean {
  return repository.head.type === "branch" && repository.head.name === branch;
}
</script>

<ol class="graph-list">
  {#each rows as row (row.commitId)}
    <li class={row.commitId === highlightCommitId ? "highlight" : ""}>
      <svg
        class="lanes"
        width={Math.max(layout.laneCount, 1) * LANE_WIDTH}
        height={ROW_HEIGHT}
        aria-hidden="true"
        focusable="false"
      >
        {#each row.through as lane (lane)}
          <line
            class="edge lane-{lane % LANE_COLORS}"
            x1={x(lane)}
            y1="0"
            x2={x(lane)}
            y2={ROW_HEIGHT}
          />
        {/each}
        {#each row.incoming as from (from)}
          {#if from === row.lane}
            <line
              class="edge lane-{from % LANE_COLORS}"
              x1={x(from)}
              y1="0"
              x2={x(from)}
              y2={ROW_HEIGHT / 2}
            />
          {:else}
            <path
              class="edge lane-{from % LANE_COLORS}"
              d={`M ${x(from)} 0 C ${x(from)} ${ROW_HEIGHT / 2 - 7}, ${x(row.lane)} ${ROW_HEIGHT / 2 - 7}, ${x(row.lane)} ${ROW_HEIGHT / 2}`}
            />
          {/if}
        {/each}
        {#each row.outgoing as to (to)}
          {#if to === row.lane}
            <line
              class="edge lane-{to % LANE_COLORS}"
              x1={x(to)}
              y1={ROW_HEIGHT / 2}
              x2={x(to)}
              y2={ROW_HEIGHT}
            />
          {:else}
            <path
              class="edge lane-{to % LANE_COLORS}"
              d={`M ${x(row.lane)} ${ROW_HEIGHT / 2} C ${x(row.lane)} ${ROW_HEIGHT / 2 + 8}, ${x(to)} ${ROW_HEIGHT / 2 + 8}, ${x(to)} ${ROW_HEIGHT}`}
            />
          {/if}
        {/each}
        <circle
          class="dot lane-{row.lane % LANE_COLORS}"
          cx={x(row.lane)}
          cy={ROW_HEIGHT / 2}
          r="4.5"
        />
      </svg>
      <span class="graph-text">
        <span class="graph-message">{row.commit?.message ?? row.commitId}</span>
        <span class="graph-meta">
          <span class="commit-id">{row.commitId}</span>
          {#each branchesAt(row.commitId) as branch (branch)}
            <span class="branch-label">{branch}{isHeadBranch(branch) ? " · HEAD" : ""}</span>
          {/each}
          {#if (row.commit?.parents.length ?? 0) > 1}
            <span class="branch-label merge-label">merge</span>
          {/if}
        </span>
      </span>
    </li>
  {/each}
</ol>

<style>
  .graph-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }

  .graph-list li {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
  }

  .lanes {
    flex: none;
    overflow: visible;
  }

  .edge {
    fill: none;
    stroke-width: 2;
  }

  .lane-0 {
    stroke: var(--v2-primary-bright);
  }

  .lane-1 {
    stroke: var(--v2-teal);
  }

  .lane-2 {
    stroke: var(--v2-amber);
  }

  .lane-3 {
    stroke: var(--v2-mint);
  }

  .dot.lane-0 {
    fill: var(--v2-primary-bright);
    stroke: none;
  }

  .dot.lane-1 {
    fill: var(--v2-teal);
    stroke: none;
  }

  .dot.lane-2 {
    fill: var(--v2-amber);
    stroke: none;
  }

  .dot.lane-3 {
    fill: var(--v2-mint);
    stroke: none;
  }

  .graph-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 6px 0;
  }

  .graph-message {
    font-weight: 600;
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .graph-meta {
    font-family: var(--font-code);
    font-size: 12px;
    color: var(--muted);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .commit-id {
    letter-spacing: 0.02em;
  }

  .branch-label {
    background: var(--v2-primary-soft);
    color: #ffffff;
    border-radius: 999px;
    padding: 1px 8px;
    font-family: var(--font-body);
    font-weight: 600;
  }

  .merge-label {
    background: var(--warning-bg);
    color: var(--v2-amber);
  }

  .graph-list li.highlight .commit-id {
    color: var(--v2-mint);
    font-weight: 700;
  }
</style>
