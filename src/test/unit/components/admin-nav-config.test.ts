import { describe, expect, it } from "vitest";
import { activeHref, NAV_GROUPS, visibleNav, type NavContext } from "@/components/admin-nav-config";
import type { Permission } from "@/lib/auth/permissions";

function context(patch: Partial<NavContext> = {}): NavContext {
  return { canRead: () => true, moduleOn: () => true, signageOn: true, platformScope: null, ...patch };
}

function labels(groups: ReturnType<typeof visibleNav>) {
  return groups.map((group) => `${group.label}: ${group.items.map((item) => item.label).join(", ")}`);
}

describe("menú agrupado", () => {
  it("oculta lo que el usuario no puede leer y los grupos que quedan vacíos", () => {
    const readable = new Set<Permission>(["courts.operate", "courts.reservations"]);
    const groups = visibleNav(NAV_GROUPS, context({ canRead: (permission) => readable.has(permission) }));
    expect(labels(groups)).toEqual(["Canchas: Turnos, Reservas", "Tutoriales: Primeros pasos, Mercado Pago"]);
  });

  it("los tutoriales se ven con cualquier usuario logueado, sin ningún permiso", () => {
    const groups = visibleNav(NAV_GROUPS, context({ canRead: () => false }));
    expect(labels(groups)).toEqual(["Tutoriales: Primeros pasos, Mercado Pago"]);
  });

  it("un módulo apagado saca sus opciones, y Complejos es solo de la plataforma", () => {
    const groups = visibleNav(NAV_GROUPS, context({ moduleOn: (module) => module !== "buffet", signageOn: false }));
    expect(groups.find((group) => group.id === "buffet")?.items.map((item) => item.label)).toEqual(["Balance"]);
    const noClasses = visibleNav(NAV_GROUPS, context({ moduleOn: (module) => module !== "classes" }));
    expect(noClasses.some((group) => group.id === "classes")).toBe(false);
    expect(noClasses.some((group) => group.id === "tournaments")).toBe(true);
    expect(groups.find((group) => group.id === "admin")?.items.map((item) => item.label)).toEqual([
      "Usuarios",
      "Roles",
      "Configuración",
      "Publicidades",
    ]);
    const platform = visibleNav(NAV_GROUPS, context({ platformScope: "full", canRead: () => false }));
    expect(labels(platform)).toEqual(["Tutoriales: Primeros pasos, Mercado Pago", "PadelCentral: Complejos"]);
    const whatsapp = visibleNav(NAV_GROUPS, context({ platformScope: "whatsapp", canRead: () => true }));
    expect(labels(whatsapp)).toEqual(["PadelCentral: WhatsApp"]);
  });

  it("el permiso de WhatsApp del complejo no abre el número central", () => {
    const groups = visibleNav(NAV_GROUPS, context({ canRead: (permission) => permission === "whatsapp.manage" }));
    expect(labels(groups)).toEqual(["Tutoriales: Primeros pasos, Mercado Pago"]);
  });

  it("marca la opción más específica de la página abierta", () => {
    expect(activeHref(NAV_GROUPS, "/admin")).toBe("/admin");
    expect(activeHref(NAV_GROUPS, "/admin/orders/12")).toBe("/admin/orders");
    expect(activeHref(NAV_GROUPS, "/admin/purchases-history")).toBeNull();
    expect(activeHref(NAV_GROUPS, "/admin/tournaments/4")).toBe("/admin/tournaments");
  });
});
