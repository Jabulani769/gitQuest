<script lang="ts">
import TopNav from "../../components/TopNav.svelte";
import type { CareerStats } from "../../game/career.ts";
import type { Mission01Step } from "../../game/mission01.ts";
import {
  countUnlockedMissions,
  getMissionStatus,
  MISSION_PATH,
  type MissionStatus,
} from "../../game/missions.ts";
import type { PlayerProfile } from "../../game/persistence.ts";
import { avatarColorHex, getInitials } from "../profileColors.ts";

interface Props {
  profile: PlayerProfile;
  missionComplete: boolean;
  missionInProgress: boolean;
  missionStep: Mission01Step;
  stats: CareerStats;
  /** Opens a sandbox challenge for missions that are not playable yet. */
  onPractice?: (challengeId: string) => void;
}

let { profile, missionComplete, missionInProgress, missionStep, stats, onPractice }: Props =
  $props();

const STEP_LABELS: Readonly<Record<Exclude<Mission01Step, "done">, string>> = {
  edit: "Edit",
  stage: "Stage",
  commit: "Commit",
  verify: "Verify",
};
const STEP_ORDER: readonly Exclude<Mission01Step, "done">[] = ["edit", "stage", "commit", "verify"];
const stepNumber = $derived(
  missionComplete || missionStep === "done" ? 4 : STEP_ORDER.indexOf(missionStep) + 1,
);
const stepLabel = $derived(
  missionComplete || missionStep === "done" ? "Done" : STEP_LABELS[missionStep],
);

const missionActionLabel = $derived(
  missionComplete ? "Review mission" : missionInProgress ? "Continue mission" : "Start mission",
);
const missionStatus = $derived(
  missionComplete ? "Completed" : missionInProgress ? "In progress" : "Not started",
);
const missionStatusClass = $derived(
  missionComplete ? "chip-complete" : missionInProgress ? "chip-progress" : "chip-idle",
);
const stepLine = $derived(
  missionComplete
    ? "Mission complete. Open the debrief to see what you demonstrated."
    : missionInProgress
      ? `Step ${stepNumber} of 4 · ${stepLabel}. You're partway through, and progress is saved on this device.`
      : "Step 1 of 4 · Edit. Your first real change in Pulse.",
);

const firstName = $derived(profile.name.trim().split(/\s+/)[0] ?? profile.name);
const xpPercent = $derived(
  Math.min(100, Math.round((stats.xpIntoLevel / stats.xpForNextLevel) * 100)),
);

interface PathMission {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly detail: string;
  readonly status: MissionStatus;
  readonly practice?: string | undefined;
}

const missionPath = $derived<readonly PathMission[]>(
  MISSION_PATH.map((mission) => {
    const status = getMissionStatus(mission.id, missionComplete);
    return {
      id: mission.id,
      number: mission.number,
      title: mission.title,
      detail: status === "complete" ? "Simulator · complete" : mission.detail,
      status,
      practice: mission.practice,
    };
  }),
);

const unlockedCount = $derived(countUnlockedMissions(missionComplete));

interface Teammate {
  readonly name: string;
  readonly role: string;
  readonly color: string;
  readonly status: string;
  readonly tone: "online" | "busy" | "offline";
}

const teammates: readonly Teammate[] = [
  { name: "Maya", role: "Frontend lead", color: "teal", status: "Online", tone: "online" },
  { name: "Kofi", role: "Backend", color: "purple", status: "In a meeting", tone: "busy" },
  { name: "Ada", role: "Design", color: "orange", status: "Offline", tone: "offline" },
];
</script>

<TopNav {profile} />

<main class="hq">
  <div class="columns">
    <!-- Left rail: player card, then inbox -->
    <aside class="rail left" aria-label="Player and inbox">
      <section class="card player-card" aria-label="Your profile summary">
        <div class="player-head">
          <span class="avatar big" style="background: {avatarColorHex(profile.color)}" aria-hidden="true">
            {getInitials(profile.name)}
          </span>
          <div class="player-info">
            <h2>{profile.name}</h2>
            <p class="role muted">Intern Developer</p>
          </div>
        </div>

        <div class="xp-row">
          <span class="level">Level {stats.level}</span>
          <span class="muted xp-numbers">{stats.xpIntoLevel} / {stats.xpForNextLevel} XP</span>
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
      </section>

      <section class="card inbox" aria-label="Inbox">
        <div class="inbox-head">
          <h2>Inbox</h2>
          <span class="unread-badge" aria-label="1 unread message">1</span>
        </div>

        <article class="message unread">
          <span class="avatar small" style="background: {avatarColorHex('teal')}" aria-hidden="true">
            M
          </span>
          <div class="message-copy">
            <p class="from">Maya <span class="muted">· Frontend lead</span></p>
            <p class="muted preview">Hey {firstName}! Got a quick one for you on the homepage…</p>
          </div>
        </article>

        <article class="message locked">
          <span class="avatar small" style="background: {avatarColorHex('slate')}" aria-hidden="true">
            D
          </span>
          <div class="message-copy">
            <p class="from">Dev <span class="muted">· Tech lead</span></p>
            <p class="muted lock-note">
              <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
                <path
                  fill="currentColor"
                  d="M12 2a4 4 0 0 0-4 4v3H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm-2 7V6a2 2 0 1 1 4 0v3h-4Z"
                />
              </svg>
              Unlocks after Mission 01
            </p>
          </div>
        </article>
      </section>
    </aside>

    <!-- Main column: welcome, current mission, mission path -->
    <div class="main">
      <header class="welcome">
        <p class="eyebrow">Headquarters</p>
        <h1>Welcome to Northstar, {firstName}.</h1>
        <p class="muted sub">
          Maya has your first task ready. Everything else is open whenever you are.
        </p>
      </header>

      <section class="mission-hero" aria-label="Mission 01, current mission">
        <div class="hero-content">
        <div class="hero-top">
          <p class="hero-eyebrow">Mission 01 · First Commit</p>
          <span class="chip {missionStatusClass}">{missionStatus}</span>
        </div>
        <h2 class="hero-title">Update the homepage heading</h2>
        <div class="hero-chips">
          <span>~10 min</span>
          <span>Beginner</span>
          <span>+50 XP</span>
        </div>
        <div class="hero-progress" aria-hidden="true">
          {#each [1, 2, 3, 4] as segment (segment)}
            <span class={segment <= stepNumber ? "filled" : ""}></span>
          {/each}
        </div>
        <p class="hero-step">{stepLine}</p>
        <a class="hero-cta" href="#/briefing">
          {missionActionLabel}
          <span aria-hidden="true">→</span>
        </a>
        </div>

        <div class="hero-graph" aria-hidden="true">
          <svg viewBox="0 0 200 180" width="200" height="180" focusable="false">
            <path d="M50 24 V136" stroke="var(--v2-graph-node)" stroke-width="3" fill="none" />
            <path
              d="M50 82 C50 120 88 124 114 132"
              stroke="var(--v2-graph-node)"
              stroke-width="3"
              fill="none"
              opacity="0.65"
            />
            <circle cx="50" cy="24" r="9" fill="var(--v2-graph-node)" />
            <circle cx="50" cy="82" r="9" fill="var(--v2-graph-node)" />
            <circle cx="50" cy="136" r="9" fill="var(--v2-graph-node)" />
            <circle
              cx="114"
              cy="132"
              r="8"
              fill={missionComplete ? "var(--v2-graph-node)" : "var(--v2-graph-next)"}
            />
            <text x="70" y="30" fill="var(--v2-on-primary)" font-size="14">init</text>
            <text x="70" y="88" fill="var(--v2-on-primary)" font-size="14">heading</text>
            <text x="70" y="142" fill="var(--v2-on-primary-muted)" font-size="13">yours</text>
            <text x="96" y="154" fill="var(--v2-on-primary-muted)" font-size="13">
              {missionComplete ? "done" : "next"}
            </text>
          </svg>
        </div>
      </section>

      <section class="mission-path" aria-label="Mission path">
        <div class="path-head">
          <h2>Mission path</h2>
          <span class="muted">{unlockedCount} of 4 unlocked</span>
        </div>
        <div class="path-grid">
          {#each missionPath as mission (mission.id)}
            {#if mission.practice !== undefined}
              <a
                class={["path-card", mission.status, "practice"]}
                href="#/sandbox"
                onclick={() => onPractice?.(mission.practice ?? "")}
              >
                <span class="num" aria-hidden="true">{mission.number}</span>
                <p class="path-title">{mission.title}</p>
                <p class="path-detail">{mission.detail}</p>
                <p class="path-detail practice-detail">Practice in sandbox →</p>
              </a>
            {:else if mission.status === "active" || mission.status === "complete"}
              <a class={["path-card", mission.status]} href="#/briefing">
                <span class="num" aria-hidden="true">
                  {mission.status === "complete" ? "✓" : mission.number}
                </span>
                <p class="path-title">{mission.title}</p>
                <p class="path-detail">{mission.detail}</p>
              </a>
            {:else}
              <div class={["path-card", mission.status]}>
                <span class="num">{mission.number}</span>
                <p class="path-title">{mission.title}</p>
                <p class="path-detail">
                  {#if mission.status === "next"}
                    <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
                      <path fill="currentColor" d="M12 4l8 8-8 8v-6H4v-4h8V4Z" />
                    </svg>
                  {:else}
                    <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
                      <path
                        fill="currentColor"
                        d="M12 2a4 4 0 0 0-4 4v3H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm-2 7V6a2 2 0 1 1 4 0v3h-4Z"
                      />
                    </svg>
                  {/if}
                  {mission.detail}
                </p>
              </div>
            {/if}
          {/each}
        </div>
      </section>
    </div>

    <!-- Right rail: team, project, skills -->
    <aside class="rail right" aria-label="Team, project and skills">
      <section class="card team" aria-label="Team online">
        <h2 class="panel-label">Team online</h2>
        <ul class="team-list">
          {#each teammates as mate (mate.name)}
            <li>
              <span class="avatar small" style="background: {avatarColorHex(mate.color)}" aria-hidden="true">
                {mate.name.charAt(0)}
              </span>
              <span class="mate-copy">
                <span class="mate-name">{mate.name}</span>
                <span class="muted mate-role">{mate.role}</span>
              </span>
              <span class="status {mate.tone}">
                <span class="status-dot" aria-hidden="true"></span>
                {mate.status}
              </span>
            </li>
          {/each}
        </ul>
      </section>

      <section class="card project" aria-label="Your project">
        <h2 class="panel-label">Your project</h2>
        <h3 class="project-name">Pulse</h3>
        <p class="muted project-desc">Team status dashboard. Your first project.</p>
        <div class="file-chips">
          <span>index.html</span>
          <span>style.css</span>
          <span>app.js</span>
        </div>
        <a class="btn btn-secondary open-project" href="#/workspace">Open project</a>
      </section>

      <section class="card skills" aria-label="Skills to unlock">
        <h2 class="panel-label">Skills to unlock</h2>
        <div class="skill-chips">
          <span class="skill learning">
            git commit · {missionComplete ? "mastered" : "learning"}
          </span>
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
          <span class="skill locked">
            <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M12 2a4 4 0 0 0-4 4v3H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm-2 7V6a2 2 0 1 1 4 0v3h-4Z"
              />
            </svg>
            rebase
          </span>
        </div>
      </section>
    </aside>
  </div>
</main>

<style>
  .hq {
    padding: 24px 36px 40px;
  }

  .columns {
    display: grid;
    grid-template-columns: 300px minmax(0, 1fr) 330px;
    gap: 20px;
    align-items: stretch;
    max-width: 1500px;
    margin: 0 auto;
  }

  .rail {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  .inbox,
  .skills {
    flex: 1;
  }

  /* Desktop: lock the page to the viewport and let each of the three
     sections scroll on its own (the design's full-height rhythm). */
  @media (min-width: 1201px) {
    .hq {
      height: calc(100dvh - 62px);
      display: flex;
      overflow: hidden;
      padding-bottom: 0;
    }

    .columns {
      flex: 1;
      min-height: 0;
      width: 100%;
    }

    .rail,
    .main {
      min-height: 0;
      overflow-y: auto;
      padding-bottom: 24px;
      scrollbar-width: thin;
      scrollbar-color: var(--border-strong) transparent;
    }
  }

  .card {
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--v2-shadow);
  }

  /* --- Left rail ------------------------------------------------------- */
  .player-head {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .player-info {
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

  .avatar.big {
    width: 56px;
    height: 56px;
    font-size: 18px;
  }

  .avatar.small {
    width: 36px;
    height: 36px;
    font-size: 13px;
  }

  h2 {
    font-family: var(--font-heading);
    margin: 0;
  }

  .player-card h2 {
    font-size: 22px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .role {
    font-size: 14px;
    line-height: 1.3;
    margin: 2px 0 0;
  }

  .xp-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    margin-top: 20px;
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

  .inbox-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .inbox h2 {
    font-size: 20px;
  }

  .unread-badge {
    background: #ef4444;
    color: #ffffff;
    border-radius: 999px;
    min-width: 22px;
    height: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    padding: 0 6px;
  }

  .message {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px;
    margin-top: 12px;
  }

  .message.unread {
    border-color: var(--v2-primary-bright);
  }

  .message.locked {
    border-style: dashed;
  }

  .message-copy {
    min-width: 0;
  }

  .from {
    font-weight: 700;
    font-size: 14px;
    line-height: 1.3;
    margin: 0;
  }

  .from .muted {
    font-weight: 500;
  }

  .preview {
    margin: 2px 0 0;
    font-size: 13px;
    line-height: 1.4;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .lock-note {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 4px 0 0;
    font-size: 13px;
  }

  /* --- Main column ------------------------------------------------------ */
  .main {
    min-width: 0;
  }

  .welcome {
    padding: 2px 4px 18px;
  }

  .eyebrow {
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin: 0;
  }

  .welcome h1 {
    font-family: var(--font-heading);
    font-size: 34px;
    line-height: 1.15;
    letter-spacing: -0.01em;
    margin: 8px 0 6px;
  }

  .sub {
    margin: 0;
    font-size: 15px;
  }

  .mission-hero {
    position: relative;
    overflow: hidden;
    border-radius: 16px;
    padding: 26px 28px;
    background: var(--v2-primary-gradient);
    color: #ffffff;
    display: flex;
    align-items: center;
    gap: 24px;
  }

  .hero-content {
    flex: 1;
    min-width: 0;
  }

  .hero-top {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .hero-eyebrow {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: rgb(255 255 255 / 0.8);
  }

  .chip {
    border-radius: 999px;
    padding: 2px 9px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.4;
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
    background: rgb(255 255 255 / 0.18);
    color: #ffffff;
  }

  .hero-title {
    font-family: var(--font-heading);
    font-size: 38px;
    line-height: 1.08;
    letter-spacing: -0.01em;
    max-width: 520px;
    margin: 12px 0 14px;
  }

  .hero-chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .hero-chips span {
    background: rgb(255 255 255 / 0.14);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 12px;
    font-weight: 600;
  }

  .hero-progress {
    display: flex;
    gap: 6px;
    max-width: 440px;
    margin-top: 16px;
  }

  .hero-progress span {
    flex: 1;
    height: 3px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.28);
  }

  .hero-progress span.filled {
    background: var(--v2-amber);
  }

  .hero-step {
    font-size: 13px;
    color: rgb(255 255 255 / 0.9);
    max-width: 520px;
    margin: 8px 0 16px;
  }

  .hero-cta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #ffffff;
    color: #4338ca;
    font-weight: 700;
    font-size: 14px;
    text-decoration: none;
    border-radius: 8px;
    padding: 10px 18px;
    transition: transform 120ms ease;
  }

  .hero-cta:hover {
    transform: translateY(-1px);
  }

  .hero-graph {
    flex: none;
    pointer-events: none;
  }

  .mission-path {
    margin-top: 22px;
  }

  .path-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    margin-bottom: 14px;
  }

  .path-head h2 {
    font-size: 20px;
  }

  .path-head span {
    font-size: 13px;
  }

  /* Horizontal scroller with the overflow indicator hidden (the partially
     visible card signals that more missions sit to the right). */
  .path-grid {
    display: flex;
    gap: 14px;
    overflow-x: auto;
    padding-bottom: 4px;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }

  .path-grid::-webkit-scrollbar {
    display: none;
  }

  .path-card {
    flex: 0 0 200px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 200px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px;
    color: var(--text);
    text-decoration: none;
    transition: transform 120ms ease;
  }

  a.path-card:hover {
    transform: translateY(-2px);
  }

  .path-card.active {
    border-color: var(--v2-primary-bright);
    box-shadow: 0 0 24px rgb(91 95 239 / 0.18);
  }

  .path-card.complete {
    border-color: var(--v2-teal);
  }

  .path-card.next {
    border-color: color-mix(in srgb, var(--v2-amber) 55%, var(--border));
  }

  .path-card.locked {
    background: color-mix(in srgb, var(--surface) 70%, var(--bg));
  }

  .path-card.practice {
    border-style: dashed;
  }

  .path-card.practice .num {
    background: var(--evidence-bg);
    border: 1px solid var(--border-strong);
    color: var(--muted);
  }

  .path-card.practice .practice-detail {
    color: var(--v2-teal);
    font-weight: 600;
  }

  .num {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: var(--v2-card-raised);
    color: var(--muted);
    display: grid;
    place-items: center;
    font-size: 13px;
    font-weight: 700;
  }

  .path-card.active .num {
    background: var(--primary);
    color: var(--primary-text);
  }

  .path-card.complete .num {
    background: var(--v2-teal);
    color: #ffffff;
  }

  .path-card.next .num {
    background: var(--warning-bg);
    color: var(--v2-amber);
    border: 1px solid var(--v2-amber);
  }

  .path-card.next .path-detail {
    color: var(--v2-amber);
  }

  .path-title {
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 600;
    margin: 8px 0 0;
  }

  .path-detail {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }

  /* --- Right rail ------------------------------------------------------- */
  .panel-label {
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 0;
  }

  .team-list {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }

  .team-list li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 0;
  }

  .mate-copy {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .mate-name {
    font-weight: 700;
    font-size: 15px;
    line-height: 1.2;
  }

  .mate-role {
    font-size: 13px;
    line-height: 1.3;
  }

  .status {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    white-space: nowrap;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: currentColor;
  }

  .status.online {
    color: var(--v2-mint);
  }

  .status.busy {
    color: var(--v2-amber);
  }

  .status.offline {
    color: var(--disabled-text);
  }

  .project-name {
    font-size: 22px;
    margin: 10px 0 4px;
  }

  .project-desc {
    font-size: 14px;
    margin: 0 0 12px;
  }

  .file-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .file-chips span {
    font-family: var(--font-code);
    font-size: 12px;
    background: var(--v2-card-raised);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 3px 10px;
  }

  .open-project {
    width: 100%;
    margin-top: 14px;
    border-color: var(--v2-primary-bright);
  }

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

  /* --- Responsive ------------------------------------------------------- */
  @media (max-width: 1200px) {
    .columns {
      grid-template-columns: 280px minmax(0, 1fr);
    }

    .rail.right {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 1100px) {
    .hero-graph {
      display: none;
    }
  }

  @media (max-width: 820px) {
    .hq {
      padding: 16px;
    }

    .columns {
      grid-template-columns: minmax(0, 1fr);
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

    .mission-hero {
      padding: 20px;
    }

    .hero-title {
      font-size: 30px;
    }

    .path-card {
      min-height: 140px;
    }
  }
</style>
