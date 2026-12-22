import { expect, test } from "@playwright/test";
import { createProfile, openSandbox, runCommand } from "./helpers.ts";

test("tier A: commit exactly what is staged (G01)", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);

  await page.getByRole("button", { name: /What changed\?/ }).click();
  await expect(page.getByRole("dialog", { name: "What changed?" })).toBeVisible();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await runCommand(page, "git diff --staged");
  await expect(page.getByRole("log")).toContainText("a/index.html");
  await expect(page.getByRole("log")).not.toContainText("a/style.css");

  await runCommand(page, 'git commit -m "Update homepage heading"');

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("tier B: production stays put while working on a branch (G04)", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);

  await page.getByRole("button", { name: /Don't touch production/ }).click();
  await expect(page.getByRole("dialog", { name: "Don't touch production" })).toBeVisible();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await runCommand(page, "git switch -c experiment");
  await page.getByRole("button", { name: "README.md", exact: true }).click();
  await page.getByLabel(/file contents/i).fill("# Pulse\n\nExperiment notes.\n");
  await page.getByRole("button", { name: "Save file" }).click();
  await runCommand(page, "git add README.md");
  await runCommand(page, 'git commit -m "Try a change"');

  await expect(page.getByText("Challenge complete.")).toHaveCount(0);
  await runCommand(page, "git switch main");

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("tier C: abort a conflicted merge (G09)", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);

  await page.getByRole("button", { name: /Abort and retry/ }).click();
  // The seed already has a conflicted merge, so the conflict explainer stacks
  // on top of the challenge briefing. Close it first.
  await expect(page.getByRole("dialog", { name: "Merge conflict" })).toBeVisible();
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByRole("dialog", { name: "Abort and retry" })).toBeVisible();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("You have unmerged paths.");

  await runCommand(page, "git merge --abort");

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("tier D: amend the last commit message (G11)", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);

  await page.getByRole("button", { name: /The wrong message/ }).click();

  await runCommand(page, "git log --oneline");
  await expect(page.getByRole("log")).toContainText("wip stuff");

  await runCommand(page, 'git commit --amend -m "Validate profile names"');

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});
