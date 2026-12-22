<script lang="ts">
import { tick } from "svelte";
import CommitGraph from "../../components/CommitGraph.svelte";
import InfoModal from "../../components/InfoModal.svelte";
import TopNav from "../../components/TopNav.svelte";
import {
  MISSION01_HINTS,
  MISSION01_MAYA_MESSAGES,
  type Mission01Step,
  SUGGESTED_COMMIT_MESSAGE,
} from "../../game/mission01.ts";
import type { PlayerProfile } from "../../game/persistence.ts";
import {
  evaluateSandboxChallenge,
  getSandboxChallenge,
  SANDBOX_CHALLENGES,
  type SandboxSession,
  sandboxSkillEvidence,
} from "../../game/sandbox.ts";
import { diffLines } from "../../git/diff.ts";
import { getHeadSnapshot } from "../../git/repository.ts";
import { getStatus } from "../../git/status.ts";
import type { RepositoryState } from "../../git/types.ts";
import SandboxTerminal from "./SandboxTerminal.svelte";

interface ActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Mission 01 running inside the sandbox page. App owns the career state
 * (repository, evidence, step); this is the read-only view of it plus the
 * checks to render.
 */
interface MissionContext {
  readonly step: Mission01Step;
  readonly complete: boolean;
  readonly checks: readonly {
    readonly id: string;
    readonly label: string;
    readonly passed: boolean;
  }[];
}

interface Props {
  profile: PlayerProfile;
  session: SandboxSession;
  /** Repository this page works on: the sandbox's own, or the career repo for Mission 01. */
  repository: RepositoryState;
  /** Present while the career Mission 01 is open in this page. */
  mission?: MissionContext | undefined;
  /** Guided terminal commands; falls back to a common practice set. */
  guidedCommands?: readonly string[];
  onRunCommand: (command: string, viaChip: boolean) => { ok: boolean; output: string };
  onSelectChallenge: (challengeId: string) => void;
  onRevealHint: () => void;
  onReset: () => void;
  onEditFile: (path: string, contents: string) => void;
  onStageFile: (path: string) => ActionResult;
  onUnstageFile: (path: string) => ActionResult;
  onCommit: (message: string) => ActionResult;
  onFileOpened?: (path: string) => void;
}

let {
  profile,
  session,
  repository,
  mission,
  guidedCommands = [],
  onRunCommand,
  onSelectChallenge,
  onRevealHint,
  onReset,
  onEditFile,
  onStageFile,
  onUnstageFile,
  onCommit,
  onFileOpened,
}: Props = $props();

const HINT_LEVELS = ["Nudge", "Concept", "Command"];
const STEP_LABELS: Readonly<Record<Exclude<Mission01Step, "done">, string>> = {
  edit: "Edit",
  stage: "Stage",
  commit: "Commit",
  verify: "Verify",
};
const STEP_ORDER: readonly Exclude<Mission01Step, "done">[] = ["edit", "stage", "commit", "verify"];
const PRACTICE_GUIDED_COMMANDS = [
  "git status",
  "git diff",
  "git add .",
  'git commit -m "Update"',
  "git log --oneline",
];

const isMission = $derived(mission !== undefined);
const challenge = $derived(
  session.challengeId === null ? undefined : getSandboxChallenge(session.challengeId),
);
const practiceEvaluation = $derived(evaluateSandboxChallenge(session));
const evaluation = $derived(
  mission === undefined
    ? practiceEvaluation
    : {
        challengeId: session.challengeId ?? "first-commit",
        complete: mission.complete,
        checks: mission.checks,
      },
);
const missionStepNumber = $derived(
  mission === undefined || mission.step === "done"
    ? STEP_ORDER.length
    : STEP_ORDER.indexOf(mission.step) + 1,
);
const missionStepLabel = $derived(
  mission === undefined ? "" : mission.step === "done" ? "Done" : STEP_LABELS[mission.step],
);
// Session-only evidence display: the sandbox never writes to career evidence.
const demonstratedSkills = $derived(mission === undefined ? sandboxSkillEvidence(session) : []);
const status = $derived(getStatus(repository));
const headSnapshot = $derived(getHeadSnapshot(repository));
const statusByPath = $derived(new Map(status.entries.map((entry) => [entry.path, entry])));
const files = $derived([...repository.workingTree.keys()].sort());
const stagedEntries = $derived(status.entries.filter((entry) => entry.staged));
const changeEntries = $derived(status.entries.filter((entry) => !entry.staged));
const shownHints = $derived(
  mission !== undefined
    ? mission.step === "done"
      ? []
      : [MISSION01_HINTS[mission.step]]
    : challenge === undefined
      ? []
      : challenge.hints.slice(0, session.hintsRevealed),
);
const hintsExhausted = $derived(
  mission !== undefined
    ? mission.step === "done"
    : challenge === undefined || session.hintsRevealed >= (challenge?.hints.length ?? 0),
);
const completedChallenges = $derived(
  SANDBOX_CHALLENGES.filter((item) => session.completed.includes(item.id)).length,
);
const changedCount = $derived(status.entries.length + status.unmerged.length);
const nextChallenge = $derived(
  SANDBOX_CHALLENGES.find((item) => !session.completed.includes(item.id)),
);
const showNextChallenge = $derived(
  !isMission &&
    session.challengeId !== null &&
    (session.completed.includes(session.challengeId) || evaluation?.complete === true),
);
const chips = $derived(guidedCommands.length > 0 ? guidedCommands : PRACTICE_GUIDED_COMMANDS);

// Editor -----------------------------------------------------------------
// svelte-ignore state_referenced_locally
let selectedPath = $state<string | null>(mission === undefined ? null : "index.html");
// svelte-ignore state_referenced_locally
let draft = $state(mission === undefined ? "" : (repository.workingTree.get("index.html") ?? ""));
// svelte-ignore state_referenced_locally
let commitMessage = $state(mission === undefined ? "" : SUGGESTED_COMMIT_MESSAGE);
let commitNote = $state<string | null>(null);

const draftLines = $derived(draft.split("\n"));

/**
 * VS Code-style gutter markers: working-tree lines that differ from HEAD get a
 * dot. Clicking a dot reveals the before (red) / after (green) lines at the top
 * of the editor panel - no separate diff window.
 */
interface ChangedLine {
  readonly removed: readonly string[];
  readonly added: boolean;
}

const changedLines = $derived.by(() => {
  const changed = new Map<number, ChangedLine>();
  if (selectedPath === null) {
    return changed;
  }
  const lines = diffLines(headSnapshot.get(selectedPath), draft);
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
  return { line: selectedChangeLine, removed: change.removed };
});

function toggleChange(index: number) {
  selectedChangeLine = selectedChangeLine === index ? null : index;
}

function writeDraft(lines: string[]) {
  draft = lines.join("\n");
  if (selectedPath !== null) {
    onEditFile(selectedPath, draft);
  }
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

// Guided commands ---------------------------------------------------------
let prefill = $state({ seq: 0, command: "" });

function useChip(command: string) {
  prefill = { seq: prefill.seq + 1, command };
}

// Staging and committing ---------------------------------------------------
function stage(path: string) {
  const result = onStageFile(path);
  commitNote = result.ok ? `Staged ${path}.` : (result.error ?? "Could not stage that file.");
}

function unstage(path: string) {
  const result = onUnstageFile(path);
  commitNote = result.ok ? `Unstaged ${path}.` : (result.error ?? "Could not unstage that file.");
}

function commit() {
  const result = onCommit(commitMessage);
  if (result.ok) {
    commitNote = "Committed. Verify with git status.";
  } else {
    commitNote = result.error ?? "Could not commit.";
  }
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

// Briefings and conflict explanations -------------------------------------
let briefingOpen = $state(false);
let briefingFor = $state<string | null>(null);
const briefingChallenge = $derived(
  briefingFor === null ? undefined : getSandboxChallenge(briefingFor),
);
let conflictOpen = $state(false);
// Non-reactive on purpose: remembers the merge already explained.
let announcedConflict: string | null = null;

// A conflict is a "what just happened" moment: explain it once per merge.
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

// Terminal ---------------------------------------------------------------
// The transcript lives inside SandboxTerminal; bumping the key clears it.
let terminalKey = $state(0);

function clearWorkspace() {
  terminalKey += 1;
  selectedPath = null;
  draft = "";
  commitNote = null;
}

function selectChallenge(challengeId: string) {
  onSelectChallenge(challengeId);
  clearWorkspace();
  // Complex starting states get a short briefing before the terminal.
  briefingFor = getSandboxChallenge(challengeId)?.briefing === undefined ? null : challengeId;
  briefingOpen = briefingFor !== null;
}

function showBriefing() {
  briefingFor = session.challengeId;
  briefingOpen = briefingFor !== null;
}

// Challenge list ----------------------------------------------------------
// The list is long (29 challenges), so it scrolls inside its own panel instead
// of pushing the hints and progress panels off-screen. Keep the active
// challenge visible when arriving from Headquarters.
let challengeList = $state<HTMLUListElement | null>(null);

$effect(() => {
  const activeId = session.challengeId;
  if (activeId === null || challengeList === null) {
    return;
  }
  const active = challengeList.querySelector<HTMLElement>('[aria-pressed="true"]');
  active?.scrollIntoView?.({ block: "nearest" });
});

function selectFile(path: string) {
  selectedPath = path;
  draft = repository.workingTree.get(path) ?? "";
  selectedChangeLine = null;
  onFileOpened?.(path);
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
    {#if mission !== undefined}
      <p class="mission-step">
        Mission 01 · Step {missionStepNumber} of 4 · {missionStepLabel}
      </p>
      {#if mission.complete}
        <a class="btn btn-primary small" href="#/debrief">View debrief</a>
      {/if}
    {:else}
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
    {/if}
  </div>

  <div class="grid">
    <!-- Left: challenge list, hints, progress -->
    <aside class="side" aria-label="Challenges and hints">
      <section class="panel">
        <div class="panel-head">
          <h2>Challenges</h2>
          {#if challenge?.briefing !== undefined}
            <button type="button" class="btn btn-secondary hint-btn" onclick={showBriefing}>
              Brief
            </button>
          {/if}
        </div>
        <ul class="files challenge-list" bind:this={challengeList}>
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
          {completedChallenges} of {SANDBOX_CHALLENGES.length} complete ·
          {mission !== undefined ? "career repository" : "disposable repository"}
        </p>
      </section>

      <section class="panel hints-panel" aria-label="Hints">
        <div class="chat-head">
          <h2>{mission !== undefined ? "Maya" : "Hints"}</h2>
          <button
            type="button"
            class="btn btn-secondary hint-btn"
            disabled={hintsExhausted}
            onclick={onRevealHint}
          >
            {mission !== undefined ? "Hint" : "Reveal hint"}
          </button>
        </div>
        {#if mission !== undefined}
          <p class="maya">{MISSION01_MAYA_MESSAGES[mission.step]}</p>
          {#each shownHints as hint (hint)}
            <p class="hint" role="note">
              <span class="hint-level">Hint</span>
              {hint}
            </p>
          {/each}
        {:else if challenge === undefined}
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
          <h2>{mission !== undefined ? "Mission progress" : "Challenge progress"}</h2>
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
            {#if mission !== undefined}
              <p class="complete-note" role="status">Mission complete.</p>
              <a class="btn btn-primary next-btn" href="#/debrief">View debrief</a>
            {:else}
              <p class="complete-note" role="status">Challenge complete.</p>
            {/if}
          {/if}
          {#if showNextChallenge}
            {#if nextChallenge !== undefined}
              <button
                type="button"
                class="btn btn-primary next-btn"
                onclick={() => selectChallenge(nextChallenge.id)}
              >
                Next: {nextChallenge.title}
              </button>
            {:else}
              <p class="muted fine">All challenges complete.</p>
            {/if}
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
          {#if changedLines.size > 0}
            <p class="change-note">
              <span class="change-note-dot" aria-hidden="true"></span>
              {changedLines.size} line{changedLines.size === 1 ? "" : "s"} changed since last commit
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
          <div class="editor-lines" role="group" aria-label={`Editor for ${selectedPath}`}>
            {#each draftLines as lineText, i (i)}
              {#if selectedChange?.line === i}
                {#each selectedChange.removed as removedText, r (r)}
                  <div class="line-row preview" aria-label={`Previous content of line ${i + 1}`}>
                    <span class="change-dot-placeholder" aria-hidden="true"></span>
                    <span class="line-number" aria-hidden="true"></span>
                    <span class="line-preview">{removedText}</span>
                  </div>
                {/each}
              {/if}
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
          <p class="muted fine editor-note">
            Edits save as you type. Click a yellow dot to see before and after.
          </p>
        {/if}
      </section>

      <section class="panel terminal" aria-label="Terminal">
        <div class="terminal-head">
          <h2>Terminal</h2>
          <span class="terminal-keys">↑↓ history · Tab completes · Ctrl+L clears</span>
        </div>
        <div class="chips" aria-label="Guided commands">
          {#each chips as chip (chip)}
            <button type="button" class="chip-btn" onclick={() => useChip(chip)}>
              {chip}
            </button>
          {/each}
        </div>
        <SandboxTerminal
          {onRunCommand}
          branches={[...repository.branches.keys()].sort()}
          resetKey={terminalKey}
          {prefill}
        />
      </section>
    </div>

    <!-- Right: source control, repository status and commit graph -->
    <aside class="right" aria-label="Repository state">
      <section class="panel source-control" aria-label="Source control">
        <h2>Source control</h2>

        <h3>Staged ({stagedEntries.length})</h3>
        {#if stagedEntries.length === 0}
          <p class="muted fine">Nothing staged yet.</p>
        {:else}
          <ul class="change-list">
            {#each stagedEntries as entry (entry.path)}
              <li>
                <span class="path">{entry.path}</span>
                <button
                  type="button"
                  class="btn btn-secondary small"
                  onclick={() => unstage(entry.path)}
                >
                  Unstage
                </button>
              </li>
            {/each}
          </ul>
        {/if}

        <h3>Changes ({changeEntries.length})</h3>
        {#if changeEntries.length === 0}
          <p class="muted fine">Working tree clean.</p>
        {:else}
          <ul class="change-list">
            {#each changeEntries as entry (entry.path)}
              <li>
                <span class="path">{entry.path}</span>
                <button
                  type="button"
                  class="btn btn-primary small"
                  aria-label={`Stage ${entry.path}`}
                  onclick={() => stage(entry.path)}
                >
                  Stage
                </button>
              </li>
            {/each}
          </ul>
        {/if}

        <label for="sandbox-commit-message">Commit message</label>
        <textarea
          id="sandbox-commit-message"
          rows="2"
          bind:value={commitMessage}
          placeholder="Describe your change"
        ></textarea>
        <button
          type="button"
          class="btn btn-primary commit-btn"
          disabled={stagedEntries.length === 0 || commitMessage.trim().length === 0}
          onclick={commit}
        >
          Commit
        </button>
        {#if commitNote !== null}
          <p class="muted fine" role="status">{commitNote}</p>
        {/if}
        <p class="muted fine">A commit snapshots the staged changes only.</p>
      </section>

      <section class="panel" aria-label="Repository status">
        <h2>Repository</h2>
        <p class="branch-line">
          On branch
          <strong>{status.branch ?? `detached at ${status.detachedCommitId ?? ""}`}</strong>
        </p>
        <p class="muted fine">
          {mission !== undefined ? "Mission progress is saved on this device." : "Practice resets on reload."}
        </p>
        {#if repository.merge !== null}
          <div class="merge-banner">
            <span>Merging {repository.merge.source}</span>
            <span>{repository.merge.conflicts.length} unresolved</span>
          </div>
        {/if}
        {#if repository.rebase}
          <div class="merge-banner">
            <span>Rebasing onto {repository.rebase.onto.slice(0, 7)}</span>
            <span>{repository.rebase.conflicts.length} unresolved</span>
          </div>
        {/if}
        {#if repository.cherryPick}
          <div class="merge-banner">
            <span>Cherry-picking {repository.cherryPick.commitId.slice(0, 7)}</span>
            <span>{repository.cherryPick.conflicts.length} unresolved</span>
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
        {:else if repository.merge === null}
          <p class="muted fine">Working tree clean.</p>
        {/if}
      </section>

      <section class="panel graph" aria-label="Commit graph">
        <h2>Commit graph</h2>
        <CommitGraph {repository} />
      </section>
    </aside>
  </div>

  <InfoModal
    open={briefingOpen}
    title={briefingChallenge?.title ?? "Challenge briefing"}
    paragraphs={briefingChallenge === undefined
      ? []
      : [briefingChallenge.briefing ?? briefingChallenge.goal, `Goal: ${briefingChallenge.goal}`]}
    primaryLabel="Start practicing"
    onPrimary={() => (briefingOpen = false)}
    onClose={() => (briefingOpen = false)}
  />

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
      "Or run git merge --abort to undo the merge completely.",
    ]}
    primaryLabel="Got it"
    onPrimary={() => (conflictOpen = false)}
    onClose={() => (conflictOpen = false)}
  />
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

  .mission-step {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }

  .workspace-head > .btn {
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

  /* All 29 challenges stay reachable, but the list owns its scrolling so the
     hints panel below it is never pushed off-screen. */
  .challenge-list {
    max-height: clamp(200px, 38vh, 340px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-right: 4px;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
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

  .editor-lines {
    flex: 1 1 auto;
    min-height: 200px;
    max-height: 420px;
    overflow-y: auto;
    margin: 12px 16px 0;
    padding: 6px 0;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.5;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
  }

  .line-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
  }

  .line-row.changed {
    background: color-mix(in srgb, var(--v2-amber) 8%, transparent);
  }

  .line-row.preview {
    background: color-mix(in srgb, var(--v2-mint) 18%, transparent);
    /* Inset accent: a border would shift the text out of alignment. */
    box-shadow: inset 2px 0 0 var(--v2-mint);
  }

  .line-preview {
    flex: 1;
    min-width: 0;
    padding: 1px 4px;
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.5;
    color: var(--danger);
    white-space: pre-wrap;
  }

  .change-dot,
  .change-dot-placeholder {
    width: 18px;
    flex: none;
    display: grid;
    place-items: center;
  }

  .change-dot {
    border: 0;
    background: transparent;
    color: var(--v2-amber);
    cursor: pointer;
    font-size: 10px;
    padding: 0;
  }

  .line-number {
    width: 30px;
    flex: none;
    text-align: right;
    color: var(--muted);
    font-size: 11px;
    user-select: none;
  }

  .line-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: 0;
    color: var(--text);
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.5;
    padding: 1px 4px;
  }

  .line-input:focus-visible {
    outline: 1px solid var(--focus);
    border-radius: 4px;
  }

  .editor-note {
    margin: 8px 16px 12px;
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
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }

  .chip-btn {
    font-family: var(--font-code);
    font-size: 12px;
    background: var(--v2-card-raised);
    border: 1px solid var(--border);
    border-radius: 999px;
    color: var(--text);
    padding: 3px 10px;
    cursor: pointer;
  }

  .chip-btn:hover {
    border-color: var(--v2-primary-bright);
  }

  .terminal-keys {
    font-family: var(--font-code);
    font-size: 12px;
    color: var(--muted);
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

  .source-control label {
    display: block;
    margin: 12px 0 6px;
    font-size: 13px;
    font-weight: 600;
  }

  .source-control textarea {
    width: 100%;
    box-sizing: border-box;
    background: var(--v2-editor-bg);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 10px;
    font-family: var(--font-body);
    font-size: 13px;
    resize: vertical;
  }

  .commit-btn {
    width: 100%;
    margin-top: 8px;
  }

  .fine {
    font-size: 12px;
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

    .editor-lines {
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
