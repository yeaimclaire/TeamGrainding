import { defineConfig, devices } from "@playwright/test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Screenshot run for the Bab IV report. Separate from the regular test suite:
//   npm run screenshots:report
// Two throwaway databases:
//   skenario: existing demo seed + extended sample records (read-only states)
//   alur:     base context only; every record is entered through the UI
const root = resolve(import.meta.dirname, "../..");
const ports = {
  skenarioApi: 8023,
  skenarioWeb: 5193,
  alurApi: 8024,
  alurWeb: 5194,
};
const databases = mkdtempSync(join(tmpdir(), "grainding-laporan-"));
const skenarioDb = `sqlite:///${join(databases, "skenario.sqlite3")}`;
const alurDb = `sqlite:///${join(databases, "alur.sqlite3")}`;
const chromeInstalled = existsSync(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
);

export const origins = {
  skenario: `http://127.0.0.1:${ports.skenarioWeb}`,
  alur: `http://127.0.0.1:${ports.alurWeb}`,
};

export default defineConfig({
  testDir: ".",
  testMatch: "report.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    deviceScaleFactor: 2,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    contextOptions: { reducedMotion: "reduce" },
    channel:
      process.env.GRAINDING_CHROME_CHANNEL ||
      (chromeInstalled ? "chrome" : undefined),
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `.venv/bin/uvicorn backend.api:app --host 127.0.0.1 --port ${ports.skenarioApi}`,
      cwd: root,
      env: {
        GRAINDING_DEMO_DATABASE_URL: skenarioDb,
        GRAINDING_SAMPLE_DATA: "extended",
      },
      url: `http://127.0.0.1:${ports.skenarioApi}/api/v1/me`,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
    {
      command: `.venv/bin/python scripts/screenshots/seed_alur.py ${alurDb} && .venv/bin/uvicorn backend.api:app --host 127.0.0.1 --port ${ports.alurApi}`,
      cwd: root,
      env: {
        GRAINDING_DEMO_DATABASE_URL: alurDb,
        GRAINDING_SAMPLE_DATA: "base",
      },
      url: `http://127.0.0.1:${ports.alurApi}/api/v1/me`,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${ports.skenarioWeb} --strictPort`,
      cwd: root,
      env: { GRAINDING_API_ORIGIN: `http://127.0.0.1:${ports.skenarioApi}` },
      url: origins.skenario,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${ports.alurWeb} --strictPort`,
      cwd: root,
      env: { GRAINDING_API_ORIGIN: `http://127.0.0.1:${ports.alurApi}` },
      url: origins.alur,
      gracefulShutdown: { signal: "SIGTERM", timeout: 2000 },
    },
  ],
});
