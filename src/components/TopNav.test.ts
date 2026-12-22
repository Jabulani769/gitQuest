import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { THEME_STORAGE_KEY } from "../ui/theme.ts";
import TopNav from "./TopNav.svelte";

const profile = { name: "Ada", color: "indigo" };

function toggleButton() {
  return screen.getByRole("button", { name: /theme/i });
}

describe("TopNav navigation", () => {
  it("links to the Settings screen from the primary nav", () => {
    render(TopNav, { props: { profile } });

    const settings = screen.getByRole("link", { name: "Settings" });
    expect(settings.getAttribute("href")).toBe("#/settings");
  });
});

describe("TopNav theme toggle", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = "dark";
  });

  it("defaults to dark with aria-pressed=false", () => {
    render(TopNav, { props: { profile } });

    const button = toggleButton();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe("Switch to light theme");
  });

  it("flips data-theme on <html> and persists the choice separately from the game save", async () => {
    render(TopNav, { props: { profile } });

    await fireEvent.click(toggleButton());

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(toggleButton().getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify({ theme: "light" }));
    expect(localStorage.getItem("gitquest:v1")).toBeNull();
  });

  it("restores the stored choice after remount", async () => {
    const first = render(TopNav, { props: { profile } });
    await fireEvent.click(toggleButton());
    first.unmount();

    render(TopNav, { props: { profile } });
    expect(toggleButton().getAttribute("aria-pressed")).toBe("true");
    expect(toggleButton().getAttribute("aria-label")).toBe("Switch to dark theme");
  });

  it("toggles back to dark on a second activation", async () => {
    render(TopNav, { props: { profile } });

    await fireEvent.click(toggleButton());
    await fireEvent.click(toggleButton());

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(toggleButton().getAttribute("aria-pressed")).toBe("false");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify({ theme: "dark" }));
  });

  it("is keyboard operable: focusing and pressing Enter toggles the theme", async () => {
    const user = userEvent.setup();
    render(TopNav, { props: { profile } });
    const button = toggleButton() as HTMLButtonElement;
    expect(button.type).toBe("button");

    button.focus();
    expect(document.activeElement).toBe(button);

    await user.keyboard("{Enter}");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("falls back to dark when the stored preference is corrupt", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "not json{{{");

    render(TopNav, { props: { profile } });

    expect(toggleButton().getAttribute("aria-pressed")).toBe("false");
  });
});
