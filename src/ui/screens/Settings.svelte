<script lang="ts">
import ThemeToggle from "../../components/ThemeToggle.svelte";
import TopNav from "../../components/TopNav.svelte";
import type { PlayerProfile } from "../../game/persistence.ts";
import {
  applyPreferences,
  type Preferences,
  patchPreferences,
  type ReducedMotion,
  readPreferences,
  type TextSize,
} from "../preferences.ts";
import { avatarColorHex, getInitials } from "../profileColors.ts";

interface Props {
  profile: PlayerProfile;
}

let { profile }: Props = $props();

let preferences = $state<Preferences>(readPreferences());

const MOTION_OPTIONS: readonly { value: ReducedMotion; label: string }[] = [
  { value: "system", label: "System" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];
const TEXT_SIZE_OPTIONS: readonly { value: TextSize; label: string }[] = [
  { value: "comfortable", label: "Comfortable" },
  { value: "large", label: "Large" },
];
const KEYBINDS: readonly { keys: string; action: string }[] = [
  { keys: "↑ ↓", action: "Command history" },
  { keys: "Tab", action: "Complete command" },
  { keys: "Ctrl+L", action: "Clear terminal" },
  { keys: "Ctrl+C", action: "Cancel line" },
];

/** Apply a preference immediately and persist it with the others. */
function update(patch: Partial<Preferences>) {
  preferences = patchPreferences(patch);
  applyPreferences(preferences);
}
</script>

<TopNav {profile} theme={preferences.theme} onThemeChange={(theme) => update({ theme })} />

<main class="settings-page">
  <header class="page-head">
    <div>
      <p class="eyebrow">Preferences</p>
      <h1>Settings</h1>
    </div>
    <p class="muted save-note">Saved on this device.</p>
  </header>

  <div class="settings-grid">
    <section class="panel" aria-labelledby="appearance-heading">
      <h2 id="appearance-heading">Appearance</h2>
      <div class="row">
        <div class="row-copy">
          <span class="row-label">Theme</span>
          <span class="muted row-hint">Dark or light.</span>
        </div>
        <div class="row-control">
          <span class="value">{preferences.theme === "light" ? "Light" : "Dark"}</span>
          <ThemeToggle
            theme={preferences.theme}
            onThemeChange={(theme) => update({ theme })}
          />
        </div>
      </div>
    </section>

    <section class="panel span-2" aria-labelledby="accessibility-heading">
      <h2 id="accessibility-heading">Accessibility</h2>

      <div class="row">
        <div class="row-copy">
          <span class="row-label">Reduced motion</span>
          <span class="muted row-hint">Pause animations.</span>
        </div>
        <div class="segmented" role="group" aria-label="Reduced motion">
          {#each MOTION_OPTIONS as option (option.value)}
            <button
              type="button"
              class={preferences.reducedMotion === option.value ? "active" : undefined}
              aria-pressed={preferences.reducedMotion === option.value}
              onclick={() => update({ reducedMotion: option.value })}
            >
              {option.label}
            </button>
          {/each}
        </div>
      </div>

      <div class="row">
        <div class="row-copy">
          <span class="row-label">Text size</span>
          <span class="muted row-hint">Scale the base text.</span>
        </div>
        <div class="segmented" role="group" aria-label="Text size">
          {#each TEXT_SIZE_OPTIONS as option (option.value)}
            <button
              type="button"
              class={preferences.textSize === option.value ? "active" : undefined}
              aria-pressed={preferences.textSize === option.value}
              onclick={() => update({ textSize: option.value })}
            >
              {option.label}
            </button>
          {/each}
        </div>
      </div>

      <div class="row">
        <div class="row-copy">
          <span class="row-label">High contrast</span>
          <span class="muted row-hint">Stronger borders and focus.</span>
        </div>
        <div class="row-control">
          <span class="value">{preferences.highContrast ? "On" : "Off"}</span>
          <label class="switch">
            <input
              type="checkbox"
              role="switch"
              aria-label="High contrast"
              checked={preferences.highContrast}
              onchange={(event) => update({ highContrast: event.currentTarget.checked })}
            />
            <span class="track" aria-hidden="true"><span class="thumb"></span></span>
          </label>
        </div>
      </div>
    </section>

    <section class="panel" aria-labelledby="profile-heading">
      <h2 id="profile-heading">Profile</h2>
      <div class="profile-row">
        <span class="avatar" style="background: {avatarColorHex(profile.color)}" aria-hidden="true">
          {getInitials(profile.name)}
        </span>
        <div class="profile-copy">
          <span class="row-label">{profile.name}</span>
          <span class="muted row-hint">Avatar colour: {profile.color}</span>
        </div>
        <a class="btn btn-secondary small" href="#/profile">Edit profile</a>
      </div>
    </section>

    <section class="panel" aria-labelledby="sound-heading">
      <h2 id="sound-heading">Sound</h2>
      <div class="row disabled" aria-disabled="true">
        <div class="row-copy">
          <span class="row-label">Sound effects</span>
          <span class="muted row-hint">No audio yet.</span>
        </div>
        <span class="chip chip-neutral">Coming soon</span>
      </div>
    </section>

    <section class="panel keybinds" aria-labelledby="keybinds-heading">
      <h2 id="keybinds-heading">Keybinds</h2>
      <dl class="keybind-list">
        {#each KEYBINDS as bind (bind.keys)}
          <div class="keybind">
            <dt><kbd>{bind.keys}</kbd></dt>
            <dd class="muted">{bind.action}</dd>
          </div>
        {/each}
      </dl>
    </section>
  </div>
</main>

<style>
  .settings-page {
    padding: 24px 36px 40px;
    max-width: 1100px;
    margin: 0 auto;
  }

  .page-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 20px;
  }

  .page-head h1 {
    margin: 2px 0 0;
    font-family: var(--font-heading);
    font-size: 34px;
    line-height: 1.1;
  }

  .save-note {
    margin: 0 0 4px;
    font-size: 13px;
  }

  .settings-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
    align-items: start;
  }

  .span-2 {
    grid-column: 1 / -1;
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--v2-shadow);
    min-width: 0;
  }

  .panel h2 {
    margin: 0 0 4px;
    font-family: var(--font-heading);
    font-size: 19px;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding: 12px 0;
  }

  .row + .row {
    border-top: 1px solid var(--border);
  }

  .row.disabled {
    padding-bottom: 0;
  }

  .row.disabled .row-label {
    color: var(--disabled-text);
  }

  .row-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .row-label {
    font-weight: 600;
  }

  .row-hint {
    font-size: 13px;
  }

  .row-control {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .value {
    min-width: 38px;
    text-align: right;
    font-size: 13px;
    font-weight: 600;
    color: var(--muted);
  }

  .segmented {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--v2-card-raised);
  }

  .segmented button {
    border: 0;
    border-radius: 999px;
    padding: 6px 12px;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  .segmented button:hover {
    color: var(--text);
  }

  .segmented button.active {
    background: var(--primary);
    color: var(--primary-text);
  }

  .switch {
    position: relative;
    display: inline-flex;
  }

  .switch input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .track {
    display: inline-flex;
    align-items: center;
    width: 44px;
    height: 24px;
    padding: 2px;
    border: 1px solid var(--border-strong);
    border-radius: 999px;
    background: var(--v2-card-raised);
    transition: background 120ms ease, border-color 120ms ease;
    cursor: pointer;
  }

  .thumb {
    width: 16px;
    height: 16px;
    border-radius: 999px;
    background: var(--muted);
    transition: transform 120ms ease, background 120ms ease;
  }

  .switch input:checked + .track {
    background: var(--primary);
    border-color: var(--primary);
  }

  .switch input:checked + .track .thumb {
    transform: translateX(20px);
    background: #ffffff;
  }

  .switch input:focus-visible + .track {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .profile-row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding-top: 8px;
  }

  .avatar {
    width: 44px;
    height: 44px;
    flex: none;
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 15px;
  }

  .profile-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .btn.small {
    padding: 7px 12px;
    font-size: 13px;
  }

  .keybind-list {
    margin: 8px 0 0;
  }

  .keybind {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 0;
  }

  .keybind + .keybind {
    border-top: 1px solid var(--border);
  }

  .keybind dt,
  .keybind dd {
    margin: 0;
  }

  .keybind dd {
    font-size: 13px;
  }

  kbd {
    font-family: var(--font-code);
    font-size: 12px;
    white-space: nowrap;
    padding: 2px 8px;
    border: 1px solid var(--border-strong);
    border-bottom-width: 2px;
    border-radius: 6px;
    background: var(--v2-editor-bg);
  }

  @media (max-width: 900px) {
    .settings-page {
      padding: 16px;
    }

    .settings-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .span-2 {
      grid-column: auto;
    }

    .page-head h1 {
      font-size: 28px;
    }
  }
</style>
