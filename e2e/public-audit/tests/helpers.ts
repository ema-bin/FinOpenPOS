import type { Page, TestInfo } from "@playwright/test";
import { clubPaths } from "../env";

export function isFunctional(testInfo: TestInfo) {
  return Boolean(testInfo.project.metadata.functional);
}

export async function openPath(page: Page, path: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      return;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (!/HTTP2|ERR_CONNECTION|Timeout|net::/i.test(message) || attempt === 2) throw error;
    }
  }
  throw lastError;
}

export async function waitForPublicApi(page: Page, fragment: string, timeout = 8_000) {
  return page
    .waitForResponse((response) => response.url().includes(fragment) && response.ok(), { timeout })
    .catch(() => undefined);
}

export function paths() {
  return clubPaths();
}
