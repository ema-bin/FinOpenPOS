import { test, expect } from "@playwright/test";
import { addDaysIso, todayInAuditZone } from "../dates";
import { captureShot, waitForTurnosReady } from "../session";
import { recordFinding, recordScenario } from "../store";
import { openPath, paths } from "./helpers";

test.describe("calendario mobile", () => {
  test("mide el calendario horizontal", async ({ page }, testInfo) => {
    test.skip(testInfo.project.metadata.category !== "mobile", "La evaluación específica del calendario es mobile.");
    await openPath(page, paths().turnos);
    await waitForTurnosReady(page);
    const metrics = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("button[aria-pressed]"));
      const viewportWidth = window.innerWidth;
      const visible = buttons.filter((button) => {
        const rect = button.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= viewportWidth + 1 && rect.width > 0;
      });
      const selected = buttons.find((button) => button.getAttribute("aria-pressed") === "true");
      const selectedRect = selected?.getBoundingClientRect();
      const scroller = buttons[0]?.parentElement;
      const prev = document.querySelector('button[aria-label="Días anteriores"]');
      const next = document.querySelector('button[aria-label="Días siguientes"]');
      const picker = document.querySelector('input[aria-label="Elegir fecha"]');
      const truncated = buttons
        .map((button) => {
          const label = button.querySelector("span:last-child");
          return {
            text: button.innerText.replace(/\s+/g, " ").trim(),
            cut: Boolean(label && label.scrollWidth > label.clientWidth + 1),
          };
        })
        .filter((item) => item.cut);
      const fullyVisibleText = visible.map((button) => button.innerText.replace(/\s+/g, " ").trim());
      return {
        totalDays: buttons.length,
        visibleDays: visible.length,
        selectedVisible: Boolean(selectedRect && selectedRect.left >= 0 && selectedRect.right <= viewportWidth + 1),
        scrollerOverflow: scroller ? scroller.scrollWidth > scroller.clientWidth + 2 : false,
        pageOverflow: document.documentElement.scrollWidth > viewportWidth + 2,
        prevVisible: Boolean(prev && prev.getBoundingClientRect().width > 0),
        nextVisible: Boolean(next && next.getBoundingClientRect().right <= viewportWidth + 1),
        pickerVisible: Boolean(picker && picker.getBoundingClientRect().right <= viewportWidth + 1 && picker.getBoundingClientRect().left >= 0),
        truncated,
        hoyFits: fullyVisibleText.some((text) => /HOY/i.test(text)),
        mananaFits: fullyVisibleText.some((text) => /MAÑANA/i.test(text)),
        labels: buttons.map((button) => button.innerText.replace(/\s+/g, " ").trim()),
        sizes: buttons.map((button) => {
          const rect = button.getBoundingClientRect();
          return { text: button.innerText.replace(/\s+/g, " ").trim(), width: Math.round(rect.width), height: Math.round(rect.height) };
        }),
      };
    });

    const shot = await captureShot(page, testInfo, "03-turnos-calendario", { scenario: "calendario-mobile", pageName: "turnos" });
    const record = (description: string, severity: "P1" | "P2" | "review", selector: string) =>
      recordFinding({
        page: "turnos",
        device: testInfo.project.name,
        resolution: "",
        scenario: "calendario-mobile",
        element: "calendario",
        selector,
        dimensions: JSON.stringify(metrics),
        description,
        severity,
        screenshot: shot,
        kind: severity === "review" ? "revision" : "comprobado",
      });

    if (!metrics.selectedVisible) record("El día seleccionado no queda completamente visible en el viewport.", "P1", "button[aria-pressed='true']");
    if (metrics.pageOverflow) record("El desplazamiento del calendario genera overflow horizontal en la página.", "P1", "html");
    if (!metrics.scrollerOverflow && metrics.visibleDays < metrics.totalDays) {
      record("El calendario no muestra desplazamiento horizontal aunque hay más días.", "P2", "button[aria-pressed]");
    }
    if (!metrics.pickerVisible) record("El selector de fecha no queda visible sin desplazar el calendario.", "P2", 'input[aria-label="Elegir fecha"]');
    if (!metrics.nextVisible) record("El botón de días siguientes no queda completamente visible.", "P2", 'button[aria-label="Días siguientes"]');
    if (metrics.truncated.length) record("Hay textos del calendario recortados en días visibles o parcialmente visibles.", "P2", "button[aria-pressed] span");
    if (!metrics.hoyFits || !metrics.mananaFits) record("Los textos Hoy o Mañana no entran completos en los días visibles.", "review", "button[aria-pressed]");

    const farDate = addDaysIso(todayInAuditZone(), 6);
    await openPath(page, `${paths().turnos}?fecha=${farDate}`);
    await waitForTurnosReady(page);
    const farVisible = await page.locator("button[aria-pressed='true']").evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth + 1;
    });
    if (!farVisible) {
      recordFinding({
        page: "turnos",
        device: testInfo.project.name,
        resolution: "",
        scenario: "calendario-fecha-lejana",
        element: "día seleccionado",
        selector: "button[aria-pressed='true']",
        description: "Al elegir una fecha fuera del rango inicial, el día seleccionado no queda visible.",
        severity: "P1",
        kind: "comprobado",
      });
    }
    await captureShot(page, testInfo, "03-turnos-calendario-fecha-lejana", { scenario: "calendario-fecha-lejana", pageName: "turnos" });

    expect(metrics.totalDays).toBeGreaterThan(0);
    recordScenario({
      id: "calendario-mobile",
      page: "turnos",
      device: testInfo.project.name,
      scenario: "Evaluación del calendario horizontal",
      status: "passed",
      date: todayInAuditZone(),
      detail: JSON.stringify(metrics),
    });
  });
});
