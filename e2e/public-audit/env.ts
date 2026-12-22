export const AUDIT_TIMEZONE = "America/Argentina/Buenos_Aires";
export const AUDIT_LOCALE = "es-AR";

export function auditBaseUrl(): string {
  return (process.env.PUBLIC_AUDIT_BASE_URL ?? "https://padelcentral.com.ar").replace(/\/$/, "");
}

export function auditClubSlug(): string {
  return (process.env.PUBLIC_AUDIT_CLUB_SLUG ?? "pcp").trim() || "pcp";
}

export function auditSuite(): string {
  return (process.env.PUBLIC_AUDIT_SUITE ?? "quick").trim() || "quick";
}

export function auditWorkers(): number {
  const requested = Number(process.env.PUBLIC_AUDIT_WORKERS ?? "1");
  if (!Number.isFinite(requested) || requested < 1) return 1;
  return Math.min(2, Math.floor(requested));
}

export function clubPaths(slug = auditClubSlug()) {
  return {
    search: "/jugar",
    home: `/${slug}`,
    turnos: `/${slug}/turnos`,
    info: `/${slug}/informacion`,
  };
}
