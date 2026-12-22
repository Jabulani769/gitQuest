<script lang="ts">
interface Props {
  onRunCommand: (command: string, viaChip: boolean) => { ok: boolean; output: string };
  /** Branch names offered by Tab completion for branch commands. */
  branches?: readonly string[];
  /** Increment to clear the transcript (sandbox reset / challenge switch). */
  resetKey?: number;
  /** A command to place in the prompt, e.g. from a guided chip. */
  prefill?: { readonly seq: number; readonly command: string };
}

let { onRunCommand, branches = [], resetKey = 0, prefill }: Props = $props();

const SUBCOMMANDS = [
  "status",
  "add",
  "commit",
  "diff",
  "log",
  "branch",
  "switch",
  "checkout",
  "merge",
  "rebase",
  "stash",
  "cherry-pick",
  "restore",
  "reset",
  "revert",
  "reflog",
  "remote",
  "fetch",
  "push",
  "pull",
  "show",
  "blame",
];
const BRANCH_COMMANDS = ["switch", "checkout", "merge", "branch", "rebase"];

type LineKind = "input" | "output" | "error" | "add" | "del" | "hunk" | "meta" | "warn" | "hint";

interface TerminalLine {
  text: string;
  kind: LineKind;
}

let lines = $state<TerminalLine[]>([]);
let input = $state("");
let history = $state<string[]>([]);
let historyIndex = $state<number | null>(null);
let draft = $state("");
let inputField = $state<HTMLInputElement | null>(null);
let terminalBox = $state<HTMLDivElement | null>(null);
// True while the prompt holds an unedited guided command.
let fromPrefill = $state(false);

// A reset (or challenge switch) starts a fresh transcript.
$effect(() => {
  void resetKey;
  lines = [];
  input = "";
  historyIndex = null;
});

// Guided chips put their command in the prompt, ready to edit or run.
$effect(() => {
  if (prefill !== undefined && prefill.seq > 0) {
    input = prefill.command;
    fromPrefill = true;
    inputField?.focus();
  }
});

// Keep the prompt in view as output arrives, like a real terminal.
$effect(() => {
  void lines.length;
  if (terminalBox !== null) {
    terminalBox.scrollTop = terminalBox.scrollHeight;
  }
});

// Clicking anywhere in the terminal focuses the prompt (real terminal
// behaviour). Attached as a DOM listener rather than a template handler so the
// static container does not need an interactive ARIA role.
$effect(() => {
  const box = terminalBox;
  if (box === null) {
    return;
  }
  const focusPrompt = () => inputField?.focus();
  box.addEventListener("click", focusPrompt);
  return () => box.removeEventListener("click", focusPrompt);
});

function focusInput() {
  inputField?.focus();
}

/** Colour git output by line shape, the way a terminal's git does. */
function classify(text: string): LineKind {
  if (
    text.startsWith("diff --git") ||
    text.startsWith("--- ") ||
    text.startsWith("+++ ") ||
    text.startsWith("index ") ||
    text.startsWith("commit ") ||
    text.startsWith("Author:") ||
    text.startsWith("Date:")
  ) {
    return "meta";
  }
  if (text.startsWith("@@")) {
    return "hunk";
  }
  if (text.startsWith("+")) {
    return "add";
  }
  if (text.startsWith("-")) {
    return "del";
  }
  if (text.startsWith("CONFLICT") || text.startsWith("Automatic merge failed")) {
    return "warn";
  }
  return "output";
}

function submit(event: SubmitEvent) {
  event.preventDefault();
  const command = input.trim();
  if (command.length === 0) {
    return;
  }
  history = [...history, command];
  historyIndex = null;
  draft = "";

  if (command === "clear") {
    lines = [];
    input = "";
    focusInput();
    return;
  }

  const result = onRunCommand(command, fromPrefill);
  fromPrefill = false;
  const output: TerminalLine[] =
    result.output === ""
      ? []
      : result.output
          .split("\n")
          .map((text) => ({ text, kind: result.ok ? classify(text) : "error" }));
  lines = [...lines, { text: `$ ${command}`, kind: "input" }, ...output];
  input = "";
  focusInput();
}

function recall(direction: -1 | 1) {
  if (history.length === 0) {
    return;
  }
  if (historyIndex === null) {
    if (direction === 1) {
      return;
    }
    draft = input;
    historyIndex = history.length - 1;
  } else if (direction === -1) {
    historyIndex = Math.max(0, historyIndex - 1);
  } else if (historyIndex >= history.length - 1) {
    historyIndex = null;
    input = draft;
    return;
  } else {
    historyIndex += 1;
  }
  input = history[historyIndex] ?? "";
}

/** Complete the current command; returns true when Tab was consumed. */
function complete(): boolean {
  const parts = input.split(/\s+/);
  if (parts[0] !== "git") {
    return false;
  }
  if (parts.length === 2) {
    const prefix = parts[1] ?? "";
    const matches = SUBCOMMANDS.filter((command) => command.startsWith(prefix));
    if (matches.length === 1) {
      input = `git ${matches[0]} `;
      return true;
    }
    if (matches.length > 1) {
      lines = [...lines, { text: matches.join(" "), kind: "output" }];
      return true;
    }
    return false;
  }
  if (parts.length === 3 && BRANCH_COMMANDS.includes(parts[1] ?? "")) {
    const prefix = parts[2] ?? "";
    const matches = branches.filter((branch) => branch.startsWith(prefix));
    if (matches.length === 1) {
      input = `git ${parts[1]} ${matches[0]}`;
      return true;
    }
    if (matches.length > 1) {
      lines = [...lines, { text: matches.join(" "), kind: "output" }];
      return true;
    }
  }
  return false;
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowUp") {
    event.preventDefault();
    recall(-1);
    return;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    recall(1);
    return;
  }
  if (event.key === "Tab") {
    // Only consume Tab when it actually completes something; otherwise let
    // keyboard users move focus past the terminal.
    if (complete()) {
      event.preventDefault();
    }
    return;
  }
  if (event.ctrlKey && (event.key === "l" || event.key === "L")) {
    event.preventDefault();
    lines = [];
    return;
  }
  if (event.ctrlKey && (event.key === "c" || event.key === "C")) {
    event.preventDefault();
    lines = [...lines, { text: `$ ${input}^C`, kind: "input" }];
    input = "";
    historyIndex = null;
  }
}
</script>

<div class="terminal-box" bind:this={terminalBox}>
  <div class="terminal-output" role="log" aria-live="polite" aria-label="Terminal output">
    {#if lines.length === 0}
      <p class="term-line term-hint">Type a git command and press Enter. Try git status.</p>
    {/if}
    {#each lines as line, i (i)}
      <p class="term-line term-{line.kind}">{line.text}</p>
    {/each}
  </div>
  <form class="prompt-line" onsubmit={submit}>
    <span class="prompt-sign" aria-hidden="true">$</span>
    <label class="sr-only" for="sandbox-terminal-input">Terminal command</label>
    <input
      id="sandbox-terminal-input"
      type="text"
      autocomplete="off"
      spellcheck="false"
      bind:value={input}
      bind:this={inputField}
      onkeydown={handleKeydown}
    />
  </form>
</div>

<style>
  .terminal-box {
    flex: 1;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    font-family: var(--font-code);
    font-size: 13px;
    line-height: 1.5;
    display: flex;
    flex-direction: column;
    min-height: 220px;
    max-height: 340px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--border-strong) transparent;
    cursor: text;
  }

  .terminal-output {
    flex: none;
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

  .term-add {
    color: var(--v2-mint);
  }

  .term-del {
    color: var(--danger);
  }

  .term-hunk {
    color: var(--v2-primary-bright);
  }

  .term-meta {
    color: var(--muted);
    font-weight: 600;
  }

  .term-warn {
    color: var(--v2-amber);
  }

  .term-hint {
    color: var(--muted);
    font-style: italic;
  }

  .prompt-line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
    border-radius: 4px;
  }

  .prompt-sign {
    color: var(--v2-mint);
    font-weight: 700;
  }

  .prompt-line input {
    flex: 1;
    font-family: var(--font-code);
    font-size: 13px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    caret-color: var(--v2-mint);
  }

  .prompt-line input:focus-visible {
    outline: none;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
