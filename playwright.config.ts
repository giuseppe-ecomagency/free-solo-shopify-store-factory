import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";

const DB = ".data/e2e.db";
// E2E_PORT lets several checkouts run the suite on the same machine without clashing (default 3100).
const PORT = Number(process.env.E2E_PORT) || 3100;
const BASE = `http://127.0.0.1:${PORT}`;
// On a busy machine the server start and the server actions can exceed the defaults: both waits are configurable.
const SERVER_TIMEOUT = Number(process.env.E2E_SERVER_TIMEOUT) || 60_000;
const EXPECT_TIMEOUT = Number(process.env.E2E_EXPECT_TIMEOUT) || 5_000;
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) fs.rmSync(f, { force: true });
// Use CHROMIUM_PATH or the preinstalled browser when present; otherwise Playwright's own download.
const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: EXPECT_TIMEOUT },
  workers: 1,
  fullyParallel: false,
  reporter: [["list"], ["json", { outputFile: "artifacts/e2e-results.json" }]],
  use: { baseURL: BASE, trace: "off", launchOptions: executablePath ? { executablePath } : {} },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -p ${PORT} -H 127.0.0.1`,
    url: `${BASE}/login`,
    reuseExistingServer: false,
    timeout: SERVER_TIMEOUT,
    env: {
      FACTORY_DB_PATH: DB,
      ADMIN_PASSWORD: "e2e-password-di-prova",
      SESSION_SECRET: "e2e-session-secret-di-prova-0123456789",
      CRON_SECRET: "e2e-cron-secret",
      QA_BASE_URL: BASE,
      APP_BASE_URL: BASE,
    },
  },
});
