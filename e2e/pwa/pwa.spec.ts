import { expect, test } from "@playwright/test";

/**
 * Validación automatizable de la PWA de jugadores contra el dev server local.
 * Lo que Playwright no puede validar (instalación real en iOS, WebKit como
 * sustituto de un iPhone) queda en la matriz manual de docs/pwa.md.
 */

test.describe("manifest y service worker", () => {
  test("el manifest es accesible y apunta a la experiencia de jugadores", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest", { timeout: 180_000 });
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toContain("json");

    const manifest = (await response.json()) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      scope?: string;
      display?: string;
      id?: string;
      icons?: Array<{ sizes?: string; purpose?: string }>;
    };
    expect(manifest.name).toBe("PadelCentral");
    expect(manifest.short_name).toBe("PadelCentral");
    expect(manifest.start_url).toBe("/jugar");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.id).toBe("/jugar");
    const sizes = (manifest.icons ?? []).map((icon) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons?.some((icon) => icon.purpose === "maskable")).toBe(true);
  });

  test("sw.js se sirve sin caché larga y soporta actualización manual", async ({ request }) => {
    const response = await request.get("/sw.js", { timeout: 180_000 });
    expect(response.ok()).toBe(true);
    expect(response.headers()["cache-control"]).toContain("no-cache");
    const body = await response.text();
    expect(body).toContain("SKIP_WAITING");
    expect(body).toContain("/offline.html");
    expect(body).toContain('addEventListener("push"');
    expect(body).toContain('addEventListener("notificationclick"');
  });

  test("los íconos existen", async ({ request }) => {
    for (const path of ["/meta/icon-192.png", "/meta/icon-512.png", "/meta/icon-maskable-512.png", "/meta/apple-touch-icon.png"]) {
      const response = await request.get(path, { timeout: 180_000 });
      expect(response.ok(), path).toBe(true);
      expect(response.headers()["content-type"]).toContain("image/png");
    }
  });
});

test.describe("alcance solo jugador", () => {
  test("/jugar declara manifest, viewport con safe-area e idioma", async ({ page }) => {
    const response = await page.goto("/jugar", { waitUntil: "domcontentloaded" });
    expect(response?.ok()).toBe(true);

    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveAttribute("href", "/manifest.webmanifest");

    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(viewport).toContain("viewport-fit=cover");
    await expect(page.locator("html")).toHaveAttribute("lang", "es-AR");
  });

  test("/login no se presenta como instalable", async ({ request }) => {
    const response = await request.get("/login", { timeout: 180_000 });
    const html = await response.text();
    expect(html).not.toContain('rel="manifest"');
  });

  test("sin sesión no aparece la invitación de notificaciones", async ({ page }) => {
    await page.goto("/jugar", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2500);
    await expect(page.getByRole("dialog", { name: "Activar notificaciones" })).toHaveCount(0);
  });

  test("el service worker controla la página y no cachea API ni admin", async ({ page }) => {
    await page.goto("/jugar", { waitUntil: "domcontentloaded" });

    await page.waitForFunction(
      async () => {
        const registration = await navigator.serviceWorker.ready;
        return Boolean(registration?.active);
      },
      null,
      { timeout: 120_000 }
    );
    await page.reload({ waitUntil: "domcontentloaded" });

    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    expect(controlled).toBe(true);

    // Una consulta autenticada de jugador no debe quedar en Cache Storage.
    await page.evaluate(async () => {
      await fetch("/api/player/session", { cache: "no-store" }).catch(() => undefined);
    });

    const cachedUrls = await page.evaluate(async () => {
      const keys = await caches.keys();
      const urls: string[] = [];
      for (const key of keys) {
        const cache = await caches.open(key);
        for (const request of await cache.keys()) urls.push(request.url);
      }
      return urls;
    });
    expect(cachedUrls.some((url) => url.includes("/api/"))).toBe(false);
    expect(cachedUrls.some((url) => url.includes("/admin"))).toBe(false);
    expect(cachedUrls.some((url) => url.includes("offline.html"))).toBe(true);
  });

  test("sin conexión, una navegación de jugador cae en la página offline", async ({ page }) => {
    await page.goto("/jugar", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      async () => {
        const registration = await navigator.serviceWorker.ready;
        return Boolean(registration?.active);
      },
      null,
      { timeout: 120_000 }
    );
    await page.reload({ waitUntil: "domcontentloaded" });

    await page.context().setOffline(true);
    await page.goto("/perfil", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  });
});
