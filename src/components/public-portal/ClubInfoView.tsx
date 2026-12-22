"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ClockIcon,
  FacebookIcon,
  GlobeIcon,
  InstagramIcon,
  MapPinIcon,
  PhoneIcon,
} from "lucide-react";
import { ClubGallery } from "@/components/public-portal/ClubGallery";
import { WhatsAppIcon } from "@/components/public-portal/WhatsAppIcon";
import { amenityLabel } from "@/lib/public-portal/amenities";
import { AMENITY_ICONS } from "@/lib/public-portal/amenity-icons";
import { clubTurnosHref, type ClubNavState } from "@/lib/public-portal/nav";
import { formatPublicPhone, mapsSearchUrl } from "@/lib/public-portal/phone";
import type { PublicClubProfile } from "@/lib/public-portal/types";
import { publicWhatsAppUrl } from "@/lib/public-portal/whatsapp";

export function ClubInfoView({
  club,
  nav,
}: {
  club: PublicClubProfile;
  nav: Partial<ClubNavState>;
}) {
  const [expanded, setExpanded] = useState(false);
  const place = [club.city, club.province].filter(Boolean).join(", ");
  const mapsHref = mapsSearchUrl({
    mapsUrl: club.mapsUrl,
    address: club.address,
    city: club.city,
    province: club.province,
  });
  const phoneLabel = formatPublicPhone(club.publicPhone);
  const description = club.description?.trim() || "";
  const longDescription = description.length > 280;
  const visibleDescription = !longDescription || expanded ? description : `${description.slice(0, 280).trim()}…`;

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.8fr)]">
      <div className="min-w-0 space-y-6">
        {description ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Sobre nosotros</h2>
            <p className="text-[0.95rem] leading-7 text-slate-200">{visibleDescription}</p>
            {longDescription ? (
              <button type="button" className="text-sm text-lime-300 hover:underline" onClick={() => setExpanded((value) => !value)}>
                {expanded ? "Ver menos" : "Ver más"}
              </button>
            ) : null}
          </section>
        ) : null}

        <ClubGallery images={club.gallery} />

        {club.amenities.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Instalaciones y servicios</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {club.amenities.map((item) => {
                const Icon = AMENITY_ICONS[item];
                return (
                  <li key={item} className="flex items-start gap-2 rounded-2xl bg-white/[0.04] px-3 py-3 text-sm text-slate-200">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
                    <span>{amenityLabel(item)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>

      <aside className="min-w-0 space-y-4">
        {club.address || place ? (
          <section className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
            <h2 className="text-lg font-semibold">Ubicación</h2>
            <div className="flex items-start gap-2 text-sm text-slate-200">
              <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
              <div>
                {club.address ? <p>{club.address}</p> : null}
                {place ? <p className="text-slate-300">{place}</p> : null}
              </div>
            </div>
            {mapsHref ? (
              <a
                href={mapsHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-xl border border-white/10 px-4 text-sm text-slate-100 hover:bg-white/10"
              >
                Cómo llegar
              </a>
            ) : null}
          </section>
        ) : null}

        {club.openingHours ? (
          <section className="space-y-2 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <ClockIcon className="h-4 w-4 text-lime-300" />
              Horarios
            </h2>
            <p className="whitespace-pre-line text-sm leading-6 text-slate-200">{club.openingHours}</p>
          </section>
        ) : null}

        <section className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.04] p-4">
          <h2 className="text-lg font-semibold">Contacto</h2>
          <div className="flex flex-col gap-2">
            {club.availabilityEnabled ? (
              <Link
                href={clubTurnosHref(club.slug, nav)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-semibold text-slate-950"
              >
                Consultar disponibilidad
              </Link>
            ) : null}
            {club.publicWhatsapp ? (
              <a
                href={publicWhatsAppUrl({ phone: club.publicWhatsapp, message: `Hola, quisiera consultar por ${club.name}.` }) ?? "#"}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm"
              >
                <WhatsAppIcon className="h-4 w-4" />
                Contactar por WhatsApp
              </a>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {club.publicPhone ? (
              <a href={`tel:${club.publicPhone}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-slate-200 hover:bg-white/10">
                <PhoneIcon className="h-4 w-4" />
                {phoneLabel || club.publicPhone}
              </a>
            ) : null}
            {club.instagramUrl ? (
              <a href={club.instagramUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-slate-200 hover:bg-white/10">
                <InstagramIcon className="h-4 w-4" />
                Instagram
              </a>
            ) : null}
            {club.facebookUrl ? (
              <a href={club.facebookUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-slate-200 hover:bg-white/10">
                <FacebookIcon className="h-4 w-4" />
                Facebook
              </a>
            ) : null}
            {club.websiteUrl ? (
              <a href={club.websiteUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-slate-200 hover:bg-white/10">
                <GlobeIcon className="h-4 w-4" />
                Sitio web
              </a>
            ) : null}
          </div>
        </section>
      </aside>
    </div>
  );
}
