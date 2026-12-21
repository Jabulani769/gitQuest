import type { CreateCommitOptions } from "./commit.ts";
import { createCommit } from "./commit.ts";
import { createRepository, stageFile, writeFile } from "./repository.ts";
import type { FileMap, RepositoryState } from "./types.ts";

/** Deterministic defaults for the Pulse seed commit; callers may override any field. */
export const SEED_COMMIT_ID = "a1b2c3d";
export const SEED_AUTHOR = "Maya";
export const SEED_TIMESTAMP = "2026-01-01T09:00:00.000Z";
export const SEED_COMMIT_MESSAGE = "Initial project";
export const PLACEHOLDER_HEADING = "Welcome to Pulse";

const SEED_FILES: ReadonlyArray<readonly [string, string]> = [
  [
    "index.html",
    [
      "<!doctype html>",
      '<html lang="en">',
      "  <head>",
      '    <meta charset="UTF-8" />',
      "    <title>Pulse</title>",
      '    <link rel="stylesheet" href="style.css" />',
      "  </head>",
      "  <body>",
      "    <main>",
      `      <h1>${PLACEHOLDER_HEADING}</h1>`,
      "      <p>Pulse keeps your team's work in one place.</p>",
      "    </main>",
      '    <script src="app.js"></script>',
      "  </body>",
      "</html>",
      "",
    ].join("\n"),
  ],
  [
    "style.css",
    ["body {", "  font-family: system-ui, sans-serif;", "  margin: 2rem;", "}", ""].join("\n"),
  ],
  ["app.js", ['console.log("Pulse loaded");', ""].join("\n")],
  ["README.md", ["# Pulse", "", "Pulse keeps your team's work in one place.", ""].join("\n")],
];

/**
 * The deterministic starting repository for Mission 01 (docs/05 §2):
 * flat tree, one initial commit on `main`, index seeded from that snapshot,
 * working tree clean. The player's commit is their first contribution,
 * not the repository's first commit.
 */
export function seedPulseRepository(
  commitOptions: Partial<CreateCommitOptions> = {},
): RepositoryState {
  const files: FileMap = new Map(SEED_FILES);
  let state = createRepository();
  for (const path of files.keys()) {
    state = writeFile(state, path, files.get(path) ?? "");
    state = stageFile(state, path);
  }
  return createCommit(state, SEED_COMMIT_MESSAGE, {
    id: SEED_COMMIT_ID,
    author: SEED_AUTHOR,
    timestamp: SEED_TIMESTAMP,
    ...commitOptions,
  });
}
