import { test, expect } from "@playwright/test";
import { todayInAuditZone } from "../dates";
import { captureShot, waitForTurnosReady } from "../session";
import { recordScenario } from "../store";
import { isFunctional, openPath, paths } from "./helpers";

test.describe("escenarios simulados", () => {
  test("error de carga de disponibilidad", async ({ page }, testInfo) => {
    test.skip(!isFunctional(testInfo), "La simulación se ejecuta en dispositivos representativos.");
    await page.route("**/api/public/clubs/*/availability?**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Fallo simulado de auditoría" }),
      })
    );
    await openPath(page, `${paths().turnos}?fecha=${todayInAuditZone()}`);
    await page.getByText("No pudimos consultar los horarios").waitFor({ state: "visible" });
    const shot = await captureShot(page, testInfo, "08-turnos-error-simulado", {
      scenario: "error-carga-simulado",
      pageName: "turnos",
    });
    recordScenario({
      id: "error-simulado",
      page: "turnos",
      device: testInfo.project.name,
      scenario: "SIMULADO: error de carga de disponibilidad",
      status: "passed",
      screenshot: shot,
      detail: "Escenario simulado mediante interceptación local de Playwright. No altera producción.",
    });
  });

  test("fecha sin agenda no se interpreta como libre", async ({ page }, testInfo) => {
    test.skip(!isFunctional(testInfo), "La simulación se ejecuta en dispositivos representativos.");
    const today = todayInAuditZone();
    await page.route("**/api/public/clubs/*/availability-summary?**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          days: [{ date: today, availableSlots: 0, status: "SCHEDULE_NOT_GENERATED", level: "pending" }],
        }),
      })
    );
    await page.route("**/api/public/clubs/*/availability?**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          availability: {
            status: "SCHEDULE_NOT_GENERATED",
            slug: "audit",
            clubName: "Audit",
            date: today,
            timeZone: "America/Argentina/Buenos_Aires",
            updatedAt: new Date().toISOString(),
            showPrices: false,
            showOccupied: true,
            whatsappRequestsEnabled: true,
            contactPhone: null,
            whatsappMessagePrefix: null,
            infoMessage: null,
            courts: [],
            slots: [],
          },
        }),
      })
    );
    await openPath(page, `${paths().turnos}?fecha=${today}`);
    await waitForTurnosReady(page);
    await expect(page.getByText("La agenda todavía no está habilitada")).toBeVisible();
    await expect(page.locator("button[aria-pressed='true']")).not.toContainText(/libre/i);
    const consult = page.getByRole("link", { name: "Consultar por WhatsApp" });
    if (await consult.count()) {
      expect(await consult.getAttribute("href")).toMatch(/wa\.me|whatsapp/i);
    }
    const shot = await captureShot(page, testInfo, "08-turnos-sin-agenda-simulado", {
      scenario: "sin-agenda-simulado",
      pageName: "turnos",
    });
    recordScenario({
      id: "sin-agenda-simulado",
      page: "turnos",
      device: testInfo.project.name,
      scenario: "SIMULADO: fecha sin agenda no se muestra como libre",
      status: "passed",
      date: today,
      screenshot: shot,
      detail: "Escenario simulado mediante interceptación local de Playwright.",
    });
  });
});
