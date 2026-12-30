import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas PWA siempre contra un servidor local (dev), nunca contra
 * producción: a diferencia de la auditoría pública, acá se registra un
 * service worker y se prueba el comportamiento offline.
 */
export default defineConfig({
  testDir: "./e2e/pwa",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // El dev server tarda en compilar cada ruta en frío (decenas de segundos):
  // los timeouts holgados son a propósito, no un fallback.
  timeout: 300_000,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    headless: true,
    trace: "retain-on-failure",
    screenshot: "off",
    video: "off",
    actionTimeout: 30_000,
    navigationTimeout: 180_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 3100 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3100/jugar",
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
