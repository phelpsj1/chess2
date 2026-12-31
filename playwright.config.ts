import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;
const url = process.env.E2E_URL ?? `http://localhost:${PORT}/chess2`;

// Runs against a production build: `npm run build` first.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 30_000,
  use: {
    baseURL: url.replace(/\/*$/, "/"),
    // Keeps test games on a deployed site out of the record of finished games.
    extraHTTPHeaders: process.env.E2E_URL ? { "x-chess2-test": "1" } : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, grepInvert: /@timing/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
    // Compares several screens to the tenth of a second, which needs a computer with nothing else to do
    {
      name: "timing", use: { ...devices["Desktop Chrome"] }, grep: /@timing/,
      workers: 1, dependencies: ["desktop", "phone"],
    },
  ],
  webServer: process.env.E2E_URL
    ? undefined
    : { command: `npx next start -p ${PORT}`, port: PORT, reuseExistingServer: false, env: { GAMES_KEY: "test-key" } },
});
