import { expect, test } from "@playwright/test";
import { createProfile } from "./helpers.ts";

test("settings preferences apply instantly and persist across reload", async ({ page }) => {
  await createProfile(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-motion", "system");
  await expect(html).toHaveAttribute("data-text-size", "comfortable");
  await expect(html).toHaveAttribute("data-contrast", "normal");

  // Theme reuses the existing toggle behaviour.
  const appearance = page.getByRole("region", { name: "Appearance" });
  await appearance.getByRole("button", { name: /switch to light theme/i }).click();
  await expect(html).toHaveAttribute("data-theme", "light");

  const accessibility = page.getByRole("region", { name: "Accessibility" });
  await accessibility
    .getByRole("group", { name: "Reduced motion" })
    .getByRole("button", { name: "On", exact: true })
    .click();
  await expect(html).toHaveAttribute("data-motion", "on");

  await accessibility
    .getByRole("group", { name: "Text size" })
    .getByRole("button", { name: "Large", exact: true })
    .click();
  await expect(html).toHaveAttribute("data-text-size", "large");

  await accessibility.getByRole("switch", { name: "High contrast" }).click();
  await expect(html).toHaveAttribute("data-contrast", "high");

  await page.reload();

  // Applied from storage on load, before the screen renders.
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(html).toHaveAttribute("data-motion", "on");
  await expect(html).toHaveAttribute("data-text-size", "large");
  await expect(html).toHaveAttribute("data-contrast", "high");

  // The controls show the restored values too.
  await expect(
    page
      .getByRole("region", { name: "Appearance" })
      .getByRole("button", { name: /switch to dark theme/i }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page
      .getByRole("region", { name: "Accessibility" })
      .getByRole("group", { name: "Reduced motion" })
      .getByRole("button", { name: "On", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("switch", { name: "High contrast" })).toBeChecked();
});
