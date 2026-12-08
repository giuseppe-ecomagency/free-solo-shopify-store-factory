import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";

const DB = ".data/e2e.db";
for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) fs.rmSync(f, { force: true });
// Use CHROMIUM_PATH or the preinstalled browser when present; otherwise Playwright's own download.
const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  workers: 1,
  fullyParallel: false,
  reporter: [["list"], ["json", { outputFile: "artifacts/e2e-results.json" }]],
  use: { baseURL: "http://127.0.0.1:3100", trace: "off", launchOptions: executablePath ? { executablePath } : {} },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx next start -p 3100 -H 127.0.0.1",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      FACTORY_DB_PATH: DB,
      ADMIN_PASSWORD: "e2e-password-di-prova",
      SESSION_SECRET: "e2e-session-secret-di-prova-0123456789",
      CRON_SECRET: "e2e-cron-secret",
      QA_BASE_URL: "http://127.0.0.1:3100",
      APP_BASE_URL: "http://127.0.0.1:3100",
    },
  },
});
