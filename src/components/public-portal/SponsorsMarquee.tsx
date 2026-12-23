"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import type { PublicClubProfile } from "@/lib/public-portal/types";
import { cn } from "@/lib/utils";

type Sponsor = PublicClubProfile["ads"][number];

const CARD_SCROLL = 180;
const RESUME_MS = 3500;
const AUTO_SCROLL_PX_PER_MS = 0.035;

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
      className="h-full w-full object-contain p-1.5"
    />
  );
  const className = cn(
    "flex h-[5.25rem] w-[10.25rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 sm:h-[5.75rem] sm:w-[11.25rem]",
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
  const resumeTimer = useRef<number | null>(null);
  const hovering = useRef(false);
  const showAll = ads.length > 3;

  function clearResumeTimer() {
    if (resumeTimer.current != null) {
      window.clearTimeout(resumeTimer.current);
      resumeTimer.current = null;
    }
  }

  function pause() {
    clearResumeTimer();
    setPaused(true);
  }

  function scheduleResume() {
    clearResumeTimer();
    resumeTimer.current = window.setTimeout(() => {
      if (!hovering.current) setPaused(false);
    }, RESUME_MS);
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    return () => clearResumeTimer();
  }, []);

  useEffect(() => {
    if (paused || ads.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const track = trackRef.current;
    if (!track) return;

    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const half = track.scrollWidth / 2;
      track.scrollLeft += (now - last) * AUTO_SCROLL_PX_PER_MS;
      if (half > 0 && track.scrollLeft >= half) track.scrollLeft -= half;
      last = now;
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [ads.length, paused]);

  if (ads.length === 0) return null;
  const loop = ads.length === 1 ? ads : [...ads, ...ads];

  function scrollByCard(direction: -1 | 1) {
    const track = trackRef.current;
    if (!track) return;
    pause();
    const half = track.scrollWidth / 2;
    if (direction < 0 && track.scrollLeft < CARD_SCROLL && half > 0) {
      track.scrollLeft += half;
    }
    track.scrollBy({ left: direction * CARD_SCROLL, behavior: "smooth" });
    scheduleResume();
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
              className="inline-flex min-h-11 items-center px-1 text-sm text-slate-300 underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400"
              onClick={() => setOpen(true)}
            >
              Ver todos
            </button>
          ) : null}
        </div>
      </div>
      <div className="relative">
        {ads.length > 1 ? (
          <>
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#0b1220] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#0b1220] to-transparent" />
          </>
        ) : null}
      <div
        ref={trackRef}
        role={ads.length > 1 ? "region" : undefined}
        tabIndex={ads.length > 1 ? 0 : undefined}
        aria-label={ads.length > 1 ? "Carrusel de sponsors" : undefined}
        className={cn(
          "public-sponsors-marquee-wrap w-full max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-400",
          ads.length === 1 ? "overflow-x-clip" : "overflow-x-auto"
        )}
        onMouseEnter={() => {
          hovering.current = true;
          pause();
        }}
        onMouseLeave={() => {
          hovering.current = false;
          scheduleResume();
        }}
        onPointerDown={() => pause()}
        onPointerUp={() => scheduleResume()}
        onPointerCancel={() => scheduleResume()}
        onKeyDown={(event) => {
          if (ads.length <= 1) return;
          if (event.key === "ArrowRight") {
            event.preventDefault();
            scrollByCard(1);
          }
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            scrollByCard(-1);
          }
        }}
      >
        <div className="flex w-max gap-3">
          {loop.map((ad, index) => (
            <SponsorCard key={`${ad.id}-${index}`} ad={ad} decorative={index >= ads.length} />
          ))}
        </div>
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
