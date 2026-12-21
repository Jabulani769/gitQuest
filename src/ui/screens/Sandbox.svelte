<script lang="ts">
import TopNav from "../../components/TopNav.svelte";
import type { PlayerProfile } from "../../game/persistence.ts";
import {
  evaluateSandboxChallenge,
  getSandboxChallenge,
  SANDBOX_CHALLENGES,
  type SandboxSession,
  sandboxSkillEvidence,
} from "../../game/sandbox.ts";
import { getStatus } from "../../git/status.ts";

interface Props {
  profile: PlayerProfile;
  session: SandboxSession;
  onRunCommand: (command: string) => { ok: boolean; output: string };
  onSelectChallenge: (challengeId: string) => void;
  onRevealHint: () => void;
  onReset: () => void;
  onEditFile: (path: string, contents: string) => void;
}

let {
  profile,
  session,
  onRunCommand,
  onSelectChallenge,
  onRevealHint,
  onReset,
  onEditFile,
}: Props = $props();

const HINT_LEVELS = ["Nudge", "Concept", "Command"];

const challenge = $derived(
  session.challengeId === null ? undefined : getSandboxChallenge(session.challengeId),
);
const evaluation = $derived(evaluateSandboxChallenge(session));
// Session-only evidence display: the sandbox never writes to career evidence.
const demonstratedSkills = $derived(sandboxSkillEvidence(session));
const status = $derived(getStatus(session.repository));
const files = $derived([...session.repository.workingTree.keys()].sort());
const commits = $derived(
  [...session.repository.commits.values()].sort((a, b) =>
    a.timestamp === b.timestamp ? (a.id < b.id ? -1 : 1) : a.timestamp < b.timestamp ? 1 : -1,
  ),
);
const shownHints = $derived(
  challenge === undefined ? [] : challenge.hints.slice(0, session.hintsRevealed),
);

function branchesAt(commitId: string): string[] {
  return [...session.repository.branches.entries()]
    .filter(([, id]) => id === commitId)
    .map(([name]) => name)
    .sort();
}

function isHeadBranch(branch: string): boolean {
  return session.repository.head.type === "branch" && session.repository.head.name === branch;
}

// Terminal ---------------------------------------------------------------
interface TerminalLine {
  text: string;
  kind: "input" | "output" | "error";
}

let terminalLines = $state<TerminalLine[]>([]);
let terminalInput = $state("");
let terminalField = $state<HTMLInputElement | null>(null);

function submitTerminal(event: SubmitEvent) {
  event.preventDefault();
  const command = terminalInput.trim();
  if (!command) {
    return;
  }
  const result = onRunCommand(command);
  const next: TerminalLine[] = [...terminalLines, { text: `$ ${command}`, kind: "input" }];
  if (result.output) {
    for (const line of result.output.split("\n")) {
      next.push({ text: line, kind: result.ok ? "output" : "error" });
    }
  }
  terminalLines = next;
  terminalInput = "";
  terminalField?.focus();
}

function clearWorkspace() {
  terminalLines = [];
  selectedPath = null;
  draft = "";
}

function selectChallenge(challengeId: string) {
  onSelectChallenge(challengeId);
  clearWorkspace();
}

// File editor ------------------------------------------------------------
let selectedPath = $state<string | null>(null);
let draft = $state("");

function selectFile(path: string) {
  selectedPath = path;
  draft = session.repository.workingTree.get(path) ?? "";
}

function saveFile() {
  if (selectedPath !== null) {
    onEditFile(selectedPath, draft);
  }
}

// Reset confirmation -----------------------------------------------------
let confirmingReset = $state(false);

function requestReset() {
  confirmingReset = true;
}

function cancelReset() {
  confirmingReset = false;
}

function confirmReset() {
  confirmingReset = false;
  onReset();
  clearWorkspace();
}
</script>

<TopNav {profile} />

<main class="sandbox">
  <header class="sandbox-head">
    <div>
      <p class="eyebrow">Sandbox</p>
      <h1>Practice Git safely</h1>
      <p class="muted lead">
        Disposable repositories. Nothing here touches your career project.
      </p>
    </div>
    <div class="reset-area">
      {#if confirmingReset}
        <div class="confirm" role="alertdialog" aria-label="Confirm sandbox reset">
          <p>Reset this sandbox? Practice changes are discarded.</p>
          <div class="confirm-actions">
            <button type="button" class="btn btn-secondary" onclick={cancelReset}>Cancel</button>
            <button type="button" class="btn btn-primary" onclick={confirmReset}>Yes, reset</button>
          </div>
        </div>
      {:else}
        <button type="button" class="btn btn-secondary" onclick={requestReset}>
          Reset sandbox
        </button>
      {/if}
    </div>
  </header>

  <div class="grid">
    <aside class="side" aria-label="Practice setup">
      <section class="panel" aria-label="Challenges">
        <h2>Challenges</h2>
        <ul class="challenge-list">
          {#each SANDBOX_CHALLENGES as item (item.id)}
            <li>
              <button
                type="button"
                class={["challenge", item.id === session.challengeId ? "active" : ""]}
                aria-pressed={item.id === session.challengeId}
                onclick={() => selectChallenge(item.id)}
              >
                <span class="challenge-title">{item.title}</span>
                <span class="challenge-goal">{item.goal}</span>
                {#if session.completed.includes(item.id)}
                  <span class="chip done">Completed</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      </section>

      <section class="panel" aria-label="Hints">
        <h2>Hints</h2>
        {#if challenge === undefined}
          <p class="muted">Pick a challenge to see layered hints.</p>
        {:else}
          {#if shownHints.length === 0}
            <p class="muted">Stuck? Reveal a nudge first, then go deeper.</p>
          {/if}
          <ol class="hint-list">
            {#each shownHints as hint, i (hint)}
              <li>
                <span class="hint-level">{HINT_LEVELS[i] ?? "Hint"}</span>
                <span>{hint}</span>
              </li>
            {/each}
          </ol>
          <button
            type="button"
            class="btn btn-secondary"
            disabled={session.hintsRevealed >= challenge.hints.length}
            onclick={onRevealHint}
          >
            Reveal hint
          </button>
        {/if}
      </section>

      {#if evaluation !== null}
        <section class="panel" aria-label="Challenge progress">
          <h2>Challenge progress</h2>
          <ul class="check-list">
            {#each evaluation.checks as check (check.id)}
              <li class={check.passed ? "passed" : ""}>
                <span class="check-icon" aria-hidden="true">{check.passed ? "✓" : "○"}</span>
                <span>{check.label}</span>
                <span class="sr-only">{check.passed ? "done" : "not done"}</span>
              </li>
            {/each}
          </ul>
          {#if evaluation.complete}
            <p class="complete-note" role="status">Challenge complete.</p>
          {/if}
          {#if demonstratedSkills.length > 0}
            <h3>Skills shown</h3>
            <ul class="skill-list">
              {#each demonstratedSkills as entry (entry.id)}
                <li>{entry.skill} · {entry.dimension}</li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
    </aside>

    <section class="centre" aria-label="Practice workspace">
      <section class="panel terminal" aria-label="Terminal">
        <div class="terminal-head">
          <h2>Terminal</h2>
          <span class="chip-neutral chip">
            {status.branch ?? `detached at ${status.detachedCommitId ?? ""}`}
          </span>
        </div>
        <div class="terminal-box">
          <div class="terminal-output" role="log" aria-live="polite" aria-label="Terminal output">
            {#each terminalLines as line, i (i)}
              <p class="term-line term-{line.kind}">{line.text}</p>
            {/each}
          </div>
          <form class="prompt-line" onsubmit={submitTerminal}>
            <span aria-hidden="true">$</span>
            <label class="sr-only" for="sandbox-terminal-input">Terminal command</label>
            <input
              id="sandbox-terminal-input"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="Type a git command and press Enter"
              bind:value={terminalInput}
              bind:this={terminalField}
            />
          </form>
        </div>
      </section>

      <section class="panel editor" aria-label="File editor">
        <h2>Files</h2>
        <div class="editor-layout">
          <ul class="file-list">
            {#each files as path (path)}
              <li>
                <button
                  type="button"
                  class="file-row"
                  aria-pressed={selectedPath === path}
                  onclick={() => selectFile(path)}
                >
                  {path}
                </button>
              </li>
            {/each}
          </ul>
          <div class="editor-pane">
            {#if selectedPath === null}
              <p class="muted">Select a file to edit it.</p>
            {:else}
              <label class="sr-only" for="sandbox-file-editor">File contents of {selectedPath}</label>
              <textarea
                id="sandbox-file-editor"
                aria-label="File contents"
                rows="8"
                spellcheck="false"
                bind:value={draft}
              ></textarea>
              <button type="button" class="btn btn-primary" onclick={saveFile}>Save file</button>
            {/if}
          </div>
        </div>
      </section>
    </section>

    <aside class="right" aria-label="Repository state">
      <section class="panel" aria-label="Repository status">
        <h2>Repository</h2>
        <p class="branch-line">
          On branch
          <strong>{status.branch ?? `detached at ${status.detachedCommitId ?? ""}`}</strong>
        </p>
        {#if session.repository.merge !== null}
          <p class="merge-banner">
            Merging <code>{session.repository.merge.source}</code>
            · {session.repository.merge.conflicts.length} unresolved
          </p>
        {/if}
        <p class="muted">
          {status.clean
            ? "Working tree clean."
            : `${status.entries.length + status.unmerged.length} changed path(s).`}
        </p>
      </section>

      <section class="panel graph" aria-label="Commit graph">
        <h2>Commit graph</h2>
        <ol class="graph-list">
          {#each commits as commit (commit.id)}
            <li>
              <span class="dot" aria-hidden="true"></span>
              <span class="graph-text">
                <span class="graph-message">{commit.message}</span>
                <span class="muted graph-meta">
                  {commit.id}
                  {#each branchesAt(commit.id) as branch (branch)}
                    <span class="branch-label">{branch}{isHeadBranch(branch) ? " · HEAD" : ""}</span>
                  {/each}
                  {#if commit.parents.length > 1}
                    <span class="branch-label merge-label">merge</span>
                  {/if}
                </span>
              </span>
            </li>
          {/each}
        </ol>
      </section>
    </aside>
  </div>
</main>

<style>
  .sandbox {
    max-width: 1400px;
    margin: 0 auto;
    padding: 24px 28px 48px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .sandbox-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }

  h1 {
    margin: 4px 0 6px;
    font-family: var(--font-heading);
    font-size: 28px;
  }

  .lead {
    margin: 0;
    max-width: 60ch;
  }

  .grid {
    display: grid;
    grid-template-columns: 270px minmax(0, 1fr) 300px;
    gap: 18px;
    align-items: start;
  }

  .side,
  .centre,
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
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }

  .panel h2 {
    margin: 0;
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
  }

  .challenge-list,
  .hint-list,
  .check-list,
  .graph-list,
  .file-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .challenge {
    width: 100%;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--v2-card-raised);
    color: var(--text);
    cursor: pointer;
  }

  .challenge:hover {
    border-color: var(--border-strong);
  }

  .challenge.active {
    border-color: var(--v2-primary-bright);
    box-shadow: 0 0 0 1px var(--v2-primary-bright);
  }

  .challenge-title {
    font-weight: 700;
  }

  .challenge-goal {
    font-size: 13px;
    color: var(--muted);
  }

  .chip.done {
    align-self: flex-start;
    margin-top: 2px;
    background: var(--chip-bg);
    color: var(--chip-text);
  }

  .hint-list li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 14px;
  }

  .hint-level {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--goal-label);
  }

  .check-list li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: var(--muted);
  }

  .check-list li.passed {
    color: var(--text);
  }

  .check-icon {
    font-family: var(--font-code);
    color: var(--v2-mint);
  }

  h3 {
    margin: 4px 0 0;
    font-size: 13px;
    font-weight: 700;
  }

  .skill-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .skill-list li {
    font-size: 12px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--evidence-bg);
    border: 1px solid var(--border);
    color: var(--muted);
  }

  .complete-note {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    background: var(--chip-bg);
    color: var(--chip-text);
    font-weight: 600;
    font-size: 13px;
  }

  .terminal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .terminal-head h2 {
    margin: 0;
  }

  .terminal-box {
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    font-family: var(--font-code);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    min-height: 320px;
  }

  .terminal-output {
    flex: 1;
    min-height: 260px;
    max-height: 420px;
    overflow-y: auto;
  }

  .term-line {
    margin: 0;
    white-space: pre-wrap;
  }

  .term-input {
    color: var(--v2-mint);
    font-weight: 700;
  }

  .term-output {
    color: var(--muted);
  }

  .term-error {
    color: var(--danger);
  }

  .prompt-line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    border: 1px solid var(--v2-primary-bright);
    border-radius: 8px;
    padding: 8px 12px;
  }

  .prompt-line input {
    flex: 1;
    font-family: var(--font-code);
    font-size: 13px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
  }

  .prompt-line input::placeholder {
    color: var(--muted);
  }

  .prompt-line input:focus-visible {
    outline: none;
  }

  .prompt-line:focus-within {
    box-shadow: 0 0 0 3px rgb(91 95 239 / 0.25);
  }

  .editor-layout {
    display: grid;
    grid-template-columns: 180px minmax(0, 1fr);
    gap: 12px;
    min-height: 220px;
  }

  .file-row {
    width: 100%;
    text-align: left;
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    background: transparent;
    color: var(--text);
    font-family: var(--font-code);
    font-size: 13px;
    cursor: pointer;
  }

  .file-row:hover {
    background: var(--v2-card-raised);
  }

  .file-row[aria-pressed="true"] {
    border-color: var(--v2-primary-bright);
    background: var(--v2-card-raised);
  }

  .editor-pane {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .editor-pane textarea {
    width: 100%;
    resize: vertical;
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.5;
    background: var(--v2-editor-bg);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: 10px;
  }

  .editor-pane textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .branch-line {
    margin: 0;
    font-size: 14px;
  }

  .merge-banner {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
    font-size: 13px;
    font-weight: 600;
  }

  .graph-list {
    padding-left: 6px;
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

  .merge-label {
    background: var(--warning-bg);
    color: var(--warning);
  }

  .reset-area {
    min-width: 220px;
  }

  .confirm {
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    padding: 12px;
    background: var(--surface);
    box-shadow: var(--v2-shadow);
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 320px;
  }

  .confirm p {
    margin: 0;
    font-size: 14px;
  }

  .confirm-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  @media (max-width: 1100px) {
    .grid {
      grid-template-columns: 270px minmax(0, 1fr);
    }

    .right {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 760px) {
    .sandbox {
      padding: 16px;
    }

    .grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .right {
      grid-template-columns: minmax(0, 1fr);
    }

    .editor-layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
