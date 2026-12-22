export type ClubNavState = {
  fecha: string | null;
  cancha: number | null;
  vista: "available" | "grid" | null;
};

const PREFIX = "pc-club-nav:";

export function clubNavQuery(state: Partial<ClubNavState>): string {
  const params = new URLSearchParams();
  if (state.fecha) params.set("fecha", state.fecha);
  if (state.cancha) params.set("cancha", String(state.cancha));
  if (state.vista === "grid") params.set("vista", "grilla");
  if (state.vista === "available") params.set("vista", "disponibles");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function clubTurnosHref(slug: string, state: Partial<ClubNavState> = {}): string {
  return `/${slug}/turnos${clubNavQuery(state)}`;
}

export function clubInfoHref(slug: string, state: Partial<ClubNavState> = {}): string {
  return `/${slug}/informacion${clubNavQuery(state)}`;
}

export function readClubNav(slug: string): ClubNavState {
  if (typeof window === "undefined") return { fecha: null, cancha: null, vista: null };
  try {
    const raw = window.sessionStorage.getItem(`${PREFIX}${slug}`);
    if (!raw) return { fecha: null, cancha: null, vista: null };
    const parsed = JSON.parse(raw) as Partial<ClubNavState>;
    return {
      fecha: typeof parsed.fecha === "string" ? parsed.fecha : null,
      cancha: Number.isInteger(parsed.cancha) ? Number(parsed.cancha) : null,
      vista: parsed.vista === "grid" ? "grid" : parsed.vista === "available" ? "available" : null,
    };
  } catch {
    return { fecha: null, cancha: null, vista: null };
  }
}

export function writeClubNav(slug: string, patch: Partial<ClubNavState>): ClubNavState {
  const next = { ...readClubNav(slug), ...patch };
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(`${PREFIX}${slug}`, JSON.stringify(next));
  }
  return next;
}

export function parseVistaParam(value: string | null | undefined): "available" | "grid" | null {
  if (value === "grilla" || value === "grid") return "grid";
  if (value === "disponibles" || value === "available") return "available";
  return null;
}
