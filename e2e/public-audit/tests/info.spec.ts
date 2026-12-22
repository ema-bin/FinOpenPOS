import { test, expect } from "@playwright/test";
import { auditResponsive } from "../responsive";
import { attachMonitor, captureShot, persistMonitor, waitForInfoReady, waitForTurnosReady } from "../session";
import { recordScenario } from "../store";
import { isFunctional, openPath, paths } from "./helpers";

test.describe("auditoría de información y publicidades", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isFunctional(testInfo), "La matriz funcional se ejecuta en dispositivos representativos.");
  });

  test("información, galería y sponsors", async ({ page }, testInfo) => {
    const monitor = attachMonitor(page);
    await page.route("https://wa.me/**", (route) => route.abort());
    await page.route("https://api.whatsapp.com/**", (route) => route.abort());
    await page.route("https://maps.google.com/**", (route) => route.abort());
    await page.route("https://www.google.com/maps/**", (route) => route.abort());
    await page.route("https://www.instagram.com/**", (route) => route.abort());
    await openPath(page, paths().info);
    await waitForInfoReady(page);
    await captureShot(page, testInfo, "12-informacion-inicial", { scenario: "info-inicial", pageName: "informacion" });
    await captureShot(page, testInfo, "13-informacion-completa", { fullPage: true, scenario: "info-completa", pageName: "informacion" });
    await auditResponsive(page, testInfo, "informacion", "info-completa");
    const infoLayout = await page.evaluate(() => {
      const headings = Array.from(document.querySelectorAll("h1, h2")).map((el) => (el.textContent ?? "").trim());
      const action = Array.from(document.querySelectorAll("a, button")).find((el) =>
        /Consultar disponibilidad|Cómo llegar|Contactar por WhatsApp/i.test(el.textContent ?? "")
      );
      return {
        headings,
        actionTop: action ? Math.round(action.getBoundingClientRect().top + window.scrollY) : null,
        viewportHeight: window.innerHeight,
      };
    });
    recordScenario({
      id: "info-layout",
      page: "informacion",
      device: testInfo.project.name,
      scenario: "Orden de secciones y acceso a acciones principales",
      status: "passed",
      detail: JSON.stringify(infoLayout),
    });

    const galleryOpen = page.getByRole("button", { name: "Ver todas las fotos" });
    if (await galleryOpen.count()) {
      await galleryOpen.click();
      await expect(page.getByRole("button", { name: "Cerrar" })).toBeVisible();
      await captureShot(page, testInfo, "13-galeria-expandida", { scenario: "galeria-expandida", pageName: "informacion" });
      const next = page.getByRole("button", { name: "Foto siguiente" });
      if (await next.count()) await next.click();
      await captureShot(page, testInfo, "13-galeria-foto", { scenario: "galeria-foto", pageName: "informacion" });
      await page.getByRole("button", { name: "Cerrar" }).click();
      recordScenario({
        id: "galeria",
        page: "informacion",
        device: testInfo.project.name,
        scenario: "Galería expandida, navegación y cierre",
        status: "passed",
      });
    } else {
      recordScenario({
        id: "galeria",
        page: "informacion",
        device: testInfo.project.name,
        scenario: "Galería",
        status: "unavailable",
        detail: "NO DISPONIBLE PARA PRUEBA: el complejo no publicó fotos.",
      });
    }

    const sponsors = page.getByRole("heading", { name: "Nos acompañan" });
    if (await sponsors.count()) {
      await sponsors.scrollIntoViewIfNeeded();
      await captureShot(page, testInfo, "15-publicidades", { scenario: "publicidades", pageName: "informacion" });
      const all = page.getByRole("button", { name: "Ver todos" });
      if (await all.count()) {
        await all.click();
        await captureShot(page, testInfo, "16-publicidades-todas", { scenario: "publicidades-todas", pageName: "informacion" });
        await page.getByRole("button", { name: "Cerrar" }).click();
      }
      recordScenario({
        id: "publicidades-info",
        page: "informacion",
        device: testInfo.project.name,
        scenario: "Carrusel de sponsors en Información",
        status: "passed",
      });
    } else {
      recordScenario({
        id: "publicidades-info",
        page: "informacion",
        device: testInfo.project.name,
        scenario: "Publicidades en Información",
        status: "unavailable",
        detail: "NO DISPONIBLE PARA PRUEBA: no hay sponsors visibles.",
      });
    }

    const availability = page.getByRole("link", { name: "Consultar disponibilidad" }).first();
    if (await availability.count()) {
      await availability.click();
      await waitForTurnosReady(page);
    }

    await openPath(page, paths().turnos);
    await waitForTurnosReady(page);
    if (await page.getByRole("heading", { name: "Nos acompañan" }).count()) {
      await page.getByRole("heading", { name: "Nos acompañan" }).scrollIntoViewIfNeeded();
      await captureShot(page, testInfo, "15-publicidades-turnos", { scenario: "publicidades-turnos", pageName: "turnos" });
    }

    await persistMonitor(testInfo, "informacion", "info-funcional", monitor);
  });
});
