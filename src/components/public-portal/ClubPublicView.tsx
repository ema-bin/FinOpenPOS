"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HeartIcon } from "lucide-react";
import { AvailabilityBoard } from "@/components/public-portal/AvailabilityBoard";
import { ShareButton } from "@/components/public-portal/ShareButton";
import { SponsorsMarquee } from "@/components/public-portal/SponsorsMarquee";
import { amenityLabel } from "@/lib/public-portal/amenities";
import { readPlayerPrefs, rememberClubVisit, toggleFavorite } from "@/lib/public-portal/prefs";
import type { PublicClubProfile } from "@/lib/public-portal/types";
import { publicWhatsAppUrl } from "@/lib/public-portal/whatsapp";
import { cn } from "@/lib/utils";

export function ClubPublicView({
  club,
  section,
  initialDate,
  preview,
}: {
  club: PublicClubProfile;
  section: "home" | "turnos" | "informacion";
  initialDate?: string | null;
  preview?: boolean;
}) {
  const [favorite, setFavorite] = useState(false);

  useEffect(() => {
    rememberClubVisit(club.slug, club.city);
    setFavorite(readPlayerPrefs().favorites.includes(club.slug));
  }, [club.slug, club.city]);

  const showAvailability = club.availabilityEnabled && section !== "informacion";
  const place = [club.city, club.province].filter(Boolean).join(", ");

  return (
    <div className="min-w-0 max-w-full space-y-5">
      <section className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04]">
        <div className="relative h-28 bg-gradient-to-br from-lime-400/25 to-sky-500/20 sm:h-36">
          {club.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={club.coverUrl} alt="" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {club.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={club.logoUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
              ) : null}
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-semibold">{club.name}</h1>
                {place ? <p className="text-sm text-slate-300">{place}</p> : null}
              </div>
            </div>
            <button
              type="button"
              aria-label={favorite ? "Quitar de favoritos" : "Marcar como favorito"}
              onClick={() => setFavorite(toggleFavorite(club.slug).favorites.includes(club.slug))}
              className="rounded-full p-2 hover:bg-white/10"
            >
              <HeartIcon className={cn("h-5 w-5", favorite && "fill-rose-400 text-rose-400")} />
            </button>
          </div>
          {club.shortDescription ? <p className="text-sm text-slate-300">{club.shortDescription}</p> : null}
          <div className="flex flex-wrap gap-2">
            <ShareButton title={club.name} text={`Mirá ${club.name} en PadelCentral.`} url={typeof window === "undefined" ? `/${club.slug}` : window.location.href} />
            <Link href="/jugar" className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm">
              Cambiar complejo
            </Link>
            {club.instagramUrl ? (
              <a href={club.instagramUrl} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm" target="_blank" rel="noreferrer">
                Instagram
              </a>
            ) : null}
            {club.websiteUrl ? (
              <a href={club.websiteUrl} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm" target="_blank" rel="noreferrer">
                Sitio web
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <nav className="flex flex-wrap gap-2">
        {club.availabilityEnabled ? (
          <Link
            href={`/${club.slug}/turnos`}
            className={cn("inline-flex min-h-10 items-center rounded-full px-3 py-1.5 text-sm", section !== "informacion" ? "bg-lime-400 text-slate-950" : "border border-white/15")}
          >
            Turnos
          </Link>
        ) : null}
        <Link
          href={`/${club.slug}/informacion`}
          className={cn("inline-flex min-h-10 items-center rounded-full px-3 py-1.5 text-sm", section === "informacion" ? "bg-lime-400 text-slate-950" : "border border-white/15")}
        >
          Información
        </Link>
      </nav>

      {showAvailability ? <AvailabilityBoard club={club} initialDate={initialDate} preview={preview} /> : null}

      {section === "informacion" || !club.availabilityEnabled ? (
        <section className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
          {club.description ? <p className="text-sm text-slate-200">{club.description}</p> : null}
          {club.address ? <p className="text-sm">{club.address}</p> : null}
          {club.openingHours ? <p className="text-sm text-slate-300">{club.openingHours}</p> : null}
          {club.amenities.length > 0 ? (
            <ul className="flex flex-wrap gap-2 text-sm">
              {club.amenities.map((item) => (
                <li key={item} className="rounded-full border border-white/10 px-3 py-1">
                  {amenityLabel(item)}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {club.mapsUrl ? (
              <a href={club.mapsUrl} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm" target="_blank" rel="noreferrer">
                Cómo llegar
              </a>
            ) : null}
            {club.publicWhatsapp ? (
              <a
                href={publicWhatsAppUrl({ phone: club.publicWhatsapp, message: `Hola, quisiera consultar por ${club.name}.` }) ?? "#"}
                className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm"
              >
                WhatsApp
              </a>
            ) : null}
            {club.publicPhone ? (
              <a href={`tel:${club.publicPhone}`} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm">
                {club.publicPhone}
              </a>
            ) : null}
            {club.instagramUrl ? (
              <a href={club.instagramUrl} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm" target="_blank" rel="noreferrer">
                Instagram
              </a>
            ) : null}
            {club.websiteUrl ? (
              <a href={club.websiteUrl} className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 py-1.5 text-sm" target="_blank" rel="noreferrer">
                Sitio web
              </a>
            ) : null}
            {club.availabilityEnabled ? (
              <Link href={`/${club.slug}/turnos`} className="inline-flex min-h-10 items-center rounded-full bg-lime-400 px-3 py-1.5 text-sm font-semibold text-slate-950">
                Consultar disponibilidad
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}

      <SponsorsMarquee ads={club.ads} />
    </div>
  );
}
