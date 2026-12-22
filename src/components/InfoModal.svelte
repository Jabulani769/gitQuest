<script lang="ts">
interface Props {
  open: boolean;
  title: string;
  paragraphs?: readonly string[];
  /** Monospace lines, e.g. conflict markers. */
  codeLines?: readonly string[];
  notes?: readonly string[];
  primaryLabel?: string;
  onPrimary?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  onClose: () => void;
}

let {
  open,
  title,
  paragraphs = [],
  codeLines = [],
  notes = [],
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  onClose,
}: Props = $props();

let dialog = $state<HTMLDivElement | null>(null);

$effect(() => {
  if (open) {
    dialog?.focus();
  }
});

function handleKeydown(event: KeyboardEvent) {
  if (open && event.key === "Escape") {
    event.preventDefault();
    onClose();
  }
}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <div class="backdrop">
    <div
      class="modal"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabindex="-1"
      bind:this={dialog}
    >
      <header class="modal-head">
        <h2>{title}</h2>
        <button type="button" class="close" aria-label="Close" onclick={onClose}>×</button>
      </header>
      <div class="modal-body">
        {#each paragraphs as paragraph (paragraph)}
          <p>{paragraph}</p>
        {/each}
        {#if codeLines.length > 0}
          <pre>{codeLines.join("\n")}</pre>
        {/if}
        {#if notes.length > 0}
          <ul class="notes">
            {#each notes as note (note)}
              <li>{note}</li>
            {/each}
          </ul>
        {/if}
      </div>
      {#if primaryLabel !== undefined || secondaryLabel !== undefined}
        <footer class="modal-foot">
          {#if secondaryLabel !== undefined}
            <button type="button" class="btn btn-secondary" onclick={onSecondary}>
              {secondaryLabel}
            </button>
          {/if}
          {#if primaryLabel !== undefined}
            <button type="button" class="btn btn-primary" onclick={onPrimary}>
              {primaryLabel}
            </button>
          {/if}
        </footer>
      {/if}
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 24px;
    background: color-mix(in srgb, var(--bg) 78%, transparent);
  }

  .modal {
    width: 100%;
    max-width: 560px;
    max-height: calc(100dvh - 48px);
    overflow-y: auto;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    box-shadow: var(--v2-shadow);
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .modal:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .modal-head h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: 21px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }

  .close {
    flex: none;
    background: transparent;
    border: 0;
    color: var(--muted);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 6px;
  }

  .close:hover {
    color: var(--text);
    background: var(--v2-card-raised);
  }

  .modal-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: 14px;
    line-height: 1.5;
  }

  .modal-body p {
    margin: 0;
    color: var(--muted);
  }

  pre {
    margin: 0;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
    font-family: var(--font-code);
    font-size: 12px;
    overflow-x: auto;
  }

  .notes {
    margin: 0;
    padding-left: 18px;
    color: var(--muted);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .modal-foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
  }
</style>
