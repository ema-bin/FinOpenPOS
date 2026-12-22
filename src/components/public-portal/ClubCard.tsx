"use client";

import Link from "next/link";
import { HeartIcon } from "lucide-react";
import { amenityLabel } from "@/lib/public-portal/amenities";
import type { PublicClubCard } from "@/lib/public-portal/types";
import { cn } from "@/lib/utils";

export function ClubCard({
  club,
  favorite,
  onToggleFavorite,
}: {
  club: PublicClubCard;
  favorite: boolean;
  onToggleFavorite: (slug: string) => void;
}) {
  const place = [club.city, club.province].filter(Boolean).join(", ");
  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
      <Link href={`/${club.slug}`} className="block">
        <div className="relative h-28 bg-gradient-to-br from-lime-400/30 to-sky-500/20">
          {club.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={club.coverUrl} alt="" className="h-full w-full object-cover" />
          ) : null}
          {club.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={club.logoUrl}
              alt=""
              className="absolute bottom-2 left-3 h-10 w-10 rounded-xl border border-white/20 bg-[#0b1220] object-contain p-0.5"
            />
          ) : null}
        </div>
        <div className="space-y-1 p-3">
          <h2 className="text-base font-semibold leading-tight">{club.name}</h2>
          {place ? <p className="text-sm text-slate-300">{place}</p> : null}
          <p className="text-xs text-slate-400">
            {club.courtCount} {club.courtCount === 1 ? "cancha" : "canchas"}
            {club.amenities[0] ? ` · ${amenityLabel(club.amenities[0])}` : ""}
          </p>
        </div>
      </Link>
      <div className="flex items-center justify-between gap-2 px-3 pb-3">
        <Link
          href={`/${club.slug}/turnos`}
          className="inline-flex min-h-10 items-center rounded-full bg-lime-400 px-3 py-1.5 text-sm font-semibold text-slate-950"
        >
          Ver disponibilidad
        </Link>
        <button
          type="button"
          aria-label={favorite ? "Quitar de favoritos" : "Marcar como favorito"}
          onClick={() => onToggleFavorite(club.slug)}
          className="rounded-full p-2 text-slate-300 hover:bg-white/10"
        >
          <HeartIcon className={cn("h-5 w-5", favorite && "fill-rose-400 text-rose-400")} />
        </button>
      </div>
    </article>
  );
}
