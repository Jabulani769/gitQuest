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
import { getHeadSnapshot } from "../../git/repository.ts";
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
const QUICK_COMMANDS = ["git status", "git diff", "git log --oneline", "git branch"];

const challenge = $derived(
  session.challengeId === null ? undefined : getSandboxChallenge(session.challengeId),
);
const evaluation = $derived(evaluateSandboxChallenge(session));
// Session-only evidence display: the sandbox never writes to career evidence.
const demonstratedSkills = $derived(sandboxSkillEvidence(session));
const status = $derived(getStatus(session.repository));
const headSnapshot = $derived(getHeadSnapshot(session.repository));
const statusByPath = $derived(new Map(status.entries.map((entry) => [entry.path, entry])));
const files = $derived([...session.repository.workingTree.keys()].sort());
const commits = $derived(
  [...session.repository.commits.values()].sort((a, b) =>
    a.timestamp === b.timestamp ? (a.id < b.id ? -1 : 1) : a.timestamp < b.timestamp ? 1 : -1,
  ),
);
const shownHints = $derived(
  challenge === undefined ? [] : challenge.hints.slice(0, session.hintsRevealed),
);
const completedChallenges = $derived(
  SANDBOX_CHALLENGES.filter((item) => session.completed.includes(item.id)).length,
);
const changedCount = $derived(status.entries.length + status.unmerged.length);

function branchesAt(commitId: string): string[] {
  return [...session.repository.branches.entries()]
    .filter(([, id]) => id === commitId)
    .map(([name]) => name)
    .sort();
}

function isHeadBranch(branch: string): boolean {
  return session.repository.head.type === "branch" && session.repository.head.name === branch;
}

function fileKind(path: string): string {
  const extension = path.slice(path.lastIndexOf(".") + 1);
  return extension === "html" || extension === "css" || extension === "js" ? extension : "md";
}

function badgeFor(path: string): string {
  if (status.unmerged.includes(path)) {
    return "!";
  }
  const entry = statusByPath.get(path);
  if (entry === undefined) {
    return "";
  }
  if (entry.untracked) {
    return "U";
  }
  if (entry.staged) {
    return headSnapshot.has(path) ? "M" : "A";
  }
  return "M";
}

function changeNote(path: string): string {
  if (status.unmerged.includes(path)) {
    return "conflict";
  }
  const entry = statusByPath.get(path);
  if (entry === undefined) {
    return "";
  }
  if (entry.untracked) {
    return "untracked";
  }
  return entry.staged ? "staged" : "modified";
}

// Terminal ---------------------------------------------------------------
interface TerminalLine {
  text: string;
  kind: "input" | "output" | "error";
}

let terminalLines = $state<TerminalLine[]>([]);
let terminalInput = $state("");
let terminalField = $state<HTMLInputElement | null>(null);

function useQuickCommand(command: string) {
  terminalInput = command;
  terminalField?.focus();
}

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

<main class="workspace">
  <div class="workspace-head">
    <h1 class="breadcrumb">
      Sandbox <span>/ {selectedPath ?? challenge?.title ?? "free practice"}</span>
    </h1>
    <div class="head-actions">
      {#if confirmingReset}
        <div class="confirm" role="alertdialog" aria-label="Confirm sandbox reset">
          <p>Reset this sandbox? Practice changes are discarded.</p>
          <div class="confirm-actions">
            <button type="button" class="btn btn-secondary small" onclick={cancelReset}>
              Cancel
            </button>
            <button type="button" class="btn btn-primary small" onclick={confirmReset}>
              Yes, reset
            </button>
          </div>
        </div>
      {:else}
        <button type="button" class="btn btn-secondary" onclick={requestReset}>
          Reset sandbox
        </button>
      {/if}
    </div>
  </div>

  <div class="grid">
    <!-- Left: challenge list, hints, progress -->
    <aside class="side" aria-label="Challenges and hints">
      <section class="panel">
        <h2>Challenges</h2>
        <ul class="files">
          {#each SANDBOX_CHALLENGES as item, i (item.id)}
            <li>
              <button
                type="button"
                class={["file-row challenge-row", item.id === session.challengeId && "selected"]}
                aria-pressed={item.id === session.challengeId}
                onclick={() => selectChallenge(item.id)}
              >
                <span class="file-name">
                  <span class="challenge-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                  <span class="challenge-copy">
                    <span class="challenge-title">{item.title}</span>
                    <span class="challenge-goal">{item.goal}</span>
                  </span>
                </span>
                {#if session.completed.includes(item.id)}
                  <span class="badge badge-A">Completed</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
        <p class="repo-note muted">
          {completedChallenges} of {SANDBOX_CHALLENGES.length} complete · disposable repository
        </p>
      </section>

      <section class="panel hints-panel" aria-label="Hints">
        <div class="chat-head">
          <h2>Hints</h2>
          <button
            type="button"
            class="btn btn-secondary hint-btn"
            disabled={challenge === undefined ||
              session.hintsRevealed >= (challenge?.hints.length ?? 0)}
            onclick={onRevealHint}
          >
            Reveal hint
          </button>
        </div>
        {#if challenge === undefined}
          <p class="maya">Pick a challenge to see layered hints.</p>
        {:else}
          {#if shownHints.length === 0}
            <p class="maya">Stuck? Reveal a nudge first, then go deeper.</p>
          {/if}
          {#each shownHints as hint, i (hint)}
            <p class="hint" role="note">
              <span class="hint-level">{HINT_LEVELS[i] ?? "Hint"}</span>
              {hint}
            </p>
          {/each}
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

    <!-- Centre: editor first, terminal below (same order as the workspace) -->
    <div class="middle">
      <section class="panel centre" aria-label="File editor">
        <div class="centre-head">
          <p class="centre-title">{selectedPath ?? "No file selected"}</p>
          {#if selectedPath !== null && badgeFor(selectedPath) !== ""}
            <p class="change-note">
              <span class="change-note-dot" aria-hidden="true"></span>
              {changeNote(selectedPath)}
            </p>
          {/if}
        </div>

        <ul class="files editor-tabs">
          {#each files as path (path)}
            <li>
              <button
                type="button"
                class={["file-row", path === selectedPath && "selected"]}
                aria-current={path === selectedPath ? "true" : undefined}
                onclick={() => selectFile(path)}
              >
                <span class="file-name">
                  <span class="file-dot dot-{fileKind(path)}" aria-hidden="true"></span>
                  {path}
                </span>
                {#if badgeFor(path) !== ""}
                  <span
                    class={["badge", badgeFor(path) === "U" ? "badge-U" : badgeFor(path) === "A" ? "badge-A" : ""]}
                    aria-hidden="true"
                  >
                    {badgeFor(path)}
                  </span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>

        {#if selectedPath === null}
          <p class="muted empty-note">Select a file above to edit it.</p>
        {:else}
          <label class="sr-only" for="sandbox-file-editor">File contents of {selectedPath}</label>
          <textarea
            id="sandbox-file-editor"
            aria-label="File contents"
            rows="12"
            spellcheck="false"
            bind:value={draft}
          ></textarea>
          <div class="editor-foot">
            <span class="muted">Saving writes to the sandbox working tree.</span>
            <button type="button" class="btn btn-primary small" onclick={saveFile}>
              Save file
            </button>
          </div>
        {/if}
      </section>

      <section class="panel terminal" aria-label="Terminal">
        <div class="terminal-head">
          <h2>Terminal</h2>
          <div class="chips" aria-label="Quick commands">
            {#each QUICK_COMMANDS as command (command)}
              <button type="button" class="chip-btn" onclick={() => useQuickCommand(command)}>
                {command}
              </button>
            {/each}
          </div>
        </div>
        <div class="terminal-box">
          <div class="terminal-output" role="log" aria-live="polite" aria-label="Terminal output">
            {#if terminalLines.length === 0}
              <p class="term-line term-hint">Type a git command and press Enter. Try git status.</p>
            {/if}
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
              placeholder="Type a command and press Enter"
              bind:value={terminalInput}
              bind:this={terminalField}
            />
          </form>
        </div>
      </section>
    </div>

    <!-- Right: repository status and commit graph -->
    <aside class="right" aria-label="Repository state">
      <section class="panel" aria-label="Repository status">
        <h2>Repository</h2>
        <p class="branch-line">
          On branch
          <strong>{status.branch ?? `detached at ${status.detachedCommitId ?? ""}`}</strong>
        </p>
        {#if session.repository.merge !== null}
          <div class="merge-banner">
            <span>Merging {session.repository.merge.source}</span>
            <span>{session.repository.merge.conflicts.length} unresolved</span>
          </div>
        {/if}
        {#if changedCount > 0}
          <ul class="change-list">
            {#each status.unmerged as path (path)}
              <li>
                <span class="path">{path}</span>
                <span class="badge badge-U">!</span>
              </li>
            {/each}
            {#each status.entries as entry (entry.path)}
              <li>
                <span class="path">{entry.path}</span>
                <span
                  class={[
                    "badge",
                    badgeFor(entry.path) === "A" ? "badge-A" : "",
                    badgeFor(entry.path) === "U" ? "badge-U" : "",
                  ]}
                >
                  {badgeFor(entry.path)}
                </span>
              </li>
            {/each}
          </ul>
        {:else if session.repository.merge === null}
          <p class="muted fine">Working tree clean.</p>
        {/if}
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
  /* S6 follows the S4 workspace presentation (docs/06): IDE-style panels on
     the dark dot-grid canvas, desktop fits the viewport with columns that
     scroll internally, and the page scrolls again below 1000px. */
  .workspace {
    padding: 18px 28px 26px;
    height: calc(100dvh - 62px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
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

  .head-actions {
    margin-left: auto;
  }

  .confirm {
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    padding: 10px 12px;
    background: var(--surface);
    box-shadow: var(--v2-shadow);
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 340px;
  }

  .confirm p {
    margin: 0;
    font-size: 13px;
  }

  .confirm-actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  .grid {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr) 320px;
    gap: 18px;
    flex: 1;
    min-height: 0;
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 16px;
    box-shadow: var(--v2-shadow);
  }

  .side,
  .middle,
  .right {
    display: flex;
    flex-direction: column;
    gap: 18px;
    overflow-y: auto;
    min-height: 0;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
  }

  .middle .centre {
    flex: 1 0 auto;
  }

  .centre {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: visible;
    padding: 0;
  }

  .terminal {
    display: flex;
    flex-direction: column;
    flex: none;
  }

  .graph {
    flex: none;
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

  .panel h3 {
    font-family: var(--font-body);
    font-size: 13px;
    font-weight: 700;
    margin: 16px 0 8px;
  }

  .files {
    list-style: none;
    margin: 0 0 14px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .file-row {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    background: transparent;
    border: 0;
    border-radius: 8px;
    color: var(--text);
    padding: 8px 10px;
    cursor: pointer;
    text-align: left;
    font-family: var(--font-code);
    font-size: 13px;
  }

  .file-row:hover,
  .file-row.selected {
    background: var(--v2-card-raised);
  }

  .file-name {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .file-dot {
    width: 8px;
    height: 8px;
    border-radius: 3px;
    flex: none;
  }

  .dot-html {
    background: #f97316;
  }

  .dot-css {
    background: #38bdf8;
  }

  .dot-js {
    background: #fbbf24;
  }

  .dot-md {
    background: #94a3b8;
  }

  .challenge-row {
    align-items: flex-start;
  }

  .challenge-num {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: var(--v2-card-raised);
    border: 1px solid var(--border);
    color: var(--muted);
    display: grid;
    place-items: center;
    font-size: 11px;
    font-weight: 700;
  }

  .challenge-row.selected .challenge-num {
    background: var(--primary);
    border-color: var(--primary);
    color: var(--primary-text);
  }

  .challenge-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .challenge-title {
    font-family: var(--font-body);
    font-weight: 700;
    font-size: 14px;
  }

  .challenge-goal {
    font-family: var(--font-body);
    font-size: 12px;
    line-height: 1.4;
    color: var(--muted);
  }

  .badge {
    font-family: var(--font-body);
    font-size: 11px;
    font-weight: 700;
    background: var(--warning-bg);
    color: var(--v2-amber);
    border-radius: 4px;
    padding: 1px 6px;
    white-space: nowrap;
  }

  .badge-A {
    background: var(--chip-bg);
    color: var(--chip-text);
  }

  .badge-U {
    background: var(--evidence-bg);
    color: var(--muted);
    border: 1px solid var(--border);
  }

  .repo-note {
    font-size: 12px;
    line-height: 1.5;
    margin: 0;
  }

  .chat-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .chat-head h2 {
    margin: 0;
  }

  .hint-btn {
    padding: 4px 12px;
    font-size: 13px;
  }

  .maya {
    color: var(--muted);
    margin: 10px 0 0;
    font-size: 14px;
  }

  .hint {
    background: var(--info-bg);
    color: var(--info-text);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 13px;
    margin: 10px 0 0;
  }

  .hint-level {
    display: block;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.8;
    margin-bottom: 2px;
  }

  .check-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .check-list li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--muted);
  }

  .check-list li.passed {
    color: var(--text);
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
  }

  .check-list li.passed .check-icon {
    border-color: var(--v2-mint);
    color: var(--v2-mint);
  }

  .complete-note {
    margin: 12px 0 0;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--chip-bg);
    color: var(--chip-text);
    font-weight: 600;
    font-size: 13px;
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

  /* Editor */
  .centre-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
  }

  .centre-title {
    font-family: var(--font-code);
    font-size: 13px;
    font-weight: 600;
    margin: 0;
    background: var(--v2-card-raised);
    border-radius: 6px;
    padding: 4px 10px;
  }

  .change-note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: 12px;
    color: var(--v2-amber);
  }

  .change-note-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--v2-amber);
  }

  .editor-tabs {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 4px;
    padding: 10px 16px;
    margin: 0;
    border-bottom: 1px solid var(--border);
  }

  .editor-tabs .file-row {
    width: auto;
    padding: 5px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
  }

  .editor-tabs .file-row.selected {
    border-color: var(--v2-primary-bright);
  }

  .centre textarea {
    margin: 12px 16px 0;
    width: calc(100% - 32px);
    flex: 1 1 auto;
    min-height: 200px;
    resize: vertical;
    background: var(--v2-editor-bg);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.45;
  }

  .centre textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .editor-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 12px;
    padding: 10px 16px 14px;
  }

  .empty-note {
    padding: 16px;
    margin: 0;
  }

  .small {
    padding: 5px 12px;
    font-size: 12px;
  }

  /* Terminal (same treatment as the workspace) */
  .terminal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }

  .terminal-head h2 {
    margin: 0;
  }

  .chips {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .chip-btn {
    font-family: var(--font-code);
    font-size: 12px;
    background: var(--v2-card-raised);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 4px 12px;
    cursor: pointer;
  }

  .chip-btn:hover {
    border-color: var(--v2-primary-bright);
  }

  .terminal-box {
    flex: 1;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    font-family: var(--font-code);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .terminal-output {
    flex: 1;
    min-height: 140px;
    max-height: 220px;
    overflow-y: auto;
  }

  .term-line {
    margin: 0;
    white-space: pre-wrap;
  }

  .term-hint {
    color: var(--muted);
    font-style: italic;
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

  /* Repository */
  .branch-line {
    margin: 0 0 12px;
    font-size: 14px;
  }

  .merge-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    margin-bottom: 12px;
    border-radius: 10px;
    background: var(--warning-bg);
    border: 1px solid var(--v2-amber);
    color: var(--v2-amber);
    font-size: 13px;
    font-weight: 600;
  }

  .change-list {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .change-list li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 6px 6px 6px 10px;
    background: var(--v2-editor-bg);
  }

  .path {
    font-family: var(--font-code);
    font-size: 13px;
  }

  .fine {
    font-size: 12px;
  }

  /* Commit graph (same treatment as the workspace) */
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
    color: var(--v2-amber);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 1300px) and (min-width: 1001px) {
    .grid {
      grid-template-columns: 280px minmax(0, 1fr) 300px;
    }
  }

  @media (max-width: 1000px) {
    .workspace {
      height: auto;
      overflow: visible;
    }

    .grid {
      grid-template-columns: 1fr;
      min-height: 0;
    }

    .side,
    .middle,
    .right {
      overflow: visible;
    }

    .centre textarea {
      min-height: 200px;
    }
  }

  @media (max-width: 600px) {
    .workspace {
      padding: 14px;
    }

    .breadcrumb {
      font-size: 20px;
    }
  }
</style>
