import { defineConfig } from "@playwright/test";

/**
 * E2E runs against a production preview build, separately from the
 * `npm run check` gate (PLAN.md §5). Browsers are installed on demand with
 * `npx playwright install chromium`.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:4173",
  },
  webServer: {
    command: "npm run build && npm run preview -- --port 4173 --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
