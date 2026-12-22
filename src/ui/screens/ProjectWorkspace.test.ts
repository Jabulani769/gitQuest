import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import {
  createEmptyEvidence,
  type Mission01Evidence,
  recordGitStatus,
  recordStagedIndexHtml,
  TARGET_HEADING,
} from "../../game/mission01.ts";
import { executeGitCommand } from "../../git/commands.ts";
import { createCommit } from "../../git/commit.ts";
import { stageFile, writeFile } from "../../git/repository.ts";
import { seedPulseRepository } from "../../git/seed.ts";
import type { RepositoryState } from "../../git/types.ts";
import ProjectWorkspace from "./ProjectWorkspace.svelte";

function editedRepo(): RepositoryState {
  const seeded = seedPulseRepository();
  return writeFile(
    seeded,
    "index.html",
    (seeded.workingTree.get("index.html") ?? "").replace("Welcome to Pulse", TARGET_HEADING),
  );
}

function renderWorkspace(
  repository: RepositoryState,
  evidence: Mission01Evidence = createEmptyEvidence(),
) {
  const props = {
    profile: { name: "Ada", color: "indigo" },
    repository,
    evidence,
    onWriteFile: vi.fn(),
    onStageFile: vi.fn(() => ({ ok: true })),
    onUnstageFile: vi.fn(() => ({ ok: true })),
    onCommit: vi.fn(() => ({ ok: true })),
    onRunCommand: vi.fn((input: string, viaChip: boolean) => {
      const result = executeGitCommand(repository, input, {
        commitId: "player-1",
        author: "Ada",
        timestamp: "2026-01-02T10:00:00.000Z",
      });
      void viaChip;
      return { ok: result.ok, output: result.output };
    }),
    onFileOpened: vi.fn(),
    onHintUsed: vi.fn(),
  };
  render(ProjectWorkspace, { props });
  return props;
}

async function runTerminalCommand(command: string) {
  const input = screen.getByLabelText(/terminal command/i);
  await fireEvent.input(input, { target: { value: command } });
  const form = input.closest("form");
  if (!form) {
    throw new Error("terminal prompt form not found");
  }
  await fireEvent.submit(form);
}

function committedRepo(heading: string) {
  const seeded = seedPulseRepository();
  const edited = writeFile(
    seeded,
    "index.html",
    (seeded.workingTree.get("index.html") ?? "").replace("Welcome to Pulse", heading),
  );
  const staged = stageFile(edited, "index.html");
  return createCommit(staged, "Update homepage heading", {
    id: "f00dbabe1234",
    author: "Ada",
    timestamp: "2026-01-02T10:00:00.000Z",
  });
}

describe("ProjectWorkspace (S4)", () => {
  it("opens index.html in the line editor and reports edits through the domain callback", async () => {
    const props = renderWorkspace(seedPulseRepository());

    const headingLine = screen.getByLabelText("Line 10") as HTMLInputElement;
    expect(headingLine.value).toContain("Welcome to Pulse");

    await fireEvent.input(headingLine, { target: { value: "<h1>x</h1>" } });
    expect(props.onWriteFile).toHaveBeenCalledWith(
      "index.html",
      expect.stringContaining("<h1>x</h1>"),
    );
  });

  it("marks changed lines with a gutter dot; clicking it reveals red/green before/after", async () => {
    renderWorkspace(editedRepo());

    expect(screen.getByText("Changes (1)")).toBeTruthy();
    expect(screen.getByRole("button", { name: /stage index\.html/i })).toBeTruthy();
    // No separate diff window: before/after appears only after clicking the dot.
    expect(document.body.textContent).not.toContain("-       <h1>Welcome to Pulse</h1>");

    await fireEvent.click(screen.getByRole("button", { name: "Show change on line 10" }));

    expect(document.body.textContent).toContain("<h1>Welcome to Pulse</h1>");
    expect(document.body.textContent).toContain(`<h1>${TARGET_HEADING}</h1>`);
  });

  it("uses a single-letter M badge (with full word for AT) for modified files", () => {
    renderWorkspace(editedRepo());

    const badge = screen.getByTitle("modified");
    expect(badge.textContent).toContain("M");
    expect(badge.textContent).toContain("modified");
  });

  it("shows stage feedback as a dismissible corner toast, not a sticky notice", async () => {
    renderWorkspace(editedRepo());

    await fireEvent.click(screen.getByRole("button", { name: /stage index\.html/i }));

    expect(screen.getByText(/index\.html is ready for the next commit/)).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText(/index\.html is ready for the next commit/)).toBeNull();
  });

  it("stages through the callback and keeps commit disabled until staged", async () => {
    const props = renderWorkspace(editedRepo());
    const commitButton = screen.getByRole("button", {
      name: "Commit · stage a change first",
    }) as HTMLButtonElement;
    expect(commitButton.disabled).toBe(true);

    await fireEvent.click(screen.getByRole("button", { name: /stage index\.html/i }));
    expect(props.onStageFile).toHaveBeenCalledWith("index.html");
  });

  it("lists staged files with Unstage and enables commit with the suggested message", () => {
    const staged = stageFile(editedRepo(), "index.html");
    renderWorkspace(staged);

    expect(screen.getByText("Staged (1)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unstage" })).toBeTruthy();
    const message = screen.getByLabelText(/commit message/i) as HTMLTextAreaElement;
    expect(message.value).toBe("Update homepage heading");
    expect((screen.getByRole("button", { name: "Commit" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("runs git status from the inline $ prompt and prints the derived clean output", async () => {
    renderWorkspace(seedPulseRepository());

    await runTerminalCommand("git status");

    expect(screen.getByRole("log").textContent).toContain("nothing to commit, working tree clean");
  });

  it("prints an honest error for a mistyped command", async () => {
    renderWorkspace(seedPulseRepository());

    await runTerminalCommand("git comit");

    expect(screen.getByRole("log").textContent).toContain("Did you mean 'commit'?");
  });

  it("has no separate Run-button input field below the terminal", () => {
    renderWorkspace(seedPulseRepository());

    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
    const input = screen.getByLabelText(/terminal command/i) as HTMLInputElement;
    expect(input.placeholder).toBe("Type a command and press Enter");
    expect(document.body.textContent).not.toContain("Try: git status");
  });

  it("announces completion as a corner toast and keeps a persistent debrief pill link", () => {
    const repository = committedRepo(TARGET_HEADING);
    const evidence = recordGitStatus(recordStagedIndexHtml(createEmptyEvidence()), false);
    renderWorkspace(repository, evidence);

    // Toast title on entry (auto-dismisses; pill below persists after it fades).
    expect(screen.getByText(/Mission 01 complete\./)).toBeTruthy();
    const debriefLinks = screen.getAllByRole("link", { name: /debrief/i });
    expect(debriefLinks.length).toBeGreaterThan(0);
    for (const link of debriefLinks) {
      expect(link.getAttribute("href")).toBe("#/debrief");
    }
    expect(document.body.textContent).toContain("Mission 01 · Complete");
  });

  it("warns in the Maya panel and as a toast when the player commit has the wrong heading", () => {
    const repository = committedRepo("Something else");
    const evidence = recordStagedIndexHtml(createEmptyEvidence());
    renderWorkspace(repository, evidence);

    expect(screen.getAllByText(/Not quite yet\./).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: /debrief/i })).toBeNull();
  });

  it("fills the terminal input from a guided chip", async () => {
    renderWorkspace(seedPulseRepository());

    await fireEvent.click(screen.getByRole("button", { name: "git status" }));
    const input = screen.getByLabelText(/terminal command/i) as HTMLInputElement;
    expect(input.value).toBe("git status");
  });

  it("shows the hint and records assistance", async () => {
    const props = renderWorkspace(seedPulseRepository());

    await fireEvent.click(screen.getByRole("button", { name: "Hint" }));

    expect(screen.getByRole("note").textContent).toContain("index.html");
    expect(props.onHintUsed).toHaveBeenCalled();
  });

  it("renders the initial commit in the graph with its branch", () => {
    renderWorkspace(seedPulseRepository());

    expect(screen.getByText("Initial project")).toBeTruthy();
    expect(screen.getByText(/main · HEAD/)).toBeTruthy();
  });

  it("explains a merge conflict in a modal when one is in progress", async () => {
    const conflicted = {
      ...seedPulseRepository(),
      merge: {
        source: "feature",
        sourceCommitId: "f000001",
        baseCommitId: "a1b2c3d",
        conflicts: ["README.md"],
      },
    };
    renderWorkspace(conflicted);

    expect(await screen.findByRole("dialog", { name: "Merge conflict" })).toBeTruthy();
  });
});
