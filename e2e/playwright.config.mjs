import { fileURLToPath } from "node:url";

import { defineConfig } from "@playwright/test";

const port = 3190;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.mjs",
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 1600, height: 900 },
    // Route interception must see every request to the LINE proxy.
    serviceWorkers: "block"
  },
  webServer: {
    command: `node .yarn/releases/yarn-3.3.1.cjs dev --hostname 127.0.0.1 --port ${port}`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: baseURL,
    timeout: 120_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" }
  }
});
