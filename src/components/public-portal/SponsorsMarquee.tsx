"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import type { PublicClubProfile } from "@/lib/public-portal/types";
import { cn } from "@/lib/utils";

type Sponsor = PublicClubProfile["ads"][number];

function SponsorCard({
  ad,
  decorative = false,
}: {
  ad: Sponsor;
  decorative?: boolean;
}) {
  const tone = ad.cardTone === "dark" ? "bg-[#111827]" : "bg-white";
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={ad.imageUrl}
      alt={decorative ? "" : ad.name}
      loading="lazy"
      className="h-full w-full object-contain p-3"
    />
  );
  const className = cn(
    "flex h-[4.75rem] w-[9.5rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 sm:h-[5.25rem] sm:w-[10.5rem]",
    tone,
    ad.targetUrl && !decorative ? "transition hover:border-lime-400/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400" : ""
  );
  if (ad.targetUrl && !decorative) {
    return (
      <a href={ad.targetUrl} target="_blank" rel="noreferrer" className={className} aria-label={ad.name}>
        {image}
      </a>
    );
  }
  return (
    <div className={className} aria-hidden={decorative || undefined}>
      {image}
    </div>
  );
}

export function SponsorsMarquee({ ads }: { ads: PublicClubProfile["ads"] }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const showAll = ads.length > 3;

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (ads.length === 0) return null;
  const loop = ads.length === 1 ? ads : [...ads, ...ads];

  function scrollByCard(direction: -1 | 1) {
    setPaused(true);
    trackRef.current?.scrollBy({ left: direction * 180, behavior: "smooth" });
  }

  return (
    <section className="min-w-0 max-w-full space-y-3" aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-base font-semibold text-slate-100">
          Nos acompañan
        </h2>
        <div className="flex items-center gap-1">
          {ads.length > 1 ? (
            <>
              <button
                type="button"
                aria-label="Sponsors anteriores"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
                onClick={() => scrollByCard(-1)}
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Sponsors siguientes"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
                onClick={() => scrollByCard(1)}
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </>
          ) : null}
          {showAll ? (
            <button
              type="button"
              className="text-sm text-slate-300 underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
              onClick={() => setOpen(true)}
            >
              Ver todos
            </button>
          ) : null}
        </div>
      </div>
      <div
        ref={trackRef}
        className={cn(
          "w-full max-w-full",
          ads.length === 1 ? "overflow-x-clip" : "public-sponsors-marquee-wrap",
          paused && "is-paused"
        )}
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerCancel={() => setPaused(false)}
      >
        <div className={cn(ads.length === 1 ? "flex gap-3" : "public-sponsors-marquee flex w-max gap-3", paused && "is-paused")}>
          {loop.map((ad, index) => (
            <SponsorCard key={`${ad.id}-${index}`} ad={ad} decorative={index >= ads.length} />
          ))}
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end bg-black/55 sm:items-center sm:justify-center sm:p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-all`}
            className="max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl bg-[#111827] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-3xl sm:rounded-3xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 id={`${titleId}-all`} className="text-lg font-semibold">
                Nos acompañan
              </h3>
              <button
                ref={closeRef}
                type="button"
                aria-label="Cerrar"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10"
                onClick={() => setOpen(false)}
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {ads.map((ad) => (
                <SponsorCard key={ad.id} ad={ad} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
