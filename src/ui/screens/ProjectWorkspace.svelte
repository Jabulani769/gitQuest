<script lang="ts">
import { onDestroy, onMount, tick } from "svelte";
import InfoModal from "../../components/InfoModal.svelte";
import TopNav from "../../components/TopNav.svelte";
import {
  evaluateMission01,
  getMission01Step,
  MISSION_FILE,
  MISSION01_HINTS,
  type Mission01Evidence,
  type Mission01Step,
  SUGGESTED_COMMIT_MESSAGE,
} from "../../game/mission01.ts";
import type { PlayerProfile } from "../../game/persistence.ts";
import { diffLines } from "../../git/diff.ts";
import { getHeadSnapshot } from "../../git/repository.ts";
import { getStatus } from "../../git/status.ts";
import type { RepositoryState } from "../../git/types.ts";
import { avatarColorHex } from "../profileColors.ts";

interface ActionResult {
  ok: boolean;
  error?: string;
}

interface Props {
  profile: PlayerProfile;
  repository: RepositoryState;
  evidence: Mission01Evidence;
  onWriteFile: (path: string, contents: string) => void;
  onStageFile: (path: string) => ActionResult;
  onUnstageFile: (path: string) => ActionResult;
  onCommit: (message: string) => ActionResult;
  onRunCommand: (input: string, viaGuidedChip: boolean) => { ok: boolean; output: string };
  onFileOpened: (path: string) => void;
  onHintUsed: () => void;
}

let {
  profile,
  repository,
  evidence,
  onWriteFile,
  onStageFile,
  onUnstageFile,
  onCommit,
  onRunCommand,
  onFileOpened,
  onHintUsed,
}: Props = $props();

const status = $derived(getStatus(repository));
const evaluation = $derived(evaluateMission01(repository, evidence));
const step = $derived(getMission01Step(repository, evidence));
const files = $derived([...repository.workingTree.keys()]);
const stagedEntries = $derived(status.entries.filter((entry) => entry.staged));
const changeEntries = $derived(status.entries.filter((entry) => !entry.staged));
const commits = $derived([...repository.commits.values()].reverse());

let selectedPath = $state(MISSION_FILE);
// Editor draft is local editing state, refreshed explicitly on file select.
// svelte-ignore state_referenced_locally
let draft = $state(repository.workingTree.get(MISSION_FILE) ?? "");
let commitMessage = $state(SUGGESTED_COMMIT_MESSAGE);
let hintText = $state<string | null>(null);

// Merge conflicts are a "what just happened" moment: explain once per merge.
let conflictOpen = $state(false);
let announcedConflict: string | null = null;
$effect(() => {
  const merge = repository.merge;
  if (merge === null) {
    announcedConflict = null;
    return;
  }
  if (merge.conflicts.length > 0 && announcedConflict !== merge.source) {
    announcedConflict = merge.source;
    conflictOpen = true;
  }
});

const draftLines = $derived(draft.split("\n"));

/**
 * VS Code-style gutter markers: working-tree lines that differ from HEAD get
 * a dot. Clicking a dot reveals the before (red) / after (green) lines at the
 * top of the editor panel — no separate diff window.
 */
interface ChangedLine {
  readonly removed: readonly string[];
  readonly added: boolean;
}

const changedLines = $derived.by(() => {
  const changed = new Map<number, ChangedLine>();
  const lines = diffLines(getHeadSnapshot(repository).get(selectedPath), draft);
  let newIndex = -1;
  let pendingRemoved: string[] = [];
  for (const line of lines) {
    if (line.kind === "removed") {
      pendingRemoved.push(line.text);
    } else {
      newIndex += 1;
      if (line.kind === "added") {
        changed.set(newIndex, { removed: pendingRemoved, added: true });
        pendingRemoved = [];
      } else if (pendingRemoved.length > 0) {
        changed.set(newIndex, { removed: pendingRemoved, added: false });
        pendingRemoved = [];
      }
    }
  }
  if (pendingRemoved.length > 0 && newIndex >= 0 && !changed.has(newIndex)) {
    changed.set(newIndex, { removed: pendingRemoved, added: false });
  }
  return changed;
});

let selectedChangeLine = $state<number | null>(null);
// Closes by itself once the line is no longer changed (e.g. after committing).
const selectedChange = $derived.by(() => {
  if (selectedChangeLine === null) {
    return undefined;
  }
  const change = changedLines.get(selectedChangeLine);
  if (!change) {
    return undefined;
  }
  return {
    line: selectedChangeLine,
    removed: change.removed,
    added: change.added,
    current: draftLines[selectedChangeLine] ?? "",
  };
});

function toggleChange(index: number) {
  selectedChangeLine = selectedChangeLine === index ? null : index;
}

const STEP_LABELS: Readonly<Record<Exclude<Mission01Step, "done">, string>> = {
  edit: "Edit",
  stage: "Stage",
  commit: "Commit",
  verify: "Verify",
};
const STEP_ORDER: readonly Exclude<Mission01Step, "done">[] = ["edit", "stage", "commit", "verify"];

const stepNumber = $derived(step === "done" ? STEP_ORDER.length : STEP_ORDER.indexOf(step) + 1);
const committedWrongHeading = $derived(
  evaluation.playerCommit !== undefined && !evaluation.headingCommitted,
);
const commitLabel = $derived(
  stagedEntries.length === 0
    ? "Commit · stage a change first"
    : commitMessage.trim().length === 0
      ? "Commit · write a message"
      : "Commit",
);

// --- Toast notifications ---------------------------------------------------
// Warnings/messages appear as corner toasts that auto-dismiss (5–10 s)
// instead of sticky banners eating workspace space.
interface Toast {
  readonly id: number;
  readonly kind: "success" | "warning" | "error";
  readonly title: string;
  readonly message: string;
  readonly actionLabel?: string;
  readonly actionHref?: string;
}

let toasts = $state<Toast[]>([]);
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();
let toastSeq = 0;

function dismissToast(id: number) {
  toasts = toasts.filter((toast) => toast.id !== id);
  const timer = toastTimers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    toastTimers.delete(id);
  }
}

function pushToast(
  kind: Toast["kind"],
  title: string,
  message: string,
  options: { actionLabel?: string; actionHref?: string; timeout?: number } = {},
) {
  toastSeq += 1;
  const id = toastSeq;
  const toast: Toast = {
    id,
    kind,
    title,
    message,
    ...(options.actionLabel ? { actionLabel: options.actionLabel } : {}),
    ...(options.actionHref ? { actionHref: options.actionHref } : {}),
  };
  toasts = [...toasts, toast];
  while (toasts.length > 3) {
    const oldest = toasts[0];
    if (!oldest) {
      break;
    }
    dismissToast(oldest.id);
  }
  toastTimers.set(
    id,
    setTimeout(() => dismissToast(id), options.timeout ?? 8000),
  );
}

onDestroy(() => {
  for (const timer of toastTimers.values()) {
    clearTimeout(timer);
  }
  toastTimers.clear();
});

// Announce transitions (not sticky state) — persistent affordances remain in
// the header pill / tracker after the toast fades.
let wasComplete = $state(false);
$effect(() => {
  const complete = evaluation.complete;
  if (complete && !wasComplete) {
    pushToast(
      "success",
      "Mission 01 complete.",
      "Heading committed and working tree clean — your first contribution is in.",
      { actionLabel: "View debrief", actionHref: "#/debrief", timeout: 10000 },
    );
  }
  wasComplete = complete;
});

let wasWrongCommit = $state(false);
$effect(() => {
  const wrong = committedWrongHeading;
  if (wrong && !wasWrongCommit) {
    pushToast(
      "warning",
      "Not quite yet.",
      "Your latest commit doesn't have Maya's heading. Edit index.html, stage it, and commit again — then run git status.",
      { timeout: 8000 },
    );
  }
  wasWrongCommit = wrong;
});

const mayaMessages: Record<Mission01Step, string> = {
  edit: "Pulse is already a Git repository — set up before you joined. Change the placeholder heading in index.html to the text I gave you.",
  stage: "That looks right. Stage index.html when you're ready.",
  commit: "Now commit the staged change so it joins our history.",
  verify: "Last step: run git status in the terminal and check we're clean.",
  done: "That's your first contribution. Open the debrief when you're ready.",
};

onMount(() => {
  onFileOpened(selectedPath);
});

function selectFile(path: string) {
  selectedPath = path;
  draft = repository.workingTree.get(path) ?? "";
  selectedChangeLine = null;
  onFileOpened(path);
}

function writeDraft(lines: string[]) {
  draft = lines.join("\n");
  onWriteFile(selectedPath, draft);
}

function handleLineInput(index: number, event: Event) {
  const lines = draft.split("\n");
  lines[index] = (event.currentTarget as HTMLInputElement).value;
  writeDraft(lines);
}

async function handleLineKeydown(index: number, event: KeyboardEvent) {
  const lines = draft.split("\n");
  if (event.key === "Enter") {
    event.preventDefault();
    lines.splice(index + 1, 0, "");
    writeDraft(lines);
    await tick();
    document.getElementById(`line-input-${index + 1}`)?.focus();
  } else if (event.key === "Backspace" && lines[index] === "" && lines.length > 1) {
    event.preventDefault();
    lines.splice(index, 1);
    writeDraft(lines);
    await tick();
    document.getElementById(`line-input-${Math.max(0, index - 1)}`)?.focus();
  }
}

/** Explorer row dot colour by file kind (v2 workspace design). */
function fileKind(path: string): "html" | "css" | "js" | "md" {
  const extension = path.split(".").pop() ?? "";
  if (extension === "html") return "html";
  if (extension === "css") return "css";
  if (extension === "js") return "js";
  return "md";
}

/** Single-letter editor annotations (VS Code style) with the full word for AT. */
function badgeFor(path: string): { letter: string; label: string } | null {
  const entry = status.entries.find((e) => e.path === path);
  if (!entry) {
    return null;
  }
  if (entry.untracked) {
    return { letter: "U", label: "untracked" };
  }
  if (entry.staged && !getHeadSnapshot(repository).has(path)) {
    return { letter: "A", label: "added" };
  }
  if (entry.staged && entry.modified) {
    return { letter: "M", label: "modified and staged" };
  }
  return entry.staged
    ? { letter: "M", label: "modified (staged)" }
    : { letter: "M", label: "modified" };
}

function handleStage(path: string) {
  const result = onStageFile(path);
  if (result.ok) {
    pushToast("success", "Staged.", `${path} is ready for the next commit.`, { timeout: 5000 });
  } else {
    pushToast("error", "Could not stage.", result.error ?? "Could not stage that file.");
  }
}

function handleUnstage(path: string) {
  const result = onUnstageFile(path);
  if (result.ok) {
    pushToast("success", "Unstaged.", `${path} is back to unstaged changes.`, { timeout: 5000 });
  } else {
    pushToast("error", "Could not unstage.", result.error ?? "Could not unstage that file.");
  }
}

function handleCommit() {
  const result = onCommit(commitMessage);
  if (result.ok) {
    pushToast("success", "Committed.", "Now verify with git status in the terminal.", {
      timeout: 5000,
    });
  } else {
    pushToast("error", "Could not commit.", result.error ?? "Could not commit.");
  }
}

function showHint() {
  if (step === "done") {
    hintText = "All steps are done — open the debrief.";
    return;
  }
  hintText = MISSION01_HINTS[step];
  onHintUsed();
}

// Terminal ---------------------------------------------------------------
interface TerminalLine {
  text: string;
  kind: "input" | "output" | "error";
}

// No hint line inside the terminal: the `$` prompt line at the bottom is the
// typing place (placeholder shows the canonical first command).
let terminalLines = $state<TerminalLine[]>([]);
let terminalInput = $state("");
let terminalViaChip = $state(false);
let terminalField = $state<HTMLInputElement | null>(null);

const GUIDED_CHIPS = [
  "git status",
  "git add index.html",
  'git commit -m "Update homepage heading"',
];

function useChip(chip: string) {
  terminalInput = chip;
  terminalViaChip = true;
  terminalField?.focus();
}

function submitTerminal(event: SubmitEvent) {
  event.preventDefault();
  const command = terminalInput.trim();
  if (!command) {
    return;
  }
  const viaChip = terminalViaChip;
  const result = onRunCommand(command, viaChip);
  const next: TerminalLine[] = [...terminalLines, { text: `$ ${command}`, kind: "input" }];
  if (result.output) {
    for (const line of result.output.split("\n")) {
      next.push({ text: line, kind: result.ok ? "output" : "error" });
    }
  }
  terminalLines = next;
  terminalInput = "";
  terminalViaChip = false;
  terminalField?.focus();
}
</script>

<TopNav {profile} />

<main class="workspace">
  <div class="workspace-head">
    <h1 class="breadcrumb">Pulse <span>/ {selectedPath}</span></h1>
    <ol class="stepper" aria-label="Mission steps">
      {#each STEP_ORDER as stepId, i (stepId)}
        <li
          class={[
            "step",
            i + 1 === stepNumber && step !== "done" && "active",
            step === "done" && "done",
          ]}
        >
          <span class="step-num" aria-hidden="true">{i + 1}</span>
          {STEP_LABELS[stepId]}
        </li>
      {/each}
    </ol>
    {#if evaluation.complete}
      <a class="xp-chip pill-link" href="#/debrief">Mission 01 · Complete</a>
    {:else}
      <span class="xp-chip">Mission 01 · +50 XP</span>
    {/if}
  </div>

  <div class="grid">
    <!-- Left: explorer, mission tracker, Maya chat -->
    <aside class="side" aria-label="Explorer and Maya chat">
      <section class="panel explorer">
      <h2>Explorer</h2>
      <ul class="files">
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
              {#if badgeFor(path)}
                <span
                  class="badge badge-{badgeFor(path)?.letter}"
                  title={badgeFor(path)?.label}
                >
                  <span class="sr-only">{badgeFor(path)?.label}: </span>{badgeFor(path)?.letter}
                </span>
              {/if}
            </button>
          </li>
        {/each}
      </ul>
      <p class="repo-note muted">
        Git repository · {status.branch ?? "detached HEAD"}<br />Initialized before you joined
      </p>
      </section>

      <section class="panel maya-panel">
      <div class="chat-head">
        <h2 class="maya-title">
          <span class="avatar small" style="background: {avatarColorHex('teal')}" aria-hidden="true">
            M
          </span>
          Maya
        </h2>
        <button type="button" class="btn btn-secondary hint-btn" onclick={showHint}>
          Hint
        </button>
      </div>
      <p class="maya">{mayaMessages[step]}</p>
      {#if committedWrongHeading}
        <div class="maya-warning">
          <strong>Not quite yet.</strong> Your latest commit doesn't have Maya's heading. Edit index.html, stage it, and commit again, then run git status.
        </div>
      {/if}
      {#if hintText}
        <p class="hint" role="note">{hintText}</p>
      {/if}
      </section>
    </aside>

    <div class="middle">
    <!-- Centre: line editor with VS Code-style change dots. No separate
         diff window: clicking a dot reveals before (red) / after (green)
         at the top of this panel. -->
    <section class="panel centre" aria-label="Editor">
      <div class="centre-head">
        <p class="centre-title">{selectedPath}</p>
        {#if changedLines.size > 0}
          <p class="change-note">
            <span class="change-note-dot" aria-hidden="true"></span>
            {changedLines.size} line{changedLines.size === 1 ? "" : "s"} changed since last commit
          </p>
        {/if}
      </div>

      {#if selectedChange}
        <div class="change-reveal" aria-label={`Change on line ${selectedChange.line + 1}`}>
          {#each selectedChange.removed as removedText (removedText)}
            <p class="reveal-removed">- {removedText}</p>
          {/each}
          <p class={selectedChange.added ? "reveal-added" : "reveal-context"}>
            {selectedChange.added ? "+" : " "} {selectedChange.current}
          </p>
          <button
            type="button"
            class="reveal-close"
            aria-label="Hide change"
            onclick={() => (selectedChangeLine = null)}
          >
            ×
          </button>
        </div>
      {/if}

      <div class="editor-lines" role="group" aria-label={`Editor for ${selectedPath}`}>
        {#each draftLines as lineText, i (i)}
          <div class={["line-row", changedLines.has(i) && "changed"]}>
            {#if changedLines.has(i)}
              <button
                type="button"
                class="change-dot"
                aria-label={`Show change on line ${i + 1}`}
                aria-expanded={selectedChangeLine === i}
                onclick={() => toggleChange(i)}
              >
                <span aria-hidden="true">●</span>
              </button>
            {:else}
              <span class="change-dot-placeholder" aria-hidden="true"></span>
            {/if}
            <span class="line-number" aria-hidden="true">{i + 1}</span>
            <input
              id={`line-input-${i}`}
              class="line-input"
              type="text"
              value={lineText}
              spellcheck="false"
              aria-label={`Line ${i + 1}`}
              oninput={(event) => handleLineInput(i, event)}
              onkeydown={(event) => handleLineKeydown(i, event)}
            />
          </div>
        {/each}
      </div>
      {#if changedLines.size > 0}
        <p class="muted editor-foot">Click a yellow dot to see before and after.</p>
      {/if}
    </section>

    <!-- Terminal. The `$` prompt line inside the terminal box is where
         commands are typed (Enter runs); no separate input below. -->
    <section class="panel terminal" aria-label="Terminal">
      <div class="terminal-head">
        <h2>Terminal</h2>
        <div class="chips" aria-label="Guided commands">
          {#each GUIDED_CHIPS as chip (chip)}
            <button type="button" class="chip-btn" onclick={() => useChip(chip)}>
              {chip}
            </button>
          {/each}
        </div>
      </div>
      <div class="terminal-box">
        <div class="terminal-output" role="log" aria-live="polite" aria-label="Terminal output">
          {#each terminalLines as line, i (i)}
            <p class="term-line term-{line.kind}">{line.text}</p>
          {/each}
        </div>
        <form class="prompt-line" onsubmit={submitTerminal}>
          <span aria-hidden="true">$</span>
          <label class="sr-only" for="terminal-input">Terminal command</label>
          <input
            id="terminal-input"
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

    <!-- Right: source control and commit graph -->
    <aside class="right" aria-label="Source control and commit graph">
      <section class="panel">
      <h2>Source control</h2>

      <h3>Staged ({stagedEntries.length})</h3>
      {#if stagedEntries.length === 0}
        <p class="muted">Nothing staged yet.</p>
      {:else}
        <ul class="change-list">
          {#each stagedEntries as entry (entry.path)}
            <li>
              <span class="path">{entry.path}</span>
              <button
                type="button"
                class="btn btn-secondary small"
                onclick={() => handleUnstage(entry.path)}
              >
                Unstage
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      <h3>Changes ({changeEntries.length})</h3>
      {#if changeEntries.length === 0}
        <p class="muted">Working tree clean.</p>
      {:else}
        <ul class="change-list">
          {#each changeEntries as entry (entry.path)}
            <li>
              <span class="path">{entry.path}</span>
              <button
                type="button"
                class="btn btn-primary small"
                aria-label={`Stage ${entry.path}`}
                onclick={() => handleStage(entry.path)}
              >
                Stage
              </button>
            </li>
          {/each}
        </ul>
      {/if}

      <label for="commit-message">Commit message</label>
      <textarea
        id="commit-message"
        rows="3"
        bind:value={commitMessage}
        placeholder="Describe your change"
      ></textarea>
      <button
        type="button"
        class="btn btn-primary commit-btn"
        disabled={stagedEntries.length === 0 || commitMessage.trim().length === 0}
        onclick={handleCommit}
      >
        {commitLabel}
      </button>
      <p class="muted fine">A commit snapshots the staged changes only.</p>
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
                {commit.id.slice(0, 7)}
                {#each [...repository.branches.entries()].filter(([, id]) => id === commit.id) as [branch] (branch)}
                  <span class="branch-label">{branch} · HEAD</span>
                {/each}
              </span>
            </span>
          </li>
        {/each}
      </ol>
      </section>
    </aside>
  </div>

  <!-- Corner notifications: auto-dismiss (5–10 s), never sticky space. -->
  <div class="toasts" aria-label="Notifications">
    {#each toasts as toast (toast.id)}
      <div
        class={["toast", `toast-${toast.kind}`]}
        role={toast.kind === "error" ? "alert" : "status"}
      >
        <div class="toast-text">
          <strong>{toast.title}</strong>
          <span>{toast.message}</span>
        </div>
        {#if toast.actionHref}
          <a class="btn btn-primary small" href={toast.actionHref}>{toast.actionLabel}</a>
        {/if}
        <button
          type="button"
          class="toast-close"
          aria-label="Dismiss notification"
          onclick={() => dismissToast(toast.id)}
        >
          ×
        </button>
      </div>
    {/each}
  </div>

  <InfoModal
    open={conflictOpen}
    title="Merge conflict"
    paragraphs={[
      `git merge ${repository.merge?.source ?? ""} stopped because both branches changed the same lines. The file now contains markers:`,
    ]}
    codeLines={[
      "<<<<<<< HEAD",
      "your branch's version",
      "=======",
      `${repository.merge?.source ?? "incoming"} version`,
      `>>>>>>> ${repository.merge?.source ?? ""}`,
    ]}
    notes={[
      "Edit the file and keep the final text you want.",
      "Delete the marker lines, save, then stage the file.",
      'Then run git commit -m "Resolve conflict" to finish the merge.',
    ]}
    primaryLabel="Got it"
    onPrimary={() => (conflictOpen = false)}
    onClose={() => (conflictOpen = false)}
  />
</main>

<style>
  /* v2 workspace design: IDE-style panels on the dark dot-grid canvas.
     Desktop fits the viewport (panels scroll internally); stacked layout
     below 1000px lets the page scroll again. */
  .workspace {
    padding: 18px 28px 26px;
    height: calc(100dvh - 62px);
    display: flex;
    flex-direction: column;
    /* The page itself never scrolls on desktop: each column scrolls. */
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

  .stepper {
    display: flex;
    gap: 8px;
    list-style: none;
    margin: 0 auto;
    padding: 0;
    flex-wrap: wrap;
  }

  .step {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--v2-card-raised);
    color: var(--muted);
    border-radius: 8px;
    padding: 6px 12px 6px 6px;
    font-size: 13px;
    font-weight: 600;
  }

  .step-num {
    width: 22px;
    height: 22px;
    border-radius: 6px;
    background: rgb(0 0 0 / 0.22);
    display: grid;
    place-items: center;
    font-size: 12px;
  }

  .step.active {
    background: var(--primary);
    color: var(--primary-text);
  }

  .step.done {
    color: var(--text);
  }

  .step.done .step-num {
    background: var(--v2-teal);
    color: #ffffff;
  }

  .xp-chip {
    background: var(--warning-bg);
    color: var(--v2-amber);
    border: 1px solid color-mix(in srgb, var(--v2-amber) 45%, transparent);
    border-radius: 8px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }

  .pill-link {
    text-decoration: none;
  }

  .pill-link:hover {
    text-decoration: underline;
  }

  .grid {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr) 320px;
    gap: 18px;
    flex: 1;
    min-height: 0;
  }

  @media (max-width: 1300px) and (min-width: 1001px) {
    .grid {
      grid-template-columns: 280px minmax(0, 1fr) 300px;
    }
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 16px;
    box-shadow: var(--v2-shadow);
  }

  /* Each of the three sections scrolls on its own. */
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

  .explorer,
  .maya-panel,
  .terminal,
  .graph {
    flex: none;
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

  /* Single-letter editor annotations: M modified, A added, U untracked. */
  .badge {
    font-family: var(--font-body);
    font-size: 11px;
    font-weight: 700;
    background: var(--warning-bg);
    color: var(--v2-amber);
    border-radius: 4px;
    padding: 1px 6px;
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
  }

  .panel .maya-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-body);
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0;
    text-transform: none;
    color: var(--text);
    margin: 0;
  }

  .avatar.small {
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
  }

  .maya {
    color: var(--muted);
    margin: 10px 0 0;
    font-size: 14px;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
  }

  .hint-btn {
    padding: 4px 12px;
    font-size: 13px;
  }

  .hint {
    background: var(--info-bg);
    color: var(--info-text);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 13px;
    margin: 10px 0 0;
  }

  .maya-warning {
    background: var(--warning-bg);
    border: 1px solid var(--v2-amber);
    color: var(--v2-amber);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 13px;
    line-height: 1.45;
    margin-top: 10px;
  }

  .maya-warning strong {
    display: block;
    margin-bottom: 2px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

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

  .editor-lines {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.45;
    background: var(--v2-editor-bg);
    padding: 8px 0;
  }

  .line-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px 0 0;
    border-left: 2px solid transparent;
  }

  .line-row.changed {
    background: var(--v2-changed-bg);
    border-left-color: var(--v2-changed-border);
  }

  .change-dot {
    width: 18px;
    height: 18px;
    flex: none;
    margin-left: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--v2-amber);
    cursor: pointer;
    font-size: 10px;
    line-height: 1;
    padding: 0;
  }

  .change-dot:hover {
    background: rgb(251 191 36 / 0.18);
  }

  .change-dot-placeholder {
    width: 18px;
    flex: none;
    margin-left: 8px;
  }

  .line-number {
    min-width: 30px;
    text-align: right;
    color: var(--muted);
    font-size: 12px;
    user-select: none;
  }

  .line-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: 0;
    color: var(--text);
    font: inherit;
    padding: 0 4px;
  }

  .line-input:focus-visible {
    outline: 1px solid var(--focus);
    outline-offset: -1px;
    border-radius: 4px;
    background: rgb(255 255 255 / 0.04);
  }

  /* Clicked change dot: before (red) / after (green) at the top. */
  .change-reveal {
    position: relative;
    border-bottom: 1px solid var(--border);
    overflow: hidden;
    font-family: var(--font-code);
    font-size: 13px;
  }

  .change-reveal p {
    margin: 0;
    padding: 4px 28px 4px 10px;
    overflow-x: auto;
    white-space: pre;
  }

  .reveal-removed {
    background: var(--danger-bg);
    color: var(--danger);
  }

  .reveal-added {
    background: var(--chip-bg);
    color: var(--chip-text);
  }

  .reveal-context {
    background: transparent;
    color: var(--muted);
  }

  .reveal-close {
    position: absolute;
    top: 2px;
    right: 4px;
    background: transparent;
    border: 0;
    color: var(--muted);
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 4px;
  }

  .editor-foot {
    font-size: 12px;
    padding: 8px 16px;
    margin: 0;
    border-top: 1px solid var(--border);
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

  .small {
    padding: 5px 12px;
    font-size: 12px;
  }

  .change-list .btn-primary {
    background: var(--v2-primary-bright);
  }

  .right label {
    font-weight: 600;
    display: block;
    font-size: 14px;
  }

  .right textarea {
    width: 100%;
    margin-top: 8px;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--border-strong);
    background: var(--v2-editor-bg);
    color: var(--text);
    resize: vertical;
    font-family: var(--font-body);
    font-size: 14px;
  }

  .right textarea:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 1px;
  }

  .commit-btn {
    width: 100%;
    margin-top: 12px;
    background: var(--v2-primary-bright);
  }

  .commit-btn:disabled {
    background: var(--v2-card-raised);
    color: var(--muted);
    border-color: var(--border);
    cursor: not-allowed;
  }

  .fine {
    font-size: 12px;
  }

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
    min-height: 0;
    max-height: 220px;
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

  /* The $ prompt line is the terminal input itself (design S4): the row carries
     the indigo border, the input stays borderless. */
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

  /* Corner toasts (bottom-right): auto-dismiss, no sticky space. */
  .toasts {
    position: fixed;
    bottom: 16px;
    right: 16px;
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: min(380px, calc(100vw - 32px));
  }

  .toast {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    padding: var(--space-3) var(--space-4);
    box-shadow: var(--v2-shadow);
    animation: toast-in 160ms ease-out;
  }

  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
  }

  .toast-success {
    border-color: var(--v2-mint);
  }

  .toast-warning {
    border-color: var(--v2-amber);
  }

  .toast-error {
    border-color: var(--danger);
  }

  .toast-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
  }

  .toast-close {
    background: transparent;
    border: 0;
    color: var(--muted);
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
    padding: 0 2px;
  }

  @media (max-width: 1000px) {
    /* Stacked layout scrolls the page again (deliberate compact layout). */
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

    .editor-lines {
      max-height: 320px;
    }

    .stepper {
      margin: 0;
    }
  }

  @media (max-width: 600px) {
    .workspace {
      padding: 14px;
    }

    .breadcrumb {
      font-size: 20px;
    }

    .line-input {
      font-size: 12px;
    }

    .toasts {
      left: 16px;
      right: 16px;
      max-width: none;
    }
  }
</style>
