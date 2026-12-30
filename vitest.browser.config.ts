import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

/**
 * Browser UI suite: mounts mocked table states in real Chromium, Firefox and
 * WebKit (Safari's engine) and asserts layout and computed style.
 *
 * Run with `npm run test:ui`. Limit to one engine with
 * `npm run test:ui -- --project=webkit` (or chromium / firefox).
 */
export default defineConfig({
  test: {
    include: ["__tests__/uiBrowser/**/*.browser.test.ts"],
    setupFiles: ["__tests__/uiBrowser/setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      screenshotFailures: false,
      instances: [
        { browser: "chromium" },
        { browser: "firefox" },
        { browser: "webkit" },
      ],
    },
  },
});
