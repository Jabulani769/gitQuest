import { expect, type Page, test } from "@playwright/test";
import { createProfile, openSandbox, runCommand } from "./helpers.ts";

/** Pick a challenge and dismiss its briefing modal. */
async function startChallenge(page: Page, name: RegExp) {
  await page.getByRole("button", { name }).click();
  await page.getByRole("button", { name: "Start practicing" }).click();
}

test("tier E: rebasing a feature onto main leaves a linear history", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await startChallenge(page, /Linear history/);

  await runCommand(page, "git rebase main");

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("tier F: cherry-pick copies a single commit onto main", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await startChallenge(page, /One commit, different branch/);

  await runCommand(page, "git cherry-pick f000001");

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("tier G: adding and fetching a remote completes the shared-repository challenge", async ({
  page,
}) => {
  await createProfile(page);
  await openSandbox(page);
  await startChallenge(page, /The shared repository/);

  await runCommand(page, "git remote add origin https://example.com/pulse.git");
  await runCommand(page, "git fetch origin");

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});

test("tier H: rescuing a detached HEAD onto a branch", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await startChallenge(page, /Detached HEAD/);

  await runCommand(page, "git switch -c rescue");

  await expect(page.getByText("Challenge complete.")).toBeVisible();
});
