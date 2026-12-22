import { expect, type Page } from "@playwright/test";

/** Create a fresh guest profile and land on Headquarters. */
export async function createProfile(page: Page) {
  await page.goto("/#/");
  await page.getByLabel(/display name/i).fill("Ada");
  await page.getByRole("button", { name: /start your first day/i }).click();
  await expect(page.getByRole("link", { name: "Start mission" })).toBeVisible();
}

/** Open the S6 sandbox from the primary navigation. */
export async function openSandbox(page: Page) {
  await page.getByRole("link", { name: "Sandbox", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Sandbox\b/ })).toBeVisible();
}

/** Type one command into the sandbox terminal and run it. */
export async function runCommand(page: Page, command: string) {
  await page.getByLabel(/terminal command/i).fill(command);
  await page.keyboard.press("Enter");
}
