import { test, expect } from "@playwright/test";
import { auditAccessibility } from "../a11y";
import { auditResponsive } from "../responsive";
import {
  attachMonitor,
  captureShot,
  collectLabMetrics,
  persistMonitor,
  waitForInfoReady,
  waitForSearchReady,
  waitForTurnosReady,
} from "../session";
import { recordScenario } from "../store";
import { openPath, paths } from "./helpers";

const pages = [
  { id: "buscador", path: () => paths().search, wait: waitForSearchReady, viewport: "01-buscador-viewport", full: "02-buscador-full" },
  { id: "inicio", path: () => paths().home, wait: waitForTurnosReady, viewport: "03-inicio-viewport", full: "04-inicio-completo" },
  { id: "turnos", path: () => paths().turnos, wait: waitForTurnosReady, viewport: "03-turnos-inicial", full: "04-turnos-completo" },
  { id: "informacion", path: () => paths().info, wait: waitForInfoReady, viewport: "12-informacion-inicial", full: "13-informacion-completa" },
] as const;

test.describe("cobertura visual", () => {
  for (const item of pages) {
    test(`captura ${item.id}`, async ({ page }, testInfo) => {
      const monitor = attachMonitor(page);
      const started = Date.now();
      await openPath(page, item.path());
      await item.wait(page);
      const viewportShot = await captureShot(page, testInfo, item.viewport, {
        scenario: `visual-${item.id}`,
        pageName: item.id,
      });
      await captureShot(page, testInfo, item.full, {
        fullPage: true,
        scenario: `visual-${item.id}`,
        pageName: item.id,
      });
      await auditResponsive(page, testInfo, item.id, `visual-${item.id}`, viewportShot);
      if (testInfo.project.metadata.functional) {
        await auditAccessibility(page, testInfo, item.id, `visual-${item.id}`);
        await page.keyboard.press("Tab");
        const focus = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return { tag: "body", outline: "" };
          const style = window.getComputedStyle(el);
          return { tag: el.tagName, outline: `${style.outlineStyle} ${style.outlineWidth}` };
        });
        recordScenario({
          id: `teclado-${item.id}`,
          page: item.id,
          device: testInfo.project.name,
          scenario: `Navegación por teclado en ${item.id}`,
          status: "passed",
          detail: JSON.stringify(focus),
        });
      }
      const metrics = await collectLabMetrics(page);
      await persistMonitor(testInfo, item.id, `visual-${item.id}`, monitor, {
        ...metrics,
        usefulContentMs: Date.now() - started,
      });
      const body = await page.locator("body").innerText();
      expect(body).not.toMatch(/Application error|Maximum update depth exceeded/i);
      recordScenario({
        id: `visual-${item.id}`,
        page: item.id,
        device: testInfo.project.name,
        scenario: `Captura visual de ${item.id}`,
        status: "passed",
        screenshot: viewportShot,
      });
    });
  }

  test("detalle en orientación horizontal", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.metadata.landscape, "La captura horizontal se ejecuta en el perfil landscape.");
    await openPath(page, `${paths().turnos}?vista=disponibles`);
    await waitForTurnosReady(page);
    await captureShot(page, testInfo, "03-turnos-horizontal", { scenario: "landscape", pageName: "turnos" });
    const slot = page.locator("article button").first();
    if (await slot.count()) {
      await slot.click();
      await page.getByRole("dialog").waitFor({ state: "visible" });
      await captureShot(page, testInfo, "11-turnos-detalle-horizontal", { scenario: "landscape-detalle", pageName: "turnos" });
      await page.getByRole("dialog").getByRole("button", { name: "Cerrar" }).click();
    }
    recordScenario({
      id: "landscape",
      page: "turnos",
      device: testInfo.project.name,
      scenario: "Turnos y detalle en orientación horizontal",
      status: "passed",
    });
  });
});
