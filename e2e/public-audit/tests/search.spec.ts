import { test, expect } from "@playwright/test";
import { auditClubSlug } from "../env";
import { attachMonitor, captureShot, persistMonitor, waitForSearchReady } from "../session";
import { recordFinding, recordScenario } from "../store";
import { isFunctional, openPath, paths, waitForPublicApi } from "./helpers";

async function searchAndWait(page: Parameters<typeof waitForSearchReady>[0], fill: () => Promise<void>) {
  const pending = waitForPublicApi(page, "/api/public/clubs");
  await fill();
  await pending;
  await waitForSearchReady(page);
}

test.describe("auditoría del buscador", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isFunctional(testInfo), "La matriz funcional se ejecuta en dispositivos representativos.");
  });

  test("primera visita, búsqueda y favoritos locales", async ({ page }, testInfo) => {
    const monitor = attachMonitor(page);
    await page.addInitScript(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await openPath(page, paths().search);
    await waitForSearchReady(page);
    await captureShot(page, testInfo, "01-buscador-viewport", { scenario: "buscador-primera-visita", pageName: "buscador" });
    await expect(page.getByText("Todavía no marcaste complejos como favoritos.")).toBeVisible();

    const layout = await page.evaluate(() => {
      const search = document.querySelector('input[aria-label="Buscar por nombre, localidad o provincia"]') as HTMLInputElement | null;
      const cards = Array.from(document.querySelectorAll("article, a")).filter((el) => (el.textContent ?? "").includes("Ver disponibilidad"));
      const header = document.querySelector("header");
      return {
        viewportHeight: window.innerHeight,
        searchPlaceholderCut: Boolean(search && search.scrollWidth > search.clientWidth + 1),
        cardsVisible: cards.filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.top < window.innerHeight && rect.bottom > 0;
        }).length,
        headerHeight: header ? Math.round(header.getBoundingClientRect().height) : null,
        firstCardTop: cards[0] ? Math.round(cards[0].getBoundingClientRect().top) : null,
      };
    });
    if (layout.searchPlaceholderCut) {
      recordFinding({
        page: "buscador",
        device: testInfo.project.name,
        resolution: "",
        scenario: "buscador-primera-visita",
        element: "buscador principal",
        selector: 'input[aria-label="Buscar por nombre, localidad o provincia"]',
        description: "El placeholder del buscador principal queda cortado en el ancho disponible.",
        severity: "P2",
        kind: "comprobado",
      });
    }
    recordScenario({
      id: "buscador-layout",
      page: "buscador",
      device: testInfo.project.name,
      scenario: "Espacio vertical y contenido inicial del buscador",
      status: "passed",
      detail: JSON.stringify(layout),
    });

    const search = page.getByRole("textbox", { name: "Buscar por nombre, localidad o provincia" });
    await searchAndWait(page, () => search.fill("PCP"));
    await captureShot(page, testInfo, "02-buscador-pcp", { scenario: "busqueda-pcp", pageName: "buscador" });

    await searchAndWait(page, () => search.fill("Puan"));
    await captureShot(page, testInfo, "02-buscador-puan", { scenario: "busqueda-puan", pageName: "buscador" });

    await searchAndWait(page, () => search.fill("xyz-sin-resultados-audit"));
    await expect(page.getByText("No encontramos complejos con esa búsqueda.")).toBeVisible();
    await captureShot(page, testInfo, "02-buscador-sin-resultados", { scenario: "busqueda-vacia", pageName: "buscador" });

    await search.fill("");
    await waitForSearchReady(page);
    await page.locator("select").first().selectOption({ index: 1 });
    await waitForSearchReady(page);
    await searchAndWait(page, () => page.getByPlaceholder("Localidad", { exact: true }).fill("Puan"));
    await page.locator("select").nth(1).selectOption({ index: 1 });
    await waitForSearchReady(page);
    await captureShot(page, testInfo, "02-buscador-filtros", { scenario: "filtros", pageName: "buscador" });

    await page.getByPlaceholder("Localidad", { exact: true }).fill("");
    await page.locator("select").first().selectOption("");
    await page.locator("select").nth(1).selectOption("");
    await waitForSearchReady(page);
    const favorite = page.getByRole("button", { name: "Marcar como favorito" }).first();
    if (await favorite.count()) {
      await favorite.click();
      await expect(page.getByRole("button", { name: "Quitar de favoritos" }).first()).toBeVisible();
      await captureShot(page, testInfo, "02-buscador-favorito", { scenario: "favorito-local", pageName: "buscador" });
    }

    const availability = page.getByRole("link", { name: "Ver disponibilidad" }).first();
    if (await availability.count()) {
      await availability.click();
      await page.waitForURL(new RegExp(`/${auditClubSlug()}/turnos`));
      recordScenario({
        id: "buscador-disponibilidad",
        page: "buscador",
        device: testInfo.project.name,
        scenario: "Acceso a disponibilidad desde el buscador",
        status: "passed",
      });
    } else {
      recordScenario({
        id: "buscador-disponibilidad",
        page: "buscador",
        device: testInfo.project.name,
        scenario: "Acceso a disponibilidad desde el buscador",
        status: "unavailable",
        detail: "NO DISPONIBLE PARA PRUEBA: no hay tarjetas publicadas.",
      });
    }

    await persistMonitor(testInfo, "buscador", "buscador-funcional", monitor);
  });

  test("vista con complejo visitado recientemente", async ({ page }, testInfo) => {
    await page.addInitScript((slug) => {
      window.localStorage.setItem(
        "pc-player-prefs",
        JSON.stringify({ favorites: [], recent: [slug], lastSlug: slug, lastLocality: "Puan", viewMode: "available" })
      );
    }, auditClubSlug());
    await openPath(page, paths().search);
    await waitForSearchReady(page);
    await expect(page.getByText("Último complejo")).toBeVisible();
    await captureShot(page, testInfo, "02-buscador-reciente", { scenario: "buscador-reciente", pageName: "buscador" });
    await page.getByRole("link", { name: "Entrar" }).click();
    await page.waitForURL(new RegExp(`/${auditClubSlug()}`));
    recordScenario({
      id: "buscador-reciente",
      page: "buscador",
      device: testInfo.project.name,
      scenario: "Vista con complejo visitado recientemente",
      status: "passed",
    });
  });
});
