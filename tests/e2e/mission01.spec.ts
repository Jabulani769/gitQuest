import { expect, test } from "@playwright/test";
import { createProfile } from "./helpers.ts";

const TARGET_HEADING = "Pulse — Your Work, Connected.";

test("new player completes Mission 01 end to end and survives reload", async ({ page }) => {
  await createProfile(page);

  await page.getByRole("link", { name: "Start mission" }).click();
  await expect(page.getByText(TARGET_HEADING).first()).toBeVisible();
  await page.getByRole("link", { name: "Start mission" }).click();

  // Desktop workspace fits the viewport: the page itself does not scroll.
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1),
    )
    .toBe(true);

  const headingLine = page.getByRole("textbox", { name: "Line 10" });
  await expect(headingLine).toHaveValue(/Welcome to Pulse/);
  await headingLine.fill(`      <h1>${TARGET_HEADING}</h1>`);

  // Changed line is marked with a gutter dot; clicking reveals before/after.
  await page.getByRole("button", { name: "Show change on line 10" }).click();
  await expect(page.locator(".reveal-removed")).toContainText("Welcome to Pulse");
  await expect(page.locator(".reveal-added")).toContainText(TARGET_HEADING);

  await expect(page.getByText("Changes (1)")).toBeVisible();
  await page.getByRole("button", { name: /stage index\.html/i }).click();
  await expect(page.getByText("Staged (1)")).toBeVisible();

  await page.getByRole("button", { name: "Commit", exact: true }).click();
  await expect(page.getByText(/Now verify with git status/)).toBeVisible();

  await page.getByLabel(/terminal command/i).fill("git status");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log")).toContainText("nothing to commit, working tree clean");

  // Completion is announced by a corner toast (auto-dismisses; pill persists).
  await expect(page.getByText(/Mission 01 complete\./)).toBeVisible();
  await page.locator(".toast").getByRole("link", { name: "View debrief" }).click();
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
  await page.getByRole("link", { name: "Start mission" }).click();
  await page.getByRole("link", { name: "Start mission" }).click();

  const headingLine = page.getByRole("textbox", { name: "Line 10" });
  await headingLine.fill(`      <h1>${TARGET_HEADING}</h1>`);

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Line 10" })).toHaveValue(
    new RegExp(TARGET_HEADING.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );
  await expect(page.getByText("Changes (1)")).toBeVisible();
});
