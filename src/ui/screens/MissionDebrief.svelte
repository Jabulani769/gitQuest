<script lang="ts">
import TopNav from "../../components/TopNav.svelte";
import { evaluateMission01, type Mission01Evidence } from "../../game/mission01.ts";
import type { PlayerProfile } from "../../game/persistence.ts";
import type { RepositoryState } from "../../git/types.ts";

interface Props {
  profile: PlayerProfile;
  repository: RepositoryState;
  evidence: Mission01Evidence;
  /** Opens the sandbox challenge that continues the mission path. */
  onPractice?: (challengeId: string) => void;
}

let { profile, repository, evidence, onPractice }: Props = $props();

const evaluation = $derived(evaluateMission01(repository, evidence));
const commits = $derived([...repository.commits.values()].reverse());
const passedChecks = $derived(evaluation.checks.filter((check) => check.passed).length);
</script>

<TopNav {profile} />

<main class="workspace">
  <div class="workspace-head">
    <h1 class="breadcrumb">Debrief <span>/ Mission 01 · First commit</span></h1>
    <span class={["outcome-chip", evaluation.complete ? "success" : "pending"]}>
      {evaluation.complete ? "Success" : "Not yet"}
    </span>
  </div>

  <div class="grid">
    <div class="middle">
      <section class="panel outcome" aria-label="Mission outcome">
        <div class="outcome-head">
          <span class={["outcome-icon", !evaluation.complete && "failed"]} aria-hidden="true">
            {evaluation.complete ? "✓" : "!"}
          </span>
          <div>
            <p class="eyebrow">Mission 01 · First commit</p>
            <h2 class="outcome-title">
              {evaluation.complete ? "Heading shipped" : "Almost there"}
            </h2>
          </div>
        </div>
        <p class="muted lede">
          {evaluation.complete
            ? "Your first contribution is in the Pulse history."
            : "Something is still missing — check the list below, then try again in the workspace. Nothing is lost."}
        </p>
        <div class="actions">
          {#if evaluation.complete}
            <a
              class="btn btn-primary"
              href="#/sandbox"
              onclick={() => onPractice?.("branch-and-commit")}
            >
              Next challenge
            </a>
            <a class="btn btn-secondary" href="#/hq">Back to HQ</a>
          {:else}
            <a
              class="btn btn-primary"
              href="#/sandbox"
              onclick={() => onPractice?.("first-commit")}
            >
              Try again
            </a>
            <a class="btn btn-secondary" href="#/hq">Back to HQ</a>
          {/if}
        </div>
      </section>

      <section class="panel evidence" aria-label="Evidence from your repository">
        <div class="panel-head">
          <h2>What your repository shows</h2>
          <span class="panel-meta">{passedChecks} of {evaluation.checks.length} checks</span>
        </div>
        <ul>
          {#each evaluation.checks as check (check.id)}
            <li class={check.passed ? "passed" : ""}>
              <span class="check-icon" aria-hidden="true">{check.passed ? "✓" : "✗"}</span>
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
      </section>
    </div>

    <aside class="right" aria-label="History and assessment">
      <section class="panel graph" aria-label="Commit history">
        <h2>Commit history</h2>
        <ol class="graph-list">
          {#each commits as commit (commit.id)}
            <li>
              <span class={["dot", commit.id === evaluation.playerCommit?.id && "player"]} aria-hidden="true"></span>
              <span class="graph-text">
                <span class="graph-message">{commit.message}</span>
                <span class="muted graph-meta">
                  {commit.id.slice(0, 7)}
                  {#each [...repository.branches.entries()].filter(([, id]) => id === commit.id) as [branch] (branch)}
                    <span class="branch-label">{branch}</span>
                  {/each}
                </span>
              </span>
            </li>
          {/each}
        </ol>
      </section>

      {#if evaluation.assistanceUsed}
        <section class="panel" aria-label="Assistance used">
          <h2>Assistance</h2>
          <p class="muted note">
            You used a hint or a guided command this time — that's fine. Next time, try it on
            your own.
          </p>
        </section>
      {/if}

      <section class="panel" aria-label="How this was assessed">
        <h2>How this was assessed</h2>
        <p class="muted note">
          Shown from your saved repository, not from the screen. Completion is not mastery:
          the evidence list reflects what the repository actually contains.
        </p>
      </section>
    </aside>
  </div>
</main>

<style>
  .workspace {
    padding: 18px 28px 26px;
    display: flex;
    flex-direction: column;
    gap: 0;
    min-height: calc(100dvh - 62px);
  }

  .workspace-head {
    display: flex;
    align-items: center;
    gap: 20px;
    flex-wrap: wrap;
    padding: 2px 2px 16px;
  }

  .breadcrumb {
    font-family: var(--font-heading);
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.01em;
    margin: 0;
  }

  .breadcrumb span {
    color: var(--muted);
    font-weight: 500;
  }

  .outcome-chip {
    margin-left: auto;
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    border: 1px solid var(--border);
    background: var(--evidence-bg);
    color: var(--muted);
  }

  .outcome-chip.success {
    background: var(--chip-bg);
    color: var(--chip-text);
    border-color: transparent;
  }

  .outcome-chip.pending {
    background: var(--warning-bg);
    color: var(--v2-amber);
    border-color: var(--v2-amber);
  }

  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 18px;
    align-items: start;
  }

  .middle,
  .right {
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 16px;
    box-shadow: var(--v2-shadow);
  }

  .panel h2 {
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 0 0 12px;
  }

  .panel-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }

  .panel-meta {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
  }

  .outcome-head {
    display: flex;
    align-items: center;
    gap: 14px;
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

  .panel .outcome-title {
    font-family: var(--font-heading);
    font-size: 30px;
    line-height: 1.15;
    letter-spacing: -0.01em;
    margin: 2px 0 0;
    text-transform: none;
    color: var(--text);
  }

  .lede {
    margin: 14px 0 0;
    font-size: 15px;
  }

  .actions {
    display: flex;
    gap: 12px;
    margin-top: 18px;
    flex-wrap: wrap;
  }

  .evidence ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .evidence li {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
    font-size: 14px;
  }

  .evidence li.passed {
    color: var(--text);
    font-weight: 600;
  }

  .check-icon {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-strong);
    font-family: var(--font-code);
    font-size: 11px;
    color: var(--muted);
  }

  .evidence li.passed .check-icon {
    border-color: var(--v2-mint);
    color: var(--v2-mint);
  }

  .commit-chip {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 14px 0 0;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 12px;
    font-weight: 600;
    font-size: 13px;
  }

  .commit-chip::before {
    content: "";
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: 999px;
    background: var(--primary);
  }

  .mono {
    font-family: var(--font-code);
    font-size: 12px;
    color: var(--muted);
  }

  .graph-list {
    list-style: none;
    margin: 0;
    padding: 0 0 0 6px;
    display: flex;
    flex-direction: column;
  }

  .graph-list li {
    display: flex;
    gap: 12px;
    padding: 8px 0 8px 18px;
    border-left: 2px solid var(--border-strong);
    position: relative;
  }

  .dot {
    position: absolute;
    left: -6px;
    top: 14px;
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: var(--border-strong);
  }

  .dot.player {
    background: var(--v2-mint);
  }

  .graph-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .graph-message {
    font-weight: 600;
    font-size: 14px;
  }

  .graph-meta {
    font-family: var(--font-code);
    font-size: 12px;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .branch-label {
    background: var(--v2-primary-soft);
    color: #ffffff;
    border-radius: 999px;
    padding: 1px 8px;
    font-family: var(--font-body);
    font-weight: 600;
  }

  .note {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 1000px) {
    .grid {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 600px) {
    .workspace {
      padding: 14px;
    }

    .breadcrumb {
      font-size: 20px;
    }

    .panel .outcome-title {
      font-size: 24px;
    }

    .outcome-icon {
      width: 42px;
      height: 42px;
      font-size: 20px;
    }
  }
</style>
