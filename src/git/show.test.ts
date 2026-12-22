import { describe, expect, it } from "vitest";
import { createCommit } from "./commit.ts";
import { stageFile, writeFile } from "./repository.ts";
import { seedPulseRepository } from "./seed.ts";
import { showCommit } from "./show.ts";

function editedSeed() {
  const seeded = seedPulseRepository();
  return createCommit(
    stageFile(writeFile(seeded, "README.md", "# Pulse\n\nChanged notes.\n"), "README.md"),
    "Update readme",
    { id: "c000001", author: "Ada", timestamp: "2026-01-02T10:00:00.000Z" },
  );
}

describe("showCommit", () => {
  it("shows commit metadata, message and the diff against the parent", () => {
    const output = showCommit(editedSeed(), "HEAD");

    expect(output).toContain("commit c000001");
    expect(output).toContain("Author: Ada");
    expect(output).toContain("Date:   2026-01-02T10:00:00.000Z");
    expect(output).toContain("    Update readme");
    expect(output).toContain("diff --git a/README.md b/README.md");
    expect(output).toContain("+Changed notes.");
    expect(output).not.toContain("diff --git a/index.html");
  });

  it("shows a root commit as all-new files", () => {
    const output = showCommit(seedPulseRepository());
    expect(output).toContain("+      <h1>Welcome to Pulse</h1>");
  });

  it("resolves refs and rejects unknown ones", () => {
    expect(showCommit(editedSeed(), "HEAD~1")).toContain("Initial project");
    expect(() => showCommit(editedSeed(), "nope")).toThrow(/unknown revision/);
  });
});
