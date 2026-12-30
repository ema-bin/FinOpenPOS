export type PlayerPrefs = {
  favorites: string[];
  recent: string[];
  lastSlug: string | null;
  lastLocality: string | null;
  viewMode: "available" | "grid";
};

const KEY = "pc-player-prefs";

const EMPTY: PlayerPrefs = {
  favorites: [],
  recent: [],
  lastSlug: null,
  lastLocality: null,
  viewMode: "available",
};

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).slice(0, 12);
}

export function readPlayerPrefs(): PlayerPrefs {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return {
      favorites: unique(Array.isArray(parsed.favorites) ? parsed.favorites.map(String) : []),
      recent: unique(Array.isArray(parsed.recent) ? parsed.recent.map(String) : []),
      lastSlug: typeof parsed.lastSlug === "string" ? parsed.lastSlug : null,
      lastLocality: typeof parsed.lastLocality === "string" ? parsed.lastLocality : null,
      viewMode: parsed.viewMode === "grid" ? "grid" : "available",
    };
  } catch {
    return EMPTY;
  }
}

export function writePlayerPrefs(patch: Partial<PlayerPrefs>): PlayerPrefs {
  const next = { ...readPlayerPrefs(), ...patch };
  next.favorites = unique(next.favorites);
  next.recent = unique(next.recent);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  }
  return next;
}

export function rememberClubVisit(slug: string, locality?: string | null): PlayerPrefs {
  const current = readPlayerPrefs();
  return writePlayerPrefs({
    lastSlug: slug,
    lastLocality: locality ?? current.lastLocality,
    recent: [slug, ...current.recent.filter((item) => item !== slug)],
  });
}

/** Borra favoritos, recientes y último complejo guardados en este dispositivo. */
export function clearPlayerPrefs(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Sin almacenamiento no hay nada que limpiar.
  }
}

export function toggleFavorite(slug: string): PlayerPrefs {
  const current = readPlayerPrefs();
  const favorites = current.favorites.includes(slug)
    ? current.favorites.filter((item) => item !== slug)
    : [slug, ...current.favorites];
  return writePlayerPrefs({ favorites });
}
