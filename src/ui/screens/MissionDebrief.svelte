<script lang="ts">
import { evaluateMission01, type Mission01Evidence } from "../../game/mission01.ts";
import type { RepositoryState } from "../../git/types.ts";

interface Props {
  repository: RepositoryState;
  evidence: Mission01Evidence;
}

let { repository, evidence }: Props = $props();

const evaluation = $derived(evaluateMission01(repository, evidence));
const commits = $derived([...repository.commits.values()].reverse());
</script>

<div class="page-shell">
  <div class="page-center">
    <main class="card debrief">
      <header class="debrief-head">
        <span
          class={["outcome-icon", !evaluation.complete && "failed"]}
          aria-hidden="true"
        >
          {evaluation.complete ? "✓" : "!"}
        </span>
        <div>
          <p class="eyebrow">
            Mission 01 · {evaluation.complete ? "Success" : "Not yet"}
          </p>
          <h1>{evaluation.complete ? "Heading shipped" : "Almost there"}</h1>
        </div>
      </header>
      <p class="muted lede">
        {evaluation.complete
          ? "Your first contribution is in the Pulse history."
          : "Something is still missing — check the list below, then try again in the workspace. Nothing is lost."}
      </p>

      <section class="evidence" aria-label="Evidence from your repository">
        <h2>What your repository shows</h2>
        <ul>
          {#each evaluation.checks as check (check.id)}
            <li class={check.passed ? "passed" : undefined}>
              <span aria-hidden="true">{check.passed ? "✓" : "✗"}</span>
              {check.label}
              <span class="sr-only">{check.passed ? "(done)" : "(not yet)"}</span>
            </li>
          {/each}
        </ul>
        {#if evaluation.playerCommit}
          <p class="commit-chip">
            {evaluation.playerCommit.message} ·
            <span class="mono">{evaluation.playerCommit.id.slice(0, 7)}</span>
          </p>
        {/if}
        <ol class="mini-graph" aria-label="Commit history">
          {#each commits as commit (commit.id)}
            <li class={commit.id === evaluation.playerCommit?.id ? "player" : undefined}>
              {commit.message} <span class="mono muted">{commit.id.slice(0, 7)}</span>
            </li>
          {/each}
        </ol>
      </section>

      {#if evaluation.assistanceUsed}
        <p class="muted assistance">
          You used a hint or a guided command this time — that's fine. Next time, try
          it on your own.
        </p>
      {/if}

      <p class="muted fine">Shown from your saved repository, not from the screen.</p>

      <div class="actions">
        {#if evaluation.complete}
          <a class="btn btn-primary" href="#/hq">Continue</a>
          <a class="btn btn-secondary" href="#/hq">Back to HQ</a>
        {:else}
          <a class="btn btn-primary" href="#/workspace">Try again</a>
          <a class="btn btn-secondary" href="#/hq">Back to HQ</a>
        {/if}
      </div>
    </main>
  </div>
</div>

<style>
  .debrief {
    width: 100%;
    max-width: 720px;
    padding: var(--space-6);
  }

  .debrief-head {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .outcome-icon {
    width: 52px;
    height: 52px;
    flex: none;
    border-radius: 999px;
    background: var(--success);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    font-weight: 700;
  }

  .outcome-icon.failed {
    background: var(--warning-bg);
    color: var(--warning);
    border: 2px solid var(--warning);
  }

  .eyebrow {
    margin: 0;
  }

  h1 {
    font-family: var(--font-heading);
    font-size: 32px;
    line-height: 1.15;
    margin: var(--space-1) 0 0;
  }

  .lede {
    margin: var(--space-4) 0 0;
  }

  .evidence {
    background: var(--evidence-bg);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: var(--space-4) var(--space-5);
    margin-top: var(--space-4);
  }

  .evidence h2 {
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 0 0 var(--space-3);
  }

  .evidence ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .evidence li {
    display: flex;
    align-items: baseline;
    gap: 8px;
    color: var(--muted);
  }

  .evidence li.passed {
    color: var(--text);
    font-weight: 600;
  }

  .commit-chip {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: var(--space-4) 0 0;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    padding: 10px 14px;
    font-weight: 600;
    font-size: 14px;
  }

  .commit-chip::before {
    content: "";
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: 999px;
    background: var(--primary);
  }

  .mini-graph {
    list-style: none;
    margin: var(--space-4) 0 0;
    padding: 0 0 0 var(--space-4);
    border-left: 2px solid var(--border-strong);
    color: var(--muted);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .mini-graph li {
    position: relative;
  }

  .mini-graph li::before {
    content: "";
    position: absolute;
    left: calc(-1 * var(--space-4) - 6px);
    top: 7px;
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--border-strong);
  }

  .mini-graph li:first-child::before {
    background: var(--border-strong);
  }

  .mini-graph li.player::before {
    background: var(--primary);
  }

  .mono {
    font-family: var(--font-code);
    font-size: 12px;
  }

  .assistance {
    margin: var(--space-3) 0 0;
    font-size: 14px;
  }

  .fine {
    margin: var(--space-4) 0 0;
    font-size: 12px;
  }

  .actions {
    display: flex;
    gap: var(--space-3);
    margin-top: var(--space-4);
    flex-wrap: wrap;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 600px) {
    .debrief {
      padding: var(--space-5);
    }

    .debrief-head {
      align-items: flex-start;
      gap: var(--space-3);
    }

    .outcome-icon {
      width: 42px;
      height: 42px;
      font-size: 20px;
    }

    h1 {
      font-size: 26px;
    }

    .evidence {
      padding: var(--space-3) var(--space-4);
    }
  }
</style>
