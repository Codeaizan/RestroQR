import { defineConfig } from "@playwright/test";

const port = process.env.RESTROQR_TEST_PORT ?? "3101";
const baseURL = "http://127.0.0.1:" + port;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 12_000 },
  use: { baseURL, channel: process.env.RESTROQR_BROWSER || "chrome", screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port " + port,
    url: baseURL,
    env: { RESTROQR_TEST: "1", SUPABASE_SECRET_KEY: "", APP_URL: "", RESTRO_DEMO: "1", NEXT_TELEMETRY_DISABLED: "1" },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
