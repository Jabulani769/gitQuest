import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import { createSandboxSession, type SandboxSession } from "../../game/sandbox.ts";
import { executeGitCommand } from "../../git/commands.ts";
import Sandbox from "./Sandbox.svelte";

function renderSandbox(overrides: { session?: SandboxSession } = {}) {
  const props = {
    profile: { name: "Ada", color: "indigo" },
    session: overrides.session ?? createSandboxSession({ challengeId: "first-commit" }),
    onRunCommand: vi.fn(() => ({ ok: true, output: "On branch main" })),
    onSelectChallenge: vi.fn(),
    onRevealHint: vi.fn(),
    onReset: vi.fn(),
    onEditFile: vi.fn(),
  };
  render(Sandbox, { props });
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

describe("Sandbox (S6)", () => {
  it("lists every challenge and marks completed ones", () => {
    renderSandbox({
      session: {
        ...createSandboxSession({ challengeId: "first-commit" }),
        completed: ["first-commit"],
      },
    });

    expect(screen.getByRole("button", { name: /Make a commit/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Merge a branch/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Resolve a conflict/ })).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
  });

  it("runs a terminal command and prints its output in the live log", async () => {
    const props = renderSandbox();

    await runTerminalCommand("git status");

    expect(props.onRunCommand).toHaveBeenCalledWith("git status");
    expect(screen.getByText("On branch main")).toBeTruthy();
    expect(screen.getByText("$ git status")).toBeTruthy();
    const log = screen.getByRole("log", { name: /terminal output/i });
    expect(log.getAttribute("aria-live")).toBe("polite");
  });

  it("shows a failing command's message as an error line", async () => {
    render(Sandbox, {
      props: {
        profile: { name: "Ada", color: "indigo" },
        session: createSandboxSession({ challengeId: "first-commit" }),
        onRunCommand: vi.fn(() => ({
          ok: false,
          output: "git: 'nope' is not a git command.",
        })),
        onSelectChallenge: vi.fn(),
        onRevealHint: vi.fn(),
        onReset: vi.fn(),
        onEditFile: vi.fn(),
      },
    });

    await runTerminalCommand("git nope");

    const line = screen.getByText("git: 'nope' is not a git command.");
    expect(line.className).toContain("term-error");
  });

  it("starts a challenge from the list", async () => {
    const props = renderSandbox();

    await fireEvent.click(screen.getByRole("button", { name: /Merge a branch/ }));

    expect(props.onSelectChallenge).toHaveBeenCalledWith("merge-branch");
  });

  it("reveals hints one layer at a time", async () => {
    const props = renderSandbox({
      session: {
        ...createSandboxSession({ challengeId: "first-commit" }),
        hintsRevealed: 1,
      },
    });

    expect(screen.getByText(/Open a file in the explorer/)).toBeTruthy();
    expect(screen.queryByText(/Staging picks exactly/)).toBeNull();

    await fireEvent.click(screen.getByRole("button", { name: /reveal hint/i }));
    expect(props.onRevealHint).toHaveBeenCalledTimes(1);
  });

  it("resets only after an explicit confirmation and clears the terminal", async () => {
    const props = renderSandbox();
    await runTerminalCommand("git status");

    await fireEvent.click(screen.getByRole("button", { name: "Reset sandbox" }));
    expect(screen.getByRole("alertdialog", { name: /confirm sandbox reset/i })).toBeTruthy();
    expect(props.onReset).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onReset).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    await fireEvent.click(screen.getByRole("button", { name: "Reset sandbox" }));
    await fireEvent.click(screen.getByRole("button", { name: "Yes, reset" }));
    expect(props.onReset).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("On branch main")).toBeNull();
  });

  it("edits and saves a working-tree file", async () => {
    const props = renderSandbox();

    await fireEvent.click(screen.getByRole("button", { name: "README.md" }));
    const editor = screen.getByLabelText(/file contents/i) as HTMLTextAreaElement;
    expect(editor.value).toContain("Pulse keeps your team's work in one place.");

    await fireEvent.input(editor, { target: { value: "# Pulse\n\nEdited in the sandbox.\n" } });
    await fireEvent.click(screen.getByRole("button", { name: "Save file" }));

    expect(props.onEditFile).toHaveBeenCalledWith(
      "README.md",
      "# Pulse\n\nEdited in the sandbox.\n",
    );
  });

  it("tells the player that practice resets on reload", () => {
    renderSandbox();

    expect(screen.getByText("Practice resets on reload.")).toBeTruthy();
  });

  it("shows the repository graph with branch labels and merge state", () => {
    const session = createSandboxSession({ seedId: "conflict" });
    renderSandbox({ session });

    expect(screen.getByRole("region", { name: /commit graph/i })).toBeTruthy();
    expect(screen.getByText(/main · HEAD/)).toBeTruthy();
    expect(screen.getByText("feature")).toBeTruthy();
  });

  it("shows challenge progress derived from repository state", () => {
    renderSandbox();

    expect(screen.getByRole("region", { name: /challenge progress/i })).toBeTruthy();
    expect(screen.getByText("Created a commit")).toBeTruthy();
    expect(screen.getByText("Working tree is clean")).toBeTruthy();
  });

  it("offers the next challenge once the current one is complete", async () => {
    const props = renderSandbox({
      session: {
        ...createSandboxSession({ challengeId: "first-commit" }),
        completed: ["first-commit"],
      },
    });

    const next = screen.getByRole("button", { name: "Next: Work on a branch" });
    await fireEvent.click(next);

    expect(props.onSelectChallenge).toHaveBeenCalledWith("branch-and-commit");
  });

  it("briefs a complex challenge and closes on start", async () => {
    renderSandbox();

    await fireEvent.click(screen.getByRole("button", { name: /Merge a branch/ }));

    const dialog = screen.getByRole("dialog", { name: "Merge a branch" });
    expect(dialog.textContent).toContain("fast-forward is impossible");
    await fireEvent.click(screen.getByRole("button", { name: "Start practicing" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not interrupt a self-explanatory challenge with a briefing", async () => {
    renderSandbox();

    await fireEvent.click(screen.getByRole("button", { name: /Make a commit/ }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("explains a merge conflict when one happens", async () => {
    const session = createSandboxSession({ challengeId: "resolve-conflict" });
    const merged = executeGitCommand(session.repository, "git merge feature");
    renderSandbox({ session: { ...session, repository: merged.state } });

    const dialog = await screen.findByRole("dialog", { name: "Merge conflict" });
    expect(dialog.textContent).toContain("git merge --abort");
    await fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows rebase and cherry-pick progress banners", () => {
    const session = createSandboxSession({ challengeId: "first-commit" });
    renderSandbox({
      session: {
        ...session,
        repository: {
          ...session.repository,
          rebase: {
            branch: "main",
            onto: "a1b2c3d",
            originalHead: "a1b2c3d",
            remaining: [],
            current: null,
            conflicts: ["README.md"],
          },
          cherryPick: { commitId: "b2c3d4e", originalHead: "a1b2c3d", conflicts: [] },
        },
      },
    });

    expect(screen.getByText("Rebasing onto a1b2c3d")).toBeTruthy();
    expect(screen.getByText("Cherry-picking b2c3d4e")).toBeTruthy();
  });

  it("shows skill evidence demonstrated in the sandbox", () => {
    const session = createSandboxSession({ challengeId: "merge-branch" });
    const merged = executeGitCommand(session.repository, "git merge feature", {
      commitId: "merge-sandbox",
      author: "Ada",
      timestamp: "2026-01-02T10:00:00.000Z",
    });

    renderSandbox({ session: { ...session, repository: merged.state } });

    expect(screen.getByText("merging · application")).toBeTruthy();
    expect(screen.getByText("merging · understanding")).toBeTruthy();
  });
});
