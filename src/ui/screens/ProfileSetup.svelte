<script lang="ts">
import ThemeToggle from "../../components/ThemeToggle.svelte";
import TopLevelNav from "../../components/TopNav.svelte";
import {
  BADGE_ICONS,
  type CareerBadge,
  getCareerBadges,
  getCareerStats,
  getRecentActivity,
} from "../../game/career.ts";
import { evaluateMission01, type Mission01Evidence } from "../../game/mission01.ts";
import type { PlayerProfile } from "../../game/persistence.ts";
import type { RepositoryState } from "../../git/types.ts";
import { AVATAR_COLORS, avatarColorHex, getInitials } from "../profileColors.ts";

interface Props {
  initialProfile: PlayerProfile | null;
  onSubmit: (profile: PlayerProfile) => void;
  repository: RepositoryState;
  evidence: Mission01Evidence;
  /** Sandbox mission ids completed so far (career path progress). */
  sandboxCompleted?: readonly string[];
}

let { initialProfile, onSubmit, repository, evidence, sandboxCompleted = [] }: Props = $props();

// Editable local state intentionally seeded once from the initial profile.
// svelte-ignore state_referenced_locally
let name = $state(initialProfile?.name ?? "");
// svelte-ignore state_referenced_locally
let color = $state(initialProfile?.color ?? "indigo");

// In-place save feedback for the returning-player view: the page stays put
// and confirms what was stored until the player edits something again.
let saved = $state(false);

const trimmed = $derived(name.trim());
const error = $derived(
  trimmed.length === 0
    ? null
    : trimmed.length < 2
      ? "Name needs at least 2 characters."
      : trimmed.length > 30
        ? "Name needs at most 30 characters."
        : null,
);
const valid = $derived(trimmed.length >= 2 && trimmed.length <= 30);
// A returning player (initialProfile set) is editing, not starting out:
// different heading/CTA and a way back (TopNav + explicit link below).
const returning = $derived(initialProfile !== null);

const evaluation = $derived(evaluateMission01(repository, evidence));
const stats = $derived(getCareerStats(repository, evidence, sandboxCompleted));
const badges = $derived(getCareerBadges(repository, evidence, sandboxCompleted));
const activity = $derived(getRecentActivity(repository, evidence, sandboxCompleted));
const missionsPercent = $derived(Math.round((stats.missionsCompleted / stats.missionsTotal) * 100));
const joined = $derived(
  evaluation.complete
    ? "Mission 01 complete"
    : evaluation.checks.some((check) => check.passed)
      ? "Mission 01 in progress"
      : "Mission 01 available",
);
const xpPercent = $derived(
  Math.min(100, Math.round((stats.xpIntoLevel / stats.xpForNextLevel) * 100)),
);
const xpRemaining = $derived(stats.xpForNextLevel - stats.xpIntoLevel);
const latestCommitId = $derived(
  [...repository.commits.values()].at(-1)?.id.slice(0, 7) ?? "m010000",
);

function submit(event: SubmitEvent) {
  event.preventDefault();
  if (!valid) {
    return;
  }
  onSubmit({ name: trimmed, color });
  saved = true;
}

function chooseColor(id: string) {
  color = id;
  saved = false;
}

// Badge status label for the profile tiles.
function badgeStatusLabel(badge: CareerBadge): string {
  return badge.status === "earned"
    ? "Earned"
    : badge.status === "in-progress"
      ? "In progress"
      : "Locked";
}
</script>

{#if returning && initialProfile}
  <div class="profile-shell">
    <TopLevelNav profile={initialProfile} />
    <main class="profile-page">
      <div class="columns">
        <!-- Left: identity summary -->
        <aside class="panel summary" aria-label="Profile summary">
          <div class="banner" aria-hidden="true">
            <svg viewBox="0 0 320 150" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
              <path
                d="M24 46 L88 24 L150 72 L214 40 L288 84"
                stroke="rgb(255 255 255 / 0.35)"
                fill="none"
                stroke-width="1.5"
              />
              <circle cx="24" cy="46" r="3" fill="rgb(255 255 255 / 0.55)" />
              <circle cx="88" cy="24" r="3" fill="rgb(255 255 255 / 0.55)" />
              <circle cx="150" cy="72" r="3" fill="rgb(255 255 255 / 0.55)" />
              <circle cx="214" cy="40" r="3" fill="rgb(255 255 255 / 0.55)" />
              <circle cx="288" cy="84" r="3" fill="rgb(255 255 255 / 0.55)" />
              <path
                d="M244 22 l5 15 15 5 -15 5 -5 15 -5 -15 -15 -5 15 -5 Z"
                fill="var(--v2-amber)"
              />
            </svg>
            <span class="joined-pill">Joined today</span>
            <div class="avatar-wrap">
              <span class="avatar huge" style="background: {avatarColorHex(color)}" aria-hidden="true">
                {getInitials(trimmed || "A")}
              </span>
              <span class="level-badge">Lv {stats.level}</span>
            </div>
          </div>

          <div class="summary-body">
            <h2 class="player-name">{trimmed || "You"}</h2>
            <p class="muted role-line">Intern Developer · {joined}</p>

            <div class="xp-row">
              <span class="level">{stats.xpIntoLevel} / {stats.xpForNextLevel} XP</span>
              <span class="muted xp-numbers">{xpRemaining} XP to Level {stats.level + 1}</span>
            </div>
            <div
              class="xp-bar"
              role="progressbar"
              aria-label="XP progress"
              aria-valuemin={0}
              aria-valuemax={stats.xpForNextLevel}
              aria-valuenow={stats.xpIntoLevel}
            >
              <span style="width: {xpPercent}%"></span>
            </div>

            <div class="missions-row">
              <span class="muted">Career path</span>
              <span class="muted">{stats.missionsCompleted} of {stats.missionsTotal} missions</span>
            </div>
            <div
              class="missions-bar"
              role="progressbar"
              aria-label="Mission path progress"
              aria-valuemin={0}
              aria-valuemax={stats.missionsTotal}
              aria-valuenow={stats.missionsCompleted}
            >
              <span style="width: {missionsPercent}%"></span>
            </div>
            <div class="stat-grid">
              <div class="stat">
                <strong>{stats.dayStreak}</strong>
                <span class="muted">day streak</span>
              </div>
              <div class="stat">
                <strong>{stats.commits}</strong>
                <span class="muted">commit{stats.commits === 1 ? "" : "s"}</span>
              </div>
              <div class="stat">
                <strong>{stats.badgesEarned}/{stats.badgesTotal}</strong>
                <span class="muted">badges</span>
              </div>
            </div>

            <h3 class="section-label">Git skills</h3>
            <ul class="skills">
              <li>
                <div class="skill-row">
                  <span>Commit</span><span class="muted">{stats.commitSkill}%</span>
                </div>
                <div class="skill-bar">
                  <span style="width: {stats.commitSkill}%"></span>
                </div>
              </li>
              <li>
                <div class="skill-row">
                  <span>Branch</span><span class="muted">{stats.branchSkill}%</span>
                </div>
                <div class="skill-bar">
                  <span style="width: {stats.branchSkill}%"></span>
                </div>
              </li>
              <li>
                <div class="skill-row">
                  <span>Merge</span><span class="muted">{stats.mergeSkill}%</span>
                </div>
                <div class="skill-bar">
                  <span style="width: {stats.mergeSkill}%"></span>
                </div>
              </li>
            </ul>

            <div class="maya-tip">
              <span class="avatar small" style="background: {avatarColorHex('teal')}" aria-hidden="true">
                M
              </span>
              <p>
                <strong>Maya</strong>
                Nice to meet you, {trimmed || "there"}! Ready for your first commit?
              </p>
            </div>
          </div>
        </aside>

        <!-- Centre: editable profile -->
        <section class="panel profile-form" aria-label="Edit profile">
          <p class="brand-line" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
              <path
                fill="currentColor"
                d="m12 2 2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2Z"
              />
            </svg>
            Northstar Labs
          </p>
          <h1>Your profile</h1>
          <p class="muted intro">
            Update your display name or avatar. Your game progress stays as it is.
          </p>

          <form onsubmit={submit} novalidate>
            <label for="display-name">Display name</label>
            <input
              id="display-name"
              type="text"
              autocomplete="off"
              placeholder="Ada"
              bind:value={name}
              oninput={() => (saved = false)}
              aria-describedby="name-hint name-error"
              aria-invalid={error !== null}
            />
            <div class="field-meta">
              <p id="name-hint" class="muted hint">2–30 characters. No account or email needed.</p>
              <span class="muted counter">{trimmed.length} / 30</span>
            </div>
            {#if error}
              <p id="name-error" class="error" role="alert">{error}</p>
            {/if}

            <fieldset>
              <legend>Avatar color</legend>
              <div class="swatches">
                {#each AVATAR_COLORS as option (option.id)}
                  <button
                    type="button"
                    class={["swatch", color === option.id && "selected"]}
                    style="background: {option.hex}"
                    aria-label={option.label}
                    aria-pressed={color === option.id}
                    onclick={() => chooseColor(option.id)}
                  ></button>
                {/each}
              </div>
            </fieldset>

            <p class="section-label">Where your name appears</p>
            <div class="name-preview" aria-label="Name preview">
              <div class="preview-row">
                <span class="muted">Top bar</span>
                <span class="preview-player">
                  <span
                    class="avatar small"
                    style="background: {avatarColorHex(color)}"
                    aria-hidden="true"
                  >
                    {getInitials(trimmed || "A")}
                  </span>
                  {trimmed || "You"}
                </span>
              </div>
              <div class="preview-row">
                <span class="muted">Commit graph</span>
                <span class="preview-commit">
                  {latestCommitId} · by <span class="author">{trimmed || "You"}</span>
                </span>
              </div>
            </div>

            {#if saved}
              <div class="save-status" role="status">
                <span class="save-check" aria-hidden="true">✓</span>
                <span class="save-copy">
                  <strong>Profile saved</strong>
                  <span class="muted">Playing as {trimmed}. Your teammates see the new avatar.</span>
                </span>
                <span
                  class="avatar small"
                  style="background: {avatarColorHex(color)}"
                  aria-hidden="true"
                >
                  {getInitials(trimmed)}
                </span>
              </div>
            {/if}

            <div class="actions">
              <button type="submit" class="btn btn-primary cta" disabled={!valid}>
                Save and continue
              </button>
              <a class="btn btn-secondary" href="#/hq">Back to Headquarters</a>
            </div>
            <p class="muted fine">Saved on this device. Press Enter to submit.</p>
          </form>
        </section>

        <!-- Right: badges and activity -->
        <aside class="rail right" aria-label="Badges and recent activity">
          <section class="panel" aria-label="Badges">
            <div class="badge-head">
              <h2>Badges</h2>
              <span class="muted">{stats.badgesEarned} of {stats.badgesTotal}</span>
            </div>
            <ul class="badge-grid">
              {#each badges as badge (badge.id)}
                <li class={["badge-tile", badge.status]}>
                  <span class="badge-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                      <path
                        d={BADGE_ICONS[badge.id]}
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  </span>
                  <span class="badge-label">{badge.label}</span>
                  <span class="badge-status">{badgeStatusLabel(badge)}</span>
                </li>
              {/each}
            </ul>
          </section>

          <section class="panel" aria-label="Recent activity">
            <h2 class="activity-title">Recent activity</h2>
            <ol class="activity-list">
              {#each activity as item (item.id)}
                <li class="tone-{item.tone}">
                  <span class="activity-dot" aria-hidden="true"></span>
                  <span class="activity-copy">
                    <span class="activity-name">{item.title}</span>
                    <span class="muted activity-detail">{item.detail}</span>
                  </span>
                </li>
              {/each}
            </ol>
          </section>
        </aside>
      </div>
    </main>
  </div>
{:else}
  <div class="page-shell">
    <div class="theme-corner">
      <ThemeToggle />
    </div>
    <div class="page-center">
      <main class="card setup">
        <p class="setup-brand" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
            <path
              fill="currentColor"
              d="m12 2 2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2Z"
            />
          </svg>
          Northstar Labs
        </p>
        <h1>Welcome to your first day</h1>
        <p class="muted intro">You're joining Northstar Labs as an Intern Developer.</p>

        <form onsubmit={submit} novalidate>
          <label for="display-name">Display name</label>
          <input
            id="display-name"
            type="text"
            autocomplete="off"
            placeholder="Ada"
            bind:value={name}
            aria-describedby="name-hint name-error"
            aria-invalid={error !== null}
          />
          <p id="name-hint" class="muted hint">2–30 characters. No account or email needed.</p>
          <p class="muted hint">Your progress is visible to the team lead.</p>
          {#if error}
            <p id="name-error" class="error" role="alert">{error}</p>
          {/if}

          <fieldset>
            <legend>Avatar</legend>
            <div class="swatches">
              <span
                class="avatar-preview"
                style="background: {avatarColorHex(color)}"
                aria-hidden="true"
              >
                {getInitials(trimmed || "A")}
              </span>
              {#each AVATAR_COLORS as option (option.id)}
                <button
                  type="button"
                  class={["swatch", color === option.id && "selected"]}
                  style="background: {option.hex}"
                  aria-label={option.label}
                  aria-pressed={color === option.id}
                  onclick={() => (color = option.id)}
                ></button>
              {/each}
            </div>
          </fieldset>

          <button type="submit" class="btn btn-primary cta" disabled={!valid}>
            Start your first day
          </button>
          <p class="muted fine">Saved on this device. Press Enter to submit.</p>
        </form>
      </main>
    </div>
  </div>
{/if}

<style>
  /* --- First-run setup card (unchanged S1 layout) ----------------------- */
  /* The theme toggle sits in the screen corner (TopNav is not rendered yet). */
  .theme-corner {
    position: fixed;
    top: 16px;
    right: 16px;
    z-index: 10;
  }

  .setup {
    width: 100%;
    max-width: 560px;
    padding: var(--space-6);
  }

  .setup-brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 700;
    margin: 0 0 var(--space-4);
  }

  .setup-brand svg {
    color: var(--primary);
  }

  h1 {
    font-family: var(--font-heading);
    font-size: 34px;
    line-height: 1.15;
    margin: 0 0 var(--space-2);
  }

  .intro {
    margin: 0;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-5);
  }

  label,
  legend {
    font-weight: 600;
  }

  input {
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--muted);
    background: var(--bg);
    color: var(--text);
  }

  input[aria-invalid="true"] {
    border-color: var(--danger);
  }

  .hint,
  .fine {
    margin: 0;
    font-size: 13px;
  }

  .error {
    margin: 0;
    color: var(--danger);
    font-size: 14px;
    font-weight: 600;
  }

  fieldset {
    border: 0;
    margin: var(--space-3) 0;
    padding: 0;
  }

  .swatches {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin-top: var(--space-2);
  }

  .avatar-preview {
    width: 48px;
    height: 48px;
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 18px;
  }

  .swatch {
    width: 32px;
    height: 32px;
    border-radius: 999px;
    border: 2px solid var(--surface);
    cursor: pointer;
  }

  .swatch.selected {
    border-color: var(--text);
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--text);
  }

  .cta {
    margin-top: var(--space-4);
    width: 100%;
    padding: 12px 18px;
  }

  .fine {
    text-align: center;
  }

  /* --- v2 profile (returning player) ----------------------------------- */
  .profile-page {
    padding: 24px 36px 40px;
  }

  .columns {
    display: grid;
    grid-template-columns: 350px minmax(0, 1fr) 340px;
    gap: 22px;
    align-items: stretch;
    max-width: 1500px;
    margin: 0 auto;
  }

  /* The design lets the badges/activity rail end with its content while the
     summary and form columns share the same height. */
  .rail.right {
    align-self: start;
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--v2-shadow);
    min-width: 0;
  }

  .rail {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  .avatar {
    flex: none;
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
  }

  .avatar.small {
    width: 28px;
    height: 28px;
    font-size: 11px;
  }

  .avatar.huge {
    width: 96px;
    height: 96px;
    font-size: 30px;
    border: 6px solid var(--surface);
  }

  /* Summary card */
  .summary {
    padding: 0;
    overflow: hidden;
  }

  .banner {
    position: relative;
    height: 150px;
    background:
      radial-gradient(circle at 78% 18%, rgb(94 234 212 / 0.14), transparent 42%),
      linear-gradient(135deg, #12837a 0%, var(--v2-teal) 60%, #0b5c55 100%);
  }

  .joined-pill {
    position: absolute;
    right: 14px;
    bottom: 12px;
    background: rgb(0 0 0 / 0.35);
    border: 1px solid rgb(255 255 255 / 0.18);
    color: #ffffff;
    border-radius: 999px;
    padding: 3px 12px;
    font-size: 12px;
    font-weight: 600;
  }

  .avatar-wrap {
    position: absolute;
    left: 20px;
    bottom: -48px;
    display: inline-flex;
  }

  .level-badge {
    position: absolute;
    right: -6px;
    bottom: 4px;
    background: var(--v2-amber);
    color: var(--v2-amber-text);
    border-radius: 999px;
    padding: 1px 8px;
    font-size: 11px;
    font-weight: 700;
  }

  .summary-body {
    padding: 56px 20px 20px;
  }

  .player-name {
    font-family: var(--font-heading);
    font-size: 30px;
    line-height: 1.1;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .role-line {
    margin: 4px 0 0;
    font-size: 14px;
  }

  .xp-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    margin-top: 18px;
  }

  .level {
    font-weight: 700;
    font-size: 15px;
  }

  .xp-numbers {
    font-size: 13px;
  }

  .xp-bar {
    height: 6px;
    border-radius: 999px;
    background: var(--info-bg);
    overflow: hidden;
    margin-top: 8px;
  }

  .xp-bar span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, var(--v2-mint), var(--v2-primary-bright));
  }

  .missions-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    margin-top: 14px;
    font-size: 13px;
  }

  .missions-bar {
    height: 6px;
    border-radius: 999px;
    background: var(--info-bg);
    overflow: hidden;
    margin-top: 6px;
  }

  .missions-bar span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, var(--v2-teal), var(--v2-mint));
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 16px;
  }

  .stat {
    background: var(--v2-card-raised);
    border-radius: 10px;
    padding: 10px 6px;
    text-align: center;
  }

  .stat strong {
    display: block;
    font-family: var(--font-heading);
    font-size: 18px;
    line-height: 1.2;
  }

  .stat span {
    font-size: 12px;
    line-height: 1.3;
  }

  .section-label {
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 22px 0 10px;
  }

  .skills {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .skill-row {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    font-weight: 600;
  }

  .skill-bar {
    height: 5px;
    border-radius: 999px;
    background: var(--info-bg);
    overflow: hidden;
    margin-top: 6px;
  }

  .skill-bar span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--v2-mint);
  }

  .maya-tip {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    background: var(--v2-card-raised);
    border-radius: 12px;
    padding: 12px;
    margin-top: 24px;
  }

  .maya-tip p {
    margin: 0;
    font-size: 13px;
    line-height: 1.45;
    color: var(--muted);
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .maya-tip strong {
    display: block;
    color: var(--text);
    font-size: 14px;
    margin-bottom: 2px;
  }

  /* Profile form */
  .profile-form {
    display: flex;
    flex-direction: column;
    min-height: 640px;
  }

  .brand-line {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-heading);
    font-size: 15px;
    font-weight: 700;
    margin: 0 0 14px;
  }

  .brand-line svg {
    color: var(--accent-secondary);
  }

  .profile-form h1 {
    margin: 0 0 6px;
  }

  .profile-form .intro {
    margin: 0 0 6px;
    font-size: 15px;
  }

  .profile-form form {
    display: flex;
    flex-direction: column;
    flex: 1;
    margin-top: 14px;
    gap: 0;
  }

  .profile-form input {
    margin-top: 8px;
    padding: 11px 12px;
    border-radius: 10px;
    border: 1px solid var(--border-strong);
    background: var(--v2-editor-bg);
    color: var(--text);
  }

  .field-meta {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: baseline;
  }

  .counter {
    font-size: 13px;
    white-space: nowrap;
  }

  .profile-form fieldset {
    margin: 16px 0 0;
  }

  .profile-form .swatches {
    gap: 14px;
    margin-top: 10px;
  }

  .profile-form .swatch {
    width: 42px;
    height: 42px;
    border: 0;
  }

  .profile-form .swatch.selected {
    border: 0;
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--text);
  }

  .name-preview {
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0 14px;
  }

  .preview-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
    font-size: 14px;
  }

  .preview-row + .preview-row {
    border-top: 1px solid var(--border);
  }

  .preview-player {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: var(--v2-card-raised);
    border-radius: 999px;
    padding: 3px 12px 3px 3px;
    font-weight: 600;
    font-size: 14px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .preview-commit {
    font-family: var(--font-code);
    font-size: 13px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .preview-commit .author {
    color: var(--v2-mint);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .save-status {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 20px;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--v2-mint);
    background: color-mix(in srgb, var(--v2-mint) 12%, transparent);
    font-size: 13px;
  }

  .save-check {
    width: 22px;
    height: 22px;
    flex: none;
    border-radius: 999px;
    display: grid;
    place-items: center;
    background: var(--v2-mint);
    color: var(--bg);
    font-weight: 700;
  }

  .save-copy {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .save-copy strong {
    font-size: 14px;
  }

  .save-status .avatar.small {
    margin-left: auto;
  }

  .actions {
    display: flex;
    gap: 12px;
    margin-top: auto;
    padding-top: 24px;
    flex-wrap: wrap;
  }

  .actions .cta {
    flex: 1;
    margin: 0;
    padding: 12px 18px;
  }

  .profile-form .fine {
    text-align: left;
    margin-top: 10px;
  }

  /* Right rail */
  .badge-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 14px;
  }

  .badge-head h2,
  .activity-title {
    font-family: var(--font-heading);
    font-size: 20px;
    margin: 0;
  }

  .badge-head span {
    font-size: 13px;
  }

  .badge-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .badge-tile {
    background: var(--v2-card-raised);
    border-radius: 12px;
    padding: 12px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
    min-height: 108px;
  }

  .badge-icon {
    width: 40px;
    height: 40px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    background: var(--surface);
    color: var(--muted);
  }

  .badge-tile.earned .badge-icon {
    background: var(--v2-teal);
    color: #ffffff;
  }

  .badge-tile.in-progress .badge-icon {
    background: var(--warning-bg);
    color: var(--v2-amber);
    border: 1px solid var(--v2-amber);
  }

  .badge-label {
    font-size: 12px;
    font-weight: 700;
    line-height: 1.25;
  }

  .badge-status {
    font-size: 11px;
    color: var(--muted);
  }

  .badge-tile.earned .badge-status {
    color: var(--v2-mint);
  }

  .badge-tile.in-progress .badge-status {
    color: var(--v2-amber);
  }

  .activity-title {
    margin-bottom: 14px;
  }

  .activity-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }

  .activity-list li {
    display: flex;
    gap: 12px;
    position: relative;
    padding: 0 0 18px 2px;
  }

  .activity-list li:last-child {
    padding-bottom: 0;
  }

  .activity-list li:not(:last-child)::before {
    content: "";
    position: absolute;
    left: 7px;
    top: 16px;
    bottom: 2px;
    width: 2px;
    background: var(--border);
  }

  .activity-dot {
    width: 10px;
    height: 10px;
    flex: none;
    margin-top: 4px;
    border-radius: 999px;
    background: var(--muted);
    position: relative;
    z-index: 1;
  }

  .tone-amber .activity-dot {
    background: var(--v2-amber);
  }

  .tone-teal .activity-dot {
    background: var(--v2-teal);
  }

  .tone-purple .activity-dot {
    background: var(--v2-primary-soft);
  }

  .tone-mint .activity-dot {
    background: var(--v2-mint);
  }

  .activity-copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .activity-name {
    font-size: 14px;
    font-weight: 700;
    line-height: 1.3;
  }

  .activity-detail {
    font-size: 13px;
    line-height: 1.35;
  }

  /* --- Responsive ------------------------------------------------------- */
  @media (max-width: 1200px) {
    .columns {
      grid-template-columns: 320px minmax(0, 1fr);
    }

    .rail.right {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 860px) {
    .profile-page {
      padding: 16px;
    }

    .columns {
      grid-template-columns: minmax(0, 1fr);
    }

    .rail.right {
      grid-template-columns: minmax(0, 1fr);
    }

    .profile-form {
      min-height: 0;
    }

    .badge-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .setup {
      padding: var(--space-5);
    }

    h1 {
      font-size: 28px;
    }

    .player-name {
      font-size: 26px;
    }
  }
</style>
