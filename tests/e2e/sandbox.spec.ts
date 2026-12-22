import { expect, test } from "@playwright/test";
import { createProfile, openSandbox, runCommand } from "./helpers.ts";

test("sandbox happy path: edit, stage, commit, and complete a challenge", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);

  await page.getByRole("button", { name: /Work on a branch/ }).click();
  await page.getByRole("button", { name: "Start practicing" }).click();
  await expect(page.getByText("Challenge complete.")).toHaveCount(0);

  await page.getByRole("button", { name: "README.md", exact: true }).click();
  await page.getByRole("textbox", { name: "Line 3" }).fill("Sandbox edit.");

  await runCommand(page, "git switch -c feature");
  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("modified: README.md");

  await runCommand(page, "git add README.md");
  await runCommand(page, 'git commit -m "Sandbox edit"');
  await runCommand(page, "git switch main");

  await expect(page.getByText("Challenge complete.")).toBeVisible();

  // The sandbox never advances the career mission.
  await page.getByRole("link", { name: "Northstar Labs headquarters" }).click();
  await expect(page.getByText("Not started")).toBeVisible();
});

test("sandbox conflict resolution: a merge mistake is recoverable", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await page.getByRole("button", { name: /Resolve a conflict/ }).click();
  // Complex challenges brief the player before the terminal.
  await expect(page.getByRole("dialog", { name: "Resolve a conflict" })).toBeVisible();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await runCommand(page, "git merge feature");
  await expect(page.getByRole("log")).toContainText("CONFLICT");
  await expect(page.locator(".merge-banner")).toContainText("Merging feature");

  // The conflict itself is explained in a modal exactly once.
  await expect(page.getByRole("dialog", { name: "Merge conflict" })).toBeVisible();
  await page.getByRole("button", { name: "Got it" }).click();

  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("You have unmerged paths.");

  // Resolve: clear the conflict markers in the line editor, then stage.
  await page.getByRole("button", { name: "README.md", exact: true }).click();
  const lines = page.locator(".line-input");
  const count = await lines.count();
  for (let i = 0; i < count; i++) {
    const input = lines.nth(i);
    const value = await input.inputValue();
    if (value.startsWith("<<<<<<<") || value === "=======" || value.startsWith(">>>>>>>")) {
      await input.fill("");
    }
  }

  await runCommand(page, "git add README.md");
  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("All conflicts fixed");

  await runCommand(page, 'git commit -m "Resolve conflict"');
  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("sandbox reset discards work only after confirmation", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await page.getByRole("button", { name: /What changed\?/ }).click();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await page.getByRole("button", { name: "README.md", exact: true }).click();
  await page.getByRole("textbox", { name: "Line 1" }).fill("# Temporary");
  await runCommand(page, "git add README.md");
  await runCommand(page, 'git commit -m "Temporary work"');
  await expect(page.getByText("Temporary work").first()).toBeVisible();

  // Cancel keeps everything.
  await page.getByRole("button", { name: "Reset sandbox" }).click();
  await expect(page.getByRole("alertdialog", { name: "Confirm sandbox reset" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Temporary work").first()).toBeVisible();

  // Confirming clears terminal and reseeds the repository.
  await page.getByRole("button", { name: "Reset sandbox" }).click();
  await page.getByRole("button", { name: "Yes, reset" }).click();
  await expect(page.getByRole("log")).not.toContainText("Temporary work");
  await expect(page.getByText("Temporary work")).toHaveCount(0);
  await expect(page.getByRole("log")).not.toContainText("$ git commit");
});
