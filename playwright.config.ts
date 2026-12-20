import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    locale: "ar-EG",
    // Set PLAYWRIGHT_CHROME_PATH to use an installed Chrome instead of Playwright's bundled build.
    launchOptions: process.env.PLAYWRIGHT_CHROME_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH } : undefined
  },
  webServer: process.env.BASE_URL ? undefined : { command: "npm run start", port: 3000, reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } }
  ]
});
