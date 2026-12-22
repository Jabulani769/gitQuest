import { expect, type Page, test } from "@playwright/test";
import { createProfile } from "./helpers.ts";

const TARGET_HEADING = "Pulse — Your Work, Connected.";

async function startMission(page: Page) {
  await page.getByRole("link", { name: "Start mission" }).click();
  await expect(page.getByText(TARGET_HEADING).first()).toBeVisible();
  await page.getByRole("link", { name: "Start mission" }).click();
  await expect(page.getByRole("heading", { name: /^Sandbox\b/ })).toBeVisible();
}

/** Replace the first editor line whose contents include `contains`. */
async function editLine(page: Page, contains: string, value: string) {
  const lines = page.locator(".line-input");
  const count = await lines.count();
  for (let i = 0; i < count; i++) {
    const input = lines.nth(i);
    if ((await input.inputValue()).includes(contains)) {
      await input.fill(value);
      return;
    }
  }
  throw new Error(`No editor line contains ${contains}`);
}

test("new player completes Mission 01 end to end and survives reload", async ({ page }) => {
  await createProfile(page);
  await startMission(page);

  // The career mission now runs in the sandbox page, on the persisted repo.
  await editLine(page, "Welcome to Pulse", `<h1>${TARGET_HEADING}</h1>`);

  // Changed line is marked with a gutter dot; clicking shows the before line.
  await page
    .getByRole("button", { name: /Show change on line \d+/ })
    .first()
    .click();
  await expect(page.locator(".line-row.preview")).toContainText("Welcome to Pulse");

  await expect(page.getByText("Changes (1)")).toBeVisible();
  await page.getByRole("button", { name: /stage index\.html/i }).click();
  await expect(page.getByText("Staged (1)")).toBeVisible();

  await page.getByRole("button", { name: "Commit", exact: true }).click();
  await expect(page.getByText(/Committed\. Verify with git status/)).toBeVisible();

  await page.getByLabel(/terminal command/i).fill("git status");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log")).toContainText("nothing to commit, working tree clean");

  await expect(page.getByText("Mission complete.")).toBeVisible();
  await page.getByRole("link", { name: "View debrief" }).first().click();
  await expect(page.getByRole("heading", { name: "Heading shipped" })).toBeVisible();
  await expect(page.locator(".commit-chip")).toContainText("Update homepage heading");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Heading shipped" })).toBeVisible();

  // The debrief advances straight into the next challenge instead of HQ.
  await page.getByRole("link", { name: "Next challenge" }).click();
  await expect(page.getByRole("heading", { name: /^Sandbox\b/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Work on a branch/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("theme toggle flips data-theme, works from the keyboard, and persists across reload", async ({
  page,
}) => {
  await createProfile(page);

  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");

  const toggle = page.getByRole("button", { name: /switch to light theme/i });
  await toggle.focus();
  await page.keyboard.press("Enter");

  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: /switch to dark theme/i })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.getByRole("button", { name: /switch to dark theme/i }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("mid-mission edits persist across reload", async ({ page }) => {
  await createProfile(page);
  await startMission(page);

  await editLine(page, "Welcome to Pulse", `<h1>${TARGET_HEADING}</h1>`);

  // The sandbox session is disposable, but the career mission resumes after a
  // reload with the saved repository.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Line 10" })).toHaveValue(
    new RegExp(TARGET_HEADING.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );
  await expect(page.getByText("Changes (1)")).toBeVisible();
});
