import { defineConfig } from "@playwright/test";
import { auditBaseUrl, auditWorkers } from "./e2e/public-audit/env";
import { devicesForSuite } from "./e2e/public-audit/devices";

const selected = devicesForSuite();

export default defineConfig({
  testDir: "./e2e/public-audit/tests",
  fullyParallel: false,
  workers: auditWorkers(),
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 12_000 },
  reporter: [["list"], ["./e2e/public-audit/reporter.ts"]],
  globalSetup: "./e2e/public-audit/global-setup.ts",
  globalTeardown: "./e2e/public-audit/global-teardown.ts",
  outputDir: "./playwright-audit/test-output",
  use: {
    baseURL: auditBaseUrl(),
    headless: true,
    trace: {
      mode: "retain-on-failure",
      screenshots: false,
      snapshots: true,
      sources: true,
    },
    video: "off",
    screenshot: "off",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    ignoreHTTPSErrors: false,
  },
  projects: selected.map((device) => ({
    name: device.id,
    metadata: {
      deviceId: device.id,
      category: device.category,
      functional: device.functional,
      landscape: Boolean(device.landscape),
      label: device.label,
      requested: device.requested,
    },
    use: device.use,
  })),
});
