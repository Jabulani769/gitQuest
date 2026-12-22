import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import InfoModal from "./InfoModal.svelte";

function renderModal(overrides: Record<string, unknown> = {}) {
  const props = {
    open: true,
    title: "Merge conflict",
    paragraphs: ["The merge stopped because both branches changed the same lines."],
    onClose: vi.fn(),
    ...overrides,
  };
  render(InfoModal, { props });
  return props;
}

describe("InfoModal", () => {
  it("renders nothing while closed", () => {
    renderModal({ open: false });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders the title, paragraphs, code block and notes", () => {
    renderModal({
      codeLines: ["<<<<<<< HEAD", "your version", "=======", "incoming version"],
      notes: ["Remove the markers, then stage the file."],
    });

    expect(screen.getByRole("dialog", { name: "Merge conflict" })).toBeTruthy();
    expect(
      screen.getByText("The merge stopped because both branches changed the same lines."),
    ).toBeTruthy();
    expect(screen.getByText(/<<<<<<< HEAD/)).toBeTruthy();
    expect(screen.getByText("Remove the markers, then stage the file.")).toBeTruthy();
  });

  it("closes from the close button", async () => {
    const props = renderModal();

    await fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", async () => {
    const props = renderModal();

    await fireEvent.keyDown(window, { key: "Escape" });

    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("runs the primary action", async () => {
    const onPrimary = vi.fn();
    renderModal({ primaryLabel: "Start practicing", onPrimary });

    await fireEvent.click(screen.getByRole("button", { name: "Start practicing" }));

    expect(onPrimary).toHaveBeenCalledTimes(1);
  });
});
