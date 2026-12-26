const ALLOWED_PREFIXES = [
  "/jugar",
  "/perfil",
  "/mis-complejos",
  "/mis-solicitudes",
  "/mis-turnos",
  "/ingresar",
  "/vincular",
];

export function safePlayerReturnPath(value: string | null | undefined, fallback = "/jugar"): string {
  const raw = (value ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.includes("://")) {
    return fallback;
  }
  const path = raw.split("?")[0] ?? raw;
  if (path === "/") return fallback;
  if (ALLOWED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return raw;
  }
  const parts = path.split("/").filter(Boolean);
  if (parts.length >= 1 && parts.length <= 2 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[0] ?? "")) {
    if (parts.length === 1 || parts[1] === "turnos" || parts[1] === "informacion") return raw;
  }
  return fallback;
}

export function isPlayerAccountPath(pathname: string): boolean {
  return (
    pathname === "/ingresar" ||
    pathname.startsWith("/ingresar/") ||
    pathname === "/perfil" ||
    pathname.startsWith("/perfil/") ||
    pathname === "/mis-complejos" ||
    pathname.startsWith("/mis-complejos/") ||
    pathname === "/mis-solicitudes" ||
    pathname.startsWith("/mis-solicitudes/") ||
    pathname === "/mis-turnos" ||
    pathname.startsWith("/mis-turnos/") ||
    pathname === "/vincular" ||
    pathname.startsWith("/vincular/")
  );
}
