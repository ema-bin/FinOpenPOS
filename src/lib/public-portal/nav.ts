import { isUsablePublicDate } from "@/lib/public-portal/dates";

export type ClubNavState = {
  fecha: string | null;
  cancha: number | null;
  vista: "available" | "grid" | null;
};

export type ClubNavUrlParams = {
  fecha: string | null;
  cancha: string | null;
  vista: string | null;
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

/** Borra la navegación recordada de todos los complejos (al cerrar sesión). */
export function clearClubNavCache(): void {
  if (typeof window === "undefined") return;
  try {
    const keys = Object.keys(window.sessionStorage).filter((key) => key.startsWith(PREFIX));
    for (const key of keys) window.sessionStorage.removeItem(key);
  } catch {
    // Sin almacenamiento no hay nada que limpiar.
  }
}

export function parseVistaParam(value: string | null | undefined): "available" | "grid" | null {
  if (value === "grilla" || value === "grid") return "grid";
  if (value === "disponibles" || value === "available") return "available";
  return null;
}

export function sameClubNav(a: ClubNavState, b: ClubNavState): boolean {
  return a.fecha === b.fecha && a.cancha === b.cancha && a.vista === b.vista;
}

export function readClubNavFromSearch(search: string): ClubNavUrlParams {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return {
    fecha: params.get("fecha"),
    cancha: params.get("cancha"),
    vista: params.get("vista"),
  };
}

function parseCourtId(value: string | number | null | undefined, courtIds: number[]): number | null {
  const id = typeof value === "number" ? value : value ? Number(value) : NaN;
  return Number.isInteger(id) && courtIds.includes(id) ? id : null;
}

export function navFromUrlParams(
  params: ClubNavUrlParams,
  today: string,
  courtIds: number[]
): ClubNavState {
  return {
    fecha: isUsablePublicDate(params.fecha, today) ? params.fecha : null,
    cancha: parseCourtId(params.cancha, courtIds),
    vista: parseVistaParam(params.vista),
  };
}

export function resolveClubNav(input: {
  url: ClubNavUrlParams;
  stored: ClubNavState;
  prefVista: "available" | "grid";
  today: string;
  courtIds: number[];
}): ClubNavState {
  const urlFecha = isUsablePublicDate(input.url.fecha, input.today) ? input.url.fecha : null;
  const storedFecha = isUsablePublicDate(input.stored.fecha, input.today) ? input.stored.fecha : null;
  const urlCourt = parseCourtId(input.url.cancha, input.courtIds);
  const storedCourt = parseCourtId(input.stored.cancha, input.courtIds);
  return {
    fecha: urlFecha ?? storedFecha,
    cancha: urlCourt ?? storedCourt,
    vista: parseVistaParam(input.url.vista) ?? input.stored.vista ?? input.prefVista,
  };
}

export function clubNavForUrl(state: ClubNavState, today: string): ClubNavState {
  return {
    fecha: isUsablePublicDate(state.fecha, today) ? state.fecha : today,
    cancha: state.cancha,
    vista: state.vista ?? "available",
  };
}

export function clubNavLocation(
  pathname: string,
  state: ClubNavState,
  today: string,
  preview?: boolean
): string {
  const query = clubNavQuery(clubNavForUrl(state, today));
  return `${pathname}${query}${preview ? `${query ? "&" : "?"}preview=1` : ""}`;
}

export function clubNavLocationMatches(
  pathname: string,
  search: string,
  state: ClubNavState,
  today: string,
  preview?: boolean
): boolean {
  const current = readClubNavFromSearch(search);
  const expected = clubNavForUrl(state, today);
  const currentPreview = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("preview") === "1";
  return (
    current.fecha === expected.fecha &&
    (current.cancha ? Number(current.cancha) : null) === expected.cancha &&
    parseVistaParam(current.vista) === expected.vista &&
    currentPreview === Boolean(preview)
  );
}
