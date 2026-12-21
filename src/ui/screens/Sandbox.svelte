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

function dotClass(commitId: string): string {
  const branches = branchesAt(commitId);
  if (branches.some(isHeadBranch)) {
    return "head";
  }
  return branches.length > 0 ? "branch" : "base";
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

<main class="sandbox">
  <header class="hero">
    <div class="hero-content">
      <p class="hero-eyebrow">Sandbox</p>
      <h1>Practice Git safely</h1>
      <p class="hero-sub">Disposable repositories. Nothing here touches your career project.</p>
      <div class="hero-chips">
        <span>Disposable repo</span>
        <span>No career effect</span>
        <span>{challenge?.title ?? "Free practice"}</span>
      </div>
    </div>
    <div class="hero-actions">
      {#if confirmingReset}
        <div class="confirm" role="alertdialog" aria-label="Confirm sandbox reset">
          <p>Reset this sandbox? Practice changes are discarded.</p>
          <div class="confirm-actions">
            <button type="button" class="btn btn-secondary" onclick={cancelReset}>Cancel</button>
            <button type="button" class="btn btn-primary" onclick={confirmReset}>Yes, reset</button>
          </div>
        </div>
      {:else}
        <button type="button" class="hero-reset" onclick={requestReset}>Reset sandbox</button>
      {/if}
    </div>
  </header>

  <div class="grid">
    <aside class="side" aria-label="Practice setup">
      <section class="panel" aria-label="Challenges">
        <div class="panel-head">
          <h2>Challenges</h2>
          <span class="panel-meta">{completedChallenges} of {SANDBOX_CHALLENGES.length}</span>
        </div>
        <ul class="challenge-list">
          {#each SANDBOX_CHALLENGES as item, i (item.id)}
            <li>
              <button
                type="button"
                class={["challenge", item.id === session.challengeId ? "active" : ""]}
                aria-pressed={item.id === session.challengeId}
                onclick={() => selectChallenge(item.id)}
              >
                <span class="challenge-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <span class="challenge-body">
                  <span class="challenge-title">{item.title}</span>
                  <span class="challenge-goal">{item.goal}</span>
                </span>
                {#if session.completed.includes(item.id)}
                  <span class="chip done">Completed</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      </section>

      <section class="panel" aria-label="Hints">
        <div class="panel-head">
          <h2>Hints</h2>
          {#if challenge !== undefined}
            <span class="hint-meter" aria-hidden="true">
              {#each challenge.hints as _, i (i)}
                <span class={i < session.hintsRevealed ? "filled" : ""}></span>
              {/each}
            </span>
          {/if}
        </div>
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
          <div class="window-title">
            <span class="window-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <h2>Terminal</h2>
          </div>
          <span class="chip-neutral chip">
            {status.branch ?? `detached at ${status.detachedCommitId ?? ""}`}
          </span>
        </div>
        <div class="quick-commands" aria-label="Quick commands">
          {#each QUICK_COMMANDS as command (command)}
            <button type="button" class="chip-btn" onclick={() => useQuickCommand(command)}>
              {command}
            </button>
          {/each}
        </div>
        <div class="terminal-box">
          <div class="terminal-output" role="log" aria-live="polite" aria-label="Terminal output">
            {#if terminalLines.length === 0}
              <p class="term-line term-hint">
                Try a quick command above, or type one below. Start with git status.
              </p>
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
              placeholder="Type a git command and press Enter"
              bind:value={terminalInput}
              bind:this={terminalField}
            />
          </form>
        </div>
      </section>

      <section class="panel editor" aria-label="File editor">
        <div class="panel-head">
          <h2>Files</h2>
          <span class="panel-meta">{files.length} in working tree</span>
        </div>
        <div class="editor-tabs">
          {#each files as path (path)}
            <button
              type="button"
              class="file-row"
              aria-pressed={selectedPath === path}
              onclick={() => selectFile(path)}
            >
              <span class="file-dot" aria-hidden="true"></span>
              {path}
              {#if badgeFor(path) !== ""}
                <span class={["file-badge", badgeFor(path) === "!" ? "unmerged" : ""]} aria-hidden="true">
                  {badgeFor(path)}
                </span>
              {/if}
            </button>
          {/each}
        </div>
        {#if selectedPath === null}
          <div class="editor-empty">
            <p class="muted">Select a file above to edit it.</p>
            <p class="muted fine">
              Tip: resolve a conflict by removing the markers, then stage the file.
            </p>
          </div>
        {:else}
          <div class="editor-bar">
            <span class="editor-path">{selectedPath}</span>
            {#if badgeFor(selectedPath) !== ""}
              <span class="file-badge">{badgeFor(selectedPath)}</span>
            {/if}
            <span class="muted">{changeNote(selectedPath) || "tracked"}</span>
          </div>
          <label class="sr-only" for="sandbox-file-editor">File contents of {selectedPath}</label>
          <textarea
            id="sandbox-file-editor"
            aria-label="File contents"
            rows="10"
            spellcheck="false"
            bind:value={draft}
          ></textarea>
          <div class="editor-footer">
            <span class="muted fine">Saving writes to the sandbox working tree.</span>
            <button type="button" class="btn btn-primary" onclick={saveFile}>Save file</button>
          </div>
        {/if}
      </section>
    </section>

    <aside class="right" aria-label="Repository state">
      <section class="panel" aria-label="Repository status">
        <div class="panel-head">
          <h2>Repository</h2>
          <span class="panel-meta">{changedCount} changed</span>
        </div>
        <p class="branch-line">
          On branch
          <strong>{status.branch ?? `detached at ${status.detachedCommitId ?? ""}`}</strong>
        </p>
        {#if session.repository.merge !== null}
          <div class="merge-banner">
            <span>Merging <code>{session.repository.merge.source}</code></span>
            <span>{session.repository.merge.conflicts.length} unresolved</span>
          </div>
        {/if}
        {#if changedCount > 0}
          <ul class="change-list">
            {#each status.unmerged as path (path)}
              <li>
                <span class="file-badge unmerged" aria-hidden="true">!</span>
                <span class="path">{path}</span>
                <span class="change-note">conflict</span>
              </li>
            {/each}
            {#each status.entries as entry (entry.path)}
              <li>
                <span class="file-badge" aria-hidden="true">{badgeFor(entry.path)}</span>
                <span class="path">{entry.path}</span>
                <span class="change-note">{changeNote(entry.path)}</span>
              </li>
            {/each}
          </ul>
        {:else if session.repository.merge === null}
          <p class="muted">Working tree clean.</p>
        {/if}
      </section>

      <section class="panel graph" aria-label="Commit graph">
        <h2>Commit graph</h2>
        <ol class="graph-list">
          {#each commits as commit (commit.id)}
            <li>
              <span class={["dot", dotClass(commit.id)]} aria-hidden="true"></span>
              <span class="graph-text">
                <span class="graph-message">{commit.message}</span>
                <span class="muted graph-meta">
                  <span class="commit-id">{commit.id}</span>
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
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .sandbox {
    max-width: 1400px;
    margin: 0 auto;
    padding: 24px 28px 48px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  /* Hero: same gradient identity as Headquarters. */
  .hero {
    position: relative;
    overflow: hidden;
    border-radius: 16px;
    padding: 26px 28px;
    background: var(--v2-primary-gradient);
    color: #ffffff;
    display: flex;
    align-items: center;
    gap: 24px;
    justify-content: space-between;
    flex-wrap: wrap;
  }

  .hero-content {
    flex: 1;
    min-width: 0;
  }

  .hero-eyebrow {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: rgb(255 255 255 / 0.8);
  }

  .hero h1 {
    font-family: var(--font-heading);
    font-size: 36px;
    line-height: 1.08;
    letter-spacing: -0.01em;
    margin: 10px 0 8px;
  }

  .hero-sub {
    margin: 0;
    font-size: 15px;
    color: rgb(255 255 255 / 0.9);
    max-width: 60ch;
  }

  .hero-chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 14px;
  }

  .hero-chips span {
    background: rgb(255 255 255 / 0.14);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 12px;
    font-weight: 600;
  }

  .hero-actions {
    flex: none;
    min-width: 220px;
    display: flex;
    justify-content: flex-end;
  }

  .hero-reset {
    background: transparent;
    color: #ffffff;
    border: 1px solid rgb(255 255 255 / 0.55);
    border-radius: 8px;
    padding: 9px 16px;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
  }

  .hero-reset:hover {
    background: rgb(255 255 255 / 0.12);
    border-color: #ffffff;
  }

  .confirm {
    border-radius: var(--radius-sm);
    padding: 12px;
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--v2-shadow);
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 340px;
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

  .grid {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr) 310px;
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
    gap: 12px;
    min-width: 0;
  }

  .panel-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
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

  .panel-meta {
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
  }

  h3 {
    margin: 4px 0 0;
    font-size: 13px;
    font-weight: 700;
  }

  .challenge-list,
  .hint-list,
  .check-list,
  .graph-list,
  .change-list,
  .skill-list {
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
    align-items: flex-start;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--v2-card-raised);
    color: var(--text);
    cursor: pointer;
    position: relative;
  }

  .challenge:hover {
    border-color: var(--border-strong);
  }

  .challenge.active {
    border-color: var(--v2-primary-bright);
    box-shadow: inset 3px 0 0 var(--v2-primary-bright);
  }

  .challenge-num {
    flex: none;
    width: 30px;
    height: 30px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--v2-primary-soft);
    color: #ffffff;
    font-family: var(--font-code);
    font-size: 12px;
    font-weight: 700;
  }

  .challenge-body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }

  .challenge-title {
    font-weight: 700;
    font-size: 14px;
  }

  .challenge-goal {
    font-size: 12px;
    line-height: 1.4;
    color: var(--muted);
  }

  .chip {
    border-radius: 999px;
    padding: 2px 9px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.4;
  }

  .chip.done {
    align-self: flex-start;
    background: var(--chip-bg);
    color: var(--chip-text);
    margin-top: 2px;
  }

  .hint-meter {
    display: inline-flex;
    gap: 4px;
  }

  .hint-meter span {
    width: 16px;
    height: 4px;
    border-radius: 999px;
    background: var(--border-strong);
  }

  .hint-meter span.filled {
    background: var(--v2-amber);
  }

  .hint-list li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 13px;
    line-height: 1.45;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    background: var(--evidence-bg);
    border: 1px solid var(--border);
  }

  .hint-level {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--goal-label);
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
    color: var(--muted);
  }

  .check-list li.passed .check-icon {
    background: var(--v2-mint);
    border-color: var(--v2-mint);
    color: #06281f;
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

  .skill-list {
    flex-direction: row;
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

  /* Terminal */
  .terminal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .window-title {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .window-title h2 {
    margin: 0;
  }

  .window-dots {
    display: inline-flex;
    gap: 4px;
  }

  .window-dots i {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    background: var(--border-strong);
  }

  .window-dots i:nth-child(1) {
    background: var(--danger);
  }

  .window-dots i:nth-child(2) {
    background: var(--v2-amber);
  }

  .window-dots i:nth-child(3) {
    background: var(--v2-mint);
  }

  .quick-commands {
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
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    font-family: var(--font-code);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    min-height: 360px;
  }

  .terminal-output {
    flex: 1;
    min-height: 300px;
    max-height: 460px;
    overflow-y: auto;
  }

  .term-line {
    margin: 0;
    white-space: pre-wrap;
    line-height: 1.5;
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

  /* Files + editor */
  .editor-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .file-row {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text);
    font-family: var(--font-code);
    font-size: 12px;
    cursor: pointer;
  }

  .file-row:hover {
    background: var(--v2-card-raised);
  }

  .file-row[aria-pressed="true"] {
    border-color: var(--v2-primary-bright);
    background: var(--v2-card-raised);
  }

  .file-dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--v2-teal);
  }

  .file-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--warning-bg);
    color: var(--v2-amber);
    font-size: 10px;
    font-weight: 700;
    font-family: var(--font-body);
  }

  .file-badge.unmerged {
    background: var(--danger-bg);
    color: var(--danger);
  }

  .editor-empty {
    border: 1px dashed var(--border-strong);
    border-radius: 10px;
    padding: 22px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .editor-empty p {
    margin: 0;
  }

  .editor-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }

  .editor-path {
    font-family: var(--font-code);
    font-weight: 700;
  }

  .panel textarea {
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

  .panel textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .editor-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .fine {
    font-size: 12px;
  }

  /* Repository */
  .branch-line {
    margin: 0;
    font-size: 14px;
  }

  .merge-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    background: var(--warning-bg);
    color: var(--warning);
    font-size: 13px;
    font-weight: 600;
  }

  .change-list li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    padding: 5px 0;
    border-bottom: 1px dashed var(--border);
  }

  .change-list li:last-child {
    border-bottom: 0;
  }

  .change-list .path {
    font-family: var(--font-code);
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .change-note {
    font-size: 11px;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  /* Commit graph */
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
    background: var(--muted);
  }

  .dot.head {
    background: var(--v2-mint);
  }

  .dot.branch {
    background: var(--v2-primary-bright);
  }

  .dot.base {
    background: var(--border-strong);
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
    color: var(--warning);
  }

  @media (max-width: 1100px) {
    .grid {
      grid-template-columns: 280px minmax(0, 1fr);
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

    .hero {
      padding: 20px;
    }

    .hero h1 {
      font-size: 28px;
    }

    .grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .right {
      grid-template-columns: minmax(0, 1fr);
    }

    .editor-tabs {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
