import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["__tests__/setup.ts"],
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "__tests__/helpers/**",
      "__tests__/simulation/**",
      "__tests__/uiBrowser/**",
    ],
  },
});
