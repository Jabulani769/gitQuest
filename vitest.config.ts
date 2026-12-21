import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["src/**/*.test.ts", "src/**/types.ts", "src/ui/testing-setup.ts"],
    },
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["src/git/**/*.test.ts", "src/game/**/*.test.ts"],
        },
      },
      {
        plugins: [svelte()],
        resolve: {
          conditions: ["browser"],
        },
        test: {
          name: "component",
          environment: "jsdom",
          include: ["src/ui/**/*.test.ts", "src/components/**/*.test.ts"],
          setupFiles: ["src/ui/testing-setup.ts"],
        },
      },
    ],
  },
});
