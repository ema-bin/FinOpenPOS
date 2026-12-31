import { defineConfig } from "@playwright/test";

/** Routing por dominio contra el build local. Requiere `npm run build` antes. */
export default defineConfig({
  testDir: "./e2e/hosts",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:3101" },
  webServer: {
    command: "npm run start -- --port 3101 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3101/home",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
