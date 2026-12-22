<script lang="ts">
import { push, router } from "svelte-spa-router";
import { getCareerStats } from "./game/career.ts";
import { addEvidence, createEvidenceLog, type EvidenceLog } from "./game/evidence.ts";
import {
  createEmptyEvidence,
  evaluateMission01,
  getMission01Step,
  MISSION_FILE,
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
import ProjectWorkspace from "./ui/screens/ProjectWorkspace.svelte";
import Sandbox from "./ui/screens/Sandbox.svelte";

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
// Disposable practice: in-memory only, never persisted with career state.
let sandbox = $state<SandboxSession>(createSandboxSession());

$effect(() => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      serializeAppState(profile, repository, evidence, skillEvidence),
    );
  } catch {
    // Storage full/unavailable: play continues in-memory for this session.
  }
});

const route = $derived(router.location);
const evaluation = $derived(evaluateMission01(repository, evidence));
const missionStep = $derived(getMission01Step(repository, evidence));
const stats = $derived(getCareerStats(repository, evidence));
const missionInProgress = $derived(
  evidence.openedIndexHtml ||
    evidence.editedIndexHtml ||
    evidence.stagedIndexHtml ||
    evidence.ranGitStatus ||
    evaluation.playerCommit !== undefined,
);

async function handleProfileSubmit(nextProfile: PlayerProfile) {
  const onboarding = profile === null;
  profile = nextProfile;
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
// The sandbox owns a separate repository. These handlers never touch the
// career repository, mission evidence, or the persisted skill log.

function handleSandboxCommand(input: string): { ok: boolean; output: string } {
  const result = executeGitCommand(sandbox.repository, input, {
    commitId: nextCommitId(sandbox.repository),
    author: profile?.name ?? "Developer",
    timestamp: new Date().toISOString(),
  });
  sandbox = recordChallengeCompletion({ ...sandbox, repository: result.state });
  return { ok: result.ok, output: result.output };
}

function handleSandboxSelectChallenge(challengeId: string) {
  sandbox = startSandboxChallenge(sandbox, challengeId);
}

function handleSandboxRevealHint() {
  sandbox = revealSandboxHint(sandbox);
}

function handleSandboxReset() {
  sandbox = resetSandbox(sandbox);
}

function handleSandboxEditFile(path: string, contents: string) {
  sandbox = { ...sandbox, repository: writeFile(sandbox.repository, path, contents) };
}

/** From HQ: open the sandbox challenge that practices an unpublished mission. */
function handlePractice(challengeId: string) {
  sandbox = startSandboxChallenge(sandbox, challengeId);
}
</script>

{#if !profile}
  <ProfileSetup initialProfile={null} onSubmit={handleProfileSubmit} {repository} {evidence} />
{:else if route === "/workspace"}
  <ProjectWorkspace
    {profile}
    {repository}
    {evidence}
    onWriteFile={handleWriteFile}
    onStageFile={handleStageFile}
    onUnstageFile={handleUnstageFile}
    onCommit={handleCommit}
    onRunCommand={handleRunCommand}
    onFileOpened={handleFileOpened}
    onHintUsed={handleHintUsed}
  />
{:else if route === "/debrief"}
  <MissionDebrief {profile} {repository} {evidence} onPractice={handlePractice} />
{:else if route === "/sandbox"}
  <Sandbox
    {profile}
    session={sandbox}
    onRunCommand={handleSandboxCommand}
    onSelectChallenge={handleSandboxSelectChallenge}
    onRevealHint={handleSandboxRevealHint}
    onReset={handleSandboxReset}
    onEditFile={handleSandboxEditFile}
  />
{:else if route === "/briefing"}
  <MissionBriefing {profile} missionComplete={evaluation.complete} {missionInProgress} />
{:else if route === "/profile"}
  <ProfileSetup initialProfile={profile} onSubmit={handleProfileSubmit} {repository} {evidence} />
{:else}
  <Headquarters
    {profile}
    missionComplete={evaluation.complete}
    {missionInProgress}
    {missionStep}
    {stats}
    onPractice={handlePractice}
  />
{/if}
