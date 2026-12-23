import fs from "node:fs";
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { deviceById } from "./devices";
import { screenshotDir } from "./paths";
import { recordConsole, recordPerformance, recordScreenshot } from "./store";

export type PageMonitor = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: Array<{ url: string; status?: number; error?: string }>;
  requestCount: number;
  transferredBytes: number;
};

export function attachMonitor(page: Page): PageMonitor {
  const monitor: PageMonitor = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    requestCount: 0,
    transferredBytes: 0,
  };
  page.on("console", (msg) => {
    if (msg.type() === "error") monitor.consoleErrors.push(msg.text());
  });
  page.on("pageerror", (error) => {
    monitor.pageErrors.push(error.message);
  });
  page.on("request", () => {
    monitor.requestCount += 1;
  });
  page.on("response", async (response) => {
    const status = response.status();
    const url = response.url();
    if (status >= 400) monitor.failedRequests.push({ url, status });
    const length = Number(response.headers()["content-length"] ?? 0);
    if (Number.isFinite(length)) monitor.transferredBytes += length;
  });
  page.on("requestfailed", (request) => {
    monitor.failedRequests.push({ url: request.url(), error: request.failure()?.errorText });
  });
  return monitor;
}

export function monitorHasReactLoop(monitor: PageMonitor): boolean {
  const haystack = [...monitor.consoleErrors, ...monitor.pageErrors].join("\n");
  return /Maximum update depth exceeded|Minified React error #185|React error #185/i.test(haystack);
}

export async function waitForFontsAndImages(page: Page) {
  await page.evaluate(async () => {
    const timeout = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    if (document.fonts?.ready) await Promise.race([document.fonts.ready.then(() => undefined), timeout(3000)]);
    const visible = Array.from(document.images).filter((img) => {
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight + 80;
    });
    await Promise.all(
      visible.map((img) =>
        img.complete
          ? Promise.resolve()
          : Promise.race([
              new Promise<void>((resolve) => {
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
              }),
              timeout(4000),
            ])
      )
    );
  });
}

export async function waitForSearchReady(page: Page) {
  await page.getByRole("textbox", { name: "Buscar por nombre, localidad o provincia" }).waitFor({ state: "visible" });
  await page.getByRole("heading", { name: "Complejos" }).waitFor({ state: "visible" });
  await page.locator("svg.animate-spin").first().waitFor({ state: "hidden", timeout: 10_000 }).catch(() => undefined);
  await waitForFontsAndImages(page);
}

export async function waitForTurnosReady(page: Page) {
  await page.getByRole("link", { name: "Turnos" }).waitFor({ state: "visible" });
  await page.getByText("Cargando horarios").waitFor({ state: "hidden", timeout: 12_000 }).catch(() => undefined);
  await page.getByText("Consultando horarios…").waitFor({ state: "hidden", timeout: 12_000 }).catch(() => undefined);
  await page
    .locator("button[aria-pressed]")
    .first()
    .waitFor({ state: "visible", timeout: 12_000 })
    .catch(() => undefined);
  await page
    .waitForFunction(
      () =>
        Array.from(document.querySelectorAll("button[aria-pressed]")).some((button) =>
          /libre|Completo|Sin agenda|Cerrado/i.test(button.textContent ?? "")
        ),
      undefined,
      { timeout: 12_000 }
    )
    .catch(() => undefined);
  await waitForFontsAndImages(page);
}

export async function waitForInfoReady(page: Page) {
  await page.getByRole("link", { name: "Información" }).waitFor({ state: "visible" });
  await waitForFontsAndImages(page);
}

export async function captureShot(
  page: Page,
  testInfo: TestInfo,
  name: string,
  options: { fullPage?: boolean; scenario: string; pageName: string }
) {
  const device = deviceById(String(testInfo.project.metadata.deviceId ?? testInfo.project.name));
  const file = path.join(screenshotDir(device.category, device.id), `${name}.png`);
  await page.screenshot({
    path: file,
    fullPage: Boolean(options.fullPage),
    animations: "disabled",
    caret: "hide",
  });
  const relative = path.relative(path.resolve(process.cwd(), "playwright-audit"), file).replace(/\\/g, "/");
  recordScreenshot({
    device: device.id,
    category: device.category,
    page: options.pageName,
    scenario: options.scenario,
    name,
    path: relative,
    fullPage: Boolean(options.fullPage),
    capturedAt: new Date().toISOString(),
  });
  return relative;
}

export async function collectLabMetrics(page: Page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const paints = performance.getEntriesByType("paint");
    const lcpEntries = performance.getEntriesByType("largest-contentful-paint");
    const cls = performance.getEntriesByType("layout-shift") as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>;
    const lcp = lcpEntries.length ? lcpEntries[lcpEntries.length - 1].startTime : null;
    const clsValue = cls.reduce((sum, entry) => sum + (!entry.hadRecentInput ? entry.value ?? 0 : 0), 0);
    return {
      kind: "laboratorio",
      navigationMs: nav ? Math.round(nav.duration) : null,
      domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      firstPaintMs: paints.find((entry) => entry.name === "first-paint")?.startTime ?? null,
      firstContentfulPaintMs: paints.find((entry) => entry.name === "first-contentful-paint")?.startTime ?? null,
      lcpMs: lcp == null ? null : Math.round(lcp),
      cls: Number(clsValue.toFixed(4)),
      lcpSupported: lcpEntries.length > 0 || "LargestContentfulPaint" in window,
      clsSupported: "LayoutShift" in window,
    };
  });
}

export async function persistMonitor(testInfo: TestInfo, pageName: string, scenario: string, monitor: PageMonitor, metrics?: unknown) {
  const device = deviceById(String(testInfo.project.metadata.deviceId ?? testInfo.project.name));
  recordConsole({
    device: device.id,
    page: pageName,
    scenario,
    consoleErrors: monitor.consoleErrors,
    pageErrors: monitor.pageErrors,
    failedRequests: monitor.failedRequests,
    requestCount: monitor.requestCount,
  });
  if (metrics) {
    recordPerformance({
      device: device.id,
      page: pageName,
      scenario,
      requestCount: monitor.requestCount,
      transferredBytes: monitor.transferredBytes,
      metrics,
    });
  }
}

export function fileExists(file: string) {
  return fs.existsSync(file);
}
