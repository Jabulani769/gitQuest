<script lang="ts">
import { applyPreferences, patchPreferences, readPreferences } from "../ui/preferences.ts";
import type { Theme } from "../ui/theme.ts";

interface Props {
  /** Controlled theme; when provided, the parent owns persistence. */
  theme?: Theme | undefined;
  onThemeChange?: ((theme: Theme) => void) | undefined;
}

let { theme: controlledTheme, onThemeChange }: Props = $props();

// Stored choice wins on load; default dark (no prefers-color-scheme yet).
let localPreferences = $state(readPreferences());
const theme = $derived(controlledTheme ?? localPreferences.theme);
const isLight = $derived(theme === "light");

function toggleTheme() {
  const next: Theme = isLight ? "dark" : "light";
  if (onThemeChange) {
    onThemeChange(next);
    return;
  }
  localPreferences = patchPreferences({ theme: next });
  applyPreferences(localPreferences);
}
</script>

<button
  type="button"
  class="theme-toggle"
  aria-label={isLight ? "Switch to dark theme" : "Switch to light theme"}
  aria-pressed={isLight}
  title={isLight ? "Switch to dark theme" : "Switch to light theme"}
  onclick={toggleTheme}
>
  {#if isLight}
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M20.35 14.48A8.5 8.5 0 0 1 9.52 3.65a8.5 8.5 0 1 0 10.83 10.83Z"
      />
    </svg>
  {:else}
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-15 .9 2.1h-1.8L12 2Zm0 20-.9-2.1h1.8L12 22ZM2 12l2.1-.9v1.8L2 12Zm20 0-2.1.9v-1.8L22 12ZM4.9 4.9l1.8.8-1 1.5-1.5-1 .7-1.3Zm14.2 14.2-1.8-.8 1-1.5 1.5 1-.7 1.3ZM19.1 4.9l.7 1.3-1.5 1-1-1.5 1.8-.8ZM4.9 19.1l-.7-1.3 1.5-1 1 1.5-1.8.8Z"
      />
    </svg>
  {/if}
</button>

<style>
  .theme-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
  }

  .theme-toggle:hover {
    color: var(--text);
    border-color: var(--border-strong);
  }

  @media (max-width: 900px) {
    .theme-toggle {
      width: 34px;
      height: 34px;
    }
  }
</style>
