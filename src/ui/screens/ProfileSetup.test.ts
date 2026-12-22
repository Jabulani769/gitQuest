import { fireEvent, render, screen } from "@testing-library/svelte";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyEvidence } from "../../game/mission01.ts";
import { seedPulseRepository } from "../../git/seed.ts";
import { THEME_STORAGE_KEY } from "../../ui/theme.ts";
import ProfileSetup from "./ProfileSetup.svelte";

const repository = seedPulseRepository();
const evidence = createEmptyEvidence();

describe("ProfileSetup (S1)", () => {
  it("shows inline validation and disables submit for a one-character name", async () => {
    render(ProfileSetup, {
      props: { initialProfile: null, onSubmit: vi.fn(), repository, evidence },
    });
    const input = screen.getByLabelText(/display name/i);

    await fireEvent.input(input, { target: { value: "A" } });

    expect(screen.getByRole("alert").textContent).toContain("at least 2 characters");
    const submit = screen.getByRole("button", { name: /start your first day/i });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
  });

  it("tells a new player that progress is visible to the team lead", () => {
    render(ProfileSetup, {
      props: { initialProfile: null, onSubmit: vi.fn(), repository, evidence },
    });

    expect(screen.getByText(/progress is visible to the team lead/i)).toBeTruthy();
  });

  it("submits a valid name with the chosen colour", async () => {
    const onSubmit = vi.fn();
    render(ProfileSetup, {
      props: { initialProfile: null, onSubmit, repository, evidence },
    });
    const input = screen.getByLabelText(/display name/i);

    await fireEvent.input(input, { target: { value: "Ada" } });
    await fireEvent.click(screen.getByRole("button", { name: "Teal" }));
    await fireEvent.click(screen.getByRole("button", { name: /start your first day/i }));

    expect(onSubmit).toHaveBeenCalledWith({ name: "Ada", color: "teal" });
  });

  it("shows Save and continue plus a way back for a returning player", () => {
    render(ProfileSetup, {
      props: {
        initialProfile: { name: "Grace", color: "purple" },
        onSubmit: vi.fn(),
        repository,
        evidence,
      },
    });

    expect(screen.getByRole("heading", { name: "Your profile" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save and continue" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start your first day" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Headquarters" }).getAttribute("href")).toBe(
      "#/hq",
    );
    // Global nav is present too, so every in-game area is reachable from here.
    expect(screen.getByRole("link", { name: "Sandbox" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("#/settings");
  });

  it("prefills a returning player's profile", () => {
    render(ProfileSetup, {
      props: {
        initialProfile: { name: "Grace", color: "purple" },
        onSubmit: vi.fn(),
        repository,
        evidence,
      },
    });

    const input = screen.getByLabelText(/display name/i) as HTMLInputElement;
    expect(input.value).toBe("Grace");
    expect(screen.getAllByText("GR").length).toBeGreaterThan(0);
  });

  it("keeps the character counter in sync while editing", async () => {
    render(ProfileSetup, {
      props: {
        initialProfile: { name: "Grace", color: "purple" },
        onSubmit: vi.fn(),
        repository,
        evidence,
      },
    });

    expect(screen.getByText("5 / 30")).toBeTruthy();
    await fireEvent.input(screen.getByLabelText(/display name/i), { target: { value: "Ada" } });
    expect(screen.getByText("3 / 30")).toBeTruthy();
  });

  it("shows badges, git skills and recent activity in the v2 side columns", () => {
    render(ProfileSetup, {
      props: {
        initialProfile: { name: "Grace", color: "purple" },
        onSubmit: vi.fn(),
        repository,
        evidence,
      },
    });

    expect(screen.getByRole("region", { name: "Badges" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Recent activity" })).toBeTruthy();
    expect(screen.getByText("Git skills")).toBeTruthy();
    expect(screen.getByText("Joined Northstar Labs")).toBeTruthy();
  });

  it("tracks sandbox mission progress and allocates badges from it", () => {
    render(ProfileSetup, {
      props: {
        initialProfile: { name: "Grace", color: "purple" },
        onSubmit: vi.fn(),
        repository,
        evidence,
        sandboxCompleted: ["branch-and-commit", "merge-branch"],
      },
    });

    expect(screen.getByText("2 of 29 missions")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Mission path progress" })).toBeTruthy();
    expect(screen.getByText("Branch out")).toBeTruthy();
    expect(screen.getByText("Completed: Work on a branch")).toBeTruthy();
  });

  it("confirms a returning player's save in place with the saved details", async () => {
    const onSubmit = vi.fn();
    render(ProfileSetup, {
      props: {
        initialProfile: { name: "Grace", color: "purple" },
        onSubmit,
        repository,
        evidence,
      },
    });

    await fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    expect(onSubmit).toHaveBeenCalledWith({ name: "Grace", color: "purple" });
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Profile saved");
    expect(status.textContent).toContain("Grace");
  });

  it("rejects names over 30 characters", async () => {
    render(ProfileSetup, {
      props: { initialProfile: null, onSubmit: vi.fn(), repository, evidence },
    });
    const input = screen.getByLabelText(/display name/i);

    await fireEvent.input(input, { target: { value: "x".repeat(31) } });

    expect(screen.getByRole("alert").textContent).toContain("at most 30 characters");
  });

  describe("theme toggle on first-run setup", () => {
    beforeEach(() => {
      localStorage.clear();
      document.documentElement.dataset.theme = "dark";
    });

    function themeButton() {
      return screen.getByRole("button", { name: /theme/i });
    }

    it("renders the toggle and flips data-theme, persisting the choice", async () => {
      render(ProfileSetup, {
        props: { initialProfile: null, onSubmit: vi.fn(), repository, evidence },
      });

      expect(themeButton().getAttribute("aria-pressed")).toBe("false");
      expect(themeButton().getAttribute("aria-label")).toBe("Switch to light theme");

      await fireEvent.click(themeButton());

      expect(document.documentElement.dataset.theme).toBe("light");
      expect(themeButton().getAttribute("aria-pressed")).toBe("true");
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify({ theme: "light" }));
    });

    it("restores the stored choice after remount", async () => {
      const first = render(ProfileSetup, {
        props: { initialProfile: null, onSubmit: vi.fn(), repository, evidence },
      });
      await fireEvent.click(themeButton());
      first.unmount();

      render(ProfileSetup, {
        props: { initialProfile: null, onSubmit: vi.fn(), repository, evidence },
      });

      expect(themeButton().getAttribute("aria-pressed")).toBe("true");
      expect(themeButton().getAttribute("aria-label")).toBe("Switch to dark theme");
    });
  });
});
