<script lang="ts">
import { router } from "svelte-spa-router";
import type { PlayerProfile } from "../game/persistence.ts";
import { avatarColorHex, getInitials } from "../ui/profileColors.ts";
import { applyTheme, resolveInitialTheme, storeTheme, type Theme } from "../ui/theme.ts";

interface Props {
  profile: PlayerProfile;
}

let { profile }: Props = $props();

// Stored choice wins on load; default dark (no prefers-color-scheme yet).
let theme = $state<Theme>(resolveInitialTheme());
const isLight = $derived(theme === "light");

function toggleTheme() {
  theme = isLight ? "dark" : "light";
  applyTheme(theme);
  storeTheme(theme);
}

// "Workspace" is the whole in-game area (HQ, briefing, workspace, debrief);
// "Profile" only highlights on the profile route (v2 designs).
const route = $derived(router.location);
const workspaceActive = $derived(
  route === "" ||
    route === "/" ||
    route === "/hq" ||
    route === "/workspace" ||
    route === "/briefing" ||
    route === "/debrief",
);
const sandboxActive = $derived(route === "/sandbox");
const profileActive = $derived(route === "/profile");
</script>

<header class="topnav">
  <a class="brand" href="#/hq" aria-label="Northstar Labs headquarters">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="m12 2 2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2Z" />
    </svg>
    Northstar Labs
  </a>
  <nav aria-label="Primary">
    <a href="#/workspace" class={workspaceActive ? "active" : undefined} aria-current={workspaceActive ? "page" : undefined}>
      Workspace
    </a>
    <a href="#/sandbox" class={sandboxActive ? "active" : undefined} aria-current={sandboxActive ? "page" : undefined}>
      Sandbox
    </a>
    <a href="#/profile" class={profileActive ? "active" : undefined} aria-current={profileActive ? "page" : undefined}>
      Profile
    </a>
    <span class="nav-disabled" aria-disabled="true" title="Settings arrive in a later phase">
      Settings
    </span>
  </nav>
  <div class="meta">
    <span class="player">
      <span class="avatar" style="background: {avatarColorHex(profile.color)}" aria-hidden="true">
        {getInitials(profile.name)}
      </span>
      <span class="player-name">{profile.name}</span>
    </span>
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
  </div>
</header>

<style>
  .topnav {
    position: sticky;
    top: 0;
    z-index: 40;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: var(--space-4);
    min-height: 62px;
    padding: 10px 28px;
    background: var(--v2-nav-bg);
    border-bottom: 1px solid var(--border);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: var(--text);
    text-decoration: none;
    white-space: nowrap;
    justify-self: start;
  }

  nav {
    display: flex;
    align-items: center;
    gap: 30px;
  }

  nav a,
  .nav-disabled {
    font-size: 15px;
    font-weight: 500;
    white-space: nowrap;
    text-decoration: none;
  }

  nav a {
    position: relative;
    color: var(--muted);
  }

  nav a:hover {
    color: var(--text);
  }

  nav a.active {
    color: var(--text);
  }

  nav a.active::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: -14px;
    height: 2px;
    border-radius: 2px;
    background: var(--text);
  }

  .nav-disabled {
    color: var(--disabled-text);
    cursor: not-allowed;
  }

  .meta {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    justify-self: end;
    min-width: 0;
  }

  .player {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 4px 14px 4px 4px;
    border-radius: 999px;
    background: var(--v2-card-raised);
    font-weight: 600;
    font-size: 15px;
  }

  .player-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 160px;
  }

  .avatar {
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
  }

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
    .topnav {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas:
        "brand meta"
        "nav nav";
      gap: 8px 12px;
      padding: 10px 16px;
    }

    .brand {
      grid-area: brand;
      font-size: 16px;
    }

    nav {
      grid-area: nav;
      gap: 18px;
      flex-wrap: wrap;
    }

    nav a,
    .nav-disabled {
      font-size: 13px;
    }

    nav a.active::after {
      bottom: -6px;
    }

    .meta {
      grid-area: meta;
    }

    .player {
      font-size: 13px;
      padding-right: 10px;
    }

    .player-name {
      max-width: 110px;
    }

    .theme-toggle {
      width: 34px;
      height: 34px;
    }

    .avatar {
      width: 26px;
      height: 26px;
      font-size: 11px;
    }
  }
</style>
