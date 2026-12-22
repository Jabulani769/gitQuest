<script lang="ts">
import { router } from "svelte-spa-router";
import type { PlayerProfile } from "../game/persistence.ts";
import { avatarColorHex, getInitials } from "../ui/profileColors.ts";
import type { Theme } from "../ui/theme.ts";
import ThemeToggle from "./ThemeToggle.svelte";

interface Props {
  profile: PlayerProfile;
  /** Optional controlled theme, used by the Settings screen to sync its toggles. */
  theme?: Theme | undefined;
  onThemeChange?: ((theme: Theme) => void) | undefined;
}

let { profile, theme, onThemeChange }: Props = $props();

// The in-game area (HQ, briefing, sandbox, debrief) is one workspace now that
// the sandbox hosts both practice and Mission 01; "Profile" only highlights on
// the profile route (v2 designs).
const route = $derived(router.location);
const sandboxActive = $derived(
  route === "/sandbox" || route === "/briefing" || route === "/debrief" || route === "/hq",
);
const profileActive = $derived(route === "/profile");
const settingsActive = $derived(route === "/settings");
</script>

<header class="topnav">
  <a class="brand" href="#/hq" aria-label="Northstar Labs headquarters">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="m12 2 2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2Z" />
    </svg>
    Northstar Labs
  </a>
  <nav aria-label="Primary">
    <a href="#/sandbox" class={sandboxActive ? "active" : undefined} aria-current={sandboxActive ? "page" : undefined}>
      Sandbox
    </a>
    <a href="#/profile" class={profileActive ? "active" : undefined} aria-current={profileActive ? "page" : undefined}>
      Profile
    </a>
    <a href="#/settings" class={settingsActive ? "active" : undefined} aria-current={settingsActive ? "page" : undefined}>
      Settings
    </a>
  </nav>
  <div class="meta">
    <span class="player">
      <span class="avatar" style="background: {avatarColorHex(profile.color)}" aria-hidden="true">
        {getInitials(profile.name)}
      </span>
      <span class="player-name">{profile.name}</span>
    </span>
    <ThemeToggle {theme} {onThemeChange} />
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

  nav a {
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

    nav a {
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

    .avatar {
      width: 26px;
      height: 26px;
      font-size: 11px;
    }
  }
</style>
