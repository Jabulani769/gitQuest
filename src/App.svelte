<script lang="ts">
import { onMount } from "svelte";
import { push, router } from "svelte-spa-router";
import BadgeCelebration from "./components/BadgeCelebration.svelte";
import { type CareerBadge, getCareerBadges, getCareerStats } from "./game/career.ts";
import { addEvidence, createEvidenceLog, type EvidenceLog } from "./game/evidence.ts";
import {
  createEmptyEvidence,
  evaluateMission01,
  getMission01Step,
  MISSION_FILE,
  MISSION01_GUIDED_CHIPS,
  type Mission01Evidence,
  mission01SkillEvidence,
  recordEditedIndexHtml,
  recordGitStatus,
  recordHintUsed,
  recordOpenedIndexHtml,
  recordStagedIndexHtml,
} from "./game/mission01.ts";
import {
  deserializeAppState,
  type LoadedAppState,
  type PlayerProfile,
  STORAGE_KEY,
  serializeAppState,
} from "./game/persistence.ts";
import {
  ensurePlayer,
  flushProgressQueue,
  initRemoteProgress,
  recordProgress,
} from "./game/remoteProgress.ts";
import {
  createSandboxSession,
  recordChallengeCompletion,
  resetSandbox,
  revealSandboxHint,
  type SandboxSession,
  startSandboxChallenge,
} from "./game/sandbox.ts";
import { executeGitCommand } from "./git/commands.ts";
import { createCommit, nextCommitId } from "./git/commit.ts";
import { stageFile, unstageFile, writeFile } from "./git/repository.ts";
import { seedPulseRepository } from "./git/seed.ts";
import type { RepositoryState } from "./git/types.ts";
import Headquarters from "./ui/screens/Headquarters.svelte";
import MissionBriefing from "./ui/screens/MissionBriefing.svelte";
import MissionDebrief from "./ui/screens/MissionDebrief.svelte";
import ProfileSetup from "./ui/screens/ProfileSetup.svelte";
import Sandbox from "./ui/screens/Sandbox.svelte";
import Settings from "./ui/screens/Settings.svelte";

// Routing: svelte-spa-router hash routes. Screens are rendered from the
// reactive router.location (instead of <Router> route components) because
// `wrap()` props are static, while screens need live domain state as props.
// Navigation uses push() / plain "#/..." links (ruling 2, PLAN.md §4 I0).

function loadInitial(): LoadedAppState | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? deserializeAppState(saved) : null;
  } catch {
    // Corrupt or unavailable storage: start fresh rather than crash.
    return null;
  }
}

const loaded = loadInitial();

let profile = $state<PlayerProfile | null>(loaded?.profile ?? null);
let repository = $state<RepositoryState>(loaded?.repository ?? seedPulseRepository());
let evidence = $state<Mission01Evidence>(loaded?.evidence ?? createEmptyEvidence());
let skillEvidence = $state<EvidenceLog>(loaded?.skillEvidence ?? createEvidenceLog());
// Disposable practice: the repository stays in-memory, but completed challenge
// ids are saved so the mission path remembers what was practiced.
let sandboxCompleted = $state<readonly string[]>(loaded?.sandboxCompleted ?? []);
let sandbox = $state<SandboxSession>(
  createSandboxSession({ completed: loaded?.sandboxCompleted ?? [] }),
);

$effect(() => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      serializeAppState(profile, repository, evidence, skillEvidence, sandboxCompleted),
    );
  } catch {
    // Storage full/unavailable: play continues in-memory for this session.
  }
  // Persistence seam: retry any queued remote progress after every save.
  void flushProgressQueue();
});

onMount(() => {
  initRemoteProgress();
  if (profile !== null) {
    void ensurePlayer(profile.name);
  }
  // Resume Mission 01 after a reload: the sandbox session is disposable, but
  // the career mission is not.
  if (
    window.location.hash.startsWith("#/sandbox") &&
    missionInProgress &&
    !evaluation.complete &&
    sandbox.challengeId === null
  ) {
    openSandboxChallenge(CAREER_CHALLENGE_ID);
  }
});

const route = $derived(router.location);
const evaluation = $derived(evaluateMission01(repository, evidence));
const missionStep = $derived(getMission01Step(repository, evidence));
const stats = $derived(getCareerStats(repository, evidence, sandboxCompleted));
const missionInProgress = $derived(
  evidence.openedIndexHtml ||
    evidence.editedIndexHtml ||
    evidence.stagedIndexHtml ||
    evidence.ranGitStatus ||
    evaluation.playerCommit !== undefined,
);

// Mission 01 runs in the sandbox page: the first challenge is the career
// mission, backed by the persisted career repository and evidence.
const CAREER_CHALLENGE_ID = "first-commit";
const careerActive = $derived(sandbox.challengeId === CAREER_CHALLENGE_ID);
const missionContext = $derived({
  step: missionStep,
  complete: evaluation.complete,
  checks: evaluation.checks,
});

// Badge celebrations: announce only badges earned while playing, never the
// ones already earned when the page loads.
const badges = $derived(getCareerBadges(repository, evidence, sandboxCompleted));
let announcedBadges = $state<ReadonlySet<string> | null>(null);
let badgeQueue = $state<readonly CareerBadge[]>([]);

$effect(() => {
  const earned = badges.filter((badge) => badge.status === "earned");
  if (announcedBadges === null) {
    announcedBadges = new Set(earned.map((badge) => badge.id));
    return;
  }
  const announced = announcedBadges;
  const fresh = earned.filter((badge) => !announced.has(badge.id));
  if (fresh.length > 0) {
    announcedBadges = new Set([...announced, ...fresh.map((badge) => badge.id)]);
    badgeQueue = [...badgeQueue, ...fresh];
  }
});

// Monitoring mirror (ADR 0003): the same save that persists locally also
// records challenge progress for the team lead. Idempotent by challenge id.
$effect(() => {
  if (evaluation.complete) {
    recordProgress({
      challengeId: "mission-01",
      status: "completed",
      evidence: {
        checks: evaluation.checks.filter((check) => check.passed).map((check) => check.id),
        skills: skillEvidence.entries.map((entry) => entry.id),
      },
      hintsUsed: evidence.usedHint ? 1 : 0,
    });
  } else if (missionInProgress) {
    recordProgress({
      challengeId: "mission-01",
      status: "started",
      evidence: {
        checks: evaluation.checks.filter((check) => check.passed).map((check) => check.id),
        skills: skillEvidence.entries.map((entry) => entry.id),
      },
      hintsUsed: evidence.usedHint ? 1 : 0,
    });
  }
});

async function handleProfileSubmit(nextProfile: PlayerProfile) {
  const onboarding = profile === null;
  profile = nextProfile;
  // Anonymous sign-in + players row; failures stay quiet and retry later.
  void ensurePlayer(nextProfile.name);
  // Editing an existing profile stays on the page (it shows a saved state);
  // only first-time setup continues into the game.
  if (onboarding) {
    await push("/hq");
  }
}

// --- Domain actions -------------------------------------------------------
// The UI never mutates Git state on its own: every action goes through a
// pure src/git/ function here, and evidence is recorded in App (not in
// components) so debrief/persistence see one consistent history.

interface ActionResult {
  ok: boolean;
  error?: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/**
 * Fold demonstrated skills into the persistent evidence log. Called after
 * domain actions; addEvidence is idempotent, so repeats are free.
 */
function syncSkillEvidence() {
  skillEvidence = addEvidence(skillEvidence, mission01SkillEvidence(repository, evidence));
}

function commitOptions() {
  return {
    commitId: nextCommitId(repository),
    author: profile?.name ?? "Developer",
    // The clock lives at this boundary; the domain only receives injected values.
    timestamp: new Date().toISOString(),
  };
}

function handleWriteFile(path: string, contents: string) {
  repository = writeFile(repository, path, contents);
  if (path === MISSION_FILE) {
    evidence = recordEditedIndexHtml(evidence);
  }
  syncSkillEvidence();
}

function handleStageFile(path: string): ActionResult {
  try {
    repository = stageFile(repository, path);
    if (path === MISSION_FILE) {
      evidence = recordStagedIndexHtml(evidence);
    }
    syncSkillEvidence();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleUnstageFile(path: string): ActionResult {
  try {
    repository = unstageFile(repository, path);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleCommit(message: string): ActionResult {
  try {
    const options = commitOptions();
    repository = createCommit(repository, message, {
      id: options.commitId,
      author: options.author,
      timestamp: options.timestamp,
    });
    syncSkillEvidence();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleRunCommand(input: string, viaGuidedChip: boolean): { ok: boolean; output: string } {
  const result = executeGitCommand(repository, input, commitOptions());
  if (result.ok) {
    repository = result.state;
    const tokens = input.trim().split(/\s+/);
    if (tokens[1] === "status") {
      evidence = recordGitStatus(evidence, viaGuidedChip);
    }
    if (tokens[1] === "add" && (tokens[2] === MISSION_FILE || tokens[2] === ".")) {
      evidence = recordStagedIndexHtml(evidence);
    }
    syncSkillEvidence();
  }
  return { ok: result.ok, output: result.output };
}

function handleFileOpened(path: string) {
  if (path === MISSION_FILE) {
    evidence = recordOpenedIndexHtml(evidence);
  }
}

function handleHintUsed() {
  evidence = recordHintUsed(evidence);
}

// --- Sandbox actions ------------------------------------------------------
// The sandbox owns a disposable repository for practice challenges. While the
// career Mission 01 is open (challenge "first-commit"), these handlers instead
// forward to the career handlers above so evidence and the saved repository
// stay consistent; the sandbox session just mirrors the career repository for
// display.

/** Record the career mission in the sandbox's completed list and persist it. */
function syncCareerSandboxCompletion() {
  if (careerActive && evaluation.complete && !sandbox.completed.includes(CAREER_CHALLENGE_ID)) {
    sandbox = { ...sandbox, completed: [...sandbox.completed, CAREER_CHALLENGE_ID] };
  }
  if (sandbox.completed.length > sandboxCompleted.length) {
    sandboxCompleted = sandbox.completed;
  }
}

/** Record a completed practice challenge and persist the completed list. */
function syncPracticeCompletion() {
  const completedBefore = sandbox.completed.length;
  sandbox = recordChallengeCompletion(sandbox);
  if (sandbox.completed.length > completedBefore) {
    sandboxCompleted = sandbox.completed;
    recordSandboxProgress("completed");
  }
}

function openSandboxChallenge(challengeId: string) {
  sandbox = startSandboxChallenge(sandbox, challengeId);
  if (challengeId === CAREER_CHALLENGE_ID) {
    // The career mission works on the persisted repository.
    sandbox = { ...sandbox, repository };
    syncCareerSandboxCompletion();
  }
  recordSandboxProgress("started");
}

function handleSandboxCommand(input: string, viaChip = false): { ok: boolean; output: string } {
  if (careerActive) {
    const result = handleRunCommand(input, viaChip);
    sandbox = { ...sandbox, repository };
    syncCareerSandboxCompletion();
    return result;
  }
  const result = executeGitCommand(sandbox.repository, input, {
    commitId: nextCommitId(sandbox.repository),
    author: profile?.name ?? "Developer",
    timestamp: new Date().toISOString(),
  });
  sandbox = { ...sandbox, repository: result.state };
  syncPracticeCompletion();
  return { ok: result.ok, output: result.output };
}

/** Mirror sandbox challenge progress for the team lead (ADR 0003). */
function recordSandboxProgress(status: "started" | "completed") {
  if (sandbox.challengeId === null) {
    return;
  }
  recordProgress({
    challengeId: `sandbox:${sandbox.challengeId}`,
    status,
    evidence: { seedId: sandbox.seedId, hintsRevealed: sandbox.hintsRevealed },
    hintsUsed: sandbox.hintsRevealed,
  });
}

function handleSandboxSelectChallenge(challengeId: string) {
  openSandboxChallenge(challengeId);
}

function handleSandboxRevealHint() {
  if (careerActive) {
    handleHintUsed();
    return;
  }
  sandbox = revealSandboxHint(sandbox);
}

function handleSandboxReset() {
  sandbox = resetSandbox(sandbox);
}

function handleSandboxEditFile(path: string, contents: string) {
  if (careerActive) {
    handleWriteFile(path, contents);
    sandbox = { ...sandbox, repository };
    syncCareerSandboxCompletion();
    return;
  }
  sandbox = { ...sandbox, repository: writeFile(sandbox.repository, path, contents) };
}

function handleSandboxStageFile(path: string): ActionResult {
  if (careerActive) {
    const result = handleStageFile(path);
    sandbox = { ...sandbox, repository };
    syncCareerSandboxCompletion();
    return result;
  }
  try {
    sandbox = { ...sandbox, repository: stageFile(sandbox.repository, path) };
    syncPracticeCompletion();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleSandboxUnstageFile(path: string): ActionResult {
  if (careerActive) {
    const result = handleUnstageFile(path);
    sandbox = { ...sandbox, repository };
    return result;
  }
  try {
    sandbox = { ...sandbox, repository: unstageFile(sandbox.repository, path) };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleSandboxCommit(message: string): ActionResult {
  if (careerActive) {
    const result = handleCommit(message);
    sandbox = { ...sandbox, repository };
    syncCareerSandboxCompletion();
    return result;
  }
  try {
    const options = commitOptions();
    sandbox = {
      ...sandbox,
      repository: createCommit(sandbox.repository, message, {
        id: options.commitId,
        author: options.author,
        timestamp: options.timestamp,
      }),
    };
    syncPracticeCompletion();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

function handleSandboxFileOpened(path: string) {
  if (careerActive) {
    handleFileOpened(path);
  }
}

/** From HQ or the debrief: open a mission in the sandbox. */
function handlePractice(challengeId: string) {
  openSandboxChallenge(challengeId);
}
</script>

{#if !profile}
  <ProfileSetup
    initialProfile={null}
    onSubmit={handleProfileSubmit}
    {repository}
    {evidence}
    {sandboxCompleted}
  />
{:else if route === "/debrief"}
  <MissionDebrief {profile} {repository} {evidence} onPractice={handlePractice} />
{:else if route === "/sandbox"}
  {#key careerActive}
    <Sandbox
      {profile}
      session={sandbox}
      repository={careerActive ? repository : sandbox.repository}
      mission={careerActive ? missionContext : undefined}
      guidedCommands={careerActive ? MISSION01_GUIDED_CHIPS : []}
      onRunCommand={handleSandboxCommand}
      onSelectChallenge={handleSandboxSelectChallenge}
      onRevealHint={handleSandboxRevealHint}
      onReset={handleSandboxReset}
      onEditFile={handleSandboxEditFile}
      onStageFile={handleSandboxStageFile}
      onUnstageFile={handleSandboxUnstageFile}
      onCommit={handleSandboxCommit}
      onFileOpened={handleSandboxFileOpened}
    />
  {/key}
{:else if route === "/briefing"}
  <MissionBriefing
    {profile}
    missionComplete={evaluation.complete}
    {missionInProgress}
    onStart={() => handlePractice(CAREER_CHALLENGE_ID)}
  />
{:else if route === "/profile"}
  <ProfileSetup
    initialProfile={profile}
    onSubmit={handleProfileSubmit}
    {repository}
    {evidence}
    {sandboxCompleted}
  />
{:else if route === "/settings"}
  <Settings {profile} />
{:else}
  <Headquarters
    {profile}
    missionComplete={evaluation.complete}
    {missionInProgress}
    {missionStep}
    {stats}
    {sandboxCompleted}
    onPractice={handlePractice}
  />
{/if}

<BadgeCelebration
  badge={badgeQueue[0] ?? null}
  onDismiss={() => (badgeQueue = badgeQueue.slice(1))}
/>
