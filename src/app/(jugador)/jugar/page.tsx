"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { ClubCard } from "@/components/public-portal/ClubCard";
import { PublicShell } from "@/components/public-portal/PublicShell";
import { PUBLIC_AMENITIES } from "@/lib/public-portal/amenities";
import { readPlayerPrefs, toggleFavorite, writePlayerPrefs } from "@/lib/public-portal/prefs";
import type { PublicClubCard } from "@/lib/public-portal/types";
import { ARGENTINE_PROVINCES } from "@/lib/whatsapp-cloud/club-settings";

async function fetchClubs(params: URLSearchParams) {
  const response = await fetch(`/api/public/clubs?${params.toString()}`, { cache: "no-store" });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "No se pudieron cargar los complejos");
  return body as { clubs: PublicClubCard[]; nextOffset: number | null };
}

export default function PlayPortalPage() {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [amenity, setAmenity] = useState("");
  const [offset, setOffset] = useState(0);
  const [loaded, setLoaded] = useState<PublicClubCard[]>([]);
  const [prefs, setPrefs] = useState(readPlayerPrefs);
  const [linkedSlugs, setLinkedSlugs] = useState<string[]>([]);
  const [browsing, setBrowsing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setOffset(0);
    setLoaded([]);
  }, [debounced, province, city, amenity]);

  const list = useQuery({
    queryKey: ["public-clubs", debounced, province, city, amenity, offset],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debounced) params.set("q", debounced);
      if (province) params.set("province", province);
      if (city) params.set("city", city);
      if (amenity) params.set("amenity", amenity);
      params.set("offset", String(offset));
      return fetchClubs(params);
    },
  });

  useEffect(() => {
    if (!list.data) return;
    setLoaded((current) => (offset === 0 ? list.data.clubs : [...current, ...list.data.clubs]));
  }, [list.data, offset]);

  // Complejos vinculados de la sesión, si hay. Sin sesión o con las cuentas apagadas, no molesta.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/player/clubs", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json().catch(() => null)) as {
          clubs?: Array<{ slug: string | null; linkStatus: string }>;
        } | null;
        if (!cancelled) {
          setLinkedSlugs(
            (body?.clubs ?? [])
              .filter((club) => club.linkStatus === "ACTIVE" && club.slug)
              .map((club) => club.slug as string)
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const savedSlugs = useMemo(
    () =>
      Array.from(
        new Set([prefs.lastSlug, ...linkedSlugs, ...prefs.favorites, ...prefs.recent].filter(Boolean))
      ) as string[],
    [prefs, linkedSlugs]
  );
  const saved = useQuery({
    queryKey: ["public-clubs-saved", savedSlugs.join(",")],
    enabled: savedSlugs.length > 0,
    queryFn: () => fetchClubs(new URLSearchParams({ slugs: savedSlugs.join(",") })),
  });

  const savedBySlug = new Map((saved.data?.clubs ?? []).map((club) => [club.slug, club]));
  const favorites = prefs.favorites.map((slug) => savedBySlug.get(slug)).filter(Boolean) as PublicClubCard[];
  const recent = prefs.recent.map((slug) => savedBySlug.get(slug)).filter(Boolean) as PublicClubCard[];
  const last = prefs.lastSlug ? savedBySlug.get(prefs.lastSlug) : null;
  const linkedHome =
    linkedSlugs
      .map((slug) => savedBySlug.get(slug))
      .find((club): club is PublicClubCard => Boolean(club)) ?? null;
  // El complejo de siempre: el último visitado, o el vinculado si es la primera vez en este dispositivo.
  const home = last ?? linkedHome;
  const searching = Boolean(debounced || province || city || amenity);

  // Cada complejo aparece una sola vez: primero el elegido, después favoritos, recientes y el resto.
  const shown = new Set<string>();
  const showHome = Boolean(home && !browsing && !searching);
  if (showHome && home) shown.add(home.slug);
  const visibleFavorites = searching ? [] : favorites.filter((club) => !shown.has(club.slug));
  visibleFavorites.forEach((club) => shown.add(club.slug));
  const visibleRecent = searching ? [] : recent.filter((club) => !shown.has(club.slug));
  visibleRecent.forEach((club) => shown.add(club.slug));
  const visibleClubs = searching ? loaded : loaded.filter((club) => !shown.has(club.slug));
  const showList =
    searching ||
    visibleClubs.length > 0 ||
    (!showHome && visibleFavorites.length === 0 && visibleRecent.length === 0);

  function onFavorite(slug: string) {
    setPrefs(toggleFavorite(slug));
  }

  return (
    <PublicShell>
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold sm:text-3xl">¿Dónde querés jugar?</h1>
          <p className="text-slate-300">Encontrá tu complejo y consultá los turnos disponibles.</p>
        </div>

        <div className="space-y-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar complejo"
            aria-label="Buscar por nombre, localidad o provincia"
            className="h-12 w-full rounded-2xl border border-white/10 bg-white/5 px-4 text-base outline-none focus:border-lime-400"
          />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <select
              value={province}
              aria-label="Provincia"
              onChange={(event) => {
                setProvince(event.target.value);
                writePlayerPrefs({ lastLocality: city || event.target.value || null });
                setPrefs(readPlayerPrefs());
              }}
              className="h-11 rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-slate-100"
            >
              <option value="">Provincia</option>
              {ARGENTINE_PROVINCES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <input
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="Localidad"
              aria-label="Localidad"
              className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-sm"
            />
            <select
              value={amenity}
              aria-label="Servicios"
              onChange={(event) => setAmenity(event.target.value)}
              className="col-span-2 h-11 rounded-xl border border-white/10 bg-[#111827] px-3 text-sm text-slate-100 sm:col-span-1"
            >
              <option value="">Servicios</option>
              {PUBLIC_AMENITIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showHome && home ? (
          <section className="rounded-2xl border border-lime-400/30 bg-lime-400/10 p-4">
            <p className="text-sm text-lime-200">
              {linkedSlugs.includes(home.slug) ? "Tu complejo" : "Último complejo"}
            </p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{home.name}</p>
                <p className="text-sm text-slate-300">{[home.city, home.province].filter(Boolean).join(", ")}</p>
              </div>
              <Link href={`/${home.slug}`} className="inline-flex min-h-11 items-center rounded-full bg-lime-400 px-3 text-sm font-semibold text-slate-950">
                Entrar
              </Link>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs">
              <Link href={`/${home.slug}/turnos`} className="inline-flex min-h-8 items-center text-lime-200">
                Ver turnos
              </Link>
              {linkedSlugs.includes(home.slug) ? (
                <>
                  <Link href="/mis-turnos" className="inline-flex min-h-8 items-center text-lime-200">
                    Mis turnos
                  </Link>
                  <Link href="/perfil" className="inline-flex min-h-8 items-center text-lime-200">
                    Mi perfil
                  </Link>
                  <Link href="/notificaciones" className="inline-flex min-h-8 items-center text-lime-200">
                    Notificaciones
                  </Link>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setBrowsing(true)}
                className="inline-flex min-h-8 items-center text-slate-400 underline underline-offset-2 hover:text-slate-200"
              >
                Cambiar de complejo
              </button>
            </div>
          </section>
        ) : browsing && home && !searching ? (
          <p>
            <button
              type="button"
              onClick={() => setBrowsing(false)}
              className="inline-flex min-h-8 items-center text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200"
            >
              Volver a mi complejo
            </button>
          </p>
        ) : null}

        {visibleFavorites.length > 0 ? (
          <section id="favoritos" className="scroll-mt-20 space-y-3">
            <h2 className="text-lg font-semibold">Favoritos</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {visibleFavorites.map((club) => (
                <ClubCard key={club.slug} club={club} favorite onToggleFavorite={onFavorite} />
              ))}
            </div>
          </section>
        ) : null}

        {visibleRecent.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Recientes</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {visibleRecent.map((club) => (
                <ClubCard
                  key={club.slug}
                  club={club}
                  favorite={prefs.favorites.includes(club.slug)}
                  onToggleFavorite={onFavorite}
                />
              ))}
            </div>
          </section>
        ) : null}

        {showList ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{searching ? "Resultados" : "Complejos"}</h2>
          {list.isLoading ? <Loader2Icon className="h-5 w-5 animate-spin" /> : null}
          {list.isError ? (
            <p className="text-sm text-rose-300">{list.error instanceof Error ? list.error.message : "Error"}</p>
          ) : null}
          {!list.isLoading && visibleClubs.length === 0 ? (
            <p className="text-sm text-slate-300">
              {debounced || province || city
                ? "No encontramos complejos con esa búsqueda."
                : "Todavía no hay complejos publicados en el buscador."}
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleClubs.map((club) => (
              <ClubCard
                key={club.slug}
                club={club}
                favorite={prefs.favorites.includes(club.slug)}
                onToggleFavorite={onFavorite}
              />
            ))}
          </div>
          {list.data?.nextOffset != null ? (
            <button
              type="button"
              className="rounded-full border border-white/15 px-4 py-2 text-sm"
              onClick={() => setOffset(list.data?.nextOffset ?? 0)}
            >
              Ver más
            </button>
          ) : null}
        </section>
        ) : null}
      </div>
    </PublicShell>
  );
}
