import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { loadAvailabilityMap, type AvailabilityMap } from "../availability";
import { todayInAuditZone } from "../dates";
import { auditClubSlug } from "../env";
import { auditResponsive } from "../responsive";
import {
  attachMonitor,
  captureShot,
  monitorHasReactLoop,
  persistMonitor,
  waitForTurnosReady,
} from "../session";
import { recordFinding, recordScenario } from "../store";
import { isFunctional, openPath, paths, waitForPublicApi } from "./helpers";

async function mark(
  testInfo: TestInfo,
  id: string,
  scenario: string,
  status: "passed" | "failed" | "skipped" | "unavailable",
  extra: { detail?: string; date?: string; screenshot?: string } = {}
) {
  recordScenario({
    id,
    page: "turnos",
    device: testInfo.project.name,
    scenario,
    status,
    ...extra,
  });
}

async function openTurnos(page: Page, query = "") {
  await openPath(page, `${paths().turnos}${query}`);
  await waitForTurnosReady(page);
}

async function stubWhatsApp(page: Page) {
  await page.addInitScript(() => {
    const target = window as Window & { __auditWhatsApp?: string };
    window.open = ((url?: string | URL) => {
      target.__auditWhatsApp = String(url ?? "");
      return null;
    }) as typeof window.open;
  });
  await page.route("https://wa.me/**", (route) => route.abort());
  await page.route("https://api.whatsapp.com/**", (route) => route.abort());
}

async function coverDayScenario(
  page: Page,
  testInfo: TestInfo,
  availability: AvailabilityMap,
  id: string,
  key: "few" | "many" | "none" | "pending",
  scenario: string,
  shot: string
) {
  const day = availability[key];
  if (!day) {
    await mark(testInfo, id, scenario, "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA" });
    return;
  }
  await openTurnos(page, `?fecha=${day.date}&vista=disponibles`);
  if (key === "pending") {
    await expect(page.getByText(/agenda todavía no está habilitada|Sin agenda/i).first()).toBeVisible();
    const selected = page.locator("button[aria-pressed='true']");
    await expect(selected).toContainText(/Sin agenda|Cerrado/i);
    await expect(selected).not.toContainText(/libre/i);
    const consult = page.getByRole("link", { name: "Consultar por WhatsApp" });
    if (await consult.count()) {
      const href = await consult.getAttribute("href");
      expect(href ?? "").toMatch(/wa\.me|whatsapp/i);
    }
  }
  if (key === "none") {
    await expect(page.getByText(/No quedan turnos disponibles|Por hoy ya no quedan|No quedan horarios|Completo/i).first()).toBeVisible();
  }
  const screenshot = await captureShot(page, testInfo, shot, { scenario: id, pageName: "turnos" });
  await mark(testInfo, id, scenario, "passed", { date: day.date, screenshot });
}

test.describe("auditoría de turnos", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isFunctional(testInfo), "La matriz funcional se ejecuta en dispositivos representativos.");
  });

  test("ingreso directo, recarga y navegación interna", async ({ page, request }, testInfo) => {
    const monitor = attachMonitor(page);
    await stubWhatsApp(page);
    const availability = await loadAvailabilityMap(request);
    const today = todayInAuditZone();

    await openTurnos(page);
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/Application error|Maximum update depth exceeded/i);
    expect(monitorHasReactLoop(monitor)).toBeFalsy();
    await expect(page).toHaveURL(new RegExp(`fecha=${today}`));
    const initial = await captureShot(page, testInfo, "03-turnos-inicial", { scenario: "01-directo", pageName: "turnos" });
    await captureShot(page, testInfo, "04-turnos-completo", { fullPage: true, scenario: "01-directo", pageName: "turnos" });
    await mark(testInfo, "01", "Ingreso directo sin parámetros", "passed", { date: today, screenshot: initial });

    const validDate = availability.available?.date ?? today;
    await openTurnos(page, `?fecha=${validDate}`);
    await expect(page).toHaveURL(new RegExp(`fecha=${validDate}`));
    await mark(testInfo, "02", "Ingreso directo con fecha válida", "passed", { date: validDate });

    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForTurnosReady(page);
    expect(monitorHasReactLoop(monitor)).toBeFalsy();
    await mark(testInfo, "03", "Recarga completa del navegador", "passed", { date: validDate });

    await openPath(page, paths().search);
    await page.getByRole("textbox", { name: "Buscar por nombre, localidad o provincia" }).fill(auditClubSlug().toUpperCase());
    await waitForPublicApi(page, "/api/public/clubs");
    const availabilityLink = page.getByRole("link", { name: "Ver disponibilidad" }).first();
    if (await availabilityLink.count()) {
      await availabilityLink.click();
      await waitForTurnosReady(page);
      await mark(testInfo, "04", "Ingreso desde el buscador", "passed");
    } else {
      await mark(testInfo, "04", "Ingreso desde el buscador", "unavailable", {
        detail: "NO DISPONIBLE PARA PRUEBA: el buscador no mostró el complejo.",
      });
    }

    await openPath(page, paths().info);
    await page.getByRole("link", { name: "Turnos" }).click();
    await waitForTurnosReady(page);
    await mark(testInfo, "05", "Ingreso desde Información", "passed");

    if (monitorHasReactLoop(monitor)) {
      recordFinding({
        page: "turnos",
        device: testInfo.project.name,
        resolution: "",
        scenario: "estabilidad",
        element: "React",
        selector: "window",
        description: "Se detectó Maximum update depth exceeded o React #185.",
        severity: "P0",
        kind: "comprobado",
      });
    }
    await persistMonitor(testInfo, "turnos", "ingreso", monitor);
  });

  test("selección de días según disponibilidad real", async ({ page, request }, testInfo) => {
    const availability = await loadAvailabilityMap(request);
    const today = todayInAuditZone();
    await openTurnos(page);
    if (availability.available && availability.available.date !== today) {
      await openTurnos(page, `?fecha=${availability.available.date}`);
      await mark(testInfo, "06", "Selección de otro día", "passed", { date: availability.available.date });
    } else {
      await page.getByRole("button", { name: "Días siguientes" }).click();
      await mark(testInfo, "06", "Selección de otro día", "passed", { date: today });
    }

    await coverDayScenario(page, testInfo, availability, "07", "few", "Selección de un día con pocos turnos disponibles", "06-turnos-pocos-disponibles");
    await coverDayScenario(page, testInfo, availability, "08", "many", "Selección de un día con muchos turnos disponibles", "05-turnos-muchos-disponibles");
    await coverDayScenario(page, testInfo, availability, "09", "none", "Selección de un día sin disponibilidad", "07-turnos-sin-disponibilidad");
    await coverDayScenario(page, testInfo, availability, "10", "pending", "Selección de un día cuya agenda no esté habilitada", "08-turnos-sin-agenda");
  });

  test("vistas, filtros, calendario y actualización", async ({ page, request }, testInfo) => {
    const availability = await loadAvailabilityMap(request);
    const today = todayInAuditZone();
    const manyDate = availability.many?.date ?? availability.available?.date ?? today;

    await openTurnos(page, `?fecha=${today}&vista=disponibles`);
    await page.getByRole("button", { name: "Disponibles", exact: true }).click();
    await captureShot(page, testInfo, "05-turnos-disponibles", { scenario: "11-disponibles", pageName: "turnos" });
    await mark(testInfo, "11", "Vista Disponibles", "passed", { date: today });

    await openTurnos(page, `?fecha=${manyDate}&vista=disponibles`);
    const listMetrics = await page.evaluate(() => {
      const articles = Array.from(document.querySelectorAll("article"));
      const visible = articles.filter((article) => {
        const rect = article.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= window.innerHeight;
      });
      const buttons = Array.from(document.querySelectorAll("article button")).map((button) => {
        const rect = button.getBoundingClientRect();
        return { text: (button.textContent ?? "").trim(), width: Math.round(rect.width), height: Math.round(rect.height) };
      });
      return {
        articles: articles.length,
        fullyVisibleWithoutScroll: visible.length,
        buttons,
        pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
      };
    });
    await captureShot(page, testInfo, "05-turnos-listado", { scenario: "listado-disponibles", pageName: "turnos" });
    recordScenario({
      id: "listado-disponibles",
      page: "turnos",
      device: testInfo.project.name,
      scenario: "Evaluación del listado de disponibles",
      status: "passed",
      date: manyDate,
      detail: JSON.stringify(listMetrics),
    });

    const gridButton = page.getByRole("button", { name: "Grilla", exact: true });
    if (await gridButton.count()) {
      await gridButton.click();
      await captureShot(page, testInfo, "09-turnos-grilla", { scenario: "12-grilla", pageName: "turnos" });
      await captureShot(page, testInfo, "09-turnos-grilla-completa", { fullPage: true, scenario: "12-grilla", pageName: "turnos" });
      const gridMetrics = await page.evaluate(() => {
        const table = document.querySelector("table");
        const wrap = table?.parentElement;
        const libre = Array.from(document.querySelectorAll("table button")).find((button) => (button.textContent ?? "").includes("Libre"));
        const libreRect = libre?.getBoundingClientRect();
        return {
          hasTable: Boolean(table),
          wrapOverflow: wrap ? wrap.scrollWidth > wrap.clientWidth + 2 : false,
          pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
          libreSize: libreRect ? { width: Math.round(libreRect.width), height: Math.round(libreRect.height) } : null,
          headers: Array.from(document.querySelectorAll("th")).map((th) => (th.textContent ?? "").trim()),
        };
      });
      recordScenario({
        id: "grilla",
        page: "turnos",
        device: testInfo.project.name,
        scenario: "Evaluación de la grilla",
        status: "passed",
        date: manyDate,
        detail: JSON.stringify(gridMetrics),
      });
      await auditResponsive(page, testInfo, "turnos", "12-grilla");
      await mark(testInfo, "12", "Vista Grilla", "passed", { date: manyDate });
    } else {
      await mark(testInfo, "12", "Vista Grilla", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA: la grilla no está publicada." });
    }

    await openTurnos(page, `?fecha=${today}&vista=disponibles`);
    const allCourts = page.getByRole("button", { name: "Todas", exact: true });
    if (await allCourts.count()) {
      await allCourts.click();
      await mark(testInfo, "13", "Filtro Todas", "passed");
      const courtButtons = page.locator("button").filter({ hasText: /^C\d+$/ });
      if ((await courtButtons.count()) >= 1) {
        await courtButtons.nth(0).click();
        await waitForTurnosReady(page);
        await captureShot(page, testInfo, "10-turnos-filtro-cancha-1", { scenario: "14-cancha-1", pageName: "turnos" });
        await mark(testInfo, "14", "Filtro Cancha 1", "passed");
      } else {
        await mark(testInfo, "14", "Filtro Cancha 1", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA" });
      }
      if ((await courtButtons.count()) >= 2) {
        await courtButtons.nth(1).click();
        await waitForTurnosReady(page);
        await captureShot(page, testInfo, "10-turnos-filtro-cancha-2", { scenario: "15-cancha-2", pageName: "turnos" });
        await mark(testInfo, "15", "Filtro Cancha 2", "passed");
      } else {
        await mark(testInfo, "15", "Filtro Cancha 2", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA" });
      }
    } else {
      await mark(testInfo, "13", "Filtro Todas", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA: no hay filtro de canchas." });
      await mark(testInfo, "14", "Filtro Cancha 1", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA" });
      await mark(testInfo, "15", "Filtro Cancha 2", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA" });
    }

    await openTurnos(page);
    await page.locator('input[type="date"][aria-label="Elegir fecha"]').click({ force: true });
    await captureShot(page, testInfo, "10-turnos-selector-fecha", { scenario: "16-selector-fecha", pageName: "turnos" });
    await mark(testInfo, "16", "Apertura del selector de fecha", "passed");

    await page.getByRole("button", { name: "Días siguientes" }).click();
    await captureShot(page, testInfo, "10-turnos-semana-siguiente", { scenario: "17-siguientes", pageName: "turnos" });
    await mark(testInfo, "17", "Navegación hacia fechas siguientes", "passed");

    const todayButton = page.getByRole("button", { name: "Hoy", exact: true });
    if (await todayButton.count()) await todayButton.click();
    else await openTurnos(page, `?fecha=${today}`);
    await waitForTurnosReady(page);
    await mark(testInfo, "18", "Regreso a la fecha actual", "passed", { date: today });

    const refreshStarted = Date.now();
    await page.getByRole("button", { name: "Actualizar horarios" }).click();
    await waitForTurnosReady(page);
    await mark(testInfo, "19", "Actualización manual de disponibilidad", "passed", {
      detail: `laboratorio: ${Date.now() - refreshStarted} ms`,
    });
  });

  test("detalle, WhatsApp, historial y enlace compartido", async ({ page, request }, testInfo) => {
    const monitor = attachMonitor(page);
    await stubWhatsApp(page);
    const availability = await loadAvailabilityMap(request);
    const today = todayInAuditZone();
    const validDate = availability.available?.date ?? today;

    await openTurnos(page, `?fecha=${validDate}&vista=disponibles`);
    const slot = page.locator("article button").first();
    if (await slot.count()) {
      const detailStarted = Date.now();
      await slot.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await captureShot(page, testInfo, "11-turnos-detalle", { scenario: "20-detalle", pageName: "turnos" });
      await auditResponsive(page, testInfo, "turnos", "20-detalle");
      await mark(testInfo, "20", "Apertura del detalle de un turno disponible", "passed", {
        detail: `laboratorio: ${Date.now() - detailStarted} ms`,
      });

      const overflow = await page.evaluate(() => document.body.style.overflow);
      expect(overflow).toBe("hidden");
      await page.keyboard.press("Tab");
      const focusInside = await page.evaluate(() => {
        const dialogEl = document.querySelector("[role='dialog']");
        return Boolean(dialogEl && dialogEl.contains(document.activeElement));
      });
      if (!focusInside) {
        recordFinding({
          page: "turnos",
          device: testInfo.project.name,
          resolution: "",
          scenario: "20-detalle",
          element: "modal",
          selector: "[role='dialog']",
          description: "El foco de teclado no quedó dentro del detalle del turno. Requiere revisión manual.",
          severity: "P2",
          kind: "revision",
        });
      }

      const whatsapp = dialog.getByRole("button", { name: /WhatsApp/i });
      if (await whatsapp.count()) {
        await page.evaluate(() => {
          const target = window as Window & { __auditWhatsApp?: string };
          target.__auditWhatsApp = "";
          window.open = ((url?: string | URL) => {
            target.__auditWhatsApp = String(url ?? "");
            return null;
          }) as typeof window.open;
        });
        const pending = waitForPublicApi(page, "/availability?");
        await whatsapp.click();
        await pending;
        await expect
          .poll(async () => page.evaluate(() => (window as Window & { __auditWhatsApp?: string }).__auditWhatsApp ?? ""), {
            timeout: 8_000,
          })
          .toMatch(/wa\.me|whatsapp/i);
        const intent = await page.evaluate(() => (window as Window & { __auditWhatsApp?: string }).__auditWhatsApp ?? "");
        expect(decodeURIComponent(intent)).toMatch(/reservar|quisiera/i);
      }
      await dialog.getByRole("button", { name: "Cerrar" }).click();
      await expect(dialog).toHaveCount(0);
      await mark(testInfo, "21", "Cierre del detalle del turno", "passed");
    } else {
      await mark(testInfo, "20", "Apertura del detalle de un turno disponible", "unavailable", {
        detail: "NO DISPONIBLE PARA PRUEBA: no hay un turno libre visible.",
      });
      await mark(testInfo, "21", "Cierre del detalle del turno", "unavailable", { detail: "NO DISPONIBLE PARA PRUEBA" });
    }

    await page.getByRole("link", { name: "Información" }).click();
    await page.waitForURL(new RegExp(`${paths().info}`));
    await page.getByRole("link", { name: "Turnos" }).click();
    await waitForTurnosReady(page);
    await mark(testInfo, "22", "Navegación hacia Información y regreso", "passed");

    await page.goBack();
    await page.waitForURL(/\/informacion|\/turnos/);
    await page.goForward();
    await waitForTurnosReady(page);
    expect(monitorHasReactLoop(monitor)).toBeFalsy();
    await mark(testInfo, "23", "Navegación utilizando atrás y adelante del navegador", "passed");

    await openTurnos(page, `?fecha=${validDate}&vista=grilla`);
    await expect(page).toHaveURL(/vista=grilla/);
    await captureShot(page, testInfo, "24-turnos-enlace-compartido", { scenario: "24-compartido", pageName: "turnos" });
    await mark(testInfo, "24", "Ingreso desde un enlace compartido con fecha y vista", "passed", { date: validDate });

    if (monitorHasReactLoop(monitor)) {
      recordFinding({
        page: "turnos",
        device: testInfo.project.name,
        resolution: "",
        scenario: "estabilidad",
        element: "React",
        selector: "window",
        description: "Se detectó Maximum update depth exceeded o React #185.",
        severity: "P0",
        kind: "comprobado",
      });
    }
    await persistMonitor(testInfo, "turnos", "detalle-navegacion", monitor);
  });
});
