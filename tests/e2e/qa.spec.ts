import { expect, type Page, test } from "@playwright/test";
import { createProfile, openSandbox, runCommand } from "./helpers.ts";

const TARGET_HEADING = "Pulse — Your Work, Connected.";
const SUPPORTED = "status, add, commit, diff, log, branch, switch, checkout, merge";

/** Tab (keyboard only) until the focused element matches, then stop. */
async function tabUntil(
  page: Page,
  match: (el: { id: string; aria: string; text: string }) => boolean,
  label: string,
) {
  for (let i = 0; i < 250; i++) {
    await page.keyboard.press("Tab");
    const el = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active) return { id: "", aria: "", text: "" };
      return {
        id: active.id ?? "",
        aria: active.getAttribute("aria-label") ?? "",
        text: (active.textContent ?? "").trim().slice(0, 80),
      };
    });
    if (match(el)) return el;
  }
  throw new Error(`Keyboard-only: never reached ${label} after 250 Tabs`);
}

test("theme chosen on first-run profile setup carries into headquarters", async ({ page }) => {
  await page.goto("/#/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: /switch to light theme/i }).click();
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.getByLabel(/display name/i).fill("Ada");
  await page.getByRole("button", { name: /start your first day/i }).click();
  await expect(page.getByRole("link", { name: "Start mission" }).first()).toBeVisible();

  // The choice survives the screen change and a reload (ui-preferences, not the save).
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: /switch to dark theme/i })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("unsupported command shows an honest error and leaves state unchanged", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await page.getByRole("button", { name: /Make a commit/ }).click();

  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("nothing to commit, working tree clean");
  const graphBefore = await page.getByLabel(/commit graph/i).innerText();

  await runCommand(page, "git frobnicate");
  // Honest error: names the bad command AND the commands that are supported.
  await expect(page.getByRole("log")).toContainText("'frobnicate' is not a git command");
  await expect(page.getByRole("log")).toContainText(SUPPORTED);

  // Repository status and commit graph are unchanged by the failed command.
  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("nothing to commit, working tree clean");
  expect(await page.getByLabel(/commit graph/i).innerText()).toBe(graphBefore);
  await expect(page.getByText("Challenge complete.")).toHaveCount(0);
});

test("keyboard-only player completes Mission 01", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/#/");

  // Profile setup: Tab to the name field, type, Enter submits the form.
  await tabUntil(page, (el) => el.id === "display-name", "display name field");
  await page.keyboard.type("Ada Keyboard");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Start mission" }).first()).toBeVisible();

  // Headquarters -> Briefing -> Sandbox (Mission 01), all via Tab + Enter.
  await tabUntil(page, (el) => el.text.startsWith("Start mission"), "Start mission link on HQ");
  await page.keyboard.press("Enter");
  await expect(page.getByText(TARGET_HEADING).first()).toBeVisible();

  await tabUntil(
    page,
    (el) => el.text.startsWith("Start mission"),
    "Start mission link on briefing",
  );
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /^Sandbox\b/ })).toBeVisible();

  // Edit index.html in the sandbox line editor.
  await tabUntil(page, (el) => el.aria === "Line 10", "editor line 10");
  await page.keyboard.press("Control+A");
  await page.keyboard.type(`<h1>${TARGET_HEADING}</h1>`);
  await expect(page.getByRole("textbox", { name: "Line 10" })).toHaveValue(
    new RegExp(TARGET_HEADING.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );

  await tabUntil(page, (el) => el.aria === "Stage index.html", "Stage button");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Staged (1)")).toBeVisible();

  // Unstage and re-stage by keyboard only, proving both directions work.
  await tabUntil(page, (el) => el.text === "Unstage", "Unstage button");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Changes (1)")).toBeVisible();
  await tabUntil(page, (el) => el.aria === "Stage index.html", "Stage button again");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Staged (1)")).toBeVisible();

  await tabUntil(page, (el) => el.text === "Commit", "Commit button");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Committed\. Verify with git status/)).toBeVisible();

  await tabUntil(page, (el) => el.id === "sandbox-terminal-input", "terminal input");
  await page.keyboard.type("git status");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("log")).toContainText("nothing to commit, working tree clean");

  await tabUntil(page, (el) => el.text === "View debrief", "View debrief link");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Heading shipped" })).toBeVisible();
});

test("cancelling sandbox reset keeps work", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await page.getByRole("button", { name: /What changed\?/ }).click();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await page.getByRole("button", { name: "README.md", exact: true }).click();
  await page.getByRole("textbox", { name: "Line 1" }).fill("# Temporary");
  await runCommand(page, "git add README.md");
  await runCommand(page, 'git commit -m "Temporary work"');
  await expect(page.getByText("Temporary work").first()).toBeVisible();

  await page.getByRole("button", { name: "Reset sandbox" }).click();
  await expect(page.getByRole("alertdialog", { name: "Confirm sandbox reset" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Work, terminal history and file contents all survive a cancelled reset.
  await expect(page.getByText("Temporary work").first()).toBeVisible();
  await expect(page.getByRole("log")).toContainText("$ git commit");
  await page.getByRole("button", { name: "README.md", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Line 1" })).toHaveValue("# Temporary");
});

test("aborting a conflicted merge restores a clean state", async ({ page }) => {
  await createProfile(page);
  await openSandbox(page);
  await page.getByRole("button", { name: /Resolve a conflict/ }).click();
  await expect(page.getByRole("dialog", { name: "Resolve a conflict" })).toBeVisible();
  await page.getByRole("button", { name: "Start practicing" }).click();

  await runCommand(page, "git merge feature");
  await expect(page.getByRole("log")).toContainText("CONFLICT");
  await expect(page.locator(".merge-banner")).toContainText("Merging feature");
  await expect(page.getByRole("dialog", { name: "Merge conflict" })).toBeVisible();
  await page.getByRole("button", { name: "Got it" }).click();

  await runCommand(page, "git merge --abort");
  await expect(page.getByRole("log")).toContainText("Merge aborted.");
  await expect(page.locator(".merge-banner")).toHaveCount(0);

  await runCommand(page, "git status");
  await expect(page.getByRole("log")).toContainText("nothing to commit, working tree clean");
  await expect(page.getByRole("log")).not.toContainText("You have unmerged paths.");
  await expect(page.getByText("Challenge complete.")).toHaveCount(0);
});

test("corrupt save falls back to a fresh seed without crashing", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/#/");
  await page.evaluate(() => localStorage.setItem("gitquest:v1", "not json{{{ garbage"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome to your first day" })).toBeVisible();
  await expect(page.getByLabel(/display name/i)).toBeVisible();
  await expect(page.getByText(/corrupted/i)).toHaveCount(0);

  // Prototype-pollution shaped save must not pollute Object.prototype either.
  await page.evaluate(() => localStorage.setItem("gitquest:v1", '{"__proto__":{"polluted":1}}'));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome to your first day" })).toBeVisible();
  const polluted = await page.evaluate(() => (({}) as Record<string, unknown>).polluted);
  expect(polluted).toBeUndefined();
  expect(pageErrors).toEqual([]);
});

test("oversized display name is rejected without breaking the layout", async ({ page }) => {
  await createProfile(page);
  await page.goto("/#/profile");
  await page.getByLabel(/display name/i).fill("A".repeat(10_000));
  await expect(page.getByText(/at most 30 characters/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /save and continue/i })).toBeDisabled();
  // The invalid name is mirrored in previews; none may widen the page.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    .toBe(true);
});

test("XSS payloads render inert", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const xss = () => page.evaluate(() => Reflect.get(window, "__xss"));

  // Display name payload (also exceeds the 30-char limit: honest rejection).
  const namePayload = "<img src=x onerror=window.__xss=1>";
  await page.goto("/#/");
  await page.getByLabel(/display name/i).fill(namePayload);
  await expect(page.getByText(/at most 30 characters/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /start your first day/i })).toBeDisabled();
  await expect(page.getByLabel(/display name/i)).toHaveValue(namePayload);
  expect(await xss()).toBeUndefined();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);

  // Recover with a valid profile, then try payloads as commit message + terminal input.
  await page.getByLabel(/display name/i).fill("Ada");
  await page.getByRole("button", { name: /start your first day/i }).click();
  await expect(page.getByRole("link", { name: "Start mission" })).toBeVisible();
  await openSandbox(page);
  await page.getByRole("button", { name: /Make a commit/ }).click();

  await page.getByRole("button", { name: "README.md", exact: true }).click();
  await page.getByRole("textbox", { name: "Line 3" }).fill("XSS probe.");
  await runCommand(page, "git add README.md");
  const commitPayload = "<script>window.__xss=1</script>";
  await runCommand(page, `git commit -m "${commitPayload}"`);
  await expect(page.getByRole("log")).toContainText(commitPayload);
  await expect(page.getByText(commitPayload).first()).toBeVisible();
  expect(await xss()).toBeUndefined();

  await runCommand(page, "git add <img src=x onerror=window.__xss=1>");
  await expect(page.getByRole("log")).toContainText("$ git add <img src=x onerror=window.__xss=1>");
  expect(await xss()).toBeUndefined();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
