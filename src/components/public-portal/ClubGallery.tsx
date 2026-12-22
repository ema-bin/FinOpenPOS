"use client";

import { useEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import type { PublicGalleryImage } from "@/lib/public-portal/types";

export function ClubGallery({ images }: { images: PublicGalleryImage[] }) {
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    if (active == null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setActive(null);
      if (event.key === "ArrowRight") setActive((current) => (current == null ? current : (current + 1) % images.length));
      if (event.key === "ArrowLeft") setActive((current) => (current == null ? current : (current - 1 + images.length) % images.length));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, images.length]);

  if (images.length === 0) return null;
  const featured = images[0];
  const rest = images.slice(1, 5);
  const extraCount = Math.max(0, images.length - 5);

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-lg font-semibold">Galería</h2>
        <p className="text-xs text-slate-400">
          {images.length} {images.length === 1 ? "foto" : "fotos"}
        </p>
      </div>
      <div className="hidden gap-2 md:grid md:grid-cols-4 md:grid-rows-2">
        <button type="button" className="relative col-span-2 row-span-2 overflow-hidden rounded-2xl" onClick={() => setActive(0)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={featured.imageUrl} alt={featured.caption || "Foto del complejo"} className="h-full min-h-[16rem] w-full object-cover" />
        </button>
        {rest.map((image, index) => {
          const lastVisible = index === rest.length - 1 && extraCount > 0;
          return (
            <button
              key={image.id}
              type="button"
              className="relative overflow-hidden rounded-2xl"
              onClick={() => setActive(lastVisible ? 5 : index + 1)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.imageUrl} alt={image.caption || "Foto del complejo"} loading="lazy" className="h-32 w-full object-cover" />
              {lastVisible ? (
                <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white">
                  +{extraCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 md:hidden">
        {images.map((image, index) => (
          <button key={image.id} type="button" className="relative h-40 w-64 shrink-0 overflow-hidden rounded-2xl" onClick={() => setActive(index)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.imageUrl} alt={image.caption || "Foto del complejo"} loading={index === 0 ? "eager" : "lazy"} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>

      {active != null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setActive(null)}>
          <button type="button" aria-label="Cerrar" className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/40" onClick={() => setActive(null)}>
            <XIcon className="h-5 w-5" />
          </button>
          {images.length > 1 ? (
            <>
              <button
                type="button"
                aria-label="Foto anterior"
                className="absolute left-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-black/40"
                onClick={(event) => {
                  event.stopPropagation();
                  setActive((active - 1 + images.length) % images.length);
                }}
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Foto siguiente"
                className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl bg-black/40"
                onClick={(event) => {
                  event.stopPropagation();
                  setActive((active + 1) % images.length);
                }}
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </>
          ) : null}
          <figure className="max-w-full" onClick={(event) => event.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={images[active].imageUrl}
              alt={images[active].caption || "Foto del complejo"}
              className="max-h-[80dvh] max-w-full object-contain"
            />
            {images[active].caption ? (
              <figcaption className="mt-3 text-center text-sm text-slate-200">{images[active].caption}</figcaption>
            ) : null}
          </figure>
        </div>
      ) : null}
    </section>
  );
}
