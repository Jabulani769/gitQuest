<script lang="ts">
import TopNav from "../../components/TopNav.svelte";
import { MISSION_FILE, TARGET_HEADING } from "../../game/mission01.ts";
import type { PlayerProfile } from "../../game/persistence.ts";
import { avatarColorHex } from "../profileColors.ts";

interface Props {
  profile: PlayerProfile;
  missionComplete: boolean;
  missionInProgress?: boolean;
  /** Opens Mission 01 in the sandbox (the workspace now lives there). */
  onStart?: () => void;
}

let { profile, missionComplete, missionInProgress = false, onStart }: Props = $props();

const statusLabel = $derived(
  missionComplete ? "Completed" : missionInProgress ? "In progress" : "Not started",
);
const statusClass = $derived(
  missionComplete ? "chip-complete" : missionInProgress ? "chip-progress" : "chip-idle",
);
const ctaLabel = $derived(
  missionComplete ? "Open sandbox" : missionInProgress ? "Continue mission" : "Start mission",
);
</script>

<TopNav {profile} />

<main class="briefing-page">
  <div class="columns">
    <!-- Left rail: mission identity and Maya's message -->
    <aside class="rail left" aria-label="Mission summary and Maya">
      <section class="panel identity" aria-label="Mission summary">
        <p class="panel-label">Mission 01 · First commit</p>
        <div class="identity-head">
          <h2>First commit</h2>
          <span class="chip {statusClass}">{statusLabel}</span>
        </div>

        <div class="meta-chips">
          <span>~10 min</span>
          <span>Beginner</span>
          <span>+50 XP</span>
        </div>

        <dl class="facts">
          <div>
            <dt class="panel-label">Files involved</dt>
            <dd><span class="file-chip">{MISSION_FILE}</span></dd>
          </div>
        </dl>
      </section>

      <section class="panel maya-card" aria-label="From Maya">
        <div class="maya-head">
          <span class="avatar" style="background: {avatarColorHex('teal')}" aria-hidden="true">M</span>
          <div>
            <p class="maya-name">Maya</p>
            <p class="muted maya-role">Frontend lead</p>
          </div>
        </div>
        <p class="maya-message">Change the homepage heading to the text I gave you.</p>
        <p class="muted maya-note">
          Pulse is already a Git repository. Your commit comes next.
        </p>
      </section>
    </aside>

    <!-- Main column: the briefing itself -->
    <div class="main">
      <header class="welcome">
        <p class="eyebrow">Mission briefing</p>
        <h1>Update the homepage heading</h1>
      </header>

      <section class="panel goal" aria-label="Goal">
        <p class="eyebrow goal-label">Goal</p>
        <p class="goal-text">Set the homepage heading to</p>
        <p class="target-code">
          <span class="tag">&lt;h1&gt;</span>{TARGET_HEADING}<span class="tag">&lt;/h1&gt;</span>
        </p>
      </section>

      <section class="panel criteria" aria-label="Success criteria">
        <h2 class="section-title">Success looks like</h2>
        <ul class="criteria-list">
          <li>Heading changed in <code>{MISSION_FILE}</code></li>
          <li>Change staged</li>
          <li>Commit created</li>
          <li><code>git status</code> clean</li>
        </ul>
      </section>

      <div class="actions">
        <a class="btn btn-primary cta" href="#/sandbox" onclick={() => onStart?.()}>
          {ctaLabel}
          <span aria-hidden="true">→</span>
        </a>
        <a class="btn btn-secondary" href="#/hq">Back to HQ</a>
      </div>
    </div>

    <!-- Right rail: practice context -->
    <aside class="rail right" aria-label="Skills and project">
      <section class="panel" aria-label="Skills to practice">
        <h2 class="panel-label">Skills to practice</h2>
        <div class="skill-chips">
          <span class="skill learning">git commit · learning</span>
          <span class="skill locked">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M12 2a4 4 0 0 0-4 4v3H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm-2 7V6a2 2 0 1 1 4 0v3h-4Z"
              />
            </svg>
            branch
          </span>
          <span class="skill locked">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M12 2a4 4 0 0 0-4 4v3H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm-2 7V6a2 2 0 1 1 4 0v3h-4Z"
              />
            </svg>
            merge
          </span>
        </div>
      </section>

      <section class="panel project" aria-label="Your project">
        <h2 class="panel-label">Your project</h2>
        <h3 class="project-name">Pulse</h3>
        <p class="muted project-desc">Your first project.</p>
        <ul class="mini-tree">
          <li><span class="file-dot dot-html"></span>index.html</li>
          <li><span class="file-dot dot-css"></span>style.css</li>
          <li><span class="file-dot dot-js"></span>app.js</li>
          <li><span class="file-dot dot-md"></span>README.md</li>
        </ul>
        <a class="btn btn-secondary open-project" href="#/sandbox" onclick={() => onStart?.()}>
          Open project
        </a>
      </section>
    </aside>
  </div>
</main>

<style>
  .briefing-page {
    padding: 24px 36px 40px;
    min-height: calc(100dvh - 62px);
    display: flex;
  }

  .columns {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr) 330px;
    gap: 20px;
    align-items: stretch;
    max-width: 1500px;
    margin: 0 auto;
    flex: 1;
  }

  .rail {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  .main {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .actions {
    margin-top: 20px;
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--v2-shadow);
  }

  .panel-label,
  .eyebrow {
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    margin: 0;
  }

  h1,
  h2 {
    font-family: var(--font-heading);
  }

  /* --- Left rail -------------------------------------------------------- */
  .identity-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 10px;
  }

  .identity-head h2 {
    font-size: 22px;
    margin: 0;
  }

  .chip {
    border-radius: 999px;
    padding: 2px 9px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.4;
    white-space: nowrap;
  }

  .chip-progress {
    background: var(--v2-amber);
    color: var(--v2-amber-text);
  }

  .chip-complete {
    background: var(--v2-mint);
    color: #06281f;
  }

  .chip-idle {
    background: var(--v2-card-raised);
    color: var(--muted);
    border: 1px solid var(--border);
  }

  .meta-chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 14px;
  }

  .meta-chips span {
    background: var(--v2-card-raised);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 12px;
    font-weight: 600;
  }

  .facts {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 18px 0 0;
    padding-top: 14px;
    border-top: 1px solid var(--border);
  }

  .facts div {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .facts dd {
    margin: 0;
    font-size: 14px;
  }

  .file-chip {
    font-family: var(--font-code);
    font-size: 12px;
    background: var(--v2-card-raised);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 3px 10px;
  }

  .maya-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .avatar {
    width: 36px;
    height: 36px;
    flex: none;
    border-radius: 999px;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 13px;
  }

  .maya-name {
    font-weight: 700;
    font-size: 15px;
    margin: 0;
    line-height: 1.2;
  }

  .maya-role {
    margin: 0;
    font-size: 13px;
  }

  .maya-message {
    margin: 12px 0 0;
    font-size: 14px;
    line-height: 1.5;
  }

  .maya-note {
    margin: 10px 0 0;
    font-size: 13px;
    line-height: 1.45;
  }

  /* --- Main column ------------------------------------------------------ */
  .welcome {
    padding: 2px 4px 18px;
  }

  .welcome h1 {
    font-size: 34px;
    line-height: 1.15;
    letter-spacing: -0.01em;
    margin: 8px 0 6px;
  }

  .goal {
    background: var(--info-bg);
    border-color: var(--info-bg);
    color: var(--info-text);
  }

  .goal-label {
    color: inherit;
    opacity: 0.75;
  }

  .goal-text {
    margin: 8px 0 0;
    font-size: 16px;
    font-weight: 600;
    line-height: 1.4;
  }

  .target-code {
    margin: 8px 0 0;
    font-family: var(--font-code);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 14px;
    overflow-x: auto;
    white-space: nowrap;
  }

  .target-code .tag {
    opacity: 0.6;
  }

  .criteria {
    margin-top: 20px;
  }

  .section-title {
    font-size: 20px;
    margin: 0 0 14px;
  }

  .criteria-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .criteria-list li {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-size: 15px;
  }

  .criteria-list li::before {
    content: "";
    width: 14px;
    height: 14px;
    flex: none;
    border: 2px solid var(--border-strong);
    border-radius: 4px;
    transform: translateY(1px);
  }

  code {
    font-family: var(--font-code);
    font-size: 13px;
  }

  .actions {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
  }

  .cta {
    padding: 12px 20px;
  }

  /* --- Right rail ------------------------------------------------------- */
  .skill-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }

  .skill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    border-radius: 999px;
    padding: 4px 12px;
    background: var(--v2-card-raised);
    border: 1px solid var(--border);
  }

  .skill.learning {
    background: var(--v2-amber);
    border-color: transparent;
    color: var(--v2-amber-text);
  }

  .skill.locked {
    color: var(--muted);
  }

  .project-name {
    font-size: 22px;
    margin: 10px 0 4px;
  }

  .project-desc {
    font-size: 14px;
    margin: 0 0 12px;
  }

  .mini-tree {
    list-style: none;
    margin: 0;
    padding: 8px;
    background: var(--v2-editor-bg);
    border: 1px solid var(--border);
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .mini-tree li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-code);
    font-size: 12px;
    padding: 3px 6px;
    border-radius: 6px;
  }

  .mini-tree li:first-child {
    background: var(--v2-card-raised);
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

  .open-project {
    width: 100%;
    margin-top: 14px;
    border-color: var(--v2-primary-bright);
  }

  /* --- Responsive ------------------------------------------------------- */
  @media (max-width: 1200px) {
    .columns {
      grid-template-columns: 280px minmax(0, 1fr);
    }

    .rail.right {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 820px) {
    .briefing-page {
      padding: 16px;
      display: block;
      min-height: 0;
    }

    .columns {
      grid-template-columns: minmax(0, 1fr);
    }

    .maya-card,
    .project {
      flex: none;
    }

    .actions {
      margin-top: 20px;
      padding-top: 0;
    }

    .main {
      order: -1;
    }

    .rail.right {
      grid-template-columns: minmax(0, 1fr);
    }

    .welcome h1 {
      font-size: 28px;
    }

    .goal-text {
      font-size: 17px;
    }
  }
</style>
