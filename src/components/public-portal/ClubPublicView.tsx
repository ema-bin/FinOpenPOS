"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDaysIcon, HeartIcon, InfoIcon, MapPinIcon } from "lucide-react";
import { AvailabilityBoard } from "@/components/public-portal/AvailabilityBoard";
import { ClubLinkBanner } from "@/components/player-accounts/ClubLinkBanner";
import { PlayerFixedBookings } from "@/components/player-accounts/PlayerFixedBookings";
import { ClubInfoView } from "@/components/public-portal/ClubInfoView";
import { ShareButton } from "@/components/public-portal/ShareButton";
import { SponsorsMarquee } from "@/components/public-portal/SponsorsMarquee";
import { publicCourtCountLabel } from "@/lib/public-portal/amenities";
import { AMENITY_ICONS } from "@/lib/public-portal/amenity-icons";
import { todayInZone } from "@/lib/public-portal/dates";
import {
  clubInfoHref,
  clubNavLocation,
  clubNavLocationMatches,
  clubTurnosHref,
  navFromUrlParams,
  readClubNav,
  readClubNavFromSearch,
  resolveClubNav,
  sameClubNav,
  writeClubNav,
  type ClubNavState,
} from "@/lib/public-portal/nav";
import { readPlayerPrefs, rememberClubVisit, toggleFavorite } from "@/lib/public-portal/prefs";
import type { PublicClubProfile } from "@/lib/public-portal/types";
import { cn } from "@/lib/utils";

function coverObjectPosition(position: PublicClubProfile["coverPosition"]): string {
  if (position === "top") return "object-top";
  if (position === "bottom") return "object-bottom";
  return "object-center";
}

export function ClubPublicView({
  club,
  section,
  initialDate,
  initialCourt,
  initialVista,
  preview,
}: {
  club: PublicClubProfile;
  section: "home" | "turnos" | "informacion";
  initialDate?: string | null;
  initialCourt?: string | null;
  initialVista?: string | null;
  preview?: boolean;
}) {
  const today = todayInZone(club.timeZone);
  const courtKey = club.courts.map((court) => court.id).join(",");
  const courtIds = useMemo(() => (courtKey ? courtKey.split(",").map(Number) : []), [courtKey]);
  const [favorite, setFavorite] = useState(false);
  const [navReady, setNavReady] = useState(false);
  const [nav, setNav] = useState<ClubNavState>(() =>
    navFromUrlParams({ fecha: initialDate ?? null, cancha: initialCourt ?? null, vista: initialVista ?? null }, today, courtIds)
  );

  useEffect(() => {
    rememberClubVisit(club.slug, club.city);
    setFavorite(readPlayerPrefs().favorites.includes(club.slug));
  }, [club.slug, club.city]);

  useEffect(() => {
    function applyResolvedNav() {
      const url = readClubNavFromSearch(window.location.search);
      const next = resolveClubNav({
        url,
        stored: readClubNav(club.slug),
        prefVista: readPlayerPrefs().viewMode,
        today,
        courtIds,
      });
      setNav((current) => (sameClubNav(current, next) ? current : next));
      if (!sameClubNav(readClubNav(club.slug), next)) writeClubNav(club.slug, next);
      setNavReady(true);
    }

    applyResolvedNav();
    window.addEventListener("popstate", applyResolvedNav);
    return () => window.removeEventListener("popstate", applyResolvedNav);
  }, [club.slug, courtIds, initialCourt, initialDate, initialVista, today]);

  useEffect(() => {
    if (!navReady || section === "informacion") return;
    const pathname = window.location.pathname;
    if (pathname !== `/${club.slug}` && pathname !== `/${club.slug}/turnos`) return;
    if (clubNavLocationMatches(pathname, window.location.search, nav, today, preview)) return;
    window.history.replaceState(window.history.state, "", clubNavLocation(pathname, nav, today, preview));
  }, [club.slug, nav, navReady, preview, section, today]);

  const handleNavChange = useCallback(
    (next: ClubNavState) => {
      setNav((current) => (sameClubNav(current, next) ? current : next));
      if (!sameClubNav(readClubNav(club.slug), next)) writeClubNav(club.slug, next);
    },
    [club.slug]
  );

  const showAvailability = club.availabilityEnabled && section !== "informacion";
  const compactHero = section !== "informacion";
  const place = [club.city, club.province].filter(Boolean).join(", ");
  const indoor = club.amenities.includes("techada");
  const outdoor = club.amenities.includes("descubierta");
  const CourtIcon = indoor && !outdoor ? AMENITY_ICONS.techada : outdoor && !indoor ? AMENITY_ICONS.descubierta : null;
  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return `/${club.slug}`;
    return window.location.href;
  }, [club.slug]);

  return (
    <div className={cn("min-w-0 max-w-full", compactHero ? "space-y-3" : "space-y-4")}>
      <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#111827]">
        <div className={cn("relative bg-gradient-to-br from-lime-400/20 via-slate-800 to-sky-900/40", compactHero ? "h-20 sm:h-28" : "h-36 sm:h-52")}>
          {club.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={club.coverUrl} alt="" className={cn("h-full w-full object-cover", coverObjectPosition(club.coverPosition))} />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(185,246,74,0.18),transparent_42%),linear-gradient(135deg,#132033,#0b1220)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b1220]/80 via-transparent to-black/20" />
          <div className="absolute right-3 top-3 flex gap-1">
            <button
              type="button"
              aria-label={favorite ? "Quitar de favoritos" : "Marcar como favorito"}
              onClick={() => setFavorite(toggleFavorite(club.slug).favorites.includes(club.slug))}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/35 text-white backdrop-blur hover:bg-black/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
            >
              <HeartIcon className={cn("h-5 w-5", favorite && "fill-rose-400 text-rose-400")} />
            </button>
            <ShareButton
              iconOnly
              title={club.name}
              text={`Mirá ${club.name} en PadelCentral.`}
              url={shareUrl}
              label="Compartir complejo"
              className="bg-black/35 text-white backdrop-blur hover:bg-black/50"
            />
          </div>
        </div>
        <div className={cn("relative px-4", compactHero ? "pb-3" : "pb-4")}>
          <div className={cn("flex items-end gap-3", compactHero ? "-mt-6" : "-mt-8")}>
            <div className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#0b1220] bg-[#1b2436]", compactHero ? "h-12 w-12 sm:h-14 sm:w-14" : "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]")}>
              {club.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={club.logoUrl} alt="" className="h-full w-full object-contain p-1.5" />
              ) : (
                <span className="text-lg font-semibold text-lime-300">{club.name.slice(0, 1)}</span>
              )}
            </div>
            <div className="min-w-0 pb-1">
              <h1 className={cn("break-words font-semibold leading-tight", compactHero ? "text-lg sm:text-2xl" : "text-2xl sm:text-3xl")}>{club.name}</h1>
              {place ? (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                  <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
                  {place}
                </p>
              ) : null}
            </div>
          </div>
          <p className={cn("flex flex-wrap items-center gap-1.5 text-sm text-slate-300", compactHero ? "mt-2" : "mt-3")}>
            {CourtIcon ? <CourtIcon className="h-3.5 w-3.5 shrink-0 text-lime-300" /> : null}
            <span>{publicCourtCountLabel(club.courtCount)}</span>
          </p>
          {club.shortDescription && !compactHero ? <p className="mt-2 text-sm leading-6 text-slate-300">{club.shortDescription}</p> : null}
        </div>
      </section>

      {!preview ? <ClubLinkBanner slug={club.slug} /> : null}

      <nav className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-30 -mx-4 overflow-x-auto border-b border-white/10 bg-[#0b1220]/95 px-4 backdrop-blur">
        <div className="flex min-w-max gap-1">
          {club.availabilityEnabled ? (
            <Link
              href={clubTurnosHref(club.slug, nav)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm",
                section !== "informacion" ? "border-lime-400 text-white" : "border-transparent text-slate-400 hover:text-white"
              )}
            >
              <CalendarDaysIcon className="h-4 w-4" />
              Turnos
            </Link>
          ) : null}
          <Link
            href={clubInfoHref(club.slug, nav)}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm",
              section === "informacion" ? "border-lime-400 text-white" : "border-transparent text-slate-400 hover:text-white"
            )}
          >
            <InfoIcon className="h-4 w-4" />
            Información
          </Link>
        </div>
      </nav>

      {!preview && section !== "informacion" ? <PlayerFixedBookings slug={club.slug} /> : null}

      {showAvailability ? (
        <AvailabilityBoard
          club={club}
          initialDate={nav.fecha}
          initialCourt={nav.cancha}
          initialVista={nav.vista}
          preview={preview}
          onNavChange={handleNavChange}
        />
      ) : null}

      {section === "informacion" || !club.availabilityEnabled ? <ClubInfoView club={club} nav={nav} /> : null}

      <SponsorsMarquee ads={club.ads} />
    </div>
  );
}
