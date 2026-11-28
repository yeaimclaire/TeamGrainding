import { defineConfig, devices } from "@playwright/test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const backendPort = 8013;
const webPort = 5183;
const chromeInstalled = existsSync(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
);
const databaseDirectory = mkdtempSync(join(tmpdir(), "grainding-browser-"));

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    channel:
      process.env.GRAINDING_CHROME_CHANNEL ||
      (chromeInstalled ? "chrome" : undefined),
    baseURL: `http://127.0.0.1:${webPort}`,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `.venv/bin/uvicorn backend.api:app --host 127.0.0.1 --port ${backendPort}`,
      env: {
        GRAINDING_DEMO_DATABASE_URL: `sqlite:///${join(databaseDirectory, "browser.sqlite3")}`,
        GRAINDING_SAMPLE_DATA:
          process.env.GRAINDING_BROWSER_SAMPLE_DATA ?? "base",
      },
      url: `http://127.0.0.1:${backendPort}/api/v1/me`,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
    {
      command: `npm run dev -- --port ${webPort} --strictPort`,
      env: { GRAINDING_API_ORIGIN: `http://127.0.0.1:${backendPort}` },
      url: `http://127.0.0.1:${webPort}`,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
  ],
});
