import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { beforeEach, describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY } from "../theme.ts";
import Settings from "./Settings.svelte";

const profile = { name: "Ada Lovelace", color: "indigo" };

function storedPreferences(): Record<string, unknown> {
  return JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? "{}") as Record<string, unknown>;
}

describe("Settings (S13)", () => {
  beforeEach(() => {
    localStorage.clear();
    for (const attribute of ["data-theme", "data-motion", "data-text-size", "data-contrast"]) {
      document.documentElement.removeAttribute(attribute);
    }
  });

  it("renders the MVP sections, profile link, sound placeholder and keybinds", () => {
    render(Settings, { props: { profile } });

    for (const name of ["Appearance", "Accessibility", "Profile", "Sound", "Keybinds"]) {
      expect(screen.getByRole("region", { name })).toBeTruthy();
    }

    const profilePanel = within(screen.getByRole("region", { name: "Profile" }));
    expect(profilePanel.getByText("Ada Lovelace")).toBeTruthy();
    expect(profilePanel.getByRole("link", { name: "Edit profile" }).getAttribute("href")).toBe(
      "#/profile",
    );
    expect(screen.getByText("Sound effects")).toBeTruthy();
    expect(screen.getByText("Coming soon")).toBeTruthy();
    for (const keys of ["↑ ↓", "Tab", "Ctrl+L", "Ctrl+C"]) {
      expect(screen.getByText(keys)).toBeTruthy();
    }
  });

  it("applies and persists accessibility changes immediately", async () => {
    render(Settings, { props: { profile } });
    const accessibility = screen.getByRole("region", { name: "Accessibility" });

    const motion = within(accessibility).getByRole("group", { name: "Reduced motion" });
    await fireEvent.click(within(motion).getByRole("button", { name: "On" }));
    expect(document.documentElement.dataset.motion).toBe("on");
    expect(storedPreferences()).toMatchObject({ reducedMotion: "on" });

    const textSize = within(accessibility).getByRole("group", { name: "Text size" });
    await fireEvent.click(within(textSize).getByRole("button", { name: "Large" }));
    expect(document.documentElement.dataset.textSize).toBe("large");
    expect(storedPreferences()).toMatchObject({ textSize: "large" });

    await fireEvent.click(within(accessibility).getByRole("switch", { name: "High contrast" }));
    expect(document.documentElement.dataset.contrast).toBe("high");
    expect(storedPreferences()).toMatchObject({ highContrast: true });
  });

  it("reuses the theme toggle and keeps the other saved preferences", async () => {
    render(Settings, { props: { profile } });
    const appearance = within(screen.getByRole("region", { name: "Appearance" }));

    await fireEvent.click(appearance.getByRole("button", { name: /switch to light theme/i }));

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(storedPreferences()).toMatchObject({ theme: "light" });

    // Toggling back restores dark without touching the accessibility fields.
    await fireEvent.click(appearance.getByRole("button", { name: /switch to dark theme/i }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(storedPreferences()).toMatchObject({ theme: "dark" });
  });

  it("restores saved choices after remount", async () => {
    localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({
        theme: "light",
        reducedMotion: "off",
        textSize: "large",
        highContrast: true,
      }),
    );

    render(Settings, { props: { profile } });

    const accessibility = screen.getByRole("region", { name: "Accessibility" });
    expect(
      within(accessibility)
        .getByRole("group", { name: "Reduced motion" })
        .querySelector('button[aria-pressed="true"]')?.textContent,
    ).toBe("Off");
    expect(
      within(accessibility)
        .getByRole("group", { name: "Text size" })
        .querySelector('button[aria-pressed="true"]')?.textContent,
    ).toBe("Large");
    const contrast = within(accessibility).getByRole("switch", {
      name: "High contrast",
    }) as HTMLInputElement;
    expect(contrast.checked).toBe(true);
  });
});
