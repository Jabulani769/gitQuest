import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import BadgeCelebration from "./BadgeCelebration.svelte";

describe("BadgeCelebration", () => {
  it("announces an earned badge and can be dismissed", async () => {
    const onDismiss = vi.fn();
    render(BadgeCelebration, {
      props: {
        badge: { id: "branch-out", label: "Branch out", status: "earned" },
        onDismiss,
      },
    });

    expect(screen.getByText("Badge earned")).toBeTruthy();
    expect(screen.getByText("Branch out")).toBeTruthy();
    expect(screen.getByText("Added to your profile.")).toBeTruthy();

    await fireEvent.click(screen.getByRole("button", { name: "Nice!" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("renders nothing while the queue is empty", () => {
    render(BadgeCelebration, { props: { badge: null, onDismiss: vi.fn() } });

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
