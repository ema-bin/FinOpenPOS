import { describe, expect, it } from "vitest";
import { PLAYER_MANIFEST } from "@/lib/pwa/manifest";
import { buildServiceWorker } from "@/lib/pwa/service-worker";
import {
  detectPlatform,
  installDismissedRecently,
  installHint,
  isEmbeddedBrowser,
  isStandaloneDisplay,
} from "@/lib/pwa/install";
import { clearClubNavCache } from "@/lib/public-portal/nav";
import { clearPlayerPrefs, writePlayerPrefs } from "@/lib/public-portal/prefs";

describe("manifest de jugadores", () => {
  it("abre en /jugar, en standalone y nunca en el admin", () => {
    expect(PLAYER_MANIFEST.name).toBe("PadelCentral");
    expect(PLAYER_MANIFEST.short_name).toBe("PadelCentral");
    expect(PLAYER_MANIFEST.start_url).toBe("/jugar");
    expect(PLAYER_MANIFEST.id).toBe("/jugar");
    expect(PLAYER_MANIFEST.display).toBe("standalone");
    expect(PLAYER_MANIFEST.scope).toBe("/");
    expect(PLAYER_MANIFEST.lang).toBe("es-AR");
  });

  it("incluye íconos instalables y maskable", () => {
    const sizes = PLAYER_MANIFEST.icons.map((icon) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(PLAYER_MANIFEST.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  });
});

describe("service worker generado", () => {
  const sw = buildServiceWorker("test-version-1");

  it("lleva la versión del deploy y escucha la actualización manual", () => {
    expect(sw).toContain("test-version-1");
    expect(sw).toContain("SKIP_WAITING");
    expect(sw).toContain("skipWaiting");
  });

  it("ignora API, admin y autenticación: nunca los cachea", () => {
    expect(sw).toContain('path.indexOf("/api/") === 0');
    expect(sw).toContain('path.indexOf("/admin") === 0');
    expect(sw).toContain('path.indexOf("/auth/") === 0');
  });

  it("solo intercepta navegación de jugador y cae a offline", () => {
    expect(sw).toContain("/mis-turnos");
    expect(sw).toContain("/notificaciones");
    expect(sw).toContain("isPlayerPath");
    expect(sw).toContain('caches.match("/offline.html")');
    expect(sw).toContain('"/offline.html"');
  });

  it("precachea solo el núcleo mínimo", () => {
    expect(sw).toContain("CORE");
    expect(sw).toContain("/meta/icon-192.png");
    expect(sw).toContain("/meta/apple-touch-icon.png");
  });

  it("atiende push y el clic de la notificación", () => {
    expect(sw).toContain('addEventListener("push"');
    expect(sw).toContain('addEventListener("notificationclick"');
  });
});

describe("detección de instalación", () => {
  it("detecta standalone por display-mode o por el flag de iOS", () => {
    expect(isStandaloneDisplay(true, false)).toBe(true);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(false, false)).toBe(false);
    expect(isStandaloneDisplay(false, undefined)).toBe(false);
  });

  it("detecta la plataforma sin depender solo del user-agent", () => {
    expect(detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)")).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 0)).toBe("desktop");
    expect(detectPlatform("Mozilla/5.0 (Linux; Android 14; Pixel)")).toBe("android");
    expect(detectPlatform("Mozilla/5.0 (Windows NT 10.0)")).toBe("desktop");
  });

  it("reconoce navegadores embebidos", () => {
    expect(isEmbeddedBrowser("Instagram 300.0 (iPhone)")).toBe(true);
    expect(isEmbeddedBrowser("Mozilla/5.0 (Linux; Android 14) WhatsApp/2.24")).toBe(true);
    expect(isEmbeddedBrowser("Mozilla/5.0 (iPhone) Safari")).toBe(false);
  });

  it("el descarte dura 14 días por defecto", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    expect(installDismissedRecently(null, now)).toBe(false);
    expect(installDismissedRecently("no-es-numero", now)).toBe(false);
    expect(installDismissedRecently(String(now - 13 * 24 * 3600 * 1000), now)).toBe(true);
    expect(installDismissedRecently(String(now - 15 * 24 * 3600 * 1000), now)).toBe(false);
  });

  it("las instrucciones iOS mencionan Compartir y pantalla de inicio", () => {
    const hints = installHint("ios", false);
    expect(hints.join(" ")).toContain("Compartir");
    expect(hints.join(" ")).toContain("Agregar a pantalla de inicio");
    const embedded = installHint("ios", true);
    expect(embedded[0]).toContain("Safari");
  });
});

describe("limpieza al cerrar sesión", () => {
  it("clearPlayerPrefs borra favoritos y recientes guardados", () => {
    writePlayerPrefs({ favorites: ["pcp"], recent: ["pcp"], lastSlug: "pcp" });
    expect(window.localStorage.getItem("pc-player-prefs")).not.toBeNull();
    clearPlayerPrefs();
    expect(window.localStorage.getItem("pc-player-prefs")).toBeNull();
  });

  it("clearClubNavCache borra solo las claves de navegación de clubes", () => {
    window.sessionStorage.setItem("pc-club-nav:pcp", "{}");
    window.sessionStorage.setItem("pc-club-nav:otro", "{}");
    window.sessionStorage.setItem("otra-clave", "valor");
    clearClubNavCache();
    expect(window.sessionStorage.getItem("pc-club-nav:pcp")).toBeNull();
    expect(window.sessionStorage.getItem("pc-club-nav:otro")).toBeNull();
    expect(window.sessionStorage.getItem("otra-clave")).toBe("valor");
  });
});
