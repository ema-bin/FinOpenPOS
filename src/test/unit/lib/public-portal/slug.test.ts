import { describe, expect, it } from "vitest";
import {
  isPublicPlayerPath,
  normalizePublicSlug,
  publicSlugError,
  suggestPublicSlug,
} from "@/lib/public-portal/slug";

describe("public slug", () => {
  it("normaliza acentos, espacios y mayúsculas", () => {
    expect(normalizePublicSlug("Padel Center Puán")).toBe("padel-center-puan");
    expect(suggestPublicSlug("Padel Center Puan")).toBe("padel-center-puan");
  });

  it("rechaza slugs reservados y formatos inválidos", () => {
    expect(publicSlugError("admin")).toMatch(/reservado/);
    expect(publicSlugError("jugar")).toMatch(/reservado/);
    expect(publicSlugError("home")).toMatch(/reservado/);
    expect(publicSlugError("producto")).toMatch(/reservado/);
    expect(publicSlugError("ingresar")).toMatch(/reservado/);
    expect(publicSlugError("perfil")).toMatch(/reservado/);
    expect(publicSlugError("vincular")).toMatch(/reservado/);
    expect(publicSlugError("mis-turnos")).toMatch(/reservado/);
    expect(publicSlugError("notificaciones")).toMatch(/reservado/);
    expect(publicSlugError("a")).toMatch(/al menos 2/);
    expect(publicSlugError("pcp")).toBeNull();
  });

  it("reconoce las rutas públicas de jugadores", () => {
    expect(isPublicPlayerPath("/jugar")).toBe(true);
    expect(isPublicPlayerPath("/pcp")).toBe(true);
    expect(isPublicPlayerPath("/pcp/turnos")).toBe(true);
    expect(isPublicPlayerPath("/pcp/informacion")).toBe(true);
    expect(isPublicPlayerPath("/admin")).toBe(false);
    expect(isPublicPlayerPath("/login")).toBe(false);
    expect(isPublicPlayerPath("/home")).toBe(false);
    expect(isPublicPlayerPath("/producto")).toBe(false);
    expect(isPublicPlayerPath("/pcp/torneos")).toBe(false);
    expect(isPublicPlayerPath("/sitemap.xml")).toBe(true);
    expect(isPublicPlayerPath("/ingresar")).toBe(true);
    expect(isPublicPlayerPath("/vincular/abc")).toBe(true);
    expect(isPublicPlayerPath("/perfil")).toBe(false);
  });
});
