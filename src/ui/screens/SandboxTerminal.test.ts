import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import SandboxTerminal from "./SandboxTerminal.svelte";

function renderTerminal(
  onRunCommand: (command: string, viaChip: boolean) => { ok: boolean; output: string } = vi.fn(
    () => ({
      ok: true,
      output: "On branch main",
    }),
  ),
  branches: readonly string[] = ["main", "feature"],
) {
  render(SandboxTerminal, { props: { onRunCommand, branches } });
  return onRunCommand;
}

function input(): HTMLInputElement {
  return screen.getByLabelText(/terminal command/i) as HTMLInputElement;
}

async function type(value: string) {
  await fireEvent.input(input(), { target: { value } });
}

async function run(command: string) {
  await type(command);
  const form = input().closest("form");
  if (!form) {
    throw new Error("prompt form not found");
  }
  await fireEvent.submit(form);
}

async function press(key: string, options: Record<string, unknown> = {}) {
  await fireEvent.keyDown(input(), { key, ...options });
}

describe("SandboxTerminal", () => {
  it("focuses the prompt when the terminal area is clicked", async () => {
    renderTerminal();

    await fireEvent.click(screen.getByRole("log", { name: /terminal output/i }));

    expect(document.activeElement).toBe(input());
  });

  it("runs a command, echoes the prompt and prints its output", async () => {
    const onRunCommand = renderTerminal();

    await run("git status");

    expect(onRunCommand).toHaveBeenCalledWith("git status", false);
    expect(screen.getByText("$ git status")).toBeTruthy();
    expect(screen.getByText("On branch main")).toBeTruthy();
    expect(input().value).toBe("");
  });

  it("colours git output lines by kind", async () => {
    renderTerminal(() => ({
      ok: true,
      output: [
        "diff --git a/f.txt b/f.txt",
        "--- a/f.txt",
        "+++ b/f.txt",
        "@@ -1 +1 @@",
        "-old",
        "+new",
      ].join("\n"),
    }));

    await run("git diff");

    expect(screen.getByText("+new").className).toContain("term-add");
    expect(screen.getByText("-old").className).toContain("term-del");
    expect(screen.getByText("@@ -1 +1 @@").className).toContain("term-hunk");
    expect(screen.getByText("diff --git a/f.txt b/f.txt").className).toContain("term-meta");
    // File headers are not content additions/removals.
    expect(screen.getByText("--- a/f.txt").className).toContain("term-meta");
    expect(screen.getByText("+++ b/f.txt").className).toContain("term-meta");
  });

  it("marks failed command output as an error", async () => {
    renderTerminal(() => ({ ok: false, output: "git: 'nope' is not a git command." }));

    await run("git nope");

    expect(screen.getByText("git: 'nope' is not a git command.").className).toContain("term-error");
  });

  it("recalls history with the arrow keys and restores the draft", async () => {
    renderTerminal();
    await run("git status");
    await run("git branch");
    await type("git lo");

    await press("ArrowUp");
    expect(input().value).toBe("git branch");
    await press("ArrowUp");
    expect(input().value).toBe("git status");
    await press("ArrowDown");
    expect(input().value).toBe("git branch");
    await press("ArrowDown");
    expect(input().value).toBe("git lo");
  });

  it("clears the transcript with Ctrl+L", async () => {
    renderTerminal();
    await run("git status");
    expect(screen.getByText("$ git status")).toBeTruthy();

    await press("l", { ctrlKey: true });

    expect(screen.queryByText("$ git status")).toBeNull();
  });

  it("cancels the current line with Ctrl+C", async () => {
    const onRunCommand = renderTerminal();
    await type("git merge no");

    await press("c", { ctrlKey: true });

    expect(input().value).toBe("");
    expect(screen.getByText("$ git merge no^C")).toBeTruthy();
    expect(onRunCommand).not.toHaveBeenCalled();
  });

  it("handles clear locally without running a git command", async () => {
    const onRunCommand = renderTerminal();
    await run("git status");

    await run("clear");

    expect(onRunCommand).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("$ git status")).toBeNull();
  });

  it("lets Tab move focus when there is nothing to complete", async () => {
    renderTerminal();

    const notPrevented = await fireEvent.keyDown(input(), { key: "Tab" });

    expect(notPrevented).toBe(true);
  });

  it("completes git subcommands with Tab", async () => {
    renderTerminal();
    await type("git stat");

    await press("Tab");

    expect(input().value).toBe("git status ");
  });

  it("completes advanced subcommands with Tab", async () => {
    renderTerminal();
    await type("git reve");

    await press("Tab");

    expect(input().value).toBe("git revert ");
  });

  it("completes branch names for branch commands with Tab", async () => {
    renderTerminal(undefined, ["main", "feature"]);
    await type("git switch f");

    await press("Tab");

    expect(input().value).toBe("git switch feature");
  });

  it("lists ambiguous completions instead of guessing", async () => {
    renderTerminal(undefined, ["main", "feature", "fix"]);
    await type("git switch f");

    await press("Tab");

    expect(input().value).toBe("git switch f");
    expect(screen.getByText("feature fix")).toBeTruthy();
  });

  it("prefills a guided command and reports it as chip input", async () => {
    const onRunCommand = vi.fn(() => ({ ok: true, output: "" }));
    render(SandboxTerminal, {
      props: { onRunCommand, prefill: { seq: 1, command: "git status" } },
    });

    expect(input().value).toBe("git status");
    const form = input().closest("form");
    if (!form) {
      throw new Error("prompt form not found");
    }
    await fireEvent.submit(form);

    expect(onRunCommand).toHaveBeenCalledWith("git status", true);
  });
});
