import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:4321",
    channel: "msedge",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "pnpm build && pnpm preview",
      url: "http://localhost:4321",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // The site as it looks once installers are published. Vite allows a second server for one
      // project only when asked to.
      command:
        "node scripts/build.mjs --config e2e/published.config.json --out dist-published && vite preview --outDir dist-published --port 4322 --strictPort --bypass-lock",
      url: "http://localhost:4322",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
